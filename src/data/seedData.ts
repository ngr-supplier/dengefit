import type {
  AppDataState,
  FoodLogEntry,
  MealCategory,
  MealPlanItem,
  Recipe,
  RecipeIngredient,
  StrengthWorkoutSession,
  SupplementDefinition,
  UserProfile,
  WorkoutTemplate,
} from '../types/nutrition';
import { calculateRecipeNutrition } from '../utils/stage3Calculations';
import {
  calculateEntryNutrition,
  calculateRecommendedGoals,
  formatDateKey,
  shiftDateKey,
} from '../utils/calculations';
import { LOCAL_TURKISH_FOODS } from './turkishFoods';

export const DEFAULT_MEALS: MealCategory[] = [
  { id: 'breakfast', name: 'Kahvaltı', isDefault: true, defaultTime: '08:30', order: 0 },
  { id: 'lunch', name: 'Öğle Yemeği', isDefault: true, defaultTime: '13:00', order: 1 },
  { id: 'dinner', name: 'Akşam Yemeği', isDefault: true, defaultTime: '19:30', order: 2 },
  { id: 'snack', name: 'Ara Öğün', isDefault: true, defaultTime: '16:00', order: 3 },
  { id: 'post-workout', name: 'Antrenman Sonrası', isDefault: false, defaultTime: '18:15', order: 4 },
];

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Kullanıcı',
  gender: 'male',
  age: 29,
  heightCm: 178,
  weightKg: 79.5,
  targetWeightKg: 74,
  activityLevel: 'moderate',
  goalType: 'lose',
  addExerciseCaloriesToGoal: true,
};

function makeSeedEntry(
  id: string,
  date: string,
  mealId: string,
  foodId: string,
  amount: number,
  unitId: string,
  time: string
): FoodLogEntry {
  const food = LOCAL_TURKISH_FOODS.find((f) => f.id === foodId)!;
  const unit = food.units.find((u) => u.id === unitId) ?? food.units[0];
  const { gramsTotal, nutrients } = calculateEntryNutrition(food, amount, unit);
  return {
    id,
    date,
    mealId,
    foodId: food.id,
    foodName: food.name,
    foodBrand: food.brand,
    amount,
    unitId: unit.id,
    unitLabel: unit.label,
    gramsTotal,
    time,
    nutrients,
    createdAt: `${date}T${time}:00`,
  };
}

