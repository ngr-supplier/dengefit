import type {
  ActivityLevel,
  AppDataState,
  ExerciseLogEntry,
  FoodItem,
  FoodLogEntry,
  GoalType,
  MacroPercentages,
  MacroTargets,
  MealCategory,
  MealTemplate,
  NutrientValues,
  NutritionGoals,
  ServingUnit,
  UserProfile,
} from '../types/nutrition';

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, { label: string; desc: string }> = {
  sedentary: { label: 'Hareketsiz', desc: 'Masa başı çalışma, minimum egzersiz' },
  light: { label: 'Hafif Aktif', desc: 'Haftada 1–3 gün hafif egzersiz' },
  moderate: { label: 'Orta Aktif', desc: 'Haftada 3–5 gün orta tempolu egzersiz' },
  active: { label: 'Çok Aktif', desc: 'Haftada 6–7 gün yoğun antrenman' },
  very_active: { label: 'Ekstra Aktif', desc: 'Fiziksel iş veya günde çift antrenman' },
};

export const GOAL_LABELS: Record<GoalType, { label: string; delta: number; desc: string }> = {
  lose: { label: 'Kilo Verme', delta: -500, desc: 'Günlük 500 kcal açık (≈0.5 kg/hafta)' },
  maintain: { label: 'Kilo Koruma', delta: 0, desc: 'Mevcut kiloyu dengede tutma' },
  gain: { label: 'Kas Kazanımı', delta: 300, desc: 'Günlük 300 kcal kontrollü fazlalık' },
};

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function round0(n: number): number {
  return Math.round(n);
}

/**
 * Mifflin-St Jeor Equation for Basal Metabolic Rate (BMR)
 */
export function calculateBMR(profile: Pick<UserProfile, 'gender' | 'weightKg' | 'heightCm' | 'age'>): number {
  const base = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * profile.age;
  const bmr = profile.gender === 'male' ? base + 5 : base - 161;
  return Math.max(800, Math.round(bmr));
}

/**
 * Total Daily Energy Expenditure (TDEE)
 */
export function calculateTDEE(bmr: number, activityLevel: ActivityLevel): number {
  return Math.round(bmr * ACTIVITY_MULTIPLIERS[activityLevel]);
}

/**
 * Convert daily calories + macro percentages to grams
 * Protein = 4 kcal/g, Carbs = 4 kcal/g, Fat = 9 kcal/g
 */
export function macrosFromPercentages(
  dailyCalories: number,
  percentages: MacroPercentages
): MacroTargets {
  const safeCal = Math.max(0, dailyCalories);
  return {
    proteinG: Math.round((safeCal * (percentages.proteinPct / 100)) / 4),
    carbsG: Math.round((safeCal * (percentages.carbsPct / 100)) / 4),
    fatG: Math.round((safeCal * (percentages.fatPct / 100)) / 9),
  };
}

/**
 * Convert macro grams back to total calories and rounded percentages summing to 100
 */
export function caloriesAndPercentagesFromMacros(macros: MacroTargets): {
  calories: number;
  percentages: MacroPercentages;
} {
  const pCal = Math.max(0, macros.proteinG) * 4;
  const cCal = Math.max(0, macros.carbsG) * 4;
  const fCal = Math.max(0, macros.fatG) * 9;
  const total = Math.round(pCal + cCal + fCal);

  if (total <= 0) {
    return {
      calories: 0,
      percentages: { proteinPct: 30, carbsPct: 40, fatPct: 30 },
    };
  }

  const proteinPct = Math.round((pCal / total) * 100);
  const carbsPct = Math.round((cCal / total) * 100);
  const fatPct = Math.max(0, 100 - proteinPct - carbsPct);

  return {
    calories: total,
    percentages: { proteinPct, carbsPct, fatPct },
  };
}

/**
 * Recommended goals based on user profile & goal type
 */
