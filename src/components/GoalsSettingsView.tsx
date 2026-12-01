import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, Download, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import type {
  ActivityLevel,
  AppDataState,
  GoalType,
  MacroInputMode,
  MealCategory,
  NutritionGoals,
  UserProfile,
} from '../types/nutrition';
import {
  ACTIVITY_LABELS,
  GOAL_LABELS,
  calculateBMR,
  calculateRecommendedGoals,
  calculateTDEE,
  caloriesAndPercentagesFromMacros,
  exportFoodLogsToCSV,
  macrosFromPercentages,
  parseBackupJSON,
} from '../utils/calculations';

interface GoalsSettingsViewProps {
  state: AppDataState;
  meals: MealCategory[];
  onUpdateProfile: (profile: UserProfile) => void;
  onUpdateGoals: (goals: NutritionGoals) => void;
  onAddCustomMeal: (name: string, defaultTime: string) => void;
  onDeleteCustomMeal: (mealId: string) => void;
  onImportState: (data: AppDataState) => void;
  onResetDemo: () => void;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function GoalsSettingsView({
  state,
  meals,
  onUpdateProfile,
  onUpdateGoals,
  onAddCustomMeal,
  onDeleteCustomMeal,
  onImportState,
  onResetDemo,
}: GoalsSettingsViewProps) {
  const [profileDraft, setProfileDraft] = useState<UserProfile>(state.profile);
  const [goalsDraft, setGoalsDraft] = useState<NutritionGoals>(state.goals);
  const [newMealName, setNewMealName] = useState('');
  const [newMealTime, setNewMealTime] = useState('21:30');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const bmr = calculateBMR(profileDraft);
  const tdee = calculateTDEE(bmr, profileDraft.activityLevel);
  const recommended = calculateRecommendedGoals(profileDraft);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  };

  const handleApplyRecommended = () => {
    onUpdateProfile(profileDraft);
    onUpdateGoals(recommended);
    setGoalsDraft(recommended);
    showNotice('success', `Profil kaydedildi ve günlük ${recommended.dailyCalories} kcal hedefi uygulandı.`);
  };

  const handleSaveManualGoals = (e: FormEvent) => {
    e.preventDefault();
    const pctSum =
      goalsDraft.macroPercentages.proteinPct +
      goalsDraft.macroPercentages.carbsPct +
      goalsDraft.macroPercentages.fatPct;

    if (goalsDraft.macroInputMode === 'percent' && pctSum !== 100) {
      showNotice('error', `Makro yüzdelerinin toplamı %100 olmalıdır (şu an %${pctSum}).`);
      return;
    }

    onUpdateProfile(profileDraft);
    onUpdateGoals({ ...goalsDraft, mode: 'manual' });
    showNotice('success', 'Özel kalori ve makro hedefleriniz kaydedildi.');
  };

  const updateMacroMode = (nextMode: MacroInputMode) => {
    setGoalsDraft((prev) => ({ ...prev, macroInputMode: nextMode }));
  };

  const handlePercentChange = (field: 'proteinPct' | 'carbsPct' | 'fatPct', value: number) => {
    const clean = Math.max(0, Math.min(100, Math.round(value || 0)));
    setGoalsDraft((prev) => {
      const nextPercentages = { ...prev.macroPercentages, [field]: clean };
      const nextMacros = macrosFromPercentages(prev.dailyCalories, nextPercentages);
      return {
        ...prev,
        mode: 'manual',
        macroPercentages: nextPercentages,
        macros: nextMacros,
      };
    });
  };

  const handleCaloriesChange = (value: number) => {
    const clean = Math.max(800, Math.min(8000, Math.round(value || 0)));
    setGoalsDraft((prev) => ({
      ...prev,
      mode: 'manual',
      dailyCalories: clean,
      macros:
        prev.macroInputMode === 'percent'
          ? macrosFromPercentages(clean, prev.macroPercentages)
          : prev.macros,
    }));
  };

