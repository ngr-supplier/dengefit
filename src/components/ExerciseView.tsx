import { useState, type FormEvent } from 'react';
import { Activity, Dumbbell, Flame, Plus, Trash2 } from 'lucide-react';
import type {
  ExerciseLogEntry,
  StrengthWorkoutSession,
  WorkoutTemplate,
  WorkoutTemplateExercise,
} from '../types/nutrition';
import { getCurrentTimeHHMM, normalizeTimeHHMM } from '../utils/calculations';
import {
  EXERCISE_PRESETS,
  calculateDailyExerciseSummary,
  estimateExerciseCalories,
} from '../utils/stage2Calculations';
import { DateStrip } from './DateStrip';
import { StrengthTrainingPanel } from './StrengthTrainingPanel';

interface ExerciseViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  exerciseLogs: ExerciseLogEntry[];
  strengthSessions: StrengthWorkoutSession[];
  workoutTemplates: WorkoutTemplate[];
  userWeightKg: number;
  addExerciseCaloriesToGoal: boolean;
  onToggleAddExerciseToGoal: () => void;
  onAddExercise: (params: {
    name: string;
    category?: string;
    durationMin: number;
    caloriesBurned: number;
    time: string;
  }) => void;
  onDeleteExercise: (id: string) => void;
  onStartEmptyStrengthSession: (name?: string) => void;
  onStartStrengthFromTemplate: (template: WorkoutTemplate) => void;
  onDeleteStrengthSession: (sessionId: string) => void;
  onAddStrengthExercise: (
    sessionId: string,
    exerciseName: string,
    initialWeightKg?: number,
    initialReps?: number
  ) => void;
  onRemoveStrengthExercise: (sessionId: string, exerciseId: string) => void;
  onAddStrengthSet: (sessionId: string, exerciseId: string) => void;
  onUpdateStrengthSet: (
    sessionId: string,
    exerciseId: string,
    setId: string,
    updates: { weightKg?: number; reps?: number; completed?: boolean }
  ) => void;
  onRemoveStrengthSet: (sessionId: string, exerciseId: string, setId: string) => void;
  onSaveWorkoutTemplate: (
    name: string,
    exercises: Omit<WorkoutTemplateExercise, 'id'>[]
  ) => void;
  onDeleteWorkoutTemplate: (templateId: string) => void;
  onTriggerRestTimer: () => void;
}

