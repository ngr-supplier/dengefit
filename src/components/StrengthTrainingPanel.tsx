import { useMemo, useState, type FormEvent } from 'react';
import {
  BookmarkPlus,
  Check,
  Dumbbell,
  Flame,
  History,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  StrengthWorkoutSession,
  WorkoutTemplate,
  WorkoutTemplateExercise,
} from '../types/nutrition';
import { getCurrentTimeHHMM } from '../utils/calculations';
import {
  POPULAR_STRENGTH_EXERCISES,
  calculateSessionMetrics,
  formatPreviousPerformance,
  getPreviousExercisePerformance,
} from '../utils/workoutCalculations';

interface StrengthTrainingPanelProps {
  selectedDate: string;
  userWeightKg: number;
  strengthSessions: StrengthWorkoutSession[];
  workoutTemplates: WorkoutTemplate[];
  onStartEmptySession: (name?: string) => void;
  onStartFromTemplate: (template: WorkoutTemplate) => void;
  onDeleteSession: (sessionId: string) => void;
  onAddExercise: (
    sessionId: string,
    exerciseName: string,
    initialWeightKg?: number,
    initialReps?: number
  ) => void;
  onRemoveExercise: (sessionId: string, exerciseId: string) => void;
  onAddSet: (sessionId: string, exerciseId: string) => void;
  onUpdateSet: (
    sessionId: string,
    exerciseId: string,
    setId: string,
    updates: { weightKg?: number; reps?: number; completed?: boolean }
  ) => void;
  onRemoveSet: (sessionId: string, exerciseId: string, setId: string) => void;
  onSaveTemplate: (name: string, exercises: Omit<WorkoutTemplateExercise, 'id'>[]) => void;
  onDeleteTemplate: (templateId: string) => void;
  onTriggerRestTimer: () => void;
  onLogCaloriesFromSession: (params: {
    name: string;
    category: string;
    durationMin: number;
    caloriesBurned: number;
    time: string;
  }) => void;
}

interface DraftTemplateExercise {
  name: string;
  defaultSets: string;
  defaultReps: string;
  defaultWeightKg: string;
}

