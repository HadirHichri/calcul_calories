// script.js
// Logique du calculateur (Mifflin-St Jeor + activité + déficit/surplus)
// Sauvegarde simple dans localStorage

(function(){
  const form = document.getElementById('calorie-form');
  const calculateBtn = document.getElementById('calculateBtn');
  const resetBtn = document.getElementById('resetBtn');
  const saveBtn = document.getElementById('saveBtn');

  const resultsSection = document.getElementById('results');
  const bmrText = document.getElementById('bmrText');
  const maintenanceText = document.getElementById('maintenanceText');
  const targetText = document.getElementById('targetText');
  const breakdown = {
    protein: document.getElementById('cal-protein'),
    fat: document.getElementById('cal-fat'),
    carb: document.getElementById('cal-carb')
  };

  const savedSection = document.getElementById('saved');
  const savedDataPre = document.getElementById('savedData');

  function showElement(el, show=true){
    if(show) el.hidden = false;
    else el.hidden = true;
  }

  function validateInputs(values){
    // Basic validation (already enforced by input attributes but double-check)
    if(!values.sex) return "Veuillez choisir le sexe.";
    if(!(values.age >= 10 && values.age <= 120)) return "Âge invalide.";
    if(!(values.weight >= 20 && values.weight <= 500)) return "Poids invalide.";
    if(!(values.height >= 80 && values.height <= 250)) return "Taille invalide.";
    if(!values.activity) return "Veuillez choisir le niveau d'activité.";
    if(!values.goal) return "Veuillez choisir un objectif.";
    if(values.goal !== 'maintain' && !(values.rate > 0 && values.rate <= 2)) return "Taux invalide (0.1 - 2 kg/semaine).";
    return null;
  }

  function calculateBMR({sex, weight, height, age}){
    // Mifflin-St Jeor
    // Homme: 10*poids + 6.25*taille - 5*age + 5
    // Femme: 10*poids + 6.25*taille - 5*age -161
    // Ensure numeric arithmetic computed step-by-step
    const t1 = 10 * weight;
    const t2 = 6.25 * height;
    const t3 = 5 * age;
    let bmr = t1 + t2 - t3 + (sex === 'male' ? 5 : -161);
    return Math.round(bmr);
  }

  function maintenanceCalories(bmr, activityFactor){
    return Math.round(bmr * activityFactor);
  }

  function targetCalories(maintenance, goal, rateKgPerWeek){
    // Approximation: 1 kg de poids corporel ≈ 7700 kcal
    // Si l'utilisateur veut perdre x kg/semaine -> déficit hebdomadaire = x * 7700
    // Donc déficit quotidien = (x * 7700) / 7
    const kcalPerKg = 7700;
    if(goal === 'maintain') return {target: maintenance, note: 'Maintien du poids'};

    const dailyDelta = (rateKgPerWeek * kcalPerKg) / 7;
    if(goal === 'lose'){
      const target = Math.round(maintenance - dailyDelta);
      return {target, note: `Déficit d'environ ${Math.round(dailyDelta)} kcal/jour pour ~${rateKgPerWeek} kg/semaine`};
    } else {
      const target = Math.round(maintenance + dailyDelta);
      return {target, note: `Surplus d'environ ${Math.round(dailyDelta)} kcal/jour pour ~${rateKgPerWeek} kg/semaine`};
    }
  }

  function macroBreakdown(totalCalories, weightKg){
    // Simple estimation:
    // Protein: 1.6 g/kg de poids (modéré) -> calories = g * 4
    // Fat: 25% des calories (g -> calories 9)
    // Carbs: reste des calories -> calories 4
    const proteinGPerKg = 1.6;
    const proteinG = Math.round(proteinGPerKg * weightKg);
    const proteinCals = proteinG * 4;

    const fatCals = Math.round(totalCalories * 0.25);
    const fatG = Math.round(fatCals / 9);

    const carbCals = totalCalories - (proteinCals + fatCals);
    const carbG = Math.round(carbCals / 4);

    return {
      protein: {g: proteinG, cals: proteinCals},
      fat: {g: fatG, cals: fatCals},
      carbs: {g: carbG, cals: Math.max(0, carbCals)}
    };
  }

  function displayResults(data){
    showElement(resultsSection, true);
    bmrText.textContent = `BMR estimé : ${data.bmr} kcal/jour (formule Mifflin-St Jeor).`;
    maintenanceText.textContent = `Calories de maintien (facteur d'activité ${data.activityFactor}): ${data.maintenance} kcal/jour.`;
    targetText.textContent = `Objectif calorique : ${data.target} kcal/jour — ${data.note}`;

    const macros = macroBreakdown(data.target, data.weight);
    breakdown.protein.textContent = `Protéines : ${macros.protein.g} g (${macros.protein.cals} kcal)`;
    breakdown.fat.textContent = `Lipides : ${macros.fat.g} g (${macros.fat.cals} kcal)`;
    breakdown.carb.textContent = `Glucides : ${macros.carbs.g} g (${macros.carbs.cals} kcal)`;
  }

  function readForm(){
    return {
      sex: document.getElementById('sex').value,
      age: Number(document.getElementById('age').value),
      weight: Number(document.getElementById('weight').value),
      height: Number(document.getElementById('height').value),
      activityFactor: Number(document.getElementById('activity').value),
      activity: document.getElementById('activity').value,
      goal: document.getElementById('goal').value,
      rate: Number(document.getElementById('rate').value)
    };
  }

  function onCalculate(){
    const vals = readForm();
    const err = validateInputs(vals);
    if(err){
      alert(err);
      return;
    }

    const bmr = calculateBMR({sex: vals.sex, weight: vals.weight, height: vals.height, age: vals.age});
    const maintenance = maintenanceCalories(bmr, vals.activityFactor);
    const t = targetCalories(maintenance, vals.goal, vals.rate);

    const result = {
      timestamp: new Date().toISOString(),
      sex: vals.sex,
      age: vals.age,
      weight: vals.weight,
      height: vals.height,
      activityFactor: vals.activityFactor,
      goal: vals.goal,
      rate: vals.rate,
      bmr: bmr,
      maintenance: maintenance,
      target: t.target,
      note: t.note
    };

    displayResults({
      ...result,
      activityFactor: vals.activityFactor
    });
  }

  function onReset(){
    form.reset();
    showElement(resultsSection, false);
    showElement(savedSection, false);
  }

  function onSave(){
    // Save last result shown (if any)
    if(resultsSection.hidden){
      alert("Calculez d'abord avant de sauvegarder.");
      return;
    }
    // Gather displayed data
    const saved = {
      savedAt: new Date().toISOString(),
      bmr: bmrText.textContent,
      maintenance: maintenanceText.textContent,
      target: targetText.textContent,
      form: {
        sex: document.getElementById('sex').value,
        age: document.getElementById('age').value,
        weight: document.getElementById('weight').value,
        height: document.getElementById('height').value,
        activity: document.getElementById('activity').value,
        goal: document.getElementById('goal').value,
        rate: document.getElementById('rate').value
      }
    };
    localStorage.setItem('calcuCalLast', JSON.stringify(saved));
    showSaved();
    alert("Sauvegarde locale enregistrée.");
  }

  function showSaved(){
    const raw = localStorage.getItem('calcuCalLast');
    if(!raw){
      showElement(savedSection, false);
      return;
    }
    const parsed = JSON.parse(raw);
    savedDataPre.textContent = JSON.stringify(parsed, null, 2);
    showElement(savedSection, true);
  }

  // Attach events
  calculateBtn.addEventListener('click', onCalculate);
  resetBtn.addEventListener('click', onReset);
  saveBtn.addEventListener('click', onSave);

  // Show saved if exists on load
  document.addEventListener('DOMContentLoaded', showSaved);
})();