export function ExerciseView({
  selectedDate,
  onSelectDate,
  exerciseLogs,
  strengthSessions,
  workoutTemplates,
  userWeightKg,
  addExerciseCaloriesToGoal,
  onToggleAddExerciseToGoal,
  onAddExercise,
  onDeleteExercise,
  onStartEmptyStrengthSession,
  onStartStrengthFromTemplate,
  onDeleteStrengthSession,
  onAddStrengthExercise,
  onRemoveStrengthExercise,
  onAddStrengthSet,
  onUpdateStrengthSet,
  onRemoveStrengthSet,
  onSaveWorkoutTemplate,
  onDeleteWorkoutTemplate,
  onTriggerRestTimer,
}: ExerciseViewProps) {
  const [activeTab, setActiveTab] = useState<'cardio' | 'strength'>('cardio');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(EXERCISE_PRESETS[0].id);
  const [customName, setCustomName] = useState('');
  const [durationStr, setDurationStr] = useState(String(EXERCISE_PRESETS[0].defaultDurationMin));
  const [manualCaloriesStr, setManualCaloriesStr] = useState('');
  const [time, setTime] = useState(getCurrentTimeHHMM());
  const [error, setError] = useState('');

  const summary = calculateDailyExerciseSummary(exerciseLogs, selectedDate);
  const todayStrengthCount = strengthSessions.filter((s) => s.date === selectedDate).length;
  const isCustom = selectedPresetId === 'custom';
  const activePreset = EXERCISE_PRESETS.find((p) => p.id === selectedPresetId) ?? EXERCISE_PRESETS[0];

  const durationNum = Math.max(0, parseInt(durationStr, 10) || 0);
  const autoEstimatedKcal = isCustom
    ? 0
    : estimateExerciseCalories(activePreset.met, userWeightKg, durationNum);
  const effectiveKcal =
    manualCaloriesStr.trim() !== ''
      ? Math.max(0, parseInt(manualCaloriesStr, 10) || 0)
      : autoEstimatedKcal;

  const handleSelectPreset = (id: string) => {
    setSelectedPresetId(id);
    setManualCaloriesStr('');
    setError('');
    const found = EXERCISE_PRESETS.find((p) => p.id === id);
    if (found) {
      setDurationStr(String(found.defaultDurationMin));
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const activityName = isCustom ? customName.trim() : activePreset.name;
    if (!activityName) {
      setError('Lütfen antrenman adını girin.');
      return;
    }
    if (durationNum <= 0) {
      setError('Süre sıfırdan büyük olmalıdır.');
      return;
    }
    if (effectiveKcal <= 0) {
      setError('Lütfen yakılan kalori değerini girin.');
      return;
    }

    onAddExercise({
      name: activityName,
      category: isCustom ? 'Özel' : activePreset.category,
      durationMin: durationNum,
      caloriesBurned: effectiveKcal,
      time: normalizeTimeHHMM(time, getCurrentTimeHHMM()),
    });
    setCustomName('');
    setManualCaloriesStr('');
    setError('');
  };

  return (
    <div className="space-y-6">
      <DateStrip selectedDate={selectedDate} onSelectDate={onSelectDate} />

      {/* Daily Exercise Summary + Calorie Goal Toggle */}
      <section className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <div>
              <p className="text-xs text-slate-400">Yakılan Kalori</p>
              <p className="text-2xl font-bold tabular-nums text-[#F5F5F5] mt-0.5">
                <span data-testid="exercise-total-kcal">{summary.totalCaloriesBurned}</span>
                <span className="text-sm font-normal text-slate-400"> kcal</span>
              </p>
            </div>
            <div className="h-10 w-px bg-slate-800" />
            <div>
              <p className="text-xs text-slate-400">Toplam Süre</p>
              <p className="text-2xl font-bold tabular-nums text-[#F5F5F5] mt-0.5">
                {summary.totalMinutes}
                <span className="text-sm font-normal text-slate-400"> dk</span>
              </p>
            </div>
            <div className="h-10 w-px bg-slate-800 hidden sm:block" />
            <div className="hidden sm:block">
              <p className="text-xs text-slate-400">Antrenman</p>
              <p className="text-2xl font-bold tabular-nums text-[#F5F5F5] mt-0.5">
                {summary.entries.length + todayStrengthCount}
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={addExerciseCaloriesToGoal}
              onChange={onToggleAddExerciseToGoal}
              className="w-4 h-4 rounded accent-emerald-700"
            />
            <span>Yakılan kaloriyi günlük kalori hedefine ekle</span>
          </label>
        </div>
      </section>

      {/* Mode Switcher: Cardio/MET vs Strength Training */}
      <div
        role="tablist"
        aria-label="Antrenman türü"
        className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#161920] border border-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'cardio'}
          onClick={() => setActiveTab('cardio')}
          className={`h-10 px-3 rounded-lg inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'cardio'
              ? 'bg-[#262A34] text-[#F5F5F5] font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Activity className="w-4 h-4 shrink-0" />
          <span>Kardiyo &amp; MET</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'strength'}
          onClick={() => setActiveTab('strength')}
          className={`h-10 px-3 rounded-lg inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'strength'
              ? 'bg-[#262A34] text-[#F5F5F5] font-semibold'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Dumbbell className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>Ağırlık Antrenmanı</span>
          {todayStrengthCount > 0 && (
            <span className="text-[11px] font-semibold tabular-nums text-emerald-400">
              ({todayStrengthCount})
            </span>
          )}
        </button>
      </div>

      {activeTab === 'strength' ? (
        <StrengthTrainingPanel
          selectedDate={selectedDate}
          userWeightKg={userWeightKg}
          strengthSessions={strengthSessions}
          workoutTemplates={workoutTemplates}
          onStartEmptySession={onStartEmptyStrengthSession}
          onStartFromTemplate={onStartStrengthFromTemplate}
          onDeleteSession={onDeleteStrengthSession}
          onAddExercise={onAddStrengthExercise}
          onRemoveExercise={onRemoveStrengthExercise}
          onAddSet={onAddStrengthSet}
          onUpdateSet={onUpdateStrengthSet}
          onRemoveSet={onRemoveStrengthSet}
          onSaveTemplate={onSaveWorkoutTemplate}
          onDeleteTemplate={onDeleteWorkoutTemplate}
          onTriggerRestTimer={onTriggerRestTimer}
          onLogCaloriesFromSession={onAddExercise}
        />
      ) : (
        <>
          {/* Add Exercise Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 sm:p-6 space-y-4"
          >
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
          <h2 className="text-sm font-semibold text-[#F5F5F5]">
            Antrenman Ekle
          </h2>
          <span className="text-xs text-slate-400 tabular-nums">
            Güncel kilo bazlı hesaplama: {userWeightKg} kg
          </span>
        </div>

        {error && (
          <p className="px-3.5 py-2.5 rounded-lg bg-red-950/40 border border-red-900/60 text-xs font-medium text-red-300">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-end">
          <div className={isCustom ? 'sm:col-span-3' : 'sm:col-span-5'}>
            <label htmlFor="ex-preset" className="block text-xs font-medium text-slate-400 mb-1.5">
              Aktivite
            </label>
            <select
              id="ex-preset"
              value={selectedPresetId}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            >
              {EXERCISE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.category})
                </option>
              ))}
              <option value="custom">+ Özel Aktivite Gir</option>
            </select>
          </div>

          {isCustom && (
            <div className="sm:col-span-3">
              <label htmlFor="ex-custom-name" className="block text-xs font-medium text-slate-400 mb-1.5">
                Aktivite Adı
              </label>
              <input
                id="ex-custom-name"
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Örn: Tenis, Kürek"
                className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5]"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <label htmlFor="ex-duration" className="block text-xs font-medium text-slate-400 mb-1.5">
              Süre (dk)
            </label>
            <input
              id="ex-duration"
              type="number"
              min="1"
              max="480"
              value={durationStr}
              onChange={(e) => setDurationStr(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
            />
          </div>

          <div className={isCustom ? 'sm:col-span-2' : 'sm:col-span-3'}>
            <label htmlFor="ex-kcal" className="block text-xs font-medium text-slate-400 mb-1.5">
              Kalori (kcal)
            </label>
            <input
              id="ex-kcal"
              type="number"
              min="1"
              placeholder={String(autoEstimatedKcal || 200)}
              value={manualCaloriesStr}
              onChange={(e) => setManualCaloriesStr(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="ex-time" className="block text-xs font-medium text-slate-400 mb-1.5">
              Saat
            </label>
            <input
              id="ex-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full h-10 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <p className="text-xs text-slate-400 tabular-nums">
            Tahmini yakım: <strong className="text-[#F5F5F5]">{effectiveKcal} kcal</strong>
            {!isCustom && manualCaloriesStr === '' && ` (MET ${activePreset.met})`}
          </p>

          <button
            type="submit"
            className="h-10 px-5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Antrenmanı Kaydet
          </button>
        </div>
      </form>

      {/* Daily Workout List */}
      <section className="rounded-xl bg-[#1C1F26] border border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#F5F5F5]">
            Günün Antrenmanları
          </h3>
          <span className="text-xs tabular-nums text-slate-400">
            {summary.entries.length} kayıt
          </span>
        </div>

        {summary.entries.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-400">
            Bu tarih için henüz egzersiz kaydı girilmedi.
          </div>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {summary.entries.map((ex) => (
              <li
                key={ex.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs tabular-nums text-slate-400">
                      {ex.time}
                    </span>
                    <p className="text-sm font-medium text-[#F5F5F5] truncate">
                      {ex.name}
                    </p>
                  </div>
                  <p className="text-xs text-slate-400 pl-11 mt-0.5 tabular-nums">
                    {ex.durationMin} dakika{ex.category ? ` · ${ex.category}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-semibold tabular-nums text-amber-400 inline-flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    {ex.caloriesBurned} kcal
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteExercise(ex.id)}
                    aria-label={`Antrenmanı sil: ${ex.name}`}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
        </>
      )}
    </div>
  );
}