export function createInitialAppState(): AppDataState {
  const today = formatDateKey(new Date());
  const yesterday = shiftDateKey(today, -1);
  const d2 = shiftDateKey(today, -2);
  const d3 = shiftDateKey(today, -3);
  const d4 = shiftDateKey(today, -4);
  const d5 = shiftDateKey(today, -5);
  const baseGoals = calculateRecommendedGoals(DEFAULT_PROFILE);
  const goals = {
    ...baseGoals,
    caffeineLimitMg: 400,
    carbCycling: {
      enabled: false,
      trainingDay: {
        dailyCalories: baseGoals.dailyCalories + 250,
        macros: {
          proteinG: baseGoals.macros.proteinG,
          carbsG: baseGoals.macros.carbsG + 55,
          fatG: Math.max(45, baseGoals.macros.fatG - 3),
        },
      },
      restDay: {
        dailyCalories: Math.max(1400, baseGoals.dailyCalories - 200),
        macros: {
          proteinG: baseGoals.macros.proteinG,
          carbsG: Math.max(80, baseGoals.macros.carbsG - 55),
          fatG: baseGoals.macros.fatG + 2,
        },
      },
    },
  };

  const foodLogs: FoodLogEntry[] = [
    // Bugün — Kahvaltı
    makeSeedEntry('seed-1', today, 'breakfast', 'tr-yumurta', 2, 'adet', '08:25'),
    makeSeedEntry('seed-2', today, 'breakfast', 'tr-beyaz-peynir', 1, 'dilim', '08:25'),
    makeSeedEntry('seed-3', today, 'breakfast', 'tr-tam-bugday-ekmek', 2, 'dilim', '08:25'),
    makeSeedEntry('seed-4', today, 'breakfast', 'tr-zeytin', 6, 'adet', '08:25'),
    // Bugün — Öğle
    makeSeedEntry('seed-5', today, 'lunch', 'tr-tavuk-gogsu', 1, 'porsiyon', '13:10'),
    makeSeedEntry('seed-6', today, 'lunch', 'tr-bulgur-pilavi', 1, 'porsiyon', '13:10'),
    makeSeedEntry('seed-7', today, 'lunch', 'tr-yogurt', 1, 'kase', '13:10'),
    // Bugün — Ara Öğün
    makeSeedEntry('seed-8', today, 'snack', 'tr-badem', 1, 'avuc', '16:00'),
    // Dün — Tam gün örnek kayıt
    makeSeedEntry('seed-9', yesterday, 'breakfast', 'tr-yulaf', 60, 'g', '08:15'),
    makeSeedEntry('seed-10', yesterday, 'breakfast', 'tr-sut', 1, 'sb', '08:15'),
    makeSeedEntry('seed-10b', yesterday, 'breakfast', 'tr-muz', 1, 'adet', '08:15'),
    makeSeedEntry('seed-11', yesterday, 'lunch', 'tr-mercimek-corbasi', 1, 'kase', '12:50'),
    makeSeedEntry('seed-11b', yesterday, 'lunch', 'tr-tavuk-gogsu', 1, 'porsiyon', '12:55'),
    makeSeedEntry('seed-11c', yesterday, 'lunch', 'tr-bulgur-pilavi', 1, 'porsiyon', '12:55'),
    makeSeedEntry('seed-12', yesterday, 'dinner', 'tr-somon', 1, 'porsiyon', '19:40'),
    makeSeedEntry('seed-12b', yesterday, 'dinner', 'tr-mevsim-salata', 1, 'kase', '19:40'),
    makeSeedEntry('seed-13', yesterday, 'post-workout', 'tr-whey', 1, 'olcek', '18:20'),
    // 2 gün önce
    makeSeedEntry('seed-14', d2, 'breakfast', 'tr-yumurta', 3, 'adet', '08:30'),
    makeSeedEntry('seed-15', d2, 'breakfast', 'tr-tam-bugday-ekmek', 2, 'dilim', '08:30'),
    makeSeedEntry('seed-16', d2, 'breakfast', 'tr-beyaz-peynir', 1, 'dilim', '08:30'),
    makeSeedEntry('seed-17', d2, 'lunch', 'tr-izgara-kofte', 1, 'porsiyon', '13:15'),
    makeSeedEntry('seed-18', d2, 'lunch', 'tr-pirinc-pilavi', 1, 'porsiyon', '13:15'),
    makeSeedEntry('seed-19', d2, 'dinner', 'tr-tavuk-gogsu', 1, 'porsiyon', '19:30'),
    makeSeedEntry('seed-20', d2, 'dinner', 'tr-yogurt', 1, 'kase', '19:30'),
    makeSeedEntry('seed-21', d2, 'snack', 'tr-badem', 1, 'avuc', '16:15'),
    // 3 gün önce
    makeSeedEntry('seed-22', d3, 'breakfast', 'tr-yulaf', 50, 'g', '08:00'),
    makeSeedEntry('seed-23', d3, 'breakfast', 'tr-suzme-yogurt', 150, 'g', '08:00'),
    makeSeedEntry('seed-24', d3, 'lunch', 'tr-mercimek-corbasi', 1, 'kase', '12:45'),
    makeSeedEntry('seed-25', d3, 'lunch', 'tr-tavuk-gogsu', 1, 'porsiyon', '12:50'),
    makeSeedEntry('seed-26', d3, 'lunch', 'tr-bulgur-pilavi', 1, 'porsiyon', '12:50'),
    makeSeedEntry('seed-27', d3, 'dinner', 'tr-somon', 1, 'porsiyon', '19:20'),
    makeSeedEntry('seed-28', d3, 'dinner', 'tr-brokoli', 150, 'g', '19:20'),
    makeSeedEntry('seed-29', d3, 'post-workout', 'tr-whey', 1, 'olcek', '18:00'),
    // 4 gün önce
    makeSeedEntry('seed-30', d4, 'breakfast', 'tr-yumurta', 2, 'adet', '08:45'),
    makeSeedEntry('seed-31', d4, 'breakfast', 'tr-tam-bugday-ekmek', 2, 'dilim', '08:45'),
    makeSeedEntry('seed-32', d4, 'lunch', 'tr-kuru-fasulye', 1, 'porsiyon', '13:05'),
    makeSeedEntry('seed-33', d4, 'lunch', 'tr-pirinc-pilavi', 1, 'porsiyon', '13:05'),
    makeSeedEntry('seed-34', d4, 'dinner', 'tr-tavuk-gogsu', 1, 'porsiyon', '19:50'),
    makeSeedEntry('seed-35', d4, 'dinner', 'tr-mevsim-salata', 1, 'kase', '19:50'),
    makeSeedEntry('seed-36', d4, 'snack', 'tr-elma', 1, 'adet', '16:10'),
    // 5 gün önce
    makeSeedEntry('seed-37', d5, 'breakfast', 'tr-yulaf', 60, 'g', '08:20'),
    makeSeedEntry('seed-38', d5, 'breakfast', 'tr-sut', 1, 'sb', '08:20'),
    makeSeedEntry('seed-39', d5, 'lunch', 'tr-tavuk-gogsu', 1, 'porsiyon', '13:00'),
    makeSeedEntry('seed-40', d5, 'lunch', 'tr-bulgur-pilavi', 1, 'porsiyon', '13:00'),
    makeSeedEntry('seed-41', d5, 'dinner', 'tr-izgara-kofte', 1, 'porsiyon', '19:35'),
    makeSeedEntry('seed-42', d5, 'dinner', 'tr-yogurt', 1, 'kase', '19:35'),
  ];

  const tomorrow = shiftDateKey(today, 1);

  const makeIngredient = (foodId: string, grams: number): RecipeIngredient => {
    const food = LOCAL_TURKISH_FOODS.find((f) => f.id === foodId)!;
    const { nutrients } = calculateEntryNutrition(food, grams, {
      id: 'g',
      label: 'Gram',
      gramsEquivalent: 1,
    });
    return { foodId: food.id, foodName: food.name, grams, nutrients };
  };

  const oatBowlIngredients = [
    makeIngredient('tr-yulaf', 60),
    makeIngredient('tr-sut', 200),
    makeIngredient('tr-muz', 118),
    makeIngredient('tr-whey', 30),
  ];
  const oatBowlCalc = calculateRecipeNutrition(oatBowlIngredients, 1);

  const chickenBowlIngredients = [
    makeIngredient('tr-tavuk-gogsu', 450),
    makeIngredient('tr-bulgur-pilavi', 300),
    makeIngredient('tr-brokoli', 300),
    makeIngredient('tr-zeytinyagi', 20),
  ];
  const chickenBowlCalc = calculateRecipeNutrition(chickenBowlIngredients, 3);

  const seedRecipes: Recipe[] = [
    {
      id: 'rec-seed-oat',
      name: 'Proteinli Yulaf Kasesi',
      servings: 1,
      ingredients: oatBowlIngredients,
      totalGrams: oatBowlCalc.totalGrams,
      perServing: oatBowlCalc.perServing,
      createdAt: `${yesterday}T08:00:00`,
    },
    {
      id: 'rec-seed-chicken',
      name: 'Fırında Sebzeli Tavuk Kasesi',
      servings: 3,
      ingredients: chickenBowlIngredients,
      totalGrams: chickenBowlCalc.totalGrams,
      perServing: chickenBowlCalc.perServing,
      createdAt: `${yesterday}T12:00:00`,
    },
  ];

  const makePlanItem = (
    id: string,
    mealId: string,
    foodId: string,
    amount: number,
    unitId: string
  ): MealPlanItem => {
    const food = LOCAL_TURKISH_FOODS.find((f) => f.id === foodId)!;
    const unit = food.units.find((u) => u.id === unitId) ?? food.units[0];
    const { gramsTotal, nutrients } = calculateEntryNutrition(food, amount, unit);
    return {
      id,
      mealId,
      foodId: food.id,
      foodName: food.name,
      amount,
      unitId: unit.id,
      unitLabel: unit.label,
      gramsTotal,
      nutrients,
    };
  };

  const tomorrowPlan: MealPlanItem[] = [
    {
      id: 'plan-seed-1',
      mealId: 'breakfast',
      foodId: 'rec-seed-oat',
      foodName: 'Proteinli Yulaf Kasesi',
      amount: 1,
      unitId: 'porsiyon',
      unitLabel: 'Porsiyon',
      gramsTotal: Math.round(oatBowlCalc.perServingGrams),
      nutrients: oatBowlCalc.perServing,
    },
    {
      id: 'plan-seed-2',
      mealId: 'lunch',
      foodId: 'rec-seed-chicken',
      foodName: 'Fırında Sebzeli Tavuk Kasesi',
      amount: 1,
      unitId: 'porsiyon',
      unitLabel: 'Porsiyon',
      gramsTotal: Math.round(chickenBowlCalc.perServingGrams),
      nutrients: chickenBowlCalc.perServing,
    },
    makePlanItem('plan-seed-3', 'dinner', 'tr-somon', 1, 'porsiyon'),
    makePlanItem('plan-seed-4', 'dinner', 'tr-mevsim-salata', 1, 'kase'),
  ];

  const seedWorkoutTemplates: WorkoutTemplate[] = [
    {
      id: 'wt-seed-push',
      name: 'İtiş (Push)',
      createdAt: `${d5}T10:00:00`,
      exercises: [
        { id: 'wte-p1', name: 'Bench Press', defaultSets: 4, defaultReps: 10, defaultWeightKg: 60 },
        { id: 'wte-p2', name: 'Incline Dumbbell Press', defaultSets: 3, defaultReps: 10, defaultWeightKg: 22 },
        { id: 'wte-p3', name: 'Overhead Press', defaultSets: 3, defaultReps: 8, defaultWeightKg: 40 },
        { id: 'wte-p4', name: 'Lateral Raise', defaultSets: 3, defaultReps: 12, defaultWeightKg: 10 },
        { id: 'wte-p5', name: 'Triceps Pushdown', defaultSets: 3, defaultReps: 12, defaultWeightKg: 25 },
      ],
    },
    {
      id: 'wt-seed-pull',
      name: 'Çekiş (Pull)',
      createdAt: `${d5}T10:05:00`,
      exercises: [
        { id: 'wte-pl1', name: 'Barbell Row', defaultSets: 4, defaultReps: 8, defaultWeightKg: 65 },
        { id: 'wte-pl2', name: 'Lat Pulldown', defaultSets: 3, defaultReps: 10, defaultWeightKg: 55 },
        { id: 'wte-pl3', name: 'Seated Cable Row', defaultSets: 3, defaultReps: 12, defaultWeightKg: 50 },
        { id: 'wte-pl4', name: 'Face Pull', defaultSets: 3, defaultReps: 15, defaultWeightKg: 18 },
        { id: 'wte-pl5', name: 'Barbell Curl', defaultSets: 3, defaultReps: 10, defaultWeightKg: 28 },
      ],
    },
    {
      id: 'wt-seed-legs',
      name: 'Bacak (Legs)',
      createdAt: `${d5}T10:10:00`,
      exercises: [
        { id: 'wte-l1', name: 'Back Squat', defaultSets: 4, defaultReps: 8, defaultWeightKg: 80 },
        { id: 'wte-l2', name: 'Romanian Deadlift', defaultSets: 3, defaultReps: 10, defaultWeightKg: 70 },
        { id: 'wte-l3', name: 'Leg Press', defaultSets: 3, defaultReps: 12, defaultWeightKg: 140 },
        { id: 'wte-l4', name: 'Lying Leg Curl', defaultSets: 3, defaultReps: 12, defaultWeightKg: 40 },
        { id: 'wte-l5', name: 'Standing Calf Raise', defaultSets: 4, defaultReps: 15, defaultWeightKg: 50 },
      ],
    },
  ];

  const seedStrengthSessions: StrengthWorkoutSession[] = [
    {
      id: 'sw-seed-1',
      date: d2,
      name: 'İtiş (Push)',
      templateId: 'wt-seed-push',
      startedAt: '18:00',
      durationMin: 55,
      createdAt: `${d2}T18:00:00`,
      exercises: [
        {
          id: 'se-seed-1',
          name: 'Bench Press',
          sets: [
            { id: 'ss-1', weightKg: 60, reps: 10, completed: true },
            { id: 'ss-2', weightKg: 60, reps: 10, completed: true },
            { id: 'ss-3', weightKg: 60, reps: 9, completed: true },
          ],
        },
        {
          id: 'se-seed-2',
          name: 'Incline Dumbbell Press',
          sets: [
            { id: 'ss-4', weightKg: 22, reps: 10, completed: true },
            { id: 'ss-5', weightKg: 22, reps: 10, completed: true },
            { id: 'ss-6', weightKg: 22, reps: 9, completed: true },
          ],
        },
        {
          id: 'se-seed-3',
          name: 'Overhead Press',
          sets: [
            { id: 'ss-7', weightKg: 40, reps: 8, completed: true },
            { id: 'ss-8', weightKg: 40, reps: 8, completed: true },
          ],
        },
        {
          id: 'se-seed-4',
          name: 'Lateral Raise',
          sets: [
            { id: 'ss-9', weightKg: 10, reps: 12, completed: true },
            { id: 'ss-10', weightKg: 10, reps: 12, completed: true },
          ],
        },
        {
          id: 'se-seed-5',
          name: 'Triceps Pushdown',
          sets: [
            { id: 'ss-11', weightKg: 25, reps: 12, completed: true },
            { id: 'ss-12', weightKg: 25, reps: 12, completed: true },
          ],
        },
      ],
    },
  ];

  const seedSupplements: SupplementDefinition[] = [
    { id: 'sup-creatine', name: 'Kreatin Monohidrat', dosage: '5g', timeHint: 'Antrenman Sonrası' },
    { id: 'sup-omega3', name: 'Omega-3', dosage: '1000 mg', timeHint: 'Kahvaltı' },
    { id: 'sup-vitd', name: 'D3 Vitamini', dosage: '2000 IU', timeHint: 'Kahvaltı' },
    { id: 'sup-magnesium', name: 'Magnezyum Glisinat', dosage: '400 mg', timeHint: 'Akşam' },
  ];

  return {
    schemaVersion: 2,
    theme: 'dark',
    profile: DEFAULT_PROFILE,
    goals,
    meals: DEFAULT_MEALS,
    customFoods: [],
    favoriteFoodIds: ['tr-yumurta', 'tr-tavuk-gogsu', 'tr-yulaf', 'tr-suzme-yogurt', 'tr-muz'],
    foodLogs,
    exerciseLogs: [
      {
        id: 'ex-seed-1',
        date: today,
        name: 'Tempolu Yürüyüş',
        category: 'Kardiyo',
        durationMin: 35,
        caloriesBurned: 210,
        time: '07:40',
      },
      {
        id: 'ex-seed-2',
        date: yesterday,
        name: 'Ağırlık / Direnç Antrenmanı',
        category: 'Kuvvet',
        durationMin: 50,
        caloriesBurned: 382,
        time: '17:30',
      },
      {
        id: 'ex-seed-3',
        date: d3,
        name: 'Koşu (Orta Tempo)',
        category: 'Kardiyo',
        durationMin: 30,
        caloriesBurned: 340,
        time: '17:15',
      },
      {
        id: 'ex-seed-4',
        date: d5,
        name: 'Bisiklet (Orta Tempo)',
        category: 'Kardiyo',
        durationMin: 40,
        caloriesBurned: 310,
        time: '18:00',
      },
    ],
    waterLogs: [
      { id: 'wat-seed-1', date: today, amountMl: 500, time: '08:10' },
      { id: 'wat-seed-2', date: today, amountMl: 500, time: '11:30' },
      { id: 'wat-seed-3', date: today, amountMl: 250, time: '14:15' },
      { id: 'wat-seed-4', date: yesterday, amountMl: 2500, time: '20:00' },
      { id: 'wat-seed-5', date: d2, amountMl: 2250, time: '20:00' },
      { id: 'wat-seed-6', date: d3, amountMl: 2750, time: '20:00' },
      { id: 'wat-seed-7', date: d4, amountMl: 2000, time: '20:00' },
      { id: 'wat-seed-8', date: d5, amountMl: 2500, time: '20:00' },
    ],
    weightLogs: [
      { id: 'w-1', date: shiftDateKey(today, -14), weightKg: 81.2, waistCm: 88.5 },
      {
        id: 'w-2',
        date: shiftDateKey(today, -11),
        weightKg: 80.8,
        waistCm: 88.0,
        bodyFatPct: 18.9,
        skeletalMuscleKg: 37.0,
        visceralFat: 9,
        bodyWaterPct: 57.1,
        boneMassKg: 3.2,
        proteinPct: 17.8,
        bmrKcal: 1815,
      },
      {
        id: 'w-3',
        date: shiftDateKey(today, -8),
        weightKg: 80.5,
        waistCm: 87.5,
        bodyFatPct: 18.4,
        skeletalMuscleKg: 37.2,
        visceralFat: 9,
        bodyWaterPct: 57.5,
        boneMassKg: 3.2,
        proteinPct: 18.0,
        bmrKcal: 1822,
      },
      {
        id: 'w-4',
        date: shiftDateKey(today, -5),
        weightKg: 80.1,
        waistCm: 87.0,
        bodyFatPct: 17.9,
        skeletalMuscleKg: 37.3,
        visceralFat: 8,
        bodyWaterPct: 57.8,
        boneMassKg: 3.2,
        proteinPct: 18.1,
        bmrKcal: 1828,
      },
      {
        id: 'w-5',
        date: shiftDateKey(today, -2),
        weightKg: 79.8,
        waistCm: 86.5,
        bodyFatPct: 17.5,
        skeletalMuscleKg: 37.5,
        visceralFat: 8,
        bodyWaterPct: 58.1,
        boneMassKg: 3.3,
        proteinPct: 18.3,
        bmrKcal: 1834,
      },
      {
        id: 'w-6',
        date: today,
        weightKg: 79.5,
        waistCm: 86.0,
        bodyFatPct: 17.0,
        skeletalMuscleKg: 37.7,
        visceralFat: 8,
        bodyWaterPct: 58.4,
        boneMassKg: 3.3,
        proteinPct: 18.5,
        bmrKcal: 1840,
        leanBodyMassKg: 66.0,
        note: 'Sabah aç karnına',
      },
    ],
    recipes: seedRecipes,
    mealPlans: {
      [tomorrow]: tomorrowPlan,
    },
    mealTemplates: [],
    strengthSessions: seedStrengthSessions,
    workoutTemplates: seedWorkoutTemplates,
    dayTypeOverrides: {},
    supplements: seedSupplements,
    supplementLogs: {
      [today]: ['sup-omega3', 'sup-vitd'],
    },
    fasting: {
      enabled: false,
      protocol: '16:8',
      targetHours: 16,
      manualActive: false,
    },
    caffeineLogs: [
      { id: 'caf-seed-1', date: today, name: 'Filtre Kahve', amountMg: 120, time: '09:05' },
    ],
  };
}