  const handleGramChange = (field: 'proteinG' | 'carbsG' | 'fatG', value: number) => {
    const clean = Math.max(0, Math.min(900, Math.round(value || 0)));
    setGoalsDraft((prev) => {
      const nextMacros = { ...prev.macros, [field]: clean };
      const { calories, percentages } = caloriesAndPercentagesFromMacros(nextMacros);
      return {
        ...prev,
        mode: 'manual',
        dailyCalories: calories,
        macros: nextMacros,
        macroPercentages: percentages,
      };
    });
  };

  const handleAddMeal = (e: FormEvent) => {
    e.preventDefault();
    if (!newMealName.trim()) return;
    onAddCustomMeal(newMealName, newMealTime);
    setNewMealName('');
    showNotice('success', `"${newMealName.trim()}" özel öğün başlığı eklendi.`);
  };

  const handleExportJSON = () => {
    const json = JSON.stringify(state, null, 2);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`denge-yedek-${stamp}.json`, json, 'application/json;charset=utf-8');
    showNotice('success', 'Tüm verileriniz JSON olarak indirildi.');
  };

  const handleExportCSV = () => {
    const csv = exportFoodLogsToCSV(state.foodLogs, state.meals);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`denge-beslenme-gunlugu-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    showNotice('success', 'Beslenme günlüğü CSV formatında indirildi.');
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = parseBackupJSON(text);
    if (!res.ok) {
      showNotice('error', res.error);
    } else {
      onImportState(res.data);
      setProfileDraft(res.data.profile);
      setGoalsDraft(res.data.goals);
      showNotice('success', 'JSON yedeği başarıyla içe aktarıldı.');
    }
    e.target.value = '';
  };

  const pctTotal =
    goalsDraft.macroPercentages.proteinPct +
    goalsDraft.macroPercentages.carbsPct +
    goalsDraft.macroPercentages.fatPct;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="md:hidden text-lg font-semibold text-[#F5F5F5]">
            Hedefler ve Profil
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 md:mt-0">
            Otomatik BMR/TDEE hesaplama, gram veya yüzde bazlı makro özelleştirme ve çevrimdışı yedekleme.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-900/60 text-emerald-300'
              : 'bg-red-950/40 border-red-900/60 text-red-300'
          }`}
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Section 1: Dynamic BMR / TDEE Calculator */}
      <section className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">
              Dinamik BMR ve TDEE Hesaplayıcı
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Mifflin-St Jeor formülü ile vücut ölçülerinize göre günlük enerji ihtiyacınız hesaplanır.
            </p>
          </div>
          <div className="flex items-center gap-4 tabular-nums text-xs">
            <div>
              <span className="text-slate-400">BMR: </span>
              <strong className="text-[#F5F5F5]">{bmr} kcal</strong>
            </div>
            <div>
              <span className="text-slate-400">TDEE: </span>
              <strong className="text-[#F5F5F5]">{tdee} kcal</strong>
            </div>
            <div>
              <span className="text-slate-400">Önerilen: </span>
              <strong className="text-emerald-400">{recommended.dailyCalories} kcal</strong>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <label htmlFor="prof-gender" className="block text-xs font-medium text-slate-400 mb-1.5">
              Cinsiyet
            </label>
            <select
              id="prof-gender"
              value={profileDraft.gender}
              onChange={(e) =>
                setProfileDraft((p) => ({ ...p, gender: e.target.value as 'male' | 'female' }))
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5]"
            >
              <option value="male">Erkek</option>
              <option value="female">Kadın</option>
            </select>
          </div>

          <div>
            <label htmlFor="prof-age" className="block text-xs font-medium text-slate-400 mb-1.5">
              Yaş
            </label>
            <input
              id="prof-age"
              type="number"
              min="14"
              max="100"
              value={profileDraft.age}
              onChange={(e) => setProfileDraft((p) => ({ ...p, age: Number(e.target.value) || 25 }))}
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
            />
          </div>

          <div>
            <label htmlFor="prof-height" className="block text-xs font-medium text-slate-400 mb-1.5">
              Boy (cm)
            </label>
            <input
              id="prof-height"
              type="number"
              min="120"
              max="230"
              value={profileDraft.heightCm}
              onChange={(e) => setProfileDraft((p) => ({ ...p, heightCm: Number(e.target.value) || 170 }))}
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
            />
          </div>

          <div>
            <label htmlFor="prof-weight" className="block text-xs font-medium text-slate-400 mb-1.5">
              Güncel Kilo (kg)
            </label>
            <input
              id="prof-weight"
              type="number"
              min="30"
              max="250"
              step="0.1"
              value={profileDraft.weightKg}
              onChange={(e) => setProfileDraft((p) => ({ ...p, weightKg: Number(e.target.value) || 70 }))}
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="prof-target-weight" className="block text-xs font-medium text-slate-400 mb-1.5">
              Hedef Kilo (kg)
            </label>
            <input
              id="prof-target-weight"
              type="number"
              min="30"
              max="250"
              step="0.1"
              value={profileDraft.targetWeightKg}
              onChange={(e) =>
                setProfileDraft((p) => ({ ...p, targetWeightKg: Number(e.target.value) || 70 }))
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
            />
          </div>

          <div>
            <label htmlFor="prof-activity" className="block text-xs font-medium text-slate-400 mb-1.5">
              Aktivite Düzeyi
            </label>
            <select
              id="prof-activity"
              value={profileDraft.activityLevel}
              onChange={(e) =>
                setProfileDraft((p) => ({ ...p, activityLevel: e.target.value as ActivityLevel }))
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5]"
            >
              {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((key) => (
                <option key={key} value={key}>
                  {ACTIVITY_LABELS[key].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prof-goal" className="block text-xs font-medium text-slate-400 mb-1.5">
              Ana Hedef
            </label>
            <select
              id="prof-goal"
              value={profileDraft.goalType}
              onChange={(e) =>
                setProfileDraft((p) => ({ ...p, goalType: e.target.value as GoalType }))
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5]"
            >
              {(Object.keys(GOAL_LABELS) as GoalType[]).map((key) => (
                <option key={key} value={key}>
                  {GOAL_LABELS[key].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <label className="inline-flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={profileDraft.addExerciseCaloriesToGoal}
              onChange={(e) =>
                setProfileDraft((p) => ({ ...p, addExerciseCaloriesToGoal: e.target.checked }))
              }
              className="w-4 h-4 rounded accent-emerald-700"
            />
            Yakılan egzersiz kalorilerini günlük kalori hedefine otomatik ekle
          </label>

          <button
            type="button"
            onClick={handleApplyRecommended}
            className="h-10 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Hesaplanan Hedefleri Uygula ({recommended.dailyCalories} kcal)
          </button>
        </div>
      </section>

      {/* Section 2: Manual Calorie & Macro Customization (Percent or Gram) */}
      <form
        onSubmit={handleSaveManualGoals}
        className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">
              Manuel Kalori, Makro ve Mikro Hedefleri
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Hedeflerinizi yüzde (%) veya doğrudan gram (g) bazında özelleştirin.
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#0F1115] gap-1 self-start">
            <button
              type="button"
              onClick={() => updateMacroMode('percent')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                goalsDraft.macroInputMode === 'percent'
                  ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs'
                  : 'text-slate-400'
              }`}
            >
              Yüzde (%)
            </button>
            <button
              type="button"
              onClick={() => updateMacroMode('gram')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                goalsDraft.macroInputMode === 'gram'
                  ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs'
                  : 'text-slate-400'
              }`}
            >
              Gram (g)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label htmlFor="goal-kcal" className="block text-xs font-medium text-slate-400 mb-1.5">
              Günlük Kalori (kcal)
            </label>
            <input
              id="goal-kcal"
              type="number"
              min="800"
              max="8000"
              disabled={goalsDraft.macroInputMode === 'gram'}
              value={goalsDraft.dailyCalories}
              onChange={(e) => handleCaloriesChange(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] disabled:opacity-60 text-sm tabular-nums font-semibold text-[#F5F5F5]"
            />
          </div>

          {goalsDraft.macroInputMode === 'percent' ? (
            <>
              <div>
                <label htmlFor="pct-carbs" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Karbonhidrat (%) · <span className="">{goalsDraft.macros.carbsG}g</span>
                </label>
                <input
                  id="pct-carbs"
                  type="number"
                  min="0"
                  max="100"
                  value={goalsDraft.macroPercentages.carbsPct}
                  onChange={(e) => handlePercentChange('carbsPct', Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                />
              </div>
              <div>
                <label htmlFor="pct-protein" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Protein (%) · <span className="">{goalsDraft.macros.proteinG}g</span>
                </label>
                <input
                  id="pct-protein"
                  type="number"
                  min="0"
                  max="100"
                  value={goalsDraft.macroPercentages.proteinPct}
                  onChange={(e) => handlePercentChange('proteinPct', Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                />
              </div>
              <div>
                <label htmlFor="pct-fat" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Yağ (%) · <span className="">{goalsDraft.macros.fatG}g</span>
                </label>
                <input
                  id="pct-fat"
                  type="number"
                  min="0"
                  max="100"
                  value={goalsDraft.macroPercentages.fatPct}
                  onChange={(e) => handlePercentChange('fatPct', Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="gram-carbs" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Karbonhidrat (g) · <span className="">%{goalsDraft.macroPercentages.carbsPct}</span>
                </label>
                <input
                  id="gram-carbs"
                  type="number"
                  min="0"
                  max="900"
                  value={goalsDraft.macros.carbsG}
                  onChange={(e) => handleGramChange('carbsG', Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                />
              </div>
              <div>
                <label htmlFor="gram-protein" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Protein (g) · <span className="">%{goalsDraft.macroPercentages.proteinPct}</span>
                </label>
                <input
                  id="gram-protein"
                  type="number"
                  min="0"
                  max="600"
                  value={goalsDraft.macros.proteinG}
                  onChange={(e) => handleGramChange('proteinG', Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                />
              </div>
              <div>
                <label htmlFor="gram-fat" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Yağ (g) · <span className="">%{goalsDraft.macroPercentages.fatPct}</span>
                </label>
                <input
                  id="gram-fat"
                  type="number"
                  min="0"
                  max="300"
                  value={goalsDraft.macros.fatG}
                  onChange={(e) => handleGramChange('fatG', Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                />
              </div>
            </>
          )}
        </div>

        {/* Micronutrients & Water */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-800">
          <div>
            <label htmlFor="micro-fiber" className="block text-xs text-slate-400 mb-1">
              Lif (g)
            </label>
            <input
              id="micro-fiber"
              type="number"
              min="5"
              value={goalsDraft.micros.fiberG}
              onChange={(e) =>
                setGoalsDraft((g) => ({ ...g, micros: { ...g.micros, fiberG: Number(e.target.value) || 0 } }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
            />
          </div>
          <div>
            <label htmlFor="micro-sugar" className="block text-xs text-slate-400 mb-1">
              Şeker Limiti (g)
            </label>
            <input
              id="micro-sugar"
              type="number"
              min="0"
              value={goalsDraft.micros.sugarG}
              onChange={(e) =>
                setGoalsDraft((g) => ({ ...g, micros: { ...g.micros, sugarG: Number(e.target.value) || 0 } }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
            />
          </div>
          <div>
            <label htmlFor="micro-satfat" className="block text-xs text-slate-400 mb-1">
              Doymuş Yağ (g)
            </label>
            <input
              id="micro-satfat"
              type="number"
              min="0"
              value={goalsDraft.micros.saturatedFatG}
              onChange={(e) =>
                setGoalsDraft((g) => ({ ...g, micros: { ...g.micros, saturatedFatG: Number(e.target.value) || 0 } }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
            />
          </div>
          <div>
            <label htmlFor="micro-sodium" className="block text-xs text-slate-400 mb-1">
              Sodyum (mg)
            </label>
            <input
              id="micro-sodium"
              type="number"
              min="0"
              step="50"
              value={goalsDraft.micros.sodiumMg}
              onChange={(e) =>
                setGoalsDraft((g) => ({ ...g, micros: { ...g.micros, sodiumMg: Number(e.target.value) || 0 } }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
            />
          </div>
          <div>
            <label htmlFor="goal-water" className="block text-xs text-slate-400 mb-1">
              Su Hedefi (ml)
            </label>
            <input
              id="goal-water"
              type="number"
              min="500"
              step="100"
              value={goalsDraft.waterTargetMl}
              onChange={(e) =>
                setGoalsDraft((g) => ({ ...g, waterTargetMl: Number(e.target.value) || 2000 }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <span
            className={`text-xs tabular-nums ${
              goalsDraft.macroInputMode === 'percent' && pctTotal !== 100
                ? 'text-red-400 font-semibold'
                : 'text-slate-400'
            }`}
          >
            Makro Toplamı: %{pctTotal}
          </span>
          <button
            type="submit"
            className="h-10 px-5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Hedefleri Kaydet
          </button>
        </div>
      </form>

      {/* Section 3: Custom Meal Headings + Offline Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">
              Kişiselleştirilebilir Öğün Başlıkları
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Standart 4 öğüne ek olarak sınırsız özel öğün başlığı tanımlayın.
            </p>
          </div>

          <ul className="divide-y divide-slate-800">
            {meals.map((meal) => (
              <li key={meal.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <span className="font-medium text-[#F5F5F5]">{meal.name}</span>
                  <span className="text-xs text-slate-400 ml-2 tabular-nums">
                    {meal.defaultTime} · {meal.isDefault ? 'Standart' : 'Özel'}
                  </span>
                </div>
                {!meal.isDefault && (
                  <button
                    type="button"
                    onClick={() => onDeleteCustomMeal(meal.id)}
                    aria-label={`Özel öğünü sil: ${meal.name}`}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>

          <form onSubmit={handleAddMeal} className="flex items-end gap-2 pt-2">
            <div className="flex-1">
              <label htmlFor="settings-meal-name" className="block text-[11px] text-slate-400 mb-1">
                Yeni Öğün Adı
              </label>
              <input
                id="settings-meal-name"
                type="text"
                value={newMealName}
                onChange={(e) => setNewMealName(e.target.value)}
                placeholder="Örn: Antrenman Öncesi"
                className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-xs text-[#F5F5F5]"
              />
            </div>
            <div className="w-24">
              <label htmlFor="settings-meal-time" className="block text-[11px] text-slate-400 mb-1">
                Saat
              </label>
              <input
                id="settings-meal-time"
                type="time"
                value={newMealTime}
                onChange={(e) => setNewMealTime(e.target.value)}
                className="w-full h-9 px-2 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
              />
            </div>
            <button
              type="submit"
              className="h-9 px-3.5 inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Ekle
            </button>
          </form>
        </section>

        {/* Offline Backup & Export */}
        <section className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">
              Çevrimdışı Veri Saklama ve Dışa Aktarma
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Tüm kayıtlarınız tarayıcınızda yerel olarak saklanır. Dilediğiniz zaman JSON yedeği alabilir veya CSV raporu indirebilirsiniz.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleExportJSON}
              className="h-10 px-3.5 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#0F1115] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              JSON Yedek İndir
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-3.5 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#0F1115] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              JSON İçe Aktar
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
              aria-label="JSON yedek dosyası seç"
            />

            <button
              type="button"
              onClick={handleExportCSV}
              className="h-10 px-3.5 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#0F1115] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Günlüğü CSV İndir
            </button>

            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetDemo();
                    setConfirmReset(false);
                    showNotice('success', 'Örnek başlangıç verileri geri yüklendi.');
                  }}
                  className="flex-1 h-10 px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  Emin misiniz? Onayla
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="h-10 px-3.5 inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#161920] hover:bg-slate-800 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  İptal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="h-10 px-3.5 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#161920] hover:bg-slate-800 text-xs font-medium text-slate-400 hover:text-[#F5F5F5] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Örnek Veriyi Sıfırla
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
