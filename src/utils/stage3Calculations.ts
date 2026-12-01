import type {
  FoodItem,
  FoodLogEntry,
  MealPlanItem,
  NutrientValues,
  Recipe,
  RecipeIngredient,
} from '../types/nutrition';
import {
  emptyNutrients,
  formatDateKey,
  round0,
  round1,
  shiftDateKey,
  sumNutrients,
} from './calculations';

export interface RecipeCalculationResult {
  totalGrams: number;
  totalNutrients: NutrientValues;
  perServingGrams: number;
  perServing: NutrientValues;
  per100g: NutrientValues;
}

export function calculateRecipeNutrition(
  ingredients: RecipeIngredient[],
  servings: number
): RecipeCalculationResult {
  const safeServings = Math.max(1, servings);
  const totalGrams = round1(
    ingredients.reduce((sum, ing) => sum + Math.max(0, ing.grams), 0)
  );
  const totalNutrients = sumNutrients(ingredients.map((i) => i.nutrients));

  const divideNutrients = (n: NutrientValues, divisor: number): NutrientValues => {
    if (divisor <= 0) return emptyNutrients();
    return {
      calories: round0(n.calories / divisor),
      protein: round1(n.protein / divisor),
      carbs: round1(n.carbs / divisor),
      fat: round1(n.fat / divisor),
      fiber: round1(n.fiber / divisor),
      sugar: round1(n.sugar / divisor),
      saturatedFat: round1(n.saturatedFat / divisor),
      sodium: round0(n.sodium / divisor),
    };
  };

  const perServingGrams = totalGrams > 0 ? round1(totalGrams / safeServings) : 0;
  const perServing = divideNutrients(totalNutrients, safeServings);
  const per100g =
    totalGrams > 0 ? divideNutrients(totalNutrients, totalGrams / 100) : emptyNutrients();

  return {
    totalGrams,
    totalNutrients,
    perServingGrams,
    perServing,
    per100g,
  };
}

/**
 * Convert a user-created Recipe into a FoodItem so it can be searched,
 * logged in daily meals, and added to weekly meal plans seamlessly.
 */
export function recipeToFoodItem(recipe: Recipe): FoodItem {
  const calc = calculateRecipeNutrition(recipe.ingredients, recipe.servings);
  const servingGrams = Math.max(1, round0(calc.perServingGrams || 100));

  return {
    id: recipe.id,
    name: recipe.name,
    brand: `${recipe.servings} porsiyonluk tarif`,
    category: 'Tariflerim',
    source: 'recipe',
    per100g: calc.per100g,
    units: [
      { id: 'porsiyon', label: 'Porsiyon', gramsEquivalent: servingGrams },
      { id: 'g', label: 'Gram', gramsEquivalent: 1 },
    ],
    defaultUnitId: 'porsiyon',
    defaultAmount: 1,
    createdAt: recipe.createdAt,
  };
}

/**
 * Return Monday..Sunday YYYY-MM-DD keys for the week containing anchorDateKey
 */
export function getWeekDates(anchorDateKey: string): string[] {
  const [y, m, d] = anchorDateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  // JS getDay(): 0 = Sun, 1 = Mon ... 6 = Sat -> convert to Mon=0..Sun=6
  const mondayOffset = (dt.getDay() + 6) % 7;
  const mondayKey = shiftDateKey(anchorDateKey, -mondayOffset);
  return [0, 1, 2, 3, 4, 5, 6].map((offset) => shiftDateKey(mondayKey, offset));
}

export function calculateMealPlanDayTotals(items: MealPlanItem[]): {
  totals: NutrientValues;
  byMeal: Record<string, { items: MealPlanItem[]; totals: NutrientValues }>;
} {
  const byMeal: Record<string, { items: MealPlanItem[]; totals: NutrientValues }> = {};
  for (const item of items) {
    if (!byMeal[item.mealId]) {
      byMeal[item.mealId] = { items: [], totals: emptyNutrients() };
    }
    byMeal[item.mealId].items.push(item);
  }
  for (const mealId of Object.keys(byMeal)) {
    byMeal[mealId].totals = sumNutrients(byMeal[mealId].items.map((i) => i.nutrients));
  }
  return {
    totals: sumNutrients(items.map((i) => i.nutrients)),
    byMeal,
  };
}

/**
 * Clone full day or a single meal's planned items with fresh unique IDs
 */
export function cloneMealPlanItems(
  sourceItems: MealPlanItem[],
  options?: { mealId?: string; targetMealId?: string; idPrefix?: string }
): MealPlanItem[] {
  const filtered = options?.mealId
    ? sourceItems.filter((i) => i.mealId === options.mealId)
    : sourceItems;
  const prefix = options?.idPrefix ?? `plan-${Date.now()}`;

  return filtered.map((item, idx) => ({
    ...item,
    id: `${prefix}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    mealId: options?.targetMealId ?? item.mealId,
    nutrients: { ...item.nutrients },
  }));
}

/**
 * Clone food log entries from sourceDate (full day or single meal) onto targetDate
 */
export function cloneFoodLogEntries(
  logs: FoodLogEntry[],
  fromDate: string,
  toDate: string,
  options?: { mealId?: string; targetMealId?: string }
): FoodLogEntry[] {
  const source = logs.filter(
    (entry) =>
      entry.date === fromDate && (!options?.mealId || entry.mealId === options.mealId)
  );
  const stamp = Date.now();

  return source.map((entry, idx) => ({
    ...entry,
    id: `log-copy-${stamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    date: toDate,
    mealId: options?.targetMealId ?? entry.mealId,
    nutrients: { ...entry.nutrients },
    createdAt: new Date().toISOString(),
  }));
}

export function getTomorrowDateKey(todayKey: string = formatDateKey(new Date())): string {
  return shiftDateKey(todayKey, 1);
}