export function calculateRecommendedGoals(profile: UserProfile): NutritionGoals {
  const bmr = calculateBMR(profile);
  const tdee = calculateTDEE(bmr, profile.activityLevel);
  const delta = GOAL_LABELS[profile.goalType].delta;
  const minFloor = profile.gender === 'male' ? 1500 : 1200;
  const dailyCalories = Math.max(minFloor, tdee + delta);

  const macroPercentages: MacroPercentages =
    profile.goalType === 'lose'
      ? { proteinPct: 30, carbsPct: 40, fatPct: 30 }
      : profile.goalType === 'gain'
        ? { proteinPct: 25, carbsPct: 50, fatPct: 25 }
        : { proteinPct: 25, carbsPct: 45, fatPct: 30 };

  const macros = macrosFromPercentages(dailyCalories, macroPercentages);
  const waterTargetMl = Math.round((profile.weightKg * 35) / 100) * 100; // ~35 ml/kg rounded to 100ml

  return {
    mode: 'auto',
    macroInputMode: 'percent',
    dailyCalories,
    macros,
    macroPercentages,
    micros: {
      fiberG: profile.gender === 'male' ? 35 : 28,
      sugarG: Math.round((dailyCalories * 0.1) / 4), // <= 10% energy
      saturatedFatG: Math.round((dailyCalories * 0.1) / 9),
      sodiumMg: 2300,
    },
    waterTargetMl: Math.max(1800, waterTargetMl),
  };
}

/**
 * Scale 100g nutrients to a specific serving amount & unit
 */
export function calculateEntryNutrition(
  food: Pick<FoodItem, 'per100g'>,
  amount: number,
  unit: ServingUnit
): { gramsTotal: number; nutrients: NutrientValues } {
  const safeAmount = Math.max(0, amount);
  const gramsTotal = round1(safeAmount * unit.gramsEquivalent);
  const factor = gramsTotal / 100;

  return {
    gramsTotal,
    nutrients: {
      calories: round0(food.per100g.calories * factor),
      protein: round1(food.per100g.protein * factor),
      carbs: round1(food.per100g.carbs * factor),
      fat: round1(food.per100g.fat * factor),
      fiber: round1(food.per100g.fiber * factor),
      sugar: round1(food.per100g.sugar * factor),
      saturatedFat: round1(food.per100g.saturatedFat * factor),
      sodium: round0(food.per100g.sodium * factor),
    },
  };
}

export function emptyNutrients(): NutrientValues {
  return {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    sugar: 0,
    saturatedFat: 0,
    sodium: 0,
  };
}

export function sumNutrients(items: NutrientValues[]): NutrientValues {
  const raw = items.reduce(
    (acc, n) => ({
      calories: acc.calories + n.calories,
      protein: acc.protein + n.protein,
      carbs: acc.carbs + n.carbs,
      fat: acc.fat + n.fat,
      fiber: acc.fiber + n.fiber,
      sugar: acc.sugar + n.sugar,
      saturatedFat: acc.saturatedFat + n.saturatedFat,
      sodium: acc.sodium + n.sodium,
    }),
    emptyNutrients()
  );

  return {
    calories: round0(raw.calories),
    protein: round1(raw.protein),
    carbs: round1(raw.carbs),
    fat: round1(raw.fat),
    fiber: round1(raw.fiber),
    sugar: round1(raw.sugar),
    saturatedFat: round1(raw.saturatedFat),
    sodium: round0(raw.sodium),
  };
}

export interface DailySummary {
  totals: NutrientValues;
  burnedCalories: number;
  effectiveGoalCalories: number;
  remainingCalories: number;
  calorieProgressPct: number;
  byMeal: Record<string, { entries: FoodLogEntry[]; totals: NutrientValues }>;
}

export function calculateDailySummary(
  entries: FoodLogEntry[],
  meals: MealCategory[],
  dailyGoalCalories: number,
  burnedCalories = 0,
  addExerciseCaloriesToGoal = true
): DailySummary {
  const byMeal: DailySummary['byMeal'] = {};

  for (const meal of meals) {
    byMeal[meal.id] = { entries: [], totals: emptyNutrients() };
  }

  for (const entry of entries) {
    if (!byMeal[entry.mealId]) {
      byMeal[entry.mealId] = { entries: [], totals: emptyNutrients() };
    }
    byMeal[entry.mealId].entries.push(entry);
  }

  for (const mealId of Object.keys(byMeal)) {
    byMeal[mealId].entries.sort((a, b) => a.time.localeCompare(b.time));
    byMeal[mealId].totals = sumNutrients(byMeal[mealId].entries.map((e) => e.nutrients));
  }

  const totals = sumNutrients(entries.map((e) => e.nutrients));
  const effectiveGoalCalories =
    dailyGoalCalories + (addExerciseCaloriesToGoal ? burnedCalories : 0);
  const remainingCalories = effectiveGoalCalories - totals.calories;
  const calorieProgressPct =
    effectiveGoalCalories > 0
      ? Math.min(100, Math.round((totals.calories / effectiveGoalCalories) * 100))
      : 0;

  return {
    totals,
    burnedCalories,
    effectiveGoalCalories,
    remainingCalories,
    calorieProgressPct,
    byMeal,
  };
}

