export type Gender = 'male' | 'female';

export type ActivityLevel =
  | 'sedentary'     // Hareketsiz (1.2)
  | 'light'         // Hafif aktif (1.375)
  | 'moderate'      // Orta aktif (1.55)
  | 'active'        // Çok aktif (1.725)
  | 'very_active';  // Ekstra aktif (1.9)

export type GoalType = 'lose' | 'maintain' | 'gain';

export type ThemeMode = 'light' | 'dark';

export type MacroInputMode = 'percent' | 'gram';

export interface UserProfile {
  name: string;
  gender: Gender;
  age: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  goalType: GoalType;
  addExerciseCaloriesToGoal: boolean;
}

export interface MacroTargets {
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface MacroPercentages {
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
}

export interface MicroTargets {
  fiberG: number;
  sugarG: number;
  saturatedFatG: number;
  sodiumMg: number;
}

export interface DayGoalProfile {
  dailyCalories: number;
  macros: MacroTargets;
}

export interface CarbCyclingConfig {
  enabled: boolean;
  trainingDay: DayGoalProfile;
  restDay: DayGoalProfile;
}

export interface NutritionGoals {
  mode: 'auto' | 'manual';
  macroInputMode: MacroInputMode;
  dailyCalories: number;
  macros: MacroTargets;
  macroPercentages: MacroPercentages;
  micros: MicroTargets;
  waterTargetMl: number;
  carbCycling?: CarbCyclingConfig;
  caffeineLimitMg?: number;
}

export interface NutrientValues {
  calories: number;
  protein: number;      // g
  carbs: number;        // g
  fat: number;          // g
  fiber: number;        // g
  sugar: number;        // g
  saturatedFat: number; // g
  sodium: number;       // mg
}

export interface ServingUnit {
  id: string;
  label: string;       // e.g. 'Gram', 'Adet', 'Porsiyon', 'Dilim', 'Kase', 'Yemek Kaşığı', 'Su Bardağı'
  gramsEquivalent: number;
}

export type FoodSource = 'local' | 'custom' | 'openfoodfacts' | 'recipe';

export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  category: string;
  barcode?: string;
  source: FoodSource;
  per100g: NutrientValues;
  units: ServingUnit[];
  defaultUnitId: string;
  defaultAmount: number;
  createdAt?: string;
}

export interface MealCategory {
  id: string;
  name: string;
  isDefault: boolean;
  defaultTime: string; // HH:mm
  order: number;
}

export interface FoodLogEntry {
  id: string;
  date: string;        // YYYY-MM-DD
  mealId: string;
  foodId: string;
  foodName: string;
  foodBrand?: string;
  amount: number;
  unitId: string;
  unitLabel: string;
  gramsTotal: number;
  time: string;        // HH:mm
  nutrients: NutrientValues;
  createdAt: string;
}

// --- Future Stage Models (Schema-Ready for Stages 2-4) ---

export interface ExerciseLogEntry {
  id: string;
  date: string;
  name: string;
  category?: string;
  durationMin: number;
  caloriesBurned: number;
  time: string;
}

export interface WaterLogEntry {
  id: string;
  date: string;
  amountMl: number;
  time: string;
}

export interface WeightLogEntry {
  id: string;
  date: string;
  weightKg: number;
  waistCm?: number;
  bodyFatPct?: number;
  skeletalMuscleKg?: number;
  visceralFat?: number;
  bmi?: number;
  bmrKcal?: number;
  bodyWaterPct?: number;
  boneMassKg?: number;
  proteinPct?: number;
  leanBodyMassKg?: number;
  note?: string;
}

export interface RecipeIngredient {
  foodId: string;
  foodName: string;
  grams: number;
  nutrients: NutrientValues;
}

export interface Recipe {
  id: string;
  name: string;
  servings: number;
  ingredients: RecipeIngredient[];
  totalGrams: number;
  perServing: NutrientValues;
  createdAt: string;
}

export interface MealPlanItem {
  id: string;
  mealId: string;
  foodId: string;
  foodName: string;
  amount: number;
  unitId: string;
  unitLabel: string;
  gramsTotal: number;
  nutrients: NutrientValues;
}

export interface MealTemplateItem {
  foodId: string;
  foodName: string;
  foodBrand?: string;
  amount: number;
  unitId: string;
  unitLabel: string;
  gramsTotal: number;
  nutrients: NutrientValues;
}

export interface MealTemplate {
  id: string;
  name: string;
  items: MealTemplateItem[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  createdAt: string;
}

// --- Phase 1: Strength Training & Workout Routines ---

export interface StrengthSet {
  id: string;
  weightKg: number;
  reps: number;
  completed: boolean;
}

export interface StrengthExerciseLog {
  id: string;
  name: string;
  sets: StrengthSet[];
  note?: string;
}

export interface StrengthWorkoutSession {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  templateId?: string;
  startedAt: string; // HH:mm
  durationMin: number;
  exercises: StrengthExerciseLog[];
  createdAt: string;
}

export interface WorkoutTemplateExercise {
  id: string;
  name: string;
  defaultSets: number;
  defaultReps: number;
  defaultWeightKg: number;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  exercises: WorkoutTemplateExercise[];
  createdAt: string;
}

// --- Phase 2: Supplements, Fasting & Carb Cycling ---

export interface SupplementDefinition {
  id: string;
  name: string;
  dosage: string;
  timeHint?: string;
}

export type FastingProtocol = '16:8' | '14:10' | '18:6' | '20:4';

export interface FastingConfig {
  enabled: boolean;
  protocol: FastingProtocol;
  targetHours: number;
  manualActive: boolean;
  manualStartedAt?: string; // ISO string
}

// --- Phase 3: Caffeine Tracking ---

export interface CaffeineLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  amountMg: number;
  time: string; // HH:mm
}

export interface AppDataState {
  schemaVersion: number;
  theme: ThemeMode;
  profile: UserProfile;
  goals: NutritionGoals;
  meals: MealCategory[];
  customFoods: FoodItem[];
  favoriteFoodIds: string[];
  foodLogs: FoodLogEntry[];
  // Stage 2-4 collections (persisted cleanly from day 1)
  exerciseLogs: ExerciseLogEntry[];
  waterLogs: WaterLogEntry[];
  weightLogs: WeightLogEntry[];
  recipes: Recipe[];
  mealPlans: Record<string, MealPlanItem[]>; // keyed by YYYY-MM-DD
  mealTemplates: MealTemplate[];
  // Advanced Phase 1-3 collections (backwards-compatible defaults)
  strengthSessions: StrengthWorkoutSession[];
  workoutTemplates: WorkoutTemplate[];
  dayTypeOverrides: Record<string, 'training' | 'rest'>; // keyed by YYYY-MM-DD
  supplements: SupplementDefinition[];
  supplementLogs: Record<string, string[]>; // keyed by YYYY-MM-DD -> supplement IDs
  fasting: FastingConfig;
  caffeineLogs: CaffeineLogEntry[];
}
