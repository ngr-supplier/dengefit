import { useCallback, useEffect, useMemo, useState } from 'react';
import { createInitialAppState } from '../data/seedData';
import { LOCAL_TURKISH_FOODS } from '../data/turkishFoods';
import type {
  AppDataState,
  CaffeineLogEntry,
  ExerciseLogEntry,
  FastingConfig,
  FoodItem,
  FoodLogEntry,
  MealCategory,
  MealPlanItem,
  MealTemplate,
  NutritionGoals,
  Recipe,
  RecipeIngredient,
  StrengthExerciseLog,
  StrengthSet,
  StrengthWorkoutSession,
  SupplementDefinition,
  ThemeMode,
  UserProfile,
  WaterLogEntry,
  WorkoutTemplate,
  WorkoutTemplateExercise,
} from '../types/nutrition';
import {
  buildMealTemplateFromEntries,
  calculateEntryNutrition,
  formatDateKey,
  getCurrentTimeHHMM,
  getFrequentAndRecentFoodIds,
} from '../utils/calculations';
import {
  calculateRecipeNutrition,
  cloneFoodLogEntries,
  cloneMealPlanItems,
  recipeToFoodItem,
} from '../utils/stage3Calculations';
import { estimateLeanBodyMassKg } from '../utils/bodyComposition';
import { calculateBMI } from '../utils/stage2Calculations';
import { createSessionFromTemplate } from '../utils/workoutCalculations';

const STORAGE_KEY = 'denge_nutrition_state_v1';

function loadState(): AppDataState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialAppState();
    const parsed = JSON.parse(raw) as Partial<AppDataState>;
    const fallback = createInitialAppState();
    return {
      ...fallback,
      ...parsed,
      theme: 'dark',
      goals: {
        ...fallback.goals,
        ...(parsed.goals ?? {}),
        carbCycling: parsed.goals?.carbCycling ?? fallback.goals.carbCycling,
        caffeineLimitMg: parsed.goals?.caffeineLimitMg ?? fallback.goals.caffeineLimitMg ?? 400,
      },
      meals: Array.isArray(parsed.meals) && parsed.meals.length > 0 ? parsed.meals : fallback.meals,
      customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
      favoriteFoodIds: Array.isArray(parsed.favoriteFoodIds) ? parsed.favoriteFoodIds : fallback.favoriteFoodIds,
      foodLogs: Array.isArray(parsed.foodLogs) ? parsed.foodLogs : fallback.foodLogs,
      exerciseLogs: Array.isArray(parsed.exerciseLogs) ? parsed.exerciseLogs : [],
      waterLogs: Array.isArray(parsed.waterLogs) ? parsed.waterLogs : [],
      weightLogs: Array.isArray(parsed.weightLogs) ? parsed.weightLogs : fallback.weightLogs,
      recipes: Array.isArray(parsed.recipes) ? parsed.recipes : [],
      mealPlans: parsed.mealPlans ?? {},
      mealTemplates: Array.isArray(parsed.mealTemplates) ? parsed.mealTemplates : [],
      strengthSessions: Array.isArray(parsed.strengthSessions)
        ? parsed.strengthSessions
        : fallback.strengthSessions,
      workoutTemplates: Array.isArray(parsed.workoutTemplates)
        ? parsed.workoutTemplates
        : fallback.workoutTemplates,
      dayTypeOverrides:
        parsed.dayTypeOverrides && typeof parsed.dayTypeOverrides === 'object'
          ? parsed.dayTypeOverrides
          : {},
      supplements: Array.isArray(parsed.supplements) ? parsed.supplements : fallback.supplements,
      supplementLogs:
        parsed.supplementLogs && typeof parsed.supplementLogs === 'object'
          ? parsed.supplementLogs
          : fallback.supplementLogs,
      fasting:
        parsed.fasting && typeof parsed.fasting === 'object'
          ? { ...fallback.fasting, ...parsed.fasting }
          : fallback.fasting,
      caffeineLogs: Array.isArray(parsed.caffeineLogs)
        ? parsed.caffeineLogs
        : fallback.caffeineLogs,
    };
  } catch {
    return createInitialAppState();
  }
}

