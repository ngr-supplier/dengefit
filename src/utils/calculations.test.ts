import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBMR,
  calculateTDEE,
  calculateRecommendedGoals,
  macrosFromPercentages,
  caloriesAndPercentagesFromMacros,
  calculateEntryNutrition,
  calculateDailySummary,
  exportFoodLogsToCSV,
  parseBackupJSON,
  shiftDateKey,
  getFrequentAndRecentFoodIds,
  getSmartDefaultMealId,
  normalizeCustomFoodNutrients,
  normalizeTimeHHMM,
  getProteinPer100Kcal,
  sortFoodsByProteinDensity,
  buildMealTemplateFromEntries,
  calculateWeeklyCalorieBalance,
} from './calculations';
import type { ExerciseLogEntry, FoodItem, FoodLogEntry, MealCategory, UserProfile } from '../types/nutrition';

const sampleMaleProfile: UserProfile = {
  name: 'Emre',
  gender: 'male',
  age: 30,
  heightCm: 178,
  weightKg: 80,
  targetWeightKg: 75,
  activityLevel: 'moderate',
  goalType: 'lose',
  addExerciseCaloriesToGoal: true,
};

test('Mifflin-St Jeor BMR and TDEE calculations', () => {
  // 10*80 + 6.25*178 - 5*30 + 5 = 800 + 1112.5 - 150 + 5 = 1767.5 -> 1768
  const bmrMale = calculateBMR(sampleMaleProfile);
  assert.equal(bmrMale, 1768);
  assert.equal(calculateTDEE(bmrMale, 'moderate'), Math.round(1768 * 1.55));

  const bmrFemale = calculateBMR({ gender: 'female', age: 28, heightCm: 165, weightKg: 60 });
  // 600 + 1031.25 - 140 - 161 = 1330.25 -> 1330
  assert.equal(bmrFemale, 1330);
});

test('Recommended goals adjust calories by goal type and keep safe floors', () => {
  const loseGoals = calculateRecommendedGoals(sampleMaleProfile);
  const tdee = calculateTDEE(calculateBMR(sampleMaleProfile), 'moderate');
  assert.equal(loseGoals.dailyCalories, tdee - 500);
  assert.equal(
    loseGoals.macroPercentages.proteinPct +
      loseGoals.macroPercentages.carbsPct +
      loseGoals.macroPercentages.fatPct,
    100
  );

  const gainGoals = calculateRecommendedGoals({ ...sampleMaleProfile, goalType: 'gain' });
  assert.equal(gainGoals.dailyCalories, tdee + 300);
});

test('Macro percentage and gram conversions stay consistent', () => {
  const macros = macrosFromPercentages(2000, { proteinPct: 30, carbsPct: 40, fatPct: 30 });
  assert.equal(macros.proteinG, 150);
  assert.equal(macros.carbsG, 200);
  assert.equal(macros.fatG, 67);

  const converted = caloriesAndPercentagesFromMacros({ proteinG: 150, carbsG: 200, fatG: 67 });
  assert.equal(converted.calories, 150 * 4 + 200 * 4 + 67 * 9);
  assert.equal(
    converted.percentages.proteinPct +
      converted.percentages.carbsPct +
      converted.percentages.fatPct,
    100
  );
});

test('Entry nutrition scales accurately across serving units', () => {
  const egg = {
    per100g: {
      calories: 143,
      protein: 12.6,
      carbs: 0.7,
      fat: 9.5,
      fiber: 0,
      sugar: 0.4,
      saturatedFat: 3.1,
      sodium: 142,
    },
  };
  const { gramsTotal, nutrients } = calculateEntryNutrition(egg, 2, {
    id: 'adet',
    label: 'Adet',
    gramsEquivalent: 60,
  });

  assert.equal(gramsTotal, 120);
  assert.equal(nutrients.calories, Math.round(143 * 1.2));
  assert.equal(nutrients.protein, 15.1);
  assert.equal(nutrients.sodium, Math.round(142 * 1.2));
});

