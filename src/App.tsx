import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarRange,
  ChefHat,
  Plus,
  RotateCcw,
  Scale,
  ScanBarcode,
  SlidersHorizontal,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { CustomFoodModal } from './components/CustomFoodModal';
import { DashboardView } from './components/DashboardView';
import { ExerciseView } from './components/ExerciseView';
import { FoodLibraryView } from './components/FoodLibraryView';
import { GoalsSettingsView } from './components/GoalsSettingsView';
import { MealPlannerView } from './components/MealPlannerView';
import { QuickAddFoodModal } from './components/QuickAddFoodModal';
import { RecipeBuilderView } from './components/RecipeBuilderView';
import { ReportsView } from './components/ReportsView';
import { RestTimerWidget } from './components/RestTimerWidget';
import { WeightView } from './components/WeightView';
import { useNutritionStore } from './store/useNutritionStore';
import type { FoodItem } from './types/nutrition';
import { getSmartDefaultMealId } from './utils/calculations';

type ActiveView =
  | 'dashboard'
  | 'planner'
  | 'recipes'
  | 'foods'
  | 'exercise'
  | 'weight'
  | 'reports'
  | 'goals';

const DESKTOP_NAV_ITEMS: Array<{ id: ActiveView; label: string; icon: typeof CalendarDays }> = [
  { id: 'dashboard', label: 'Günlük', icon: CalendarDays },
  { id: 'planner', label: 'Planlayıcı', icon: CalendarRange },
  { id: 'recipes', label: 'Tarifler', icon: ChefHat },
  { id: 'foods', label: 'Besinler', icon: BookOpen },
  { id: 'exercise', label: 'Egzersiz', icon: Activity },
  { id: 'weight', label: 'Kilo', icon: Scale },
  { id: 'reports', label: 'Raporlar', icon: BarChart3 },
  { id: 'goals', label: 'Hedefler', icon: SlidersHorizontal },
];