/**
 * Date formatting helpers (local timezone safe YYYY-MM-DD)
 */
export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, daysDelta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + daysDelta);
  return formatDateKey(dt);
}

export function getCurrentTimeHHMM(now: Date = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/**
 * Compute frequent and recent food IDs from log history
 */
export function getFrequentAndRecentFoodIds(
  logs: FoodLogEntry[],
  limit = 10
): { frequentIds: string[]; recentIds: string[] } {
  const counts = new Map<string, number>();
  const latestMap = new Map<string, string>();

  for (const entry of logs) {
    counts.set(entry.foodId, (counts.get(entry.foodId) ?? 0) + 1);
    const stamp = `${entry.date}T${entry.time}`;
    const prev = latestMap.get(entry.foodId);
    if (!prev || stamp > prev) {
      latestMap.set(entry.foodId, stamp);
    }
  }

  const frequentIds = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);

  const recentIds = Array.from(latestMap.entries())
    .sort((a, b) => b[1].localeCompare(a[1]))
    .slice(0, limit)
    .map(([id]) => id);

  return { frequentIds, recentIds };
}

/**
 * CSV export for food log entries (UTF-8 BOM compatible for Turkish Excel)
 */
export function exportFoodLogsToCSV(entries: FoodLogEntry[], meals: MealCategory[]): string {
  const mealMap = new Map(meals.map((m) => [m.id, m.name]));
  const headers = [
    'Tarih',
    'Saat',
    'Öğün',
    'Besin',
    'Marka',
    'Miktar',
    'Birim',
    'Gram (g)',
    'Kalori (kcal)',
    'Protein (g)',
    'Karbonhidrat (g)',
    'Yağ (g)',
    'Lif (g)',
    'Şeker (g)',
    'Doymuş Yağ (g)',
    'Sodyum (mg)',
  ];

  const escapeCell = (val: string | number): string => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = entries
    .slice()
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .map((e) =>
      [
        e.date,
        e.time,
        mealMap.get(e.mealId) ?? e.mealId,
        e.foodName,
        e.foodBrand ?? '',
        e.amount,
        e.unitLabel,
        e.gramsTotal,
        e.nutrients.calories,
        e.nutrients.protein,
        e.nutrients.carbs,
        e.nutrients.fat,
        e.nutrients.fiber,
        e.nutrients.sugar,
        e.nutrients.saturatedFat,
        e.nutrients.sodium,
      ]
        .map(escapeCell)
        .join(',')
    );

  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

/**
 * Validate and parse an imported JSON backup file
 */
export function parseBackupJSON(rawText: string): { ok: true; data: AppDataState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Geçersiz JSON yapısı.' };
    }
    if (!parsed.profile || !parsed.goals || !Array.isArray(parsed.meals) || !Array.isArray(parsed.foodLogs)) {
      return { ok: false, error: 'Yedek dosyası gerekli beslenme verilerini içermiyor.' };
    }
    return {
      ok: true,
      data: {
        schemaVersion: Number(parsed.schemaVersion) || 1,
        theme: 'dark',
        profile: parsed.profile,
        goals: parsed.goals,
        meals: parsed.meals,
        customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
        favoriteFoodIds: Array.isArray(parsed.favoriteFoodIds) ? parsed.favoriteFoodIds : [],
        foodLogs: parsed.foodLogs,
        exerciseLogs: Array.isArray(parsed.exerciseLogs) ? parsed.exerciseLogs : [],
        waterLogs: Array.isArray(parsed.waterLogs) ? parsed.waterLogs : [],
        weightLogs: Array.isArray(parsed.weightLogs) ? parsed.weightLogs : [],
        recipes: Array.isArray(parsed.recipes) ? parsed.recipes : [],
        mealPlans: parsed.mealPlans && typeof parsed.mealPlans === 'object' ? parsed.mealPlans : {},
        mealTemplates: Array.isArray(parsed.mealTemplates) ? parsed.mealTemplates : [],
        strengthSessions: Array.isArray(parsed.strengthSessions) ? parsed.strengthSessions : [],
        workoutTemplates: Array.isArray(parsed.workoutTemplates) ? parsed.workoutTemplates : [],
        dayTypeOverrides:
          parsed.dayTypeOverrides && typeof parsed.dayTypeOverrides === 'object'
            ? parsed.dayTypeOverrides
            : {},
        supplements: Array.isArray(parsed.supplements) ? parsed.supplements : [],
        supplementLogs:
          parsed.supplementLogs && typeof parsed.supplementLogs === 'object'
            ? parsed.supplementLogs
            : {},
        fasting:
          parsed.fasting && typeof parsed.fasting === 'object'
            ? parsed.fasting
            : { enabled: false, protocol: '16:8', targetHours: 16, manualActive: false },
        caffeineLogs: Array.isArray(parsed.caffeineLogs) ? parsed.caffeineLogs : [],
      },
    };
  } catch {
    return { ok: false, error: 'Dosya okunamadı. Lütfen geçerli bir JSON yedek dosyası seçin.' };
  }
}