test('Daily summary aggregates meals, remaining calories, and exercise setting', () => {
  const meals: MealCategory[] = [
    { id: 'breakfast', name: 'Kahvaltı', isDefault: true, defaultTime: '08:30', order: 0 },
    { id: 'lunch', name: 'Öğle', isDefault: true, defaultTime: '13:00', order: 1 },
  ];

  const entries: FoodLogEntry[] = [
    {
      id: '1',
      date: '2026-11-30',
      mealId: 'breakfast',
      foodId: 'egg',
      foodName: 'Yumurta',
      amount: 2,
      unitId: 'adet',
      unitLabel: 'Adet',
      gramsTotal: 120,
      time: '08:45',
      nutrients: { calories: 172, protein: 15.1, carbs: 0.8, fat: 11.4, fiber: 0, sugar: 0.5, saturatedFat: 3.7, sodium: 170 },
      createdAt: '2026-11-30T08:45:00Z',
    },
    {
      id: '2',
      date: '2026-11-30',
      mealId: 'lunch',
      foodId: 'chicken',
      foodName: 'Tavuk Göğsü',
      amount: 200,
      unitId: 'g',
      unitLabel: 'Gram',
      gramsTotal: 200,
      time: '13:10',
      nutrients: { calories: 330, protein: 62, carbs: 0, fat: 7.2, fiber: 0, sugar: 0, saturatedFat: 2.0, sodium: 148 },
      createdAt: '2026-11-30T13:10:00Z',
    },
  ];

  const summary = calculateDailySummary(entries, meals, 2000, 300, true);
  assert.equal(summary.totals.calories, 502);
  assert.equal(summary.effectiveGoalCalories, 2300);
  assert.equal(summary.remainingCalories, 1798);
  assert.equal(summary.byMeal.breakfast.totals.calories, 172);
  assert.equal(summary.byMeal.lunch.totals.protein, 62);

  const summaryNoExercise = calculateDailySummary(entries, meals, 2000, 300, false);
  assert.equal(summaryNoExercise.effectiveGoalCalories, 2000);
  assert.equal(summaryNoExercise.remainingCalories, 1498);
});

test('CSV export, date shift, frequency sorting, and JSON backup validation', () => {
  assert.equal(shiftDateKey('2026-11-30', 1), '2026-12-01');
  assert.equal(shiftDateKey('2026-11-30', -1), '2026-11-29');

  const meals: MealCategory[] = [
    { id: 'breakfast', name: 'Kahvaltı', isDefault: true, defaultTime: '08:30', order: 0 },
  ];
  const logs: FoodLogEntry[] = [
    {
      id: '1',
      date: '2026-11-30',
      mealId: 'breakfast',
      foodId: 'oats',
      foodName: 'Yulaf Ezmesi, İnce',
      amount: 50,
      unitId: 'g',
      unitLabel: 'Gram',
      gramsTotal: 50,
      time: '08:15',
      nutrients: { calories: 190, protein: 6.5, carbs: 33, fat: 3.5, fiber: 5, sugar: 0.5, saturatedFat: 0.6, sodium: 2 },
      createdAt: '2026-11-30T08:15:00Z',
    },
    {
      id: '2',
      date: '2026-11-29',
      mealId: 'breakfast',
      foodId: 'oats',
      foodName: 'Yulaf Ezmesi, İnce',
      amount: 50,
      unitId: 'g',
      unitLabel: 'Gram',
      gramsTotal: 50,
      time: '08:10',
      nutrients: { calories: 190, protein: 6.5, carbs: 33, fat: 3.5, fiber: 5, sugar: 0.5, saturatedFat: 0.6, sodium: 2 },
      createdAt: '2026-11-29T08:10:00Z',
    },
  ];

  const csv = exportFoodLogsToCSV(logs, meals);
  assert.ok(csv.includes('"Yulaf Ezmesi, İnce"'));
  assert.ok(csv.includes('Kahvaltı'));

  const { frequentIds, recentIds } = getFrequentAndRecentFoodIds(logs);
  assert.equal(frequentIds[0], 'oats');
  assert.equal(recentIds[0], 'oats');

  const badBackup = parseBackupJSON('{"foo": "bar"}');
  assert.equal(badBackup.ok, false);
});

