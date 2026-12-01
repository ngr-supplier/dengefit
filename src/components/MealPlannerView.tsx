import { useMemo, useState } from 'react';
import {
  ArrowRightCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { MealCategory, MealPlanItem, NutritionGoals } from '../types/nutrition';
import { formatDateKey, shiftDateKey } from '../utils/calculations';
import { calculateMealPlanDayTotals, getWeekDates } from '../utils/stage3Calculations';
import { formatTurkishFullDate } from './DateStrip';

interface MealPlannerViewProps {
  meals: MealCategory[];
  mealPlans: Record<string, MealPlanItem[]>;
  goals: NutritionGoals;
  onOpenAddPlanItem: (date: string, mealId: string) => void;
  onDeletePlanItem: (date: string, itemId: string) => void;
  onCopyPlan: (params: {
    fromDate: string;
    toDate: string;
    mealId?: string;
    targetMealId?: string;
  }) => void;
  onApplyPlanToLog: (date: string, mealId?: string) => void;
}

const WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

export function MealPlannerView({
  meals,
  mealPlans,
  goals,
  onOpenAddPlanItem,
  onDeletePlanItem,
  onCopyPlan,
  onApplyPlanToLog,
}: MealPlannerViewProps) {
  const todayKey = formatDateKey(new Date());
  const [selectedPlanDate, setSelectedPlanDate] = useState<string>(() => shiftDateKey(todayKey, 1));
  const [copyContext, setCopyContext] = useState<{
    mode: 'day' | 'meal';
    mealId?: string;
    mealName?: string;
  } | null>(null);
  const [copyTargetDate, setCopyTargetDate] = useState<string>(() => shiftDateKey(todayKey, 2));
  const [copyTargetMealId, setCopyTargetMealId] = useState<string>('');
  const [notice, setNotice] = useState('');

  const weekDates = useMemo(() => getWeekDates(selectedPlanDate), [selectedPlanDate]);
  const dayItems = mealPlans[selectedPlanDate] ?? [];
  const daySummary = useMemo(() => calculateMealPlanDayTotals(dayItems), [dayItems]);

  const showNotice = (text: string) => {
    setNotice(text);
    setTimeout(() => {
      setNotice((curr) => (curr === text ? '' : curr));
    }, 3500);
  };

  const openCopyDay = () => {
    setCopyTargetDate(shiftDateKey(selectedPlanDate, 1));
    setCopyContext({ mode: 'day' });
  };

  const openCopyMeal = (meal: MealCategory) => {
    setCopyTargetDate(shiftDateKey(selectedPlanDate, 1));
    setCopyTargetMealId(meal.id);
    setCopyContext({ mode: 'meal', mealId: meal.id, mealName: meal.name });
  };

  const executeCopy = () => {
    if (!copyContext || !copyTargetDate) return;
    if (copyContext.mode === 'day') {
      onCopyPlan({ fromDate: selectedPlanDate, toDate: copyTargetDate });
      showNotice(`Günün tüm planı ${copyTargetDate} tarihine kopyalandı.`);
    } else if (copyContext.mealId) {
      onCopyPlan({
        fromDate: selectedPlanDate,
        toDate: copyTargetDate,
        mealId: copyContext.mealId,
        targetMealId: copyTargetMealId || copyContext.mealId,
      });
      showNotice(`"${copyContext.mealName}" öğünü ${copyTargetDate} tarihine kopyalandı.`);
    }
    setCopyContext(null);
  };

  const handleApplyDay = () => {
    if (dayItems.length === 0) return;
    onApplyPlanToLog(selectedPlanDate);
    showNotice(`${formatTurkishFullDate(selectedPlanDate)} planı (${dayItems.length} besin) beslenme günlüğüne aktarıldı.`);
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div
          role="status"
          className="px-4 py-3 rounded-lg bg-emerald-950/40 border border-emerald-900/60 text-xs font-medium text-emerald-300 flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Weekly Calendar Bar */}
      <section className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedPlanDate(shiftDateKey(selectedPlanDate, -7))}
              aria-label="Önceki hafta"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <p className="text-sm font-semibold text-[#F5F5F5]">
              {formatTurkishFullDate(selectedPlanDate)}
            </p>
            <button
              type="button"
              onClick={() => setSelectedPlanDate(shiftDateKey(selectedPlanDate, 7))}
              aria-label="Sonraki hafta"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSelectedPlanDate(shiftDateKey(todayKey, 1))}
            className="text-xs font-medium text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Yarına Git
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Haftalık plan günleri">
          {weekDates.map((dKey, idx) => {
            const isSelected = dKey === selectedPlanDate;
            const isToday = dKey === todayKey;
            const dNum = dKey.split('-')[2];
            const itemsForDay = mealPlans[dKey] ?? [];
            const kcal = itemsForDay.reduce((s, i) => s + i.nutrients.calories, 0);

            return (
              <button
                key={dKey}
                type="button"
                onClick={() => setSelectedPlanDate(dKey)}
                aria-pressed={isSelected}
                aria-label={`${WEEKDAYS_SHORT[idx]} ${dNum} — ${kcal} kcal planlandı`}
                className={`py-2 px-1 rounded-lg flex flex-col items-center justify-center transition-colors cursor-pointer min-h-[64px] ${
                  isSelected
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : isToday
                      ? 'bg-slate-800 text-[#F5F5F5]'
                      : 'hover:bg-slate-800/60 text-slate-300'
                }`}
              >
                <span className="text-[11px] opacity-80">{WEEKDAYS_SHORT[idx]}</span>
                <span className="text-sm tabular-nums mt-0.5">{Number(dNum)}</span>
                <span
                  className={`text-[10px] tabular-nums mt-0.5 ${
                    isSelected ? 'opacity-90' : kcal > 0 ? 'text-emerald-400' : 'opacity-40'
                  }`}
                >
                  {kcal > 0 ? `${kcal}` : '—'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Day Summary + Copy Day + Apply to Log */}
        <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-400">Planlanan Günlük Toplam</p>
            <p data-testid="planner-day-kcal" className="text-base font-bold tabular-nums text-[#F5F5F5] mt-0.5">
              {daySummary.totals.calories}{' '}
              <span className="text-xs font-normal text-slate-400">
                / {goals.dailyCalories} kcal · P {daySummary.totals.protein}g · K {daySummary.totals.carbs}g · Y {daySummary.totals.fat}g
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={dayItems.length === 0}
              onClick={openCopyDay}
              className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0F1115] hover:bg-slate-800 disabled:opacity-45 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Günü Kopyala
            </button>

            <button
              type="button"
              disabled={dayItems.length === 0}
              onClick={handleApplyDay}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRightCircle className="w-3.5 h-3.5" />
              Günlüğe Aktar
            </button>
          </div>
        </div>
      </section>

      {/* Inline Copy Popover Panel */}
      {copyContext && (
        <section
          aria-label="Plan kopyalama paneli"
          className="rounded-xl bg-[#1C1F26] border border-emerald-700/70 p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3"
        >
          <div className="flex-1 space-y-2">
            <p className="text-xs font-semibold text-[#F5F5F5]">
              {copyContext.mode === 'day'
                ? `${selectedPlanDate} gününün tamamını kopyala`
                : `"${copyContext.mealName}" öğününü kopyala`}
            </p>
            <div className="flex items-center gap-2.5 flex-wrap">
              <div>
                <label htmlFor="copy-plan-date" className="block text-[11px] text-slate-400 mb-1">
                  Hedef Tarih
                </label>
                <input
                  id="copy-plan-date"
                  type="date"
                  value={copyTargetDate}
                  onChange={(e) => setCopyTargetDate(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
                />
              </div>

              {copyContext.mode === 'meal' && (
                <div>
                  <label htmlFor="copy-plan-meal" className="block text-[11px] text-slate-400 mb-1">
                    Hedef Öğün
                  </label>
                  <select
                    id="copy-plan-meal"
                    value={copyTargetMealId}
                    onChange={(e) => setCopyTargetMealId(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs text-[#F5F5F5]"
                  >
                    {meals.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={executeCopy}
              className="h-9 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kopyalamayı Onayla
            </button>
            <button
              type="button"
              onClick={() => setCopyContext(null)}
              aria-label="Kopyalamayı iptal et"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Meal-by-Meal Plan Sections */}
      <div className="space-y-3">
        {meals.map((meal) => {
          const group = daySummary.byMeal[meal.id] ?? {
            items: [],
            totals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
          };
          return (
            <div
              key={meal.id}
              className="rounded-xl bg-[#1C1F26] border border-slate-800 overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <h3 className="text-sm font-semibold text-[#F5F5F5]">
                      {meal.name}
                    </h3>
                    <span className="text-xs tabular-nums text-slate-400">
                      {group.totals.calories} kcal
                      {group.items.length > 0 && (
                        <> · P {group.totals.protein}g · K {group.totals.carbs}g · Y {group.totals.fat}g</>
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {group.items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openCopyMeal(meal)}
                      aria-label={`${meal.name} planını başka güne kopyala`}
                      title="Öğünü başka güne kopyala"
                      className="h-9 px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Kopyala</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenAddPlanItem(selectedPlanDate, meal.id)}
                    aria-label={`${meal.name} planına besin veya tarif ekle`}
                    className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold text-emerald-400 hover:bg-emerald-950/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ekle
                  </button>
                </div>
              </div>

              {group.items.length === 0 ? (
                <div className="px-4 sm:px-5 py-3.5 text-xs text-slate-400">
                  Bu öğün için planlanmış besin veya tarif yok.
                </div>
              ) : (
                <ul className="divide-y divide-slate-800/70">
                  {group.items.map((item) => (
                    <li
                      key={item.id}
                      className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/30"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[#F5F5F5] truncate">
                          {item.foodName}
                        </p>
                        <p className="text-xs tabular-nums text-slate-400 mt-0.5">
                          {item.amount} {item.unitLabel} ({item.gramsTotal}g) · P {item.nutrients.protein}g · K {item.nutrients.carbs}g · Y {item.nutrients.fat}g
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-semibold tabular-nums text-[#F5F5F5]">
                          {item.nutrients.calories} <span className="text-xs font-normal text-slate-500">kcal</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeletePlanItem(selectedPlanDate, item.id)}
                          aria-label={`Plandan sil: ${item.foodName}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
