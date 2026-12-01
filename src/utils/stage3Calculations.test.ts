import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMealPlanDayTotals,
  calculateRecipeNutrition,
  cloneFoodLogEntries,
  cloneMealPlanItems,
  getWeekDates,
  recipeToFoodItem,
} from './stage3Calculations';
import type { FoodLogEntry, MealPlanItem, Recipe, RecipeIngredient } from '../types/nutrition';

const sampleIngredients: RecipeIngredient[] = [
  {
    foodId: 'tr-tavuk-gogsu',
    foodName: 'Izgara Tavuk Göğsü',
    grams: 300,
    nutrients: {
      calories: 495,
      protein: 93,
      carbs: 0,
      fat: 10.8,
      fiber: 0,
      sugar: 0,
      saturatedFat: 3.0,
      sodium: 222,
    },
  },
  {
    foodId: 'tr-bulgur-pilavi',
    foodName: 'Bulgur Pilavı',
    grams: 200,
    nutrients: {
      calories: 264,
      protein: 6.8,
      carbs: 48.4,
      fat: 5.2,
      fiber: 9.0,
      sugar: 0.8,
      saturatedFat: 1.0,
      sodium: 440,
    },
  },
];

test('Recipe nutrition accurately sums ingredients and divides per serving and per 100g', () => {
  const calc = calculateRecipeNutrition(sampleIngredients, 2);
  assert.equal(calc.totalGrams, 500);
  assert.equal(calc.totalNutrients.calories, 759);
  assert.equal(calc.perServingGrams, 250);
  assert.equal(calc.perServing.calories, 380); // 759 / 2 rounded
  assert.equal(calc.perServing.protein, 49.9);
  assert.equal(calc.per100g.calories, 152); // 759 / 5 rounded
  assert.equal(calc.per100g.fiber, 1.8);
});

test('recipeToFoodItem exposes both porsiyon and gram units with source recipe', () => {
  const calc = calculateRecipeNutrition(sampleIngredients, 2);
  const recipe: Recipe = {
    id: 'rec-1',
    name: 'Tavuklu Bulgur Kasesi',
    servings: 2,
    ingredients: sampleIngredients,
    totalGrams: calc.totalGrams,
    perServing: calc.perServing,
    createdAt: '2026-12-01T10:00:00Z',
  };

  const foodItem = recipeToFoodItem(recipe);
  assert.equal(foodItem.source, 'recipe');
  assert.equal(foodItem.defaultUnitId, 'porsiyon');
  assert.equal(foodItem.units[0].gramsEquivalent, 250);
  assert.equal(foodItem.units[1].id, 'g');
});

test('getWeekDates returns 7 consecutive days starting on Monday', () => {
  // 2026-12-01 is Tuesday -> Monday is 2026-11-30, Sunday is 2026-12-06
  const week = getWeekDates('2026-12-01');
  assert.equal(week.length, 7);
  assert.equal(week[0], '2026-11-30');
  assert.equal(week[1], '2026-12-01');
  assert.equal(week[6], '2026-12-06');
});

test('cloneMealPlanItems and calculateMealPlanDayTotals copy full day or single meal cleanly', () => {
  const items: MealPlanItem[] = [
    {
      id: 'p1',
      mealId: 'breakfast',
      foodId: 'tr-yulaf',
      foodName: 'Yulaf',
      amount: 50,
      unitId: 'g',
      unitLabel: 'Gram',
      gramsTotal: 50,
      nutrients: { calories: 190, protein: 6.6, carbs: 33.9, fat: 3.3, fiber: 5.1, sugar: 0.5, saturatedFat: 0.6, sodium: 3 },
    },
    {
      id: 'p2',
      mealId: 'lunch',
      foodId: 'tr-tavuk-gogsu',
      foodName: 'Tavuk',
      amount: 150,
      unitId: 'g',
      unitLabel: 'Gram',
      gramsTotal: 150,
      nutrients: { calories: 248, protein: 46.5, carbs: 0, fat: 5.4, fiber: 0, sugar: 0, saturatedFat: 1.5, sodium: 111 },
    },
  ];

  const dayTotals = calculateMealPlanDayTotals(items);
  assert.equal(dayTotals.totals.calories, 438);
  assert.equal(dayTotals.byMeal.breakfast.totals.calories, 190);

  const singleMealCopy = cloneMealPlanItems(items, { mealId: 'lunch', targetMealId: 'dinner' });
  assert.equal(singleMealCopy.length, 1);
  assert.equal(singleMealCopy[0].mealId, 'dinner');
  assert.notEqual(singleMealCopy[0].id, 'p2');
});

test('cloneFoodLogEntries duplicates full day or filtered meal to target date', () => {
  const logs: FoodLogEntry[] = [
    {
      id: 'l1',
      date: '2026-12-01',
      mealId: 'breakfast',
      foodId: 'tr-yumurta',
      foodName: 'Yumurta',
      amount: 2,
      unitId: 'adet',
      unitLabel: 'Adet',
      gramsTotal: 120,
      time: '08:30',
      nutrients: { calories: 186, protein: 15.1, carbs: 1.3, fat: 12.7, fiber: 0, sugar: 1.3, saturatedFat: 4, sodium: 149 },
      createdAt: '2026-12-01T08:30:00Z',
    },
    {
      id: 'l2',
      date: '2026-12-01',
      mealId: 'lunch',
      foodId: 'tr-tavuk-gogsu',
      foodName: 'Tavuk',
      amount: 150,
      unitId: 'g',
      unitLabel: 'Gram',
      gramsTotal: 150,
      time: '13:00',
      nutrients: { calories: 248, protein: 46.5, carbs: 0, fat: 5.4, fiber: 0, sugar: 0, saturatedFat: 1.5, sodium: 111 },
      createdAt: '2026-12-01T13:00:00Z',
    },
  ];

  const copiedAll = cloneFoodLogEntries(logs, '2026-12-01', '2026-12-02');
  assert.equal(copiedAll.length, 2);
  assert.equal(copiedAll[0].date, '2026-12-02');
  assert.notEqual(copiedAll[0].id, 'l1');

  const copiedBreakfast = cloneFoodLogEntries(logs, '2026-12-01', '2026-12-03', { mealId: 'breakfast' });
  assert.equal(copiedBreakfast.length, 1);
  assert.equal(copiedBreakfast[0].mealId, 'breakfast');
});