test('getSmartDefaultMealId selects meal by hour and falls back cleanly', () => {
  const meals: MealCategory[] = [
    { id: 'breakfast', name: 'Kahvaltı', isDefault: true, defaultTime: '08:30', order: 0 },
    { id: 'lunch', name: 'Öğle Yemeği', isDefault: true, defaultTime: '13:00', order: 1 },
    { id: 'dinner', name: 'Akşam Yemeği', isDefault: true, defaultTime: '19:30', order: 2 },
    { id: 'snack', name: 'Ara Öğün', isDefault: true, defaultTime: '16:00', order: 3 },
  ];

  assert.equal(getSmartDefaultMealId(meals, 5), 'breakfast');
  assert.equal(getSmartDefaultMealId(meals, 10), 'breakfast');
  assert.equal(getSmartDefaultMealId(meals, 11), 'lunch');
  assert.equal(getSmartDefaultMealId(meals, 15), 'lunch');
  assert.equal(getSmartDefaultMealId(meals, 16), 'dinner');
  assert.equal(getSmartDefaultMealId(meals, 21), 'dinner');
  assert.equal(getSmartDefaultMealId(meals, 22), 'snack');
  assert.equal(getSmartDefaultMealId(meals, 2), 'snack');

  // Fallback to first available meal when preferred meal ID is not present
  const customOnly: MealCategory[] = [
    { id: 'custom-1', name: 'Özel Öğün', isDefault: false, defaultTime: '12:00', order: 0 },
  ];
  assert.equal(getSmartDefaultMealId(customOnly, 13), 'custom-1');
  assert.equal(getSmartDefaultMealId([], 13), 'breakfast');
});

test('normalizeCustomFoodNutrients converts per-serving values accurately to per100g', () => {
  const perServing = {
    calories: 120,
    protein: 6,
    carbs: 15,
    fat: 4,
    fiber: 2.5,
    sugar: 3,
    saturatedFat: 1,
    sodium: 90,
  };

  // 1 serving = 50g -> per100g should double everything cleanly
  const scaled = normalizeCustomFoodNutrients(perServing, 'perServing', 50);
  assert.equal(scaled.calories, 240);
  assert.equal(scaled.protein, 12);
  assert.equal(scaled.carbs, 30);
  assert.equal(scaled.fat, 8);
  assert.equal(scaled.fiber, 5);
  assert.equal(scaled.sodium, 180);

  // per100g mode keeps values unscaled
  const unscaled = normalizeCustomFoodNutrients(perServing, 'per100g', 50);
  assert.equal(unscaled.calories, 120);
  assert.equal(unscaled.protein, 6);
});

test('normalizeTimeHHMM enforces 24-hour HH:mm format cleanly', () => {
  assert.equal(normalizeTimeHHMM('14:30'), '14:30');
  assert.equal(normalizeTimeHHMM('9:5'), '09:05');
  assert.equal(normalizeTimeHHMM('1635'), '16:35');
  assert.equal(normalizeTimeHHMM('25:75'), '23:59');
  assert.equal(normalizeTimeHHMM('', '08:30'), '08:30');
});