/**
 * Return the default meal ID based on current hour of the day:
 * 05:00–10:59 -> breakfast
 * 11:00–15:59 -> lunch
 * 16:00–21:59 -> dinner
 * Other hours -> snack
 * Falls back to the first meal in `meals` if the preferred ID is absent.
 */
export function getSmartDefaultMealId(
  meals: MealCategory[],
  hour: number = new Date().getHours()
): string {
  const normalizedHour = ((Math.floor(hour) % 24) + 24) % 24;
  let preferredId: string;

  if (normalizedHour >= 5 && normalizedHour < 11) {
    preferredId = 'breakfast';
  } else if (normalizedHour >= 11 && normalizedHour < 16) {
    preferredId = 'lunch';
  } else if (normalizedHour >= 16 && normalizedHour < 22) {
    preferredId = 'dinner';
  } else {
    preferredId = 'snack';
  }

  if (meals.some((m) => m.id === preferredId)) {
    return preferredId;
  }

  return meals[0]?.id ?? 'breakfast';
}

/**
 * Normalize custom food nutrients into per100g format.
 * When mode === 'perServing', scales entered per-serving values to 100g using servingGrams.
 */
export function normalizeCustomFoodNutrients(
  raw: NutrientValues,
  mode: 'per100g' | 'perServing',
  servingGrams: number
): NutrientValues {
  const safeGrams = servingGrams > 0 ? servingGrams : 100;
  const factor = mode === 'perServing' ? 100 / safeGrams : 1;
  const clamp = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

  return {
    calories: Math.round(clamp(raw.calories) * factor),
    protein: round1(clamp(raw.protein) * factor),
    carbs: round1(clamp(raw.carbs) * factor),
    fat: round1(clamp(raw.fat) * factor),
    fiber: round1(clamp(raw.fiber) * factor),
    sugar: round1(clamp(raw.sugar) * factor),
    saturatedFat: round1(clamp(raw.saturatedFat) * factor),
    sodium: Math.round(clamp(raw.sodium) * factor),
  };
}

/**
 * Normalize user-entered time into strict 24-hour HH:mm format (no AM/PM).
 */
export function normalizeTimeHHMM(raw: string, fallback = '12:00'): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length === 0) return fallback;

  let hh: number;
  let mm: number;

  if (raw.includes(':')) {
    const [hStr = '', mStr = ''] = raw.split(':');
    hh = parseInt(hStr.replace(/[^\d]/g, ''), 10);
    mm = parseInt(mStr.replace(/[^\d]/g, ''), 10);
  } else if (digits.length <= 2) {
    hh = parseInt(digits, 10);
    mm = 0;
  } else if (digits.length === 3) {
    hh = parseInt(digits.slice(0, 1), 10);
    mm = parseInt(digits.slice(1, 3), 10);
  } else {
    hh = parseInt(digits.slice(0, 2), 10);
    mm = parseInt(digits.slice(2, 4), 10);
  }

  if (!Number.isFinite(hh)) return fallback;
  if (!Number.isFinite(mm)) mm = 0;

  const clampedH = Math.max(0, Math.min(23, hh));
  const clampedM = Math.max(0, Math.min(59, mm));
  return `${String(clampedH).padStart(2, '0')}:${String(clampedM).padStart(2, '0')}`;
}