export function useNutritionStore() {
  const [state, setState] = useState<AppDataState>(() => loadState());
  const [selectedDate, setSelectedDate] = useState<string>(() => formatDateKey(new Date()));

  // Persist to LocalStorage on every state update (offline-first)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state]);

  // Enforce single dark theme class on <html>
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  const recipeFoods = useMemo<FoodItem[]>(
    () => state.recipes.map(recipeToFoodItem),
    [state.recipes]
  );

  const allLocalFoods = useMemo<FoodItem[]>(
    () => [...recipeFoods, ...state.customFoods, ...LOCAL_TURKISH_FOODS],
    [recipeFoods, state.customFoods]
  );

  const sortedMeals = useMemo<MealCategory[]>(
    () => [...state.meals].sort((a, b) => a.order - b.order),
    [state.meals]
  );

  const selectedDateLogs = useMemo<FoodLogEntry[]>(
    () => state.foodLogs.filter((entry) => entry.date === selectedDate),
    [state.foodLogs, selectedDate]
  );

  const { frequentIds, recentIds } = useMemo(
    () => getFrequentAndRecentFoodIds(state.foodLogs, 12),
    [state.foodLogs]
  );

  const setTheme = useCallback((_theme: ThemeMode) => {
    setState((prev) => ({ ...prev, theme: 'dark' }));
  }, []);

  const addFoodLog = useCallback(
    (params: {
      food: FoodItem;
      mealId: string;
      amount: number;
      unitId: string;
      time?: string;
      date?: string;
    }) => {
      const unit =
        params.food.units.find((u) => u.id === params.unitId) ?? params.food.units[0];
      const { gramsTotal, nutrients } = calculateEntryNutrition(params.food, params.amount, unit);
      const entryDate = params.date ?? selectedDate;
      const entryTime = params.time || getCurrentTimeHHMM();

      const newEntry: FoodLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: entryDate,
        mealId: params.mealId,
        foodId: params.food.id,
        foodName: params.food.name,
        foodBrand: params.food.brand,
        amount: params.amount,
        unitId: unit.id,
        unitLabel: unit.label,
        gramsTotal,
        time: entryTime,
        nutrients,
        createdAt: new Date().toISOString(),
      };

      setState((prev) => {
        // Cache Open Food Facts products locally when logged so they remain available offline
        const shouldCacheFood =
          params.food.source === 'openfoodfacts' &&
          !prev.customFoods.some((f) => f.id === params.food.id);

        return {
          ...prev,
          customFoods: shouldCacheFood ? [params.food, ...prev.customFoods] : prev.customFoods,
          foodLogs: [...prev.foodLogs, newEntry],
        };
      });

      return newEntry;
    },
    [selectedDate]
  );

  const updateFoodLog = useCallback(
    (entryId: string, updates: { amount?: number; time?: string; mealId?: string }) => {
      setState((prev) => ({
        ...prev,
        foodLogs: prev.foodLogs.map((entry) => {
          if (entry.id !== entryId) return entry;
          const nextAmount = updates.amount !== undefined ? Math.max(0.1, updates.amount) : entry.amount;
          const ratio = entry.amount > 0 ? nextAmount / entry.amount : 1;
          const scale = (n: number, dec = 1) =>
            dec === 0 ? Math.round(n * ratio) : Math.round(n * ratio * 10) / 10;

          return {
            ...entry,
            amount: nextAmount,
            gramsTotal: scale(entry.gramsTotal, 1),
            time: updates.time ?? entry.time,
            mealId: updates.mealId ?? entry.mealId,
            nutrients:
              updates.amount !== undefined
                ? {
                    calories: scale(entry.nutrients.calories, 0),
                    protein: scale(entry.nutrients.protein, 1),
                    carbs: scale(entry.nutrients.carbs, 1),
                    fat: scale(entry.nutrients.fat, 1),
                    fiber: scale(entry.nutrients.fiber, 1),
                    sugar: scale(entry.nutrients.sugar, 1),
                    saturatedFat: scale(entry.nutrients.saturatedFat, 1),
                    sodium: scale(entry.nutrients.sodium, 0),
                  }
                : entry.nutrients,
          };
        }),
      }));
    },
    []
  );

  const deleteFoodLog = useCallback((entryId: string) => {
    setState((prev) => ({
      ...prev,
      foodLogs: prev.foodLogs.filter((entry) => entry.id !== entryId),
    }));
  }, []);

  const restoreFoodLog = useCallback((entry: FoodLogEntry) => {
    setState((prev) => {
      if (prev.foodLogs.some((e) => e.id === entry.id)) return prev;
      return {
        ...prev,
        foodLogs: [...prev.foodLogs, entry],
      };
    });
  }, []);

  const addQuickCalorieLog = useCallback(
    (params: {
      mealId: string;
      description?: string;
      calories: number;
      protein?: number;
      carbs?: number;
      fat?: number;
      time?: string;
      date?: string;
    }) => {
      const safeCalories = Math.max(0, Math.round(params.calories));
      if (!Number.isFinite(safeCalories) || safeCalories <= 0) return null;
      const cleanDesc = params.description?.trim() || 'Hızlı Kalori Girişi';
      const round1 = (n?: number) =>
        n && Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : 0;

      const newEntry: FoodLogEntry = {
        id: `log-quick-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: params.date ?? selectedDate,
        mealId: params.mealId,
        foodId: 'quick-cal',
        foodName: cleanDesc,
        amount: 1,
        unitId: 'quick',
        unitLabel: 'Hızlı Kayıt',
        gramsTotal: 0,
        time: params.time || getCurrentTimeHHMM(),
        nutrients: {
          calories: safeCalories,
          protein: round1(params.protein),
          carbs: round1(params.carbs),
          fat: round1(params.fat),
          fiber: 0,
          sugar: 0,
          saturatedFat: 0,
          sodium: 0,
        },
        createdAt: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        foodLogs: [...prev.foodLogs, newEntry],
      }));
      return newEntry;
    },
    [selectedDate]
  );

  const saveMealTemplate = useCallback((name: string, entries: FoodLogEntry[]) => {
    const cleanName = name.trim();
    if (!cleanName || entries.length === 0) return null;
    const template = buildMealTemplateFromEntries(cleanName, entries);
    setState((prev) => ({
      ...prev,
      mealTemplates: [template, ...prev.mealTemplates],
    }));
    return template;
  }, []);

  const deleteMealTemplate = useCallback((templateId: string) => {
    setState((prev) => ({
      ...prev,
      mealTemplates: prev.mealTemplates.filter((t) => t.id !== templateId),
    }));
  }, []);

  const applyMealTemplate = useCallback(
    (params: { template: MealTemplate; mealId: string; time?: string; date?: string }) => {
      if (!params.template.items.length) return;
      const entryDate = params.date ?? selectedDate;
      const entryTime = params.time || getCurrentTimeHHMM();
      const stamp = Date.now();
      const createdAt = new Date().toISOString();

      const newLogs: FoodLogEntry[] = params.template.items.map((item, idx) => ({
        id: `log-tpl-${stamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        date: entryDate,
        mealId: params.mealId,
        foodId: item.foodId,
        foodName: item.foodName,
        foodBrand: item.foodBrand,
        amount: item.amount,
        unitId: item.unitId,
        unitLabel: item.unitLabel,
        gramsTotal: item.gramsTotal,
        time: entryTime,
        nutrients: { ...item.nutrients },
        createdAt,
      }));

      setState((prev) => ({
        ...prev,
        foodLogs: [...prev.foodLogs, ...newLogs],
      }));
    },
    [selectedDate]
  );

  const addCustomFood = useCallback((food: Omit<FoodItem, 'id' | 'source' | 'createdAt'>) => {
    const newFood: FoodItem = {
      ...food,
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      source: 'custom',
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      customFoods: [newFood, ...prev.customFoods],
    }));
    return newFood;
  }, []);

  const deleteCustomFood = useCallback((foodId: string) => {
    setState((prev) => ({
      ...prev,
      customFoods: prev.customFoods.filter((f) => f.id !== foodId),
      favoriteFoodIds: prev.favoriteFoodIds.filter((id) => id !== foodId),
    }));
  }, []);

  const toggleFavoriteFood = useCallback((foodId: string) => {
    setState((prev) => {
      const exists = prev.favoriteFoodIds.includes(foodId);
      return {
        ...prev,
        favoriteFoodIds: exists
          ? prev.favoriteFoodIds.filter((id) => id !== foodId)
          : [foodId, ...prev.favoriteFoodIds],
      };
    });
  }, []);

  const addCustomMeal = useCallback((name: string, defaultTime = '17:00') => {
    const clean = name.trim();
    if (!clean) return;
    setState((prev) => {
      const maxOrder = prev.meals.reduce((m, item) => Math.max(m, item.order), -1);
      const newMeal: MealCategory = {
        id: `meal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: clean,
        isDefault: false,
        defaultTime,
        order: maxOrder + 1,
      };
      return {
        ...prev,
        meals: [...prev.meals, newMeal],
      };
    });
  }, []);

  const renameMeal = useCallback((mealId: string, newName: string) => {
    const clean = newName.trim();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      meals: prev.meals.map((m) => (m.id === mealId ? { ...m, name: clean } : m)),
    }));
  }, []);

  const deleteCustomMeal = useCallback((mealId: string) => {
    setState((prev) => {
      const target = prev.meals.find((m) => m.id === mealId);
      if (!target || target.isDefault) return prev;
      return {
        ...prev,
        meals: prev.meals.filter((m) => m.id !== mealId),
        // Reassign any orphaned logs to 'snack' so data isn't silently lost
        foodLogs: prev.foodLogs.map((l) => (l.mealId === mealId ? { ...l, mealId: 'snack' } : l)),
      };
    });
  }, []);

  const addWaterLog = useCallback(
    (amountMl: number, date?: string) => {
      const safeMl = Math.round(amountMl);
      if (!Number.isFinite(safeMl) || safeMl <= 0) return;
      const entry = {
        id: `water-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: date ?? selectedDate,
        amountMl: safeMl,
        time: getCurrentTimeHHMM(),
      };
      setState((prev) => ({
        ...prev,
        waterLogs: [...prev.waterLogs, entry],
      }));
    },
    [selectedDate]
  );

  const deleteWaterLog = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      waterLogs: prev.waterLogs.filter((w) => w.id !== id),
    }));
  }, []);

  const restoreWaterLog = useCallback((entry: WaterLogEntry) => {
    setState((prev) => {
      if (prev.waterLogs.some((w) => w.id === entry.id)) return prev;
      return {
        ...prev,
        waterLogs: [...prev.waterLogs, entry],
      };
    });
  }, []);

  const addExerciseLog = useCallback(
    (params: {
      name: string;
      category?: string;
      durationMin: number;
      caloriesBurned: number;
      time?: string;
      date?: string;
    }) => {
      const cleanName = params.name.trim();
      if (!cleanName || params.durationMin <= 0 || params.caloriesBurned < 0) return;
      const entry = {
        id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: params.date ?? selectedDate,
        name: cleanName,
        category: params.category,
        durationMin: Math.round(params.durationMin),
        caloriesBurned: Math.round(params.caloriesBurned),
        time: params.time || getCurrentTimeHHMM(),
      };
      setState((prev) => ({
        ...prev,
        exerciseLogs: [...prev.exerciseLogs, entry],
      }));
    },
    [selectedDate]
  );

  const deleteExerciseLog = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      exerciseLogs: prev.exerciseLogs.filter((e) => e.id !== id),
    }));
  }, []);

  const restoreExerciseLog = useCallback((entry: ExerciseLogEntry) => {
    setState((prev) => {
      if (prev.exerciseLogs.some((e) => e.id === entry.id)) return prev;
      return {
        ...prev,
        exerciseLogs: [...prev.exerciseLogs, entry],
      };
    });
  }, []);

  const toggleAddExerciseToGoal = useCallback(() => {
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        addExerciseCaloriesToGoal: !prev.profile.addExerciseCaloriesToGoal,
      },
    }));
  }, []);

  const addWeightLog = useCallback(
    (params: {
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
    }) => {
      if (!Number.isFinite(params.weightKg) || params.weightKg <= 0) return;
      const cleanOpt1 = (v?: number) =>
        v !== undefined && Number.isFinite(v) && v > 0 ? Math.round(v * 10) / 10 : undefined;
      const cleanOpt0 = (v?: number) =>
        v !== undefined && Number.isFinite(v) && v > 0 ? Math.round(v) : undefined;

      setState((prev) => {
        const cleanWeight = Math.round(params.weightKg * 10) / 10;
        const cleanFat = cleanOpt1(params.bodyFatPct);
        const explicitLean = cleanOpt1(params.leanBodyMassKg);
        const computedLean =
          explicitLean ?? estimateLeanBodyMassKg(cleanWeight, cleanFat);
        const explicitBmi = cleanOpt1(params.bmi);
        const computedBmi =
          explicitBmi ?? calculateBMI(cleanWeight, prev.profile.heightCm).bmi;

        const existingIdx = prev.weightLogs.findIndex((w) => w.date === params.date);
        const nextEntry = {
          id:
            existingIdx >= 0
              ? prev.weightLogs[existingIdx].id
              : `w-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          date: params.date,
          weightKg: cleanWeight,
          waistCm: cleanOpt1(params.waistCm),
          bodyFatPct: cleanFat,
          skeletalMuscleKg: cleanOpt1(params.skeletalMuscleKg),
          visceralFat: cleanOpt0(params.visceralFat),
          bmi: computedBmi,
          bmrKcal: cleanOpt0(params.bmrKcal),
          bodyWaterPct: cleanOpt1(params.bodyWaterPct),
          boneMassKg: cleanOpt1(params.boneMassKg),
          proteinPct: cleanOpt1(params.proteinPct),
          leanBodyMassKg: computedLean,
          note: params.note?.trim() || undefined,
        };

        const nextLogs =
          existingIdx >= 0
            ? prev.weightLogs.map((w, i) => (i === existingIdx ? nextEntry : w))
            : [...prev.weightLogs, nextEntry];

        const latest = nextLogs.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
        return {
          ...prev,
          weightLogs: nextLogs,
          profile: latest ? { ...prev.profile, weightKg: latest.weightKg } : prev.profile,
        };
      });
    },
    []
  );

  const deleteWeightLog = useCallback((id: string) => {
    setState((prev) => {
      const nextLogs = prev.weightLogs.filter((w) => w.id !== id);
      const latest = nextLogs.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
      return {
        ...prev,
        weightLogs: nextLogs,
        profile: latest ? { ...prev.profile, weightKg: latest.weightKg } : prev.profile,
      };
    });
  }, []);

  const saveRecipe = useCallback(
    (params: { id?: string; name: string; servings: number; ingredients: RecipeIngredient[] }) => {
      const cleanName = params.name.trim();
      if (!cleanName || params.ingredients.length === 0) return null;
      const safeServings = Math.max(1, Math.round(params.servings));
      const calc = calculateRecipeNutrition(params.ingredients, safeServings);
      const id = params.id ?? `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const recipe: Recipe = {
        id,
        name: cleanName,
        servings: safeServings,
        ingredients: params.ingredients,
        totalGrams: calc.totalGrams,
        perServing: calc.perServing,
        createdAt: new Date().toISOString(),
      };

      setState((prev) => {
        const exists = prev.recipes.some((r) => r.id === id);
        return {
          ...prev,
          recipes: exists
            ? prev.recipes.map((r) => (r.id === id ? recipe : r))
            : [recipe, ...prev.recipes],
        };
      });
      return recipe;
    },
    []
  );

  const deleteRecipe = useCallback((recipeId: string) => {
    setState((prev) => ({
      ...prev,
      recipes: prev.recipes.filter((r) => r.id !== recipeId),
      favoriteFoodIds: prev.favoriteFoodIds.filter((id) => id !== recipeId),
    }));
  }, []);

  const addMealPlanItem = useCallback(
    (
      date: string,
      params: { food: FoodItem; mealId: string; amount: number; unitId: string }
    ) => {
      const unit =
        params.food.units.find((u) => u.id === params.unitId) ?? params.food.units[0];
      const { gramsTotal, nutrients } = calculateEntryNutrition(params.food, params.amount, unit);
      const newItem: MealPlanItem = {
        id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        mealId: params.mealId,
        foodId: params.food.id,
        foodName: params.food.name,
        amount: params.amount,
        unitId: unit.id,
        unitLabel: unit.label,
        gramsTotal,
        nutrients,
      };

      setState((prev) => {
        const existing = prev.mealPlans[date] ?? [];
        const shouldCacheFood =
          params.food.source === 'openfoodfacts' &&
          !prev.customFoods.some((f) => f.id === params.food.id);
        return {
          ...prev,
          customFoods: shouldCacheFood ? [params.food, ...prev.customFoods] : prev.customFoods,
          mealPlans: {
            ...prev.mealPlans,
            [date]: [...existing, newItem],
          },
        };
      });
    },
    []
  );

  const deleteMealPlanItem = useCallback((date: string, itemId: string) => {
    setState((prev) => {
      const existing = prev.mealPlans[date] ?? [];
      return {
        ...prev,
        mealPlans: {
          ...prev.mealPlans,
          [date]: existing.filter((i) => i.id !== itemId),
        },
      };
    });
  }, []);

  const copyMealPlan = useCallback(
    (params: { fromDate: string; toDate: string; mealId?: string; targetMealId?: string }) => {
      setState((prev) => {
        const sourceItems = prev.mealPlans[params.fromDate] ?? [];
        const cloned = cloneMealPlanItems(sourceItems, {
          mealId: params.mealId,
          targetMealId: params.targetMealId,
        });
        if (cloned.length === 0) return prev;
        const targetExisting = prev.mealPlans[params.toDate] ?? [];
        return {
          ...prev,
          mealPlans: {
            ...prev.mealPlans,
            [params.toDate]: [...targetExisting, ...cloned],
          },
        };
      });
    },
    []
  );

  const applyMealPlanDayToLog = useCallback((date: string, mealId?: string) => {
    setState((prev) => {
      const planned = (prev.mealPlans[date] ?? []).filter(
        (item) => !mealId || item.mealId === mealId
      );
      if (planned.length === 0) return prev;

      const mealTimeMap = new Map(prev.meals.map((m) => [m.id, m.defaultTime]));
      const stamp = Date.now();
      const newLogs: FoodLogEntry[] = planned.map((item, idx) => ({
        id: `log-plan-${stamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        date,
        mealId: item.mealId,
        foodId: item.foodId,
        foodName: item.foodName,
        amount: item.amount,
        unitId: item.unitId,
        unitLabel: item.unitLabel,
        gramsTotal: item.gramsTotal,
        time: mealTimeMap.get(item.mealId) ?? '12:00',
        nutrients: { ...item.nutrients },
        createdAt: new Date().toISOString(),
      }));

      return {
        ...prev,
        foodLogs: [...prev.foodLogs, ...newLogs],
      };
    });
  }, []);

  const copyFoodLogs = useCallback(
    (params: { fromDate: string; toDate: string; mealId?: string; targetMealId?: string }) => {
      setState((prev) => {
        const cloned = cloneFoodLogEntries(prev.foodLogs, params.fromDate, params.toDate, {
          mealId: params.mealId,
          targetMealId: params.targetMealId,
        });
        if (cloned.length === 0) return prev;
        return {
          ...prev,
          foodLogs: [...prev.foodLogs, ...cloned],
        };
      });
    },
    []
  );

  // --- Phase 1: Strength Training & Workout Templates ---

  const startEmptyStrengthSession = useCallback(
    (name = 'Ağırlık Antrenmanı', date?: string) => {
      const targetDate = date ?? selectedDate;
      const newSession: StrengthWorkoutSession = {
        id: `sw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: targetDate,
        name: name.trim() || 'Ağırlık Antrenmanı',
        startedAt: getCurrentTimeHHMM(),
        durationMin: 45,
        exercises: [],
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        strengthSessions: [newSession, ...prev.strengthSessions],
      }));
      return newSession;
    },
    [selectedDate]
  );

  const startStrengthSessionFromTemplate = useCallback(
    (template: WorkoutTemplate, date?: string) => {
      const targetDate = date ?? selectedDate;
      const startedAt = getCurrentTimeHHMM();
      let created: StrengthWorkoutSession | null = null;
      setState((prev) => {
        created = createSessionFromTemplate(template, targetDate, prev.strengthSessions, startedAt);
        return {
          ...prev,
          strengthSessions: [created, ...prev.strengthSessions],
        };
      });
      return created;
    },
    [selectedDate]
  );

  const updateStrengthSession = useCallback(
    (
      sessionId: string,
      updater: (session: StrengthWorkoutSession) => StrengthWorkoutSession
    ) => {
      setState((prev) => ({
        ...prev,
        strengthSessions: prev.strengthSessions.map((s) =>
          s.id === sessionId ? updater(s) : s
        ),
      }));
    },
    []
  );

  const deleteStrengthSession = useCallback((sessionId: string) => {
    setState((prev) => ({
      ...prev,
      strengthSessions: prev.strengthSessions.filter((s) => s.id !== sessionId),
    }));
  }, []);

  const addExerciseToStrengthSession = useCallback(
    (
      sessionId: string,
      exerciseName: string,
      initialWeightKg = 0,
      initialReps = 10
    ) => {
      const clean = exerciseName.trim();
      if (!clean) return;
      const stamp = Date.now();
      const newEx: StrengthExerciseLog = {
        id: `sex-${stamp}-${Math.random().toString(36).slice(2, 5)}`,
        name: clean,
        sets: [
          {
            id: `set-${stamp}-0-${Math.random().toString(36).slice(2, 5)}`,
            weightKg: Math.max(0, initialWeightKg),
            reps: Math.max(1, initialReps),
            completed: false,
          },
        ],
      };
      setState((prev) => ({
        ...prev,
        strengthSessions: prev.strengthSessions.map((s) =>
          s.id === sessionId ? { ...s, exercises: [...s.exercises, newEx] } : s
        ),
      }));
    },
    []
  );

  const removeExerciseFromStrengthSession = useCallback(
    (sessionId: string, exerciseId: string) => {
      setState((prev) => ({
        ...prev,
        strengthSessions: prev.strengthSessions.map((s) =>
          s.id === sessionId
            ? { ...s, exercises: s.exercises.filter((ex) => ex.id !== exerciseId) }
            : s
        ),
      }));
    },
    []
  );

  const addSetToStrengthExercise = useCallback(
    (sessionId: string, exerciseId: string) => {
      setState((prev) => ({
        ...prev,
        strengthSessions: prev.strengthSessions.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            exercises: s.exercises.map((ex) => {
              if (ex.id !== exerciseId) return ex;
              const last = ex.sets[ex.sets.length - 1];
              const nextSet: StrengthSet = {
                id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                weightKg: last ? last.weightKg : 20,
                reps: last ? last.reps : 10,
                completed: false,
              };
              return { ...ex, sets: [...ex.sets, nextSet] };
            }),
          };
        }),
      }));
    },
    []
  );

  const updateStrengthSet = useCallback(
    (
      sessionId: string,
      exerciseId: string,
      setId: string,
      updates: Partial<Pick<StrengthSet, 'weightKg' | 'reps' | 'completed'>>
    ) => {
      setState((prev) => ({
        ...prev,
        strengthSessions: prev.strengthSessions.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            exercises: s.exercises.map((ex) => {
              if (ex.id !== exerciseId) return ex;
              return {
                ...ex,
                sets: ex.sets.map((st) =>
                  st.id === setId ? { ...st, ...updates } : st
                ),
              };
            }),
          };
        }),
      }));
    },
    []
  );

  const removeStrengthSet = useCallback(
    (sessionId: string, exerciseId: string, setId: string) => {
      setState((prev) => ({
        ...prev,
        strengthSessions: prev.strengthSessions.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            exercises: s.exercises.map((ex) =>
              ex.id === exerciseId
                ? { ...ex, sets: ex.sets.filter((st) => st.id !== setId) }
                : ex
            ),
          };
        }),
      }));
    },
    []
  );

  const saveWorkoutTemplate = useCallback(
    (name: string, exercises: Omit<WorkoutTemplateExercise, 'id'>[]) => {
      const cleanName = name.trim();
      const validEx = exercises.filter((e) => e.name.trim().length > 0);
      if (!cleanName || validEx.length === 0) return null;
      const stamp = Date.now();
      const tpl: WorkoutTemplate = {
        id: `wt-${stamp}-${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        exercises: validEx.map((e, idx) => ({
          id: `wte-${stamp}-${idx}`,
          name: e.name.trim(),
          defaultSets: Math.max(1, Math.round(e.defaultSets || 3)),
          defaultReps: Math.max(1, Math.round(e.defaultReps || 10)),
          defaultWeightKg: Math.max(0, Number(e.defaultWeightKg) || 0),
        })),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        workoutTemplates: [tpl, ...prev.workoutTemplates],
      }));
      return tpl;
    },
    []
  );

  const deleteWorkoutTemplate = useCallback((templateId: string) => {
    setState((prev) => ({
      ...prev,
      workoutTemplates: prev.workoutTemplates.filter((t) => t.id !== templateId),
    }));
  }, []);

  // --- Phase 2: Carb Cycling Override, Supplements, Intermittent Fasting ---

  const setDayTypeOverride = useCallback((date: string, mode: 'training' | 'rest' | 'auto') => {
    setState((prev) => {
      const next = { ...prev.dayTypeOverrides };
      if (mode === 'auto') {
        delete next[date];
      } else {
        next[date] = mode;
      }
      return { ...prev, dayTypeOverrides: next };
    });
  }, []);

  const addSupplement = useCallback((name: string, dosage: string, timeHint?: string) => {
    const cleanName = name.trim();
    if (!cleanName) return null;
    const item: SupplementDefinition = {
      id: `sup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      dosage: dosage.trim() || '1 porsiyon',
      timeHint: timeHint?.trim() || undefined,
    };
    setState((prev) => ({
      ...prev,
      supplements: [...prev.supplements, item],
    }));
    return item;
  }, []);

  const deleteSupplement = useCallback((supplementId: string) => {
    setState((prev) => {
      const nextLogs: Record<string, string[]> = {};
      for (const [dateKey, ids] of Object.entries(prev.supplementLogs)) {
        nextLogs[dateKey] = ids.filter((id) => id !== supplementId);
      }
      return {
        ...prev,
        supplements: prev.supplements.filter((s) => s.id !== supplementId),
        supplementLogs: nextLogs,
      };
    });
  }, []);

  const toggleSupplementForDate = useCallback(
    (supplementId: string, date?: string) => {
      const targetDate = date ?? selectedDate;
      setState((prev) => {
        const current = prev.supplementLogs[targetDate] ?? [];
        const exists = current.includes(supplementId);
        return {
          ...prev,
          supplementLogs: {
            ...prev.supplementLogs,
            [targetDate]: exists
              ? current.filter((id) => id !== supplementId)
              : [...current, supplementId],
          },
        };
      });
    },
    [selectedDate]
  );

  const updateFastingConfig = useCallback((updates: Partial<FastingConfig>) => {
    setState((prev) => ({
      ...prev,
      fasting: {
        ...prev.fasting,
        ...updates,
      },
    }));
  }, []);

  // --- Phase 3: Caffeine Tracking ---

  const addCaffeineLog = useCallback(
    (params: { name: string; amountMg: number; time?: string; date?: string }) => {
      const safeMg = Math.round(params.amountMg);
      if (!Number.isFinite(safeMg) || safeMg <= 0) return null;
      const entry: CaffeineLogEntry = {
        id: `caf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        date: params.date ?? selectedDate,
        name: params.name.trim() || 'Kafein',
        amountMg: safeMg,
        time: params.time || getCurrentTimeHHMM(),
      };
      setState((prev) => ({
        ...prev,
        caffeineLogs: [...prev.caffeineLogs, entry],
      }));
      return entry;
    },
    [selectedDate]
  );

  const deleteCaffeineLog = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      caffeineLogs: prev.caffeineLogs.filter((c) => c.id !== id),
    }));
  }, []);

  const restoreCaffeineLog = useCallback((entry: CaffeineLogEntry) => {
    setState((prev) => {
      if (prev.caffeineLogs.some((c) => c.id === entry.id)) return prev;
      return {
        ...prev,
        caffeineLogs: [...prev.caffeineLogs, entry],
      };
    });
  }, []);

  const updateProfile = useCallback((profile: UserProfile) => {
    setState((prev) => ({ ...prev, profile }));
  }, []);

  const updateGoals = useCallback((goals: NutritionGoals) => {
    setState((prev) => ({ ...prev, goals }));
  }, []);

  const importFullState = useCallback((imported: AppDataState) => {
    setState({ ...imported, theme: 'dark' });
  }, []);

  const resetToDemoData = useCallback(() => {
    const fresh = createInitialAppState();
    setState({ ...fresh, theme: 'dark' });
    setSelectedDate(formatDateKey(new Date()));
  }, []);

  return {
    state,
    selectedDate,
    setSelectedDate,
    allLocalFoods,
    sortedMeals,
    selectedDateLogs,
    frequentIds,
    recentIds,
    setTheme,
    addFoodLog,
    addQuickCalorieLog,
    updateFoodLog,
    deleteFoodLog,
    restoreFoodLog,
    saveMealTemplate,
    deleteMealTemplate,
    applyMealTemplate,
    addCustomFood,
    deleteCustomFood,
    toggleFavoriteFood,
    addCustomMeal,
    renameMeal,
    deleteCustomMeal,
    addWaterLog,
    deleteWaterLog,
    restoreWaterLog,
    addExerciseLog,
    deleteExerciseLog,
    restoreExerciseLog,
    toggleAddExerciseToGoal,
    // Phase 1
    startEmptyStrengthSession,
    startStrengthSessionFromTemplate,
    updateStrengthSession,
    deleteStrengthSession,
    addExerciseToStrengthSession,
    removeExerciseFromStrengthSession,
    addSetToStrengthExercise,
    updateStrengthSet,
    removeStrengthSet,
    saveWorkoutTemplate,
    deleteWorkoutTemplate,
    // Phase 2
    setDayTypeOverride,
    addSupplement,
    deleteSupplement,
    toggleSupplementForDate,
    updateFastingConfig,
    // Phase 3
    addCaffeineLog,
    deleteCaffeineLog,
    restoreCaffeineLog,
    // Existing
    addWeightLog,
    deleteWeightLog,
    saveRecipe,
    deleteRecipe,
    addMealPlanItem,
    deleteMealPlanItem,
    copyMealPlan,
    applyMealPlanDayToLog,
    copyFoodLogs,
    updateProfile,
    updateGoals,
    importFullState,
    resetToDemoData,
  };
}