test('sortFoodsByProteinDensity ranks foods by protein per 100 kcal descending', () => {
  const mkFood = (id: string, calories: number, protein: number): FoodItem => ({
    id,
    name: id,
    category: 'Test',
    source: 'local',
    per100g: { calories, protein, carbs: 0, fat: 0, fiber: 0, sugar: 0, saturatedFat: 0, sodium: 0 },
    units: [{ id: 'g', label: 'Gram', gramsEquivalent: 1 }],
    defaultUnitId: 'g',
    defaultAmount: 100,
  });

  const oil = mkFood('oil', 884, 0);
  const oats = mkFood('oats', 380, 13); // 3.4g / 100 kcal
  const chicken = mkFood('chicken', 165, 31); // 18.8g / 100 kcal
  const tuna = mkFood('tuna', 116, 25.5); // 22.0g / 100 kcal

  assert.equal(getProteinPer100Kcal(tuna), 22);
  const sorted = sortFoodsByProteinDensity([oil, oats, chicken, tuna]);
  assert.deepEqual(
    sorted.map((f) => f.id),
    ['tuna', 'chicken', 'oats', 'oil']
  );
});

test('buildMealTemplateFromEntries and calculateWeeklyCalorieBalance aggregate accurately', () => {
  const logs: FoodLogEntry[] = [
    {
      id: 'l1',
      date: '2026-12-01',
      mealId: 'breakfast',
      foodId: 'egg',
      foodName: 'Yumurta',
      amount: 2,
      unitId: 'adet',
      unitLabel: 'Adet',
      gramsTotal: 120,
      time: '08:30',
      nutrients: { calories: 180, protein: 15, carbs: 1, fat: 12, fiber: 0, sugar: 0, saturatedFat: 3, sodium: 150 },
      createdAt: '2026-12-01T08:30:00Z',
    },
    {
      id: 'l2',
      date: '2026-12-01',
      mealId: 'breakfast',
      foodId: 'bread',
      foodName: 'Ekmek',
      amount: 2,
      unitId: 'dilim',
      unitLabel: 'Dilim',
      gramsTotal: 60,
      time: '08:30',
      nutrients: { calories: 150, protein: 6, carbs: 26, fat: 2, fiber: 3, sugar: 1, saturatedFat: 0.3, sodium: 200 },
      createdAt: '2026-12-01T08:30:00Z',
    },
    {
      id: 'l3',
      date: '2026-11-30',
      mealId: 'lunch',
      foodId: 'chicken',
      foodName: 'Tavuk',
      amount: 200,
      unitId: 'g',
      unitLabel: 'Gram',
      gramsTotal: 200,
      time: '13:00',
      nutrients: { calories: 2100, protein: 120, carbs: 150, fat: 60, fiber: 10, sugar: 5, saturatedFat: 10, sodium: 900 },
      createdAt: '2026-11-30T13:00:00Z',
    },
    // Outside 7-day window ending 2026-12-01 -> must be ignored
    {
      id: 'l-old',
      date: '2026-11-20',
      mealId: 'lunch',
      foodId: 'old',
      foodName: 'Eski',
      amount: 1,
      unitId: 'g',
      unitLabel: 'Gram',
      gramsTotal: 100,
      time: '13:00',
      nutrients: { calories: 5000, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, saturatedFat: 0, sodium: 0 },
      createdAt: '2026-11-20T13:00:00Z',
    },
  ];

  const tpl = buildMealTemplateFromEntries('Standart Kahvaltım', logs.slice(0, 2), 'tpl-1');
  assert.equal(tpl.name, 'Standart Kahvaltım');
  assert.equal(tpl.items.length, 2);
  assert.equal(tpl.totalCalories, 330);
  assert.equal(tpl.totalProtein, 21);

  const exLogs: ExerciseLogEntry[] = [
    { id: 'ex1', date: '2026-12-01', name: 'Yürüyüş', durationMin: 30, caloriesBurned: 200, time: '09:00' },
  ];

  // Window has 2 logged days: 2026-12-01 (330 kcal, target 2200) and 2026-11-30 (2100 kcal, target 2000)
  // totalConsumed = 2430, avg = 1215, totalTarget = 4200, delta = -1770
  const balance = calculateWeeklyCalorieBalance(logs, exLogs, '2026-12-01', 2000, true);
  assert.equal(balance.loggedDaysCount, 2);
  assert.equal(balance.averageCalories, 1215);
  assert.equal(balance.totalBalanceDelta, -1770);
});



