import { useState, type FormEvent } from 'react';
import {
  Apple,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Copy,
  Dumbbell,
  Flame,
  Moon,
  Pencil,
  Plus,
  Sun,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  ExerciseLogEntry,
  FoodLogEntry,
  MealCategory,
  NutritionGoals,
  WaterLogEntry,
} from '../types/nutrition';
import {
  calculateDailySummary,
  calculateWeeklyCalorieBalance,
  shiftDateKey,
} from '../utils/calculations';
import { calculateDailyExerciseSummary } from '../utils/stage2Calculations';
import { DateStrip } from './DateStrip';
import { WaterTrackerCard } from './WaterTrackerCard';

interface DashboardViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  meals: MealCategory[];
  entries: FoodLogEntry[];
  allFoodLogs: FoodLogEntry[];
  goals: NutritionGoals;
  waterLogs: WaterLogEntry[];
  exerciseLogs: ExerciseLogEntry[];
  burnedCalories: number;
  addExerciseCaloriesToGoal: boolean;
  onAddWater: (amountMl: number) => void;
  onDeleteWater: (id: string) => void;
  onToggleAddExerciseToGoal: () => void;
  onOpenExercisePage: () => void;
  onOpenAddFood: (mealId: string) => void;
  onUpdateEntry: (entryId: string, updates: { amount?: number; time?: string; mealId?: string }) => void;
  onDeleteEntry: (entryId: string) => void;
  onAddCustomMeal: (name: string, defaultTime: string) => void;
  onSaveMealTemplate: (name: string, entries: FoodLogEntry[]) => void;
  onCopyFoodLogs: (params: {
    fromDate: string;
    toDate: string;
    mealId?: string;
    targetMealId?: string;
  }) => void;
}

function getMealVisual(meal: MealCategory): {
  Icon: typeof Coffee;
  badgeClass: string;
} {
  const lower = `${meal.id} ${meal.name}`.toLocaleLowerCase('tr-TR');
  if (meal.id === 'breakfast' || lower.includes('kahvaltı')) {
    return {
      Icon: Coffee,
      badgeClass:
        'bg-amber-500/10 border-amber-500/20 text-amber-400',
    };
  }
  if (meal.id === 'lunch' || lower.includes('öğle')) {
    return {
      Icon: Sun,
      badgeClass:
        'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
    };
  }
  if (meal.id === 'dinner' || lower.includes('akşam') || lower.includes('gece')) {
    return {
      Icon: Moon,
      badgeClass:
        'bg-indigo-500/10 border-indigo-500/20 text-indigo-400',
    };
  }
  if (meal.id === 'snack' || lower.includes('ara öğün') || lower.includes('atıştırma')) {
    return {
      Icon: Apple,
      badgeClass:
        'bg-orange-500/10 border-orange-500/20 text-orange-400',
    };
  }
  if (lower.includes('antrenman') || lower.includes('spor') || lower.includes('workout')) {
    return {
      Icon: Dumbbell,
      badgeClass:
        'bg-violet-500/10 border-violet-500/20 text-violet-400',
    };
  }
  return {
    Icon: Utensils,
    badgeClass:
      'bg-teal-500/10 border-teal-500/20 text-teal-400',
  };
}