/**
 * Protein grams per 100 kcal for a food item.
 */
export function getProteinPer100Kcal(food: Pick<FoodItem, 'per100g'>): number {
  const cal = food.per100g.calories;
  const pro = food.per100g.protein;
  if (!Number.isFinite(cal) || cal <= 0 || !Number.isFinite(pro) || pro <= 0) return 0;
  return round1((pro / cal) * 100);
}

/**
 * Sort foods descending by protein per 100 kcal (High Protein filter).
 */
export function sortFoodsByProteinDensity(foods: FoodItem[]): FoodItem[] {
  return foods.slice().sort((a, b) => {
    const densA = a.per100g.calories > 0 ? (a.per100g.protein / a.per100g.calories) * 100 : 0;
    const densB = b.per100g.calories > 0 ? (b.per100g.protein / b.per100g.calories) * 100 : 0;
    if (Math.abs(densB - densA) > 0.0001) return densB - densA;
    return b.per100g.protein - a.per100g.protein;
  });
}

/**
 * Build a reusable MealTemplate snapshot from an existing meal's entries.
 */
export function buildMealTemplateFromEntries(
  name: string,
  entries: FoodLogEntry[],
  id = `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
): MealTemplate {
  const items = entries.map((e) => ({
    foodId: e.foodId,
    foodName: e.foodName,
    foodBrand: e.foodBrand,
    amount: e.amount,
    unitId: e.unitId,
    unitLabel: e.unitLabel,
    gramsTotal: e.gramsTotal,
    nutrients: { ...e.nutrients },
  }));

  const totals = sumNutrients(items.map((i) => i.nutrients));
  return {
    id,
    name: name.trim(),
    items,
    totalCalories: totals.calories,
    totalProtein: totals.protein,
    totalCarbs: totals.carbs,
    totalFat: totals.fat,
    createdAt: new Date().toISOString(),
  };
}

export interface WeeklyCalorieBalanceSummary {
  loggedDaysCount: number;
  averageCalories: number;
  totalConsumed: number;
  totalTarget: number;
  /** Positive = over target (+), Negative = under target (-) */
  totalBalanceDelta: number;
}

/**
 * Compute 7-day rolling calorie average and cumulative target balance ending on selectedDate,
 * counting only days that have at least one logged food entry.
 */
export function calculateWeeklyCalorieBalance(
  foodLogs: FoodLogEntry[],
  exerciseLogs: ExerciseLogEntry[],
  selectedDate: string,
  dailyCaloriesGoal: number,
  addExerciseCaloriesToGoal: boolean
): WeeklyCalorieBalanceSummary {
  const windowDates = new Set<string>();
  for (let offset = -6; offset <= 0; offset++) {
    windowDates.add(shiftDateKey(selectedDate, offset));
  }

  const consumedByDate = new Map<string, number>();
  for (const log of foodLogs) {
    if (!windowDates.has(log.date)) continue;
    consumedByDate.set(log.date, (consumedByDate.get(log.date) ?? 0) + log.nutrients.calories);
  }

  const burnedByDate = new Map<string, number>();
  if (addExerciseCaloriesToGoal) {
    for (const ex of exerciseLogs) {
      if (!windowDates.has(ex.date)) continue;
      burnedByDate.set(ex.date, (burnedByDate.get(ex.date) ?? 0) + ex.caloriesBurned);
    }
  }

  let totalConsumed = 0;
  let totalTarget = 0;
  for (const [dateKey, dayConsumed] of consumedByDate.entries()) {
    totalConsumed += dayConsumed;
    totalTarget += dailyCaloriesGoal + (burnedByDate.get(dateKey) ?? 0);
  }

  const loggedDaysCount = consumedByDate.size;
  return {
    loggedDaysCount,
    averageCalories: loggedDaysCount > 0 ? Math.round(totalConsumed / loggedDaysCount) : 0,
    totalConsumed: Math.round(totalConsumed),
    totalTarget: Math.round(totalTarget),
    totalBalanceDelta: Math.round(totalConsumed - totalTarget),
  };
}



