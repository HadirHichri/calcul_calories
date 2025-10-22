// journal.js
// IndexedDB wrapper + UI + Chart.js integration
(() => {
  const DB_NAME = 'CalcuCalDB';
  const DB_VERSION = 1;
  const STORE_NAME = 'entries';

  // DOM helpers
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  // Elements
  const entryForm = $('#entryForm');
  const foodName = $('#foodName');
  const foodCals = $('#foodCals');
  const foodProtein = $('#foodProtein');
  const foodFat = $('#foodFat');
  const foodCarbs = $('#foodCarbs');
  const foodDate = $('#foodDate');
  const clearFormBtn = $('#clearForm');

  const filterDate = $('#filterDate');
  const filterBtn = $('#filterBtn');
  const clearFilterBtn = $('#clearFilterBtn');
  const entriesList = $('#entriesList');
  const totalCalsEl = $('#totalCals');
  const totalProteinEl = $('#totalProtein');
  const exportCsvBtn = $('#exportCsv');
  const clearAllBtn = $('#clearAll');

  const ctx = document.getElementById('calChart')?.getContext('2d');
  let calChart = null;

  // State
  let db = null;
  let editingId = null;
  let currentFilter = null;

  // IndexedDB - open and create object store
  function openDB(){
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const idb = e.target.result;
        if(!idb.objectStoreNames.contains(STORE_NAME)){
          const store = idb.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
          store.createIndex('byDate', 'date'); // YYYY-MM-DD
        }
      };
      req.onsuccess = (e) => {
        db = e.target.result;
        resolve(db);
      };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  function withStore(mode, callback){
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      let result;
      try {
        result = callback(store);
      } catch (err) {
        reject(err);
      }
      tx.oncomplete = () => resolve(result);
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  // CRUD
  async function addEntry(entry){
    entry = {
      name: entry.name,
      calories: Number(entry.calories)||0,
      protein: Number(entry.protein)||0,
      fat: Number(entry.fat)||0,
      carbs: Number(entry.carbs)||0,
      date: entry.date // YYYY-MM-DD
    };
    return withStore('readwrite', (store) => store.add(entry));
  }

  async function updateEntry(id, entry){
    return withStore('readwrite', (store) => store.put({ ...entry, id }));
  }

  async function deleteEntry(id){
    return withStore('readwrite', (store) => store.delete(id));
  }

  async function clearAll(){
    return withStore('readwrite', (store) => store.clear());
  }

  async function getAllEntries(){
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getEntriesByDate(dateStr){
    // iterate and filter (simple)
    const all = await getAllEntries();
    return all.filter(x => x.date === dateStr);
  }

  // UI rendering
  function formatDate(d){
    // ISO yyyy-mm-dd
    return d;
  }

  function renderEntries(entries){
    // Sort desc by date then id
    entries.sort((a,b) => {
      if(a.date === b.date) return b.id - a.id;
      return b.date < a.date ? 1 : -1;
    });

    entriesList.innerHTML = '';
    if(entries.length === 0){
      entriesList.innerHTML = '<div class="entry-item"><div class="entry-main"><div class="entry-name">Aucune entrée</div></div></div>';
      updateTotals([]);
      return;
    }

    entries.forEach(en => {
      const el = document.createElement('div');
      el.className = 'entry-item';
      const left = document.createElement('div'); left.className = 'entry-main';
      const meta = document.createElement('div');
      const name = document.createElement('div'); name.className = 'entry-name'; name.textContent = en.name;
      const details = document.createElement('div'); details.className = 'entry-meta';
      details.textContent = `${en.calories} kcal • ${en.protein}g P • ${en.fat}g L • ${en.carbs}g G • ${en.date}`;
      meta.appendChild(name); meta.appendChild(details);
      left.appendChild(meta);

      const right = document.createElement('div'); right.className = 'entry-actions';
      const editBtn = document.createElement('button'); editBtn.className = 'btn outline'; editBtn.textContent = 'Éditer';
      const delBtn = document.createElement('button'); delBtn.className = 'btn secondary'; delBtn.textContent = 'Supprimer';

      editBtn.addEventListener('click', () => startEdit(en));
      delBtn.addEventListener('click', async () => {
        if(!confirm('Supprimer cette entrée ?')) return;
        await deleteEntry(en.id);
        await refreshAll();
      });

      right.appendChild(editBtn);
      right.appendChild(delBtn);

      el.appendChild(left);
      el.appendChild(right);
      entriesList.appendChild(el);
    });

    updateTotals(entries);
  }

  function updateTotals(entries){
    const totalCals = entries.reduce((s,e)=>s + Number(e.calories||0), 0);
    const totalProtein = entries.reduce((s,e)=>s + Number(e.protein||0), 0);
    totalCalsEl.textContent = `${totalCals} kcal`;
    totalProteinEl.textContent = `${totalProtein} g`;
  }

  // Chart rendering: group by date (last 14 days by default)
  async function refreshChart(entries){
    if(!ctx) return;
    // Group calories by date
    const map = new Map();
    entries.forEach(e => {
      map.set(e.date, (map.get(e.date)||0) + Number(e.calories||0));
    });

    // Determine last 14 days labels
    const dates = Array.from(map.keys()).sort(); // ascending
    // If <=14 days, show all; else last 14
    const showDates = dates.length > 14 ? dates.slice(-14) : dates;
    const labels = showDates;
    const data = labels.map(d => map.get(d) || 0);

    // If chart exists, update
    if(calChart){
      calChart.data.labels = labels;
      calChart.data.datasets[0].data = data;
      calChart.update();
      return;
    }

    // Create chart
    calChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Calories par jour',
          data,
          backgroundColor: 'rgba(31,122,122,0.45)',
          borderRadius: 6,
          maxBarThickness: 36
        }]
      },
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { mode: 'index', intersect: false }
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true }
        }
      }
    });
  }

  // Flow: load and render
  async function refreshAll(){
    const all = await getAllEntries();
    let toRender = all;
    if(currentFilter){
      toRender = all.filter(e => e.date === currentFilter);
    }
    renderEntries(toRender);
    await refreshChart(all);
  }

  // Form handlers
  function resetForm(){
    entryForm.reset();
    editingId = null;
    foodDate.valueAsDate = new Date();
    // small UX
    foodName.focus();
  }

  function startEdit(entry){
    editingId = entry.id;
    foodName.value = entry.name;
    foodCals.value = entry.calories;
    foodProtein.value = entry.protein;
    foodFat.value = entry.fat;
    foodCarbs.value = entry.carbs;
    foodDate.value = entry.date;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  entryForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const payload = {
      name: foodName.value.trim(),
      calories: Number(foodCals.value) || 0,
      protein: Number(foodProtein.value) || 0,
      fat: Number(foodFat.value) || 0,
      carbs: Number(foodCarbs.value) || 0,
      date: foodDate.value
    };
    if(!payload.name || !payload.date){
      alert('Nom et date requis.');
      return;
    }
    if(editingId){
      await updateEntry(editingId, { ...payload, id: editingId });
    } else {
      await addEntry(payload);
    }
    resetForm();
    await refreshAll();
  });

  clearFormBtn.addEventListener('click', (e) => { e.preventDefault(); resetForm(); });

  filterBtn.addEventListener('click', async () => {
    if(!filterDate.value){ alert('Choisir une date à filtrer.'); return; }
    currentFilter = filterDate.value;
    await refreshAll();
  });

  clearFilterBtn.addEventListener('click', async () => {
    currentFilter = null;
    filterDate.value = '';
    await refreshAll();
  });

  exportCsvBtn.addEventListener('click', async () => {
    const all = await getAllEntries();
    if(all.length === 0){ alert('Aucune donnée à exporter.'); return; }
    // Build CSV
    const header = ['id','name','date','calories','protein','fat','carbs'];
    const rows = all.map(r => [r.id, `"${r.name.replace(/"/g,'""')}"`, r.date, r.calories, r.protein, r.fat, r.carbs].join(','));
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `calcuCal_journal_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  clearAllBtn.addEventListener('click', async () => {
    if(!confirm('Supprimer toutes les entrées du journal ? Cette action est irréversible.')) return;
    await clearAll();
    await refreshAll();
  });

  // initialize
  (async function init(){
    try {
      await openDB();
      // set default date input to today
      foodDate.valueAsDate = new Date();
      await refreshAll();
    } catch (err) {
      console.error('DB init error', err);
      entriesList.innerHTML = '<div class="entry-item">Impossible d\'initialiser le journal (IndexedDB indisponible).</div>';
    }
  })();

})();