export function StrengthTrainingPanel({
  selectedDate,
  userWeightKg,
  strengthSessions,
  workoutTemplates,
  onStartEmptySession,
  onStartFromTemplate,
  onDeleteSession,
  onAddExercise,
  onRemoveExercise,
  onAddSet,
  onUpdateSet,
  onRemoveSet,
  onSaveTemplate,
  onDeleteTemplate,
  onTriggerRestTimer,
  onLogCaloriesFromSession,
}: StrengthTrainingPanelProps) {
  const [creatingTemplate, setCreatingTemplate] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplExercises, setTplExercises] = useState<DraftTemplateExercise[]>([
    { name: '', defaultSets: '3', defaultReps: '10', defaultWeightKg: '20' },
  ]);
  const [tplError, setTplError] = useState('');

  const [newExerciseInputs, setNewExerciseInputs] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');

  const todaySessions = useMemo(
    () => strengthSessions.filter((s) => s.date === selectedDate),
    [strengthSessions, selectedDate]
  );

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3200);
  };

  const handleSaveNewTemplate = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = tplName.trim();
    if (!cleanName) {
      setTplError('Lütfen rutin adını girin (örn: İtiş, Çekiş, Üst Vücut).');
      return;
    }
    const validRows = tplExercises
      .map((row) => ({
        name: row.name.trim(),
        defaultSets: Math.max(1, parseInt(row.defaultSets, 10) || 3),
        defaultReps: Math.max(1, parseInt(row.defaultReps, 10) || 10),
        defaultWeightKg: Math.max(0, parseFloat(row.defaultWeightKg) || 0),
      }))
      .filter((r) => r.name.length > 0);

    if (validRows.length === 0) {
      setTplError('Rutine en az 1 hareket ekleyin.');
      return;
    }

    onSaveTemplate(cleanName, validRows);
    setTplName('');
    setTplExercises([{ name: '', defaultSets: '3', defaultReps: '10', defaultWeightKg: '20' }]);
    setTplError('');
    setCreatingTemplate(false);
    showTempNotice(`"${cleanName}" rutini kaydedildi.`);
  };

  const handleAddExerciseSubmit = (e: FormEvent, sessionId: string) => {
    e.preventDefault();
    const raw = (newExerciseInputs[sessionId] ?? '').trim();
    if (!raw) return;
    const prev = getPreviousExercisePerformance(strengthSessions, raw, {
      excludeSessionId: sessionId,
      beforeDate: selectedDate,
    });
    onAddExercise(sessionId, raw, prev ? prev.weightKg : 20, prev ? prev.reps : 10);
    setNewExerciseInputs((curr) => ({ ...curr, [sessionId]: '' }));
  };

  const handleSaveSessionAsTemplate = (session: StrengthWorkoutSession) => {
    if (session.exercises.length === 0) return;
    const mapped = session.exercises.map((ex) => {
      const firstSet = ex.sets[0];
      return {
        name: ex.name,
        defaultSets: Math.max(1, ex.sets.length),
        defaultReps: firstSet ? firstSet.reps : 10,
        defaultWeightKg: firstSet ? firstSet.weightKg : 20,
      };
    });
    onSaveTemplate(session.name, mapped);
    showTempNotice(`"${session.name}" rutin olarak kaydedildi.`);
  };

  return (
    <div className="space-y-6">
      <datalist id="strength-exercise-suggestions">
        {POPULAR_STRENGTH_EXERCISES.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {notice && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-lg bg-emerald-950/40 border border-emerald-900/60 text-xs font-medium text-emerald-300 flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Ready Workout Templates (Routines) */}
      <section
        aria-label="Hazır antrenman rutinleri"
        className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              Hazır Antrenman Şablonları (Rutinler)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Rutinlerinizi tek tıkla başlatın; önceki ağırlık ve tekrar kayıtlarınız otomatik gelir.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onStartEmptySession('Serbest Ağırlık Antrenmanı')}
              className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#161920] hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Boş Antrenman
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingTemplate((v) => !v);
                setTplError('');
              }}
              className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Yeni Rutin Oluştur
            </button>
          </div>
        </div>

        {creatingTemplate && (
          <form
            onSubmit={handleSaveNewTemplate}
            className="rounded-xl bg-[#161920] border border-slate-800 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#F5F5F5]">Yeni Antrenman Rutini</p>
              <button
                type="button"
                onClick={() => setCreatingTemplate(false)}
                aria-label="Rutin formunu kapat"
                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {tplError && (
              <p className="px-3 py-2 rounded-lg bg-red-950/40 border border-red-900/60 text-xs text-red-300">
                {tplError}
              </p>
            )}

            <div>
              <label htmlFor="tpl-name" className="block text-xs font-medium text-slate-400 mb-1">
                Rutin Adı
              </label>
              <input
                id="tpl-name"
                type="text"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Örn: Üst Vücut A, İtiş, Çekiş"
                className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-2 text-[11px] font-medium text-slate-400 px-1">
                <span className="col-span-5">Hareket Adı</span>
                <span className="col-span-2">Set</span>
                <span className="col-span-2">Tekrar</span>
                <span className="col-span-2">Kg</span>
                <span className="col-span-1" />
              </div>

              {tplExercises.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    list="strength-exercise-suggestions"
                    aria-label={`Rutin hareketi ${idx + 1}`}
                    value={row.name}
                    onChange={(e) =>
                      setTplExercises((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                      )
                    }
                    placeholder="Örn: Bench Press"
                    className="col-span-5 h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs text-[#F5F5F5]"
                  />
                  <input
                    type="number"
                    min="1"
                    max="15"
                    aria-label={`Set sayısı ${idx + 1}`}
                    value={row.defaultSets}
                    onChange={(e) =>
                      setTplExercises((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, defaultSets: e.target.value } : item
                        )
                      )
                    }
                    className="col-span-2 h-9 px-2 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
                  />
                  <input
                    type="number"
                    min="1"
                    max="100"
                    aria-label={`Tekrar sayısı ${idx + 1}`}
                    value={row.defaultReps}
                    onChange={(e) =>
                      setTplExercises((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, defaultReps: e.target.value } : item
                        )
                      )
                    }
                    className="col-span-2 h-9 px-2 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    aria-label={`Ağırlık ${idx + 1}`}
                    value={row.defaultWeightKg}
                    onChange={(e) =>
                      setTplExercises((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, defaultWeightKg: e.target.value } : item
                        )
                      )
                    }
                    className="col-span-2 h-9 px-2 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
                  />
                  <button
                    type="button"
                    disabled={tplExercises.length <= 1}
                    onClick={() =>
                      setTplExercises((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Hareketi kaldır ${idx + 1}`}
                    className="col-span-1 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-red-400 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() =>
                  setTplExercises((prev) => [
                    ...prev,
                    { name: '', defaultSets: '3', defaultReps: '10', defaultWeightKg: '20' },
                  ])
                }
                className="h-8 px-3 inline-flex items-center gap-1 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Hareket Satırı Ekle
              </button>

              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
              >
                Rutini Kaydet
              </button>
            </div>
          </form>
        )}

        {workoutTemplates.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">
            Henüz kayıtlı antrenman rutininiz yok. &ldquo;Yeni Rutin Oluştur&rdquo; ile hızlıca ekleyebilirsiniz.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {workoutTemplates.map((tpl) => (
              <div
                key={tpl.id}
                data-testid={`workout-template-${tpl.id}`}
                className="rounded-xl bg-[#161920] border border-slate-800 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#F5F5F5] truncate">
                      {tpl.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onDeleteTemplate(tpl.id)}
                      aria-label={`Rutini sil: ${tpl.name}`}
                      className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] font-medium text-emerald-400 tabular-nums">
                    {tpl.exercises.length} hareket
                  </p>
                  <p className="text-xs text-slate-400 line-clamp-2">
                    {tpl.exercises.map((e) => e.name).join(', ')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onStartFromTemplate(tpl);
                    showTempNotice(`"${tpl.name}" antrenmanı başlatıldı.`);
                  }}
                  className="w-full h-9 px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Antrenmanı Başlat
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Strength Workout Sessions for Selected Date */}
      <section aria-label="Günün ağırlık antrenmanları" className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-[#F5F5F5]">
            Günün Ağırlık Antrenmanları
          </h2>
          <span className="text-xs text-slate-400 tabular-nums">
            {todaySessions.length} oturum
          </span>
        </div>

        {todaySessions.length === 0 ? (
          <div className="rounded-xl bg-[#1C1F26] border border-slate-800 px-5 py-10 text-center space-y-2">
            <div className="w-11 h-11 rounded-xl bg-[#161920] border border-slate-800 text-emerald-400 flex items-center justify-center mx-auto">
              <Dumbbell className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-slate-200">
              Bu tarih için henüz ağırlık antrenmanı başlatılmadı.
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Yukarıdaki hazır rutinlerden birini tek tıkla başlatabilir veya boş bir antrenman açarak set, ağırlık ve tekrarlarınızı takip edebilirsiniz.
            </p>
          </div>
        ) : (
          todaySessions.map((session) => {
            const metrics = calculateSessionMetrics(session, userWeightKg);
            const newExDraft = newExerciseInputs[session.id] ?? '';

            return (
              <div
                key={session.id}
                data-testid={`strength-session-${session.id}`}
                className="rounded-xl bg-[#1C1F26] border border-slate-800 overflow-hidden"
              >
                {/* Session Header */}
                <div className="px-5 py-4 bg-[#161920] border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Dumbbell className="w-4 h-4 text-emerald-400 shrink-0" />
                      <h3 className="text-sm font-semibold text-[#F5F5F5] truncate">
                        {session.name}
                      </h3>
                      <span className="text-xs text-slate-400 tabular-nums">
                        · {session.startedAt}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 tabular-nums">
                      Set: <strong className="text-slate-200">{metrics.completedSets}/{metrics.totalSets}</strong>
                      {' · '}Hacim: <strong className="text-slate-200">{metrics.totalVolumeKg.toLocaleString('tr-TR')} kg</strong>
                      {metrics.estimatedCaloriesBurned > 0 && (
                        <>
                          {' · '}Tahmini: <strong className="text-amber-400">{metrics.estimatedCaloriesBurned} kcal</strong>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {metrics.estimatedCaloriesBurned > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onLogCaloriesFromSession({
                            name: `${session.name} (Ağırlık)`,
                            category: 'Kuvvet',
                            durationMin: session.durationMin || 45,
                            caloriesBurned: metrics.estimatedCaloriesBurned,
                            time: session.startedAt || getCurrentTimeHHMM(),
                          });
                          showTempNotice(
                            `${metrics.estimatedCaloriesBurned} kcal yakılan egzersizlere eklendi.`
                          );
                        }}
                        className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-medium whitespace-nowrap cursor-pointer"
                      >
                        <Flame className="w-3.5 h-3.5" />
                        Kaloriye Aktar
                      </button>
                    )}

                    {session.exercises.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSaveSessionAsTemplate(session)}
                        className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-medium whitespace-nowrap cursor-pointer"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        Rutin Kaydet
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteSession(session.id)}
                      aria-label={`Ağırlık antrenmanını sil: ${session.name}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Exercises List */}
                <div className="divide-y divide-slate-800/80">
                  {session.exercises.map((exercise) => {
                    const prevPerf = getPreviousExercisePerformance(
                      strengthSessions,
                      exercise.name,
                      { excludeSessionId: session.id, beforeDate: selectedDate }
                    );
                    const prevLabel = formatPreviousPerformance(prevPerf);

                    return (
                      <div key={exercise.id} className="p-4 sm:p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <h4 className="text-sm font-semibold text-[#F5F5F5]">
                              {exercise.name}
                            </h4>
                            {prevLabel && (
                              <span
                                data-testid={`prev-perf-${exercise.id}`}
                                className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-md"
                              >
                                <History className="w-3 h-3 shrink-0" />
                                {prevLabel}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onRemoveExercise(session.id, exercise.id)}
                            aria-label={`Hareketi kaldır: ${exercise.name}`}
                            className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Set Table Header */}
                        <div className="grid grid-cols-12 gap-2 text-[11px] font-medium text-slate-400 px-2">
                          <span className="col-span-2">Set No</span>
                          <span className="col-span-4">Ağırlık (kg)</span>
                          <span className="col-span-3">Tekrar</span>
                          <span className="col-span-2 text-center">Tamam</span>
                          <span className="col-span-1" />
                        </div>

                        {/* Set Rows */}
                        <div className="space-y-1.5">
                          {exercise.sets.map((set, setIdx) => (
                            <div
                              key={set.id}
                              className={`grid grid-cols-12 gap-2 items-center px-2 py-1.5 rounded-lg border transition-colors ${
                                set.completed
                                  ? 'bg-emerald-950/25 border-emerald-800/50'
                                  : 'bg-[#161920] border-slate-800/80'
                              }`}
                            >
                              <span className="col-span-2 text-xs font-semibold tabular-nums text-slate-300 pl-1">
                                #{setIdx + 1}
                              </span>

                              <div className="col-span-4">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.5"
                                  aria-label={`${exercise.name} set ${setIdx + 1} ağırlık kg`}
                                  value={set.weightKg}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    onUpdateSet(session.id, exercise.id, set.id, {
                                      weightKg: Number.isFinite(val) && val >= 0 ? val : 0,
                                    });
                                  }}
                                  className="w-full h-8 px-2.5 rounded-md border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                />
                              </div>

                              <div className="col-span-3">
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  aria-label={`${exercise.name} set ${setIdx + 1} tekrar`}
                                  value={set.reps}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10);
                                    onUpdateSet(session.id, exercise.id, set.id, {
                                      reps: Number.isFinite(val) && val >= 0 ? val : 0,
                                    });
                                  }}
                                  className="w-full h-8 px-2.5 rounded-md border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                />
                              </div>

                              <div className="col-span-2 flex justify-center">
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={set.completed}
                                  aria-label={`${exercise.name} set ${setIdx + 1} tamamlandı`}
                                  onClick={() => {
                                    const nextCompleted = !set.completed;
                                    onUpdateSet(session.id, exercise.id, set.id, {
                                      completed: nextCompleted,
                                    });
                                    if (nextCompleted) {
                                      onTriggerRestTimer();
                                    }
                                  }}
                                  className={`h-8 w-8 rounded-md inline-flex items-center justify-center border transition-colors cursor-pointer ${
                                    set.completed
                                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                      : 'bg-[#0F1115] border-slate-700 text-slate-500 hover:border-emerald-500/60 hover:text-emerald-400'
                                  }`}
                                >
                                  <Check className="w-4 h-4 stroke-[2.5]" />
                                </button>
                              </div>

                              <div className="col-span-1 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => onRemoveSet(session.id, exercise.id, set.id)}
                                  aria-label={`${exercise.name} set ${setIdx + 1} sil`}
                                  className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-red-400 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => onAddSet(session.id, exercise.id)}
                          className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-700 hover:border-emerald-600/60 hover:text-emerald-400 text-xs font-medium text-slate-400 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Set Ekle
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Add Exercise Footer */}
                <form
                  onSubmit={(e) => handleAddExerciseSubmit(e, session.id)}
                  className="px-4 sm:px-5 py-3.5 bg-[#161920] border-t border-slate-800 flex items-center gap-2"
                >
                  <input
                    type="text"
                    list="strength-exercise-suggestions"
                    aria-label="Antrenmana hareket ekle"
                    value={newExDraft}
                    onChange={(e) =>
                      setNewExerciseInputs((curr) => ({ ...curr, [session.id]: e.target.value }))
                    }
                    placeholder="Hareket adı yazın (örn: Bench Press, Back Squat)..."
                    className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-xs text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Hareket Ekle
                  </button>
                </form>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