function MacroProgressRow({
  label,
  current,
  target,
  barColor,
}: {
  label: string;
  current: number;
  target: number;
  barColor: string;
}) {
  const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
  const isOver = target > 0 && current > target;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-slate-200">{label}</span>
        <span className="tabular-nums text-slate-300">
          <strong className={isOver ? 'text-red-400 font-semibold' : 'text-[#F5F5F5] font-semibold'}>
            {current}
          </strong>{' '}
          / {target} g
          <span className="text-slate-400 ml-1.5">
            {isOver ? `(+${Math.round((current - target) * 10) / 10}g aşım)` : `%${pct}`}
          </span>
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${isOver ? 'bg-red-500' : barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function DashboardView({
  selectedDate,
  onSelectDate,
  meals,
  entries,
  allFoodLogs,
  goals,
  waterLogs,
  exerciseLogs,
  burnedCalories,
  addExerciseCaloriesToGoal,
  onAddWater,
  onDeleteWater,
  onToggleAddExerciseToGoal,
  onOpenExercisePage,
  onOpenAddFood,
  onUpdateEntry,
  onDeleteEntry,
  onAddCustomMeal,
  onSaveMealTemplate,
  onCopyFoodLogs,
}: DashboardViewProps) {
  const [showMicros, setShowMicros] = useState(false);
  // Default collapsed state: all meals and exercise start closed for a clean, uncluttered dashboard
  const [expandedMealIds, setExpandedMealIds] = useState<Set<string>>(() => new Set());
  const [exerciseExpanded, setExerciseExpanded] = useState(false);

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editTime, setEditTime] = useState('');

  const [addingMeal, setAddingMeal] = useState(false);
  const [newMealName, setNewMealName] = useState('');
  const [newMealTime, setNewMealTime] = useState('21:30');

  const [savingTemplateMealId, setSavingTemplateMealId] = useState<string | null>(null);
  const [templateNameDraft, setTemplateNameDraft] = useState('');

  const [copyPrompt, setCopyPrompt] = useState<{
    mode: 'day' | 'meal';
    mealId?: string;
    mealName?: string;
  } | null>(null);
  const [copyToDate, setCopyToDate] = useState(() => shiftDateKey(selectedDate, 1));
  const [copyNotice, setCopyNotice] = useState('');

  const summary = calculateDailySummary(
    entries,
    meals,
    goals.dailyCalories,
    burnedCalories,
    addExerciseCaloriesToGoal
  );
  const weeklyBalance = calculateWeeklyCalorieBalance(
    allFoodLogs,
    exerciseLogs,
    selectedDate,
    goals.dailyCalories,
    addExerciseCaloriesToGoal
  );
  const exerciseSummary = calculateDailyExerciseSummary(exerciseLogs, selectedDate);

  const isOverCalories = summary.remainingCalories < 0;
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - summary.calorieProgressPct / 100);

  const toggleMealExpanded = (mealId: string) => {
    setExpandedMealIds((prev) => {
      const next = new Set(prev);
      if (next.has(mealId)) next.delete(mealId);
      else next.add(mealId);
      return next;
    });
  };

  const startEditEntry = (entry: FoodLogEntry) => {
    setEditingEntryId(entry.id);
    setEditAmount(String(entry.amount));
    setEditTime(entry.time);
  };

  const commitEditEntry = (entryId: string) => {
    const parsed = parseFloat(editAmount);
    if (Number.isFinite(parsed) && parsed > 0) {
      onUpdateEntry(entryId, { amount: parsed, time: editTime });
    }
    setEditingEntryId(null);
  };

  const handleAddMealSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newMealName.trim()) return;
    onAddCustomMeal(newMealName, newMealTime);
    setNewMealName('');
    setAddingMeal(false);
  };

  return (
    <div className="space-y-6">
      <DateStrip selectedDate={selectedDate} onSelectDate={onSelectDate} />

      {/* Focal Anchor: Daily Energy & Macro Summary */}
      <section
        aria-label="Günlük kalori ve makro özeti"
        className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 sm:p-6"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Calorie Ring + Breakdown */}
          <div className="lg:col-span-5 flex items-center gap-5 sm:gap-6">
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg className="w-32 h-32 -rotate-90" viewBox="0 0 132 132" aria-hidden="true">
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="10"
                  className="stroke-slate-800"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className={`transition-all duration-300 ${
                    isOverCalories
                      ? 'stroke-red-500'
                      : 'stroke-emerald-400'
                  }`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span
                  data-testid="remaining-calories"
                  className={`text-2xl font-semibold tabular-nums leading-none ${
                    isOverCalories
                      ? 'text-red-400'
                      : 'text-[#F5F5F5]'
                  }`}
                >
                  {Math.abs(summary.remainingCalories)}
                </span>
                <span className="text-[11px] font-medium text-slate-400 mt-1">
                  {isOverCalories ? 'kcal aşım' : 'kcal kaldı'}
                </span>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-3">
              <div>
                <p className="text-xs text-slate-400">Günlük Kalori Dengesi</p>
                <p className="text-lg font-semibold tabular-nums text-[#F5F5F5] mt-0.5">
                  <span data-testid="consumed-calories">{summary.totals.calories}</span>
                  <span className="text-sm font-normal text-slate-400">
                    {' '}/ {summary.effectiveGoalCalories} kcal
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400 truncate">Alınan</p>
                  <p className="text-sm font-semibold tabular-nums text-[#F5F5F5]">
                    {summary.totals.calories}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400 truncate">Yakılan</p>
                  <p className="text-sm font-semibold tabular-nums text-[#F5F5F5]">
                    {summary.burnedCalories}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400 truncate">İlerleme</p>
                  <p className="text-sm font-semibold tabular-nums text-emerald-400">
                    %{summary.calorieProgressPct}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Macro Progress Bars */}
          <div className="lg:col-span-7 lg:pl-6 lg:border-l border-slate-800 space-y-3.5">
            <MacroProgressRow
              label="Karbonhidrat"
              current={summary.totals.carbs}
              target={goals.macros.carbsG}
              barColor="bg-amber-400"
            />
            <MacroProgressRow
              label="Protein"
              current={summary.totals.protein}
              target={goals.macros.proteinG}
              barColor="bg-emerald-400"
            />
            <MacroProgressRow
              label="Yağ"
              current={summary.totals.fat}
              target={goals.macros.fatG}
              barColor="bg-blue-400"
            />
          </div>
        </div>

        {/* Micronutrient Detail Row */}
        <div className="mt-5 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setShowMicros((v) => !v)}
            aria-expanded={showMicros}
            className="flex items-center justify-between w-full text-left text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            <span>Mikro Besin Takibi (Lif, Şeker, Doymuş Yağ, Sodyum)</span>
            {showMicros ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showMicros && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-3.5">
              {[
                { label: 'Lif', val: summary.totals.fiber, target: goals.micros.fiberG, unit: 'g', isLimit: false },
                { label: 'Şeker', val: summary.totals.sugar, target: goals.micros.sugarG, unit: 'g', isLimit: true },
                { label: 'Doymuş Yağ', val: summary.totals.saturatedFat, target: goals.micros.saturatedFatG, unit: 'g', isLimit: true },
                { label: 'Sodyum', val: summary.totals.sodium, target: goals.micros.sodiumMg, unit: 'mg', isLimit: true },
              ].map((m) => {
                const pct = m.target > 0 ? Math.min(100, Math.round((m.val / m.target) * 100)) : 0;
                const overLimit = m.isLimit && m.val > m.target;
                return (
                  <div key={m.label} className="space-y-1">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="text-slate-400">{m.label}</span>
                      <span className="tabular-nums text-slate-300">
                        <span className={overLimit ? 'text-red-400 font-semibold' : 'font-medium text-[#F5F5F5]'}>
                          {m.val}
                        </span>
                        <span className="text-slate-400"> / {m.target}{m.unit}</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          overLimit ? 'bg-red-500' : 'bg-slate-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 7-Day Rolling Weekly Calorie Balance Row */}
        <div
          data-testid="weekly-calorie-balance"
          className="mt-4 pt-3.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          {weeklyBalance.loggedDaysCount > 0 ? (
            <>
              <div className="flex items-center gap-2 flex-wrap tabular-nums">
                <span className="text-slate-400">Haftalık Ortalama:</span>
                <span className="font-semibold text-[#F5F5F5]">
                  {weeklyBalance.averageCalories} kcal
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-400">Denge:</span>
                <span
                  className={`font-semibold ${
                    weeklyBalance.totalBalanceDelta > 0
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {weeklyBalance.totalBalanceDelta > 0 ? '+' : ''}
                  {weeklyBalance.totalBalanceDelta} kcal
                </span>
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums">
                Son 7 gün ({weeklyBalance.loggedDaysCount} kayıtlı gün)
              </span>
            </>
          ) : (
            <span className="text-slate-400">
              Haftalık Ortalama: 0 kcal · Denge: 0 kcal (Son 7 günde kayıt yok)
            </span>
          )}
        </div>
      </section>

      {/* Unified Compact Daily Log Section: Meals + Water Tracker in Harmonized Single-Row Cards */}
      <section aria-label="Günlük öğünler" className="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Günlük Kayıtlar
            </h2>
            <span className="text-xs text-slate-400 tabular-nums">
              {entries.length} besin · {meals.length} öğün
            </span>
          </div>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCopyToDate(shiftDateKey(selectedDate, 1));
                setCopyPrompt({ mode: 'day' });
              }}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#1C1F26] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Günü Kopyala
            </button>
          )}
        </div>

        {copyNotice && (
          <div
            role="status"
            className="px-4 py-2.5 rounded-lg bg-emerald-950/40 border border-emerald-900/60 text-xs font-medium text-emerald-300 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>{copyNotice}</span>
          </div>
        )}

        {copyPrompt && (
          <div className="rounded-xl bg-[#1C1F26] border border-emerald-700/70 p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#F5F5F5]">
                {copyPrompt.mode === 'day'
                  ? 'Bu günün tüm öğünlerini başka bir güne kopyala'
                  : `"${copyPrompt.mealName}" öğününü başka bir güne kopyala`}
              </p>
              <div className="flex items-center gap-2">
                <label htmlFor="dash-copy-date" className="text-xs text-slate-400">
                  Hedef Tarih:
                </label>
                <input
                  id="dash-copy-date"
                  type="date"
                  value={copyToDate}
                  onChange={(e) => setCopyToDate(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
                />
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onCopyFoodLogs({
                    fromDate: selectedDate,
                    toDate: copyToDate,
                    mealId: copyPrompt.mealId,
                  });
                  const msg =
                    copyPrompt.mode === 'day'
                      ? `Günün tüm öğünleri ${copyToDate} tarihine kopyalandı.`
                      : `"${copyPrompt.mealName}" öğünü ${copyToDate} tarihine kopyalandı.`;
                  setCopyNotice(msg);
                  setCopyPrompt(null);
                  setTimeout(() => setCopyNotice(''), 3500);
                }}
                className="h-9 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Kopyala
              </button>
              <button
                type="button"
                onClick={() => setCopyPrompt(null)}
                aria-label="Kopyalamayı kapat"
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Unified Stack: Meal Accordion Cards + Water Tracker Accordion Card */}
        <div className="space-y-2.5">
          {meals.map((meal) => {
            const group = summary.byMeal[meal.id] ?? {
              entries: [],
              totals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
            };
            const isExpanded = expandedMealIds.has(meal.id);
            const { Icon, badgeClass } = getMealVisual(meal);

            return (
              <div
                key={meal.id}
                data-testid={`meal-section-${meal.id}`}
                className="rounded-xl bg-[#1C1F26] border border-slate-800 overflow-hidden transition-colors"
              >
                {/* Compact Single-Row Header (Exact h-[72px] Match with WaterTrackerCard) */}
                <div className="h-[72px] px-4 sm:px-5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleMealExpanded(meal.id)}
                    aria-expanded={isExpanded}
                    aria-controls={`meal-panel-${meal.id}`}
                    className="flex-1 min-w-0 h-full flex items-center gap-3.5 text-left cursor-pointer group"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${badgeClass}`}
                      aria-hidden="true"
                    >
                      <Icon className="w-5 h-5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-[#F5F5F5] truncate">
                          {meal.name}
                        </h3>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                            isExpanded
                              ? 'rotate-180 text-emerald-400'
                              : 'group-hover:text-slate-300'
                          }`}
                        />
                      </div>
                      <p className="text-xs tabular-nums text-slate-400 truncate mt-0.5">
                        <span className="font-semibold text-slate-200">
                          {group.totals.calories} kcal
                        </span>
                        {group.entries.length > 0 ? (
                          <> · {group.entries.length} besin</>
                        ) : (
                          <> · Besin eklenmedi</>
                        )}
                      </p>
                    </div>
                  </button>

                  {/* Prominent Right '+' Button: Opens Food Search/Add Directly */}
                  <button
                    type="button"
                    onClick={() => onOpenAddFood(meal.id)}
                    aria-label={`${meal.name} öğününe besin ekle`}
                    className="w-10 h-10 rounded-xl inline-flex items-center justify-center bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>

                {/* Smooth Accordion Body */}
                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      id={`meal-panel-${meal.id}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-slate-800/80">
                        {/* Macro summary, template save & copy bar inside expanded meal */}
                        {group.entries.length > 0 && (
                          <div className="bg-[#161920] border-b border-slate-800/70">
                            <div className="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap text-xs">
                              <span className="tabular-nums text-slate-300">
                                P {group.totals.protein}g · K {group.totals.carbs}g · Y {group.totals.fat}g
                              </span>
                              <div className="flex items-center gap-3 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSavingTemplateMealId((curr) =>
                                      curr === meal.id ? null : meal.id
                                    );
                                    setTemplateNameDraft(`Standart ${meal.name}`);
                                  }}
                                  aria-label={`${meal.name} öğününü şablon olarak kaydet`}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <BookmarkPlus className="w-3.5 h-3.5" />
                                  Şablon Kaydet
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCopyToDate(shiftDateKey(selectedDate, 1));
                                    setCopyPrompt({ mode: 'meal', mealId: meal.id, mealName: meal.name });
                                  }}
                                  aria-label={`${meal.name} öğününü başka güne kopyala`}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  Öğünü Kopyala
                                </button>
                              </div>
                            </div>

                            {savingTemplateMealId === meal.id && (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const clean = templateNameDraft.trim();
                                  if (!clean) return;
                                  onSaveMealTemplate(clean, group.entries);
                                  setSavingTemplateMealId(null);
                                  setTemplateNameDraft('');
                                  setCopyNotice(`"${clean}" şablonu kaydedildi. Besin Ekle > Şablonlarım sekmesinden kullanabilirsiniz.`);
                                  setTimeout(() => setCopyNotice(''), 3500);
                                }}
                                className="px-4 sm:px-5 pb-3 pt-1 flex items-center gap-2 flex-wrap border-t border-slate-800/60"
                              >
                                <input
                                  type="text"
                                  value={templateNameDraft}
                                  onChange={(e) => setTemplateNameDraft(e.target.value)}
                                  placeholder="Şablon adı (örn: Standart Kahvaltım)"
                                  aria-label="Şablon adı"
                                  autoFocus
                                  required
                                  className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-xs text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                                />
                                <button
                                  type="submit"
                                  className="h-9 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Kaydet
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSavingTemplateMealId(null)}
                                  className="h-9 px-2.5 rounded-lg text-xs text-slate-400 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  İptal
                                </button>
                              </form>
                            )}
                          </div>
                        )}

                        {group.entries.length === 0 ? (
                          <div className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-xs text-slate-400">
                            <span>Bu öğünde henüz besin kaydı yok.</span>
                            <button
                              type="button"
                              onClick={() => onOpenAddFood(meal.id)}
                              className="text-emerald-400 hover:underline font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              İlk besini ekle
                            </button>
                          </div>
                        ) : (
                          <ul className="divide-y divide-slate-800/70">
                            {group.entries.map((entry) => {
                              const isEditing = editingEntryId === entry.id;
                              return (
                                <li
                                  key={entry.id}
                                  className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 hover:bg-slate-800/30 transition-colors"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-baseline gap-2">
                                      <span className="text-xs tabular-nums text-slate-400 shrink-0">
                                        {entry.time}
                                      </span>
                                      <p className="text-sm font-medium text-[#F5F5F5] truncate">
                                        {entry.foodName}
                                        {entry.foodBrand ? (
                                          <span className="font-normal text-slate-400"> · {entry.foodBrand}</span>
                                        ) : null}
                                      </p>
                                    </div>
                                    <p className="text-xs text-slate-400 mt-0.5 pl-11 tabular-nums">
                                      {entry.amount} {entry.unitLabel} ({entry.gramsTotal}g) · P {entry.nutrients.protein}g · K {entry.nutrients.carbs}g · Y {entry.nutrients.fat}g
                                    </p>
                                  </div>

                                  {isEditing ? (
                                    <div className="flex items-center gap-2 pl-11 sm:pl-0 shrink-0">
                                      <input
                                        type="number"
                                        min="0.1"
                                        step="any"
                                        aria-label="Miktarı düzenle"
                                        value={editAmount}
                                        onChange={(e) => setEditAmount(e.target.value)}
                                        className="w-18 h-8 px-2 rounded-md border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
                                      />
                                      <input
                                        type="time"
                                        aria-label="Saati düzenle"
                                        value={editTime}
                                        onChange={(e) => setEditTime(e.target.value)}
                                        className="h-8 px-2 rounded-md border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => commitEditEntry(entry.id)}
                                        aria-label="Değişiklikleri kaydet"
                                        className="h-8 w-8 inline-flex items-center justify-center rounded-md bg-emerald-500 text-slate-950 cursor-pointer"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingEntryId(null)}
                                        aria-label="Düzenlemeyi iptal et"
                                        className="h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-between sm:justify-end gap-2 pl-11 sm:pl-0 shrink-0">
                                      <span className="text-sm font-semibold tabular-nums text-[#F5F5F5] mr-1">
                                        {entry.nutrients.calories} <span className="text-xs font-normal text-slate-500">kcal</span>
                                      </span>
                                      <div className="flex items-center gap-0.5">
                                        <button
                                          type="button"
                                          onClick={() => startEditEntry(entry)}
                                          aria-label={`Düzenle: ${entry.foodName}`}
                                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onDeleteEntry(entry.id)}
                                          aria-label={`Sil: ${entry.foodName}`}
                                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/40 transition-colors cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}

          {/* Water Tracker Card in Exact Same Height & Alignment */}
          <WaterTrackerCard
            date={selectedDate}
            waterLogs={waterLogs}
            targetMl={goals.waterTargetMl}
            onAddWater={onAddWater}
            onDeleteWater={onDeleteWater}
          />
        </div>

        {/* Inline Quick Custom Meal Creation */}
        {addingMeal ? (
          <form
            onSubmit={handleAddMealSubmit}
            className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
          >
            <div className="flex-1">
              <label htmlFor="quick-meal-name" className="block text-xs font-medium text-slate-300 mb-1">
                Yeni Özel Öğün Adı
              </label>
              <input
                id="quick-meal-name"
                type="text"
                value={newMealName}
                onChange={(e) => setNewMealName(e.target.value)}
                placeholder="Örn: Antrenman Öncesi, Gece Öğünü"
                autoFocus
                required
                className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>
            <div className="sm:w-32">
              <label htmlFor="quick-meal-time" className="block text-xs font-medium text-slate-300 mb-1">
                Varsayılan Saat
              </label>
              <input
                id="quick-meal-time"
                type="time"
                value={newMealTime}
                onChange={(e) => setNewMealTime(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Öğün Ekle
              </button>
              <button
                type="button"
                onClick={() => setAddingMeal(false)}
                className="h-10 px-3 rounded-lg text-xs font-medium text-slate-400 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                İptal
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAddingMeal(true)}
            className="w-full py-3 px-4 rounded-xl border border-dashed border-slate-700 text-xs font-medium text-slate-400 hover:border-emerald-500 hover:text-emerald-400 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Özel Öğün Başlığı Ekle (Antrenman Öncesi, Gece Öğünü vb.)
          </button>
        )}
      </section>

      {/* Compact Harmonized Collapsible Exercise Card (Matches Meal & Water Cards) */}
      <section
        aria-label="Günlük egzersiz özeti"
        data-testid="exercise-tracker-card"
        className="rounded-xl bg-[#1C1F26] border border-slate-800 overflow-hidden"
      >
        <div className="h-[72px] px-4 sm:px-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setExerciseExpanded((v) => !v)}
            aria-expanded={exerciseExpanded}
            aria-controls="dashboard-exercise-panel"
            className="flex-1 min-w-0 h-full flex items-center gap-3.5 text-left cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-[#F5F5F5] truncate">
                  Egzersiz Takibi
                </h3>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                    exerciseExpanded
                      ? 'rotate-180 text-amber-400'
                      : 'group-hover:text-slate-300'
                  }`}
                />
              </div>
              <p className="text-xs tabular-nums text-slate-400 truncate mt-0.5">
                <span data-testid="dashboard-burned-kcal" className="font-semibold text-slate-200">
                  {exerciseSummary.totalCaloriesBurned} kcal
                </span>{' '}
                yakıldı · {exerciseSummary.totalMinutes} dk · {exerciseSummary.entries.length} antrenman
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenExercisePage}
            aria-label="Egzersiz ekle"
            className="w-10 h-10 rounded-xl inline-flex items-center justify-center bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

        <AnimatePresence initial={false}>
          {exerciseExpanded && (
            <motion.div
              id="dashboard-exercise-panel"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="border-t border-slate-800/80">
                <div className="px-4 sm:px-5 py-2.5 bg-[#161920] border-b border-slate-800/70 flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={addExerciseCaloriesToGoal}
                      onChange={onToggleAddExerciseToGoal}
                      className="w-4 h-4 rounded accent-emerald-500"
                    />
                    <span>Yakılan kaloriyi hedefe ekle</span>
                  </label>
                  <button
                    type="button"
                    onClick={onOpenExercisePage}
                    className="text-xs font-medium text-amber-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Egzersiz Sayfası
                  </button>
                </div>

                {exerciseSummary.entries.length === 0 ? (
                  <div className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-xs text-slate-400">
                    <span>Bugün için henüz antrenman kaydı yok.</span>
                    <button
                      type="button"
                      onClick={onOpenExercisePage}
                      className="text-amber-400 hover:underline font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Antrenman ekle
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-800/70">
                    {exerciseSummary.entries.map((ex) => (
                      <li
                        key={ex.id}
                        className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex items-center gap-3">
                          <span className="text-[11px] tabular-nums text-slate-400 shrink-0 w-10">
                            {ex.time}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#F5F5F5] truncate">
                              {ex.name}
                            </p>
                            <p className="text-xs tabular-nums text-slate-400 mt-0.5">
                              {ex.durationMin} dk
                              {ex.category ? ` · ${ex.category}` : ''}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-amber-400 shrink-0">
                          -{ex.caloriesBurned} <span className="text-xs font-normal text-slate-400">kcal</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