export default function App() {
  const store = useNutritionStore();
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');

  // Quick Add Modal state (shared between Daily Log & Weekly Meal Planner)
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddMode, setQuickAddMode] = useState<'log' | 'plan'>('log');
  const [quickAddPlanDate, setQuickAddPlanDate] = useState<string>('');
  const [quickAddMealId, setQuickAddMealId] = useState<string>(() =>
    getSmartDefaultMealId(store.sortedMeals)
  );
  const [quickAddInitialFood, setQuickAddInitialFood] = useState<FoodItem | null>(null);

  // Custom Food Modal state
  const [customFoodOpen, setCustomFoodOpen] = useState(false);
  const [customFoodPrefill, setCustomFoodPrefill] = useState('');
  const [customFoodBarcode, setCustomFoodBarcode] = useState('');

  // Barcode Scanner Modal state
  const [barcodeOpen, setBarcodeOpen] = useState(false);

  // Rest Timer trigger counter (auto-starts floating 90s countdown when a set is checked off)
  const [restTimerTrigger, setRestTimerTrigger] = useState(0);

  // 4-second Undo Toast state for deleted food, water, or exercise entries
  const [undoToast, setUndoToast] = useState<{
    id: number;
    message: string;
    onUndo: () => void;
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showUndoToast = useCallback((message: string, onUndo: () => void) => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
    }
    const toastId = Date.now();
    setUndoToast({ id: toastId, message, onUndo });
    undoTimerRef.current = setTimeout(() => {
      setUndoToast((curr) => (curr?.id === toastId ? null : curr));
      undoTimerRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const handleDeleteFoodWithUndo = (entryId: string) => {
    const target = store.state.foodLogs.find((e) => e.id === entryId);
    store.deleteFoodLog(entryId);
    if (target) {
      showUndoToast(`${target.foodName} silindi`, () => store.restoreFoodLog(target));
    }
  };

  const handleDeleteWaterWithUndo = (waterId: string) => {
    const target = store.state.waterLogs.find((w) => w.id === waterId);
    store.deleteWaterLog(waterId);
    if (target) {
      showUndoToast(`${target.amountMl} ml su kaydı silindi`, () => store.restoreWaterLog(target));
    }
  };

  const handleDeleteExerciseWithUndo = (exerciseId: string) => {
    const target = store.state.exerciseLogs.find((ex) => ex.id === exerciseId);
    store.deleteExerciseLog(exerciseId);
    if (target) {
      showUndoToast(`${target.name} silindi`, () => store.restoreExerciseLog(target));
    }
  };

  const openQuickAddForMeal = (mealId: string) => {
    setQuickAddMode('log');
    setQuickAddMealId(mealId);
    setQuickAddInitialFood(null);
    setQuickAddOpen(true);
  };

  const openQuickAddForPlan = (date: string, mealId: string) => {
    setQuickAddMode('plan');
    setQuickAddPlanDate(date);
    setQuickAddMealId(mealId);
    setQuickAddInitialFood(null);
    setQuickAddOpen(true);
  };

  const openQuickAddWithFood = (food: FoodItem) => {
    setQuickAddMode('log');
    setQuickAddMealId(getSmartDefaultMealId(store.sortedMeals));
    setQuickAddInitialFood(food);
    setQuickAddOpen(true);
  };

  const handleOpenCreateCustom = (prefillName = '', prefillBarcode = '') => {
    setCustomFoodPrefill(prefillName);
    setCustomFoodBarcode(prefillBarcode);
    setCustomFoodOpen(true);
  };

  const burnedToday = store.state.exerciseLogs
    .filter((e) => e.date === store.selectedDate)
    .reduce((sum, e) => sum + e.caloriesBurned, 0);

  const viewTitleMap: Record<ActiveView, string> = {
    dashboard: 'Günlük Beslenme',
    planner: 'Haftalık Öğün Planlayıcı',
    recipes: 'Tarif Oluşturucu',
    foods: 'Besin Kütüphanesi',
    exercise: 'Egzersiz Takibi',
    weight: 'Kilo ve Ölçüm Takibi',
    reports: 'Raporlar ve Analiz',
    goals: 'Hedefler ve Profil',
  };

  const handleSelectView = (view: ActiveView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // Mobile 5-tab groupings for crisp thumb-zone ergonomics
  const isMobilePlanGroup = activeView === 'planner' || activeView === 'recipes';
  const isMobileTrackGroup =
    activeView === 'exercise' || activeView === 'weight' || activeView === 'reports';

  return (
    <div className="min-h-screen flex bg-[#0F1115] text-[#F5F5F5]">
      {/* Desktop Sidebar (240px) */}
      <aside className="hidden md:flex md:flex-col md:w-60 md:shrink-0 border-r border-slate-800 bg-[#14171D] sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-800">
          <button
            type="button"
            onClick={() => handleSelectView('dashboard')}
            className="text-lg font-semibold tracking-tight text-[#F5F5F5] whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
            Denge
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Ana menü">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full h-10 px-3 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-400 font-medium'
                    : 'text-slate-300 hover:bg-white/[0.05] hover:text-[#F5F5F5]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="px-2">
            <p className="text-xs text-slate-400">Günlük Hedef</p>
            <p className="text-sm font-semibold tabular-nums text-[#F5F5F5] mt-0.5">
              {store.state.goals.dailyCalories} kcal
            </p>
            <p className="text-[11px] tabular-nums text-slate-400">
              P {store.state.goals.macros.proteinG}g · K {store.state.goals.macros.carbsG}g · Y {store.state.goals.macros.fatG}g
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-8">
        {/* Top Bar (Compact 56px mobile / 64px desktop) */}
        <header className="sticky top-0 z-30 h-14 md:h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-[#14171D]/92 backdrop-blur-md border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <span className="md:hidden text-base font-semibold tracking-tight text-[#F5F5F5] whitespace-nowrap shrink-0 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
              Denge
            </span>
            <h1 className="hidden md:block text-base font-semibold text-[#F5F5F5] truncate">
              {viewTitleMap[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBarcodeOpen(true)}
              aria-label="Barkod tara"
              className="h-10 md:h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#1C1F26] text-slate-200 hover:bg-[#252933] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanBarcode className="w-4 h-4" />
              <span className="hidden sm:inline">Barkod</span>
            </button>

            <button
              type="button"
              onClick={() => openQuickAddForMeal(getSmartDefaultMealId(store.sortedMeals))}
              className="h-10 md:h-9 px-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-[#0B120E] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Besin Ekle
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
          {/* Mobile Sub-navigation Switches for Grouped Sections */}
          {isMobilePlanGroup && (
            <div className="md:hidden mb-4 grid grid-cols-2 p-1 rounded-lg bg-[#1C1F26] border border-slate-800 gap-1">
              <button
                type="button"
                onClick={() => handleSelectView('planner')}
                className={`h-9 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeView === 'planner'
                    ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs font-semibold'
                    : 'text-slate-400 hover:text-[#F5F5F5]'
                }`}
              >
                Öğün Planlayıcı
              </button>
              <button
                type="button"
                onClick={() => handleSelectView('recipes')}
                className={`h-9 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeView === 'recipes'
                    ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs font-semibold'
                    : 'text-slate-400 hover:text-[#F5F5F5]'
                }`}
              >
                Tarif Oluşturucu
              </button>
            </div>
          )}

          {isMobileTrackGroup && (
            <div className="md:hidden mb-4 grid grid-cols-3 p-1 rounded-lg bg-[#1C1F26] border border-slate-800 gap-1">
              <button
                type="button"
                onClick={() => handleSelectView('exercise')}
                className={`h-9 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeView === 'exercise'
                    ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs font-semibold'
                    : 'text-slate-400 hover:text-[#F5F5F5]'
                }`}
              >
                Egzersiz
              </button>
              <button
                type="button"
                onClick={() => handleSelectView('weight')}
                className={`h-9 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeView === 'weight'
                    ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs font-semibold'
                    : 'text-slate-400 hover:text-[#F5F5F5]'
                }`}
              >
                Kilo
              </button>
              <button
                type="button"
                onClick={() => handleSelectView('reports')}
                className={`h-9 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeView === 'reports'
                    ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs font-semibold'
                    : 'text-slate-400 hover:text-[#F5F5F5]'
                }`}
              >
                Raporlar
              </button>
            </div>
          )}

          {activeView === 'dashboard' && (
            <DashboardView
              selectedDate={store.selectedDate}
              onSelectDate={store.setSelectedDate}
              meals={store.sortedMeals}
              entries={store.selectedDateLogs}
              allFoodLogs={store.state.foodLogs}
              goals={store.state.goals}
              waterLogs={store.state.waterLogs}
              exerciseLogs={store.state.exerciseLogs}
              burnedCalories={burnedToday}
              addExerciseCaloriesToGoal={store.state.profile.addExerciseCaloriesToGoal}
              onAddWater={store.addWaterLog}
              onDeleteWater={handleDeleteWaterWithUndo}
              onToggleAddExerciseToGoal={store.toggleAddExerciseToGoal}
              onOpenExercisePage={() => handleSelectView('exercise')}
              onOpenAddFood={openQuickAddForMeal}
              onUpdateEntry={store.updateFoodLog}
              onDeleteEntry={handleDeleteFoodWithUndo}
              onAddCustomMeal={store.addCustomMeal}
              onSaveMealTemplate={store.saveMealTemplate}
              onCopyFoodLogs={store.copyFoodLogs}
            />
          )}

          {activeView === 'planner' && (
            <MealPlannerView
              meals={store.sortedMeals}
              mealPlans={store.state.mealPlans}
              goals={store.state.goals}
              onOpenAddPlanItem={openQuickAddForPlan}
              onDeletePlanItem={store.deleteMealPlanItem}
              onCopyPlan={store.copyMealPlan}
              onApplyPlanToLog={store.applyMealPlanDayToLog}
            />
          )}

          {activeView === 'recipes' && (
            <RecipeBuilderView
              recipes={store.state.recipes}
              allFoods={store.allLocalFoods}
              onSaveRecipe={store.saveRecipe}
              onDeleteRecipe={store.deleteRecipe}
              onQuickLogRecipe={openQuickAddWithFood}
            />
          )}

          {activeView === 'foods' && (
            <FoodLibraryView
              localFoods={store.allLocalFoods}
              favoriteFoodIds={store.state.favoriteFoodIds}
              onToggleFavorite={store.toggleFavoriteFood}
              onDeleteCustomFood={store.deleteCustomFood}
              onQuickLogFood={openQuickAddWithFood}
              onOpenCreateCustom={(prefill) => handleOpenCreateCustom(prefill, '')}
            />
          )}

          {activeView === 'exercise' && (
            <ExerciseView
              selectedDate={store.selectedDate}
              onSelectDate={store.setSelectedDate}
              exerciseLogs={store.state.exerciseLogs}
              strengthSessions={store.state.strengthSessions}
              workoutTemplates={store.state.workoutTemplates}
              userWeightKg={store.state.profile.weightKg}
              addExerciseCaloriesToGoal={store.state.profile.addExerciseCaloriesToGoal}
              onToggleAddExerciseToGoal={store.toggleAddExerciseToGoal}
              onAddExercise={store.addExerciseLog}
              onDeleteExercise={handleDeleteExerciseWithUndo}
              onStartEmptyStrengthSession={store.startEmptyStrengthSession}
              onStartStrengthFromTemplate={store.startStrengthSessionFromTemplate}
              onDeleteStrengthSession={store.deleteStrengthSession}
              onAddStrengthExercise={store.addExerciseToStrengthSession}
              onRemoveStrengthExercise={store.removeExerciseFromStrengthSession}
              onAddStrengthSet={store.addSetToStrengthExercise}
              onUpdateStrengthSet={store.updateStrengthSet}
              onRemoveStrengthSet={store.removeStrengthSet}
              onSaveWorkoutTemplate={store.saveWorkoutTemplate}
              onDeleteWorkoutTemplate={store.deleteWorkoutTemplate}
              onTriggerRestTimer={() => setRestTimerTrigger((n) => n + 1)}
            />
          )}

          {activeView === 'weight' && (
            <WeightView
              weightLogs={store.state.weightLogs}
              currentWeightKg={store.state.profile.weightKg}
              targetWeightKg={store.state.profile.targetWeightKg}
              heightCm={store.state.profile.heightCm}
              gender={store.state.profile.gender}
              onAddWeightLog={store.addWeightLog}
              onDeleteWeightLog={store.deleteWeightLog}
              onUpdateTargetWeight={(targetWeightKg) =>
                store.updateProfile({ ...store.state.profile, targetWeightKg })
              }
            />
          )}

          {activeView === 'reports' && (
            <ReportsView state={store.state} meals={store.sortedMeals} />
          )}

          {activeView === 'goals' && (
            <GoalsSettingsView
              state={store.state}
              meals={store.sortedMeals}
              onUpdateProfile={store.updateProfile}
              onUpdateGoals={store.updateGoals}
              onAddCustomMeal={store.addCustomMeal}
              onDeleteCustomMeal={store.deleteCustomMeal}
              onImportState={store.importFullState}
              onResetDemo={store.resetToDemoData}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (5 ergonomic thumb-zone tabs, 56px height) */}
      <nav
        aria-label="Alt navigasyon"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#14171D]/95 backdrop-blur-md border-t border-slate-800 grid grid-cols-5"
      >
        {[
          { id: 'dashboard' as const, label: 'Günlük', icon: CalendarDays, active: activeView === 'dashboard' },
          { id: 'planner' as const, label: 'Planla', icon: CalendarRange, active: isMobilePlanGroup },
          { id: 'foods' as const, label: 'Besinler', icon: BookOpen, active: activeView === 'foods' },
          { id: 'exercise' as const, label: 'Takip', icon: Activity, active: isMobileTrackGroup },
          { id: 'goals' as const, label: 'Hedefler', icon: SlidersHorizontal, active: activeView === 'goals' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectView(item.id)}
              aria-current={item.active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                item.active
                  ? 'text-emerald-400 font-semibold'
                  : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <QuickAddFoodModal
        isOpen={quickAddOpen}
        initialMealId={quickAddMealId}
        initialFood={quickAddInitialFood}
        meals={store.sortedMeals}
        localFoods={store.allLocalFoods}
        favoriteFoodIds={store.state.favoriteFoodIds}
        frequentIds={store.frequentIds}
        recentIds={store.recentIds}
        mealTemplates={store.state.mealTemplates}
        modalTitle={quickAddMode === 'plan' ? `Plana Ekle (${quickAddPlanDate})` : 'Besin Ekle'}
        submitLabel={quickAddMode === 'plan' ? 'Plana Ekle' : 'Günlüğe Ekle'}
        hideTime={quickAddMode === 'plan'}
        onClose={() => setQuickAddOpen(false)}
        onLogFood={(params) => {
          if (quickAddMode === 'plan') {
            store.addMealPlanItem(quickAddPlanDate, {
              food: params.food,
              mealId: params.mealId,
              amount: params.amount,
              unitId: params.unitId,
            });
          } else {
            store.addFoodLog(params);
          }
        }}
        onLogQuickCalorie={
          quickAddMode === 'log'
            ? (params) => {
                store.addQuickCalorieLog(params);
              }
            : undefined
        }
        onApplyTemplate={
          quickAddMode === 'log'
            ? (params) => {
                store.applyMealTemplate(params);
              }
            : undefined
        }
        onDeleteTemplate={quickAddMode === 'log' ? store.deleteMealTemplate : undefined}
        onToggleFavorite={store.toggleFavoriteFood}
        onOpenCreateCustom={(prefill) => {
          setQuickAddOpen(false);
          handleOpenCreateCustom(prefill, '');
        }}
        onOpenBarcode={() => {
          setQuickAddOpen(false);
          setBarcodeOpen(true);
        }}
      />

      {customFoodOpen && (
        <CustomFoodModal
          isOpen={customFoodOpen}
          initialName={customFoodPrefill}
          initialBarcode={customFoodBarcode}
          onClose={() => setCustomFoodOpen(false)}
          onSave={(foodInput) => {
            const created = store.addCustomFood(foodInput);
            openQuickAddWithFood(created);
          }}
        />
      )}

      <BarcodeScannerModal
        isOpen={barcodeOpen}
        localFoods={store.allLocalFoods}
        onClose={() => setBarcodeOpen(false)}
        onFoodFound={(food) => openQuickAddWithFood(food)}
        onCreateCustomWithBarcode={(barcode) => handleOpenCreateCustom('', barcode)}
      />

      {/* Floating Compact Rest Timer (Phase 1) */}
      <RestTimerWidget triggerKey={restTimerTrigger} defaultDurationSec={90} />

      {/* 4-Second Undo Toast Notification */}
      <AnimatePresence>
        {undoToast && (
          <motion.div
            key={undoToast.id}
            role="status"
            aria-live="polite"
            data-testid="undo-toast"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-16 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md px-4 py-3 rounded-xl bg-[#1C1F26] border border-slate-700 shadow-2xl flex items-center justify-between gap-3"
          >
            <span className="text-xs sm:text-sm font-medium text-[#F5F5F5] truncate">
              {undoToast.message}
            </span>
            <button
              type="button"
              onClick={() => {
                if (undoTimerRef.current) {
                  clearTimeout(undoTimerRef.current);
                  undoTimerRef.current = null;
                }
                undoToast.onUndo();
                setUndoToast(null);
              }}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Geri Al
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
