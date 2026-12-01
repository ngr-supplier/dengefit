import type {
  StrengthExerciseLog,
  StrengthSet,
  StrengthWorkoutSession,
  WorkoutTemplate,
} from '../types/nutrition';

export interface PreviousExercisePerformance {
  weightKg: number;
  reps: number;
  date: string;
  setCount: number;
}

export interface StrengthSessionMetrics {
  exerciseCount: number;
  totalSets: number;
  completedSets: number;
  totalVolumeKg: number;
  estimatedCaloriesBurned: number;
}

/**
 * Common Turkish/international strength training exercises for quick suggestions.
 */
export const POPULAR_STRENGTH_EXERCISES: string[] = [
  'Bench Press',
  'Incline Dumbbell Press',
  'Overhead Press',
  'Lateral Raise',
  'Triceps Pushdown',
  'Barbell Row',
  'Lat Pulldown',
  'Seated Cable Row',
  'Face Pull',
  'Barbell Curl',
  'Back Squat',
  'Romanian Deadlift',
  'Leg Press',
  'Leg Extension',
  'Lying Leg Curl',
  'Standing Calf Raise',
  'Deadlift',
  'Pull-Up (Barfiks)',
  'Dips',
  'Plank',
];

function normalizeExerciseName(name: string): string {
  return name.trim().toLocaleLowerCase('tr-TR');
}

/**
 * Find the most recent performance for a given exercise from prior sessions
 * (strictly excluding `excludeSessionId`, and optionally looking at dates <= `beforeOrOnDate`).
 * Returns the top working set (highest weight, tie-broken by reps) from the most recent session.
 */
export function getPreviousExercisePerformance(
  sessions: StrengthWorkoutSession[],
  exerciseName: string,
  options?: { excludeSessionId?: string; beforeDate?: string }
): PreviousExercisePerformance | null {
  const target = normalizeExerciseName(exerciseName);
  if (!target) return null;

  const candidates = sessions
    .filter((s) => {
      if (options?.excludeSessionId && s.id === options.excludeSessionId) return false;
      if (options?.beforeDate && s.date > options.beforeDate) return false;
      return true;
    })
    .slice()
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });

  for (const session of candidates) {
    const matched = session.exercises.find(
      (ex) => normalizeExerciseName(ex.name) === target
    );
    if (!matched || matched.sets.length === 0) continue;

    // Prefer completed sets; if none marked completed in history, fall back to logged sets with reps > 0
    const completed = matched.sets.filter((s) => s.completed && s.reps > 0);
    const pool = completed.length > 0 ? completed : matched.sets.filter((s) => s.reps > 0);
    if (pool.length === 0) continue;

    // Best working set: highest weightKg, then highest reps
    const best = pool.reduce<StrengthSet>((acc, curr) => {
      if (curr.weightKg > acc.weightKg) return curr;
      if (curr.weightKg === acc.weightKg && curr.reps > acc.reps) return curr;
      return acc;
    }, pool[0]);

    return {
      weightKg: best.weightKg,
      reps: best.reps,
      date: session.date,
      setCount: pool.length,
    };
  }

  return null;
}

/**
 * Format previous exercise record cleanly in Turkish: "Önceki: 60 kg × 10"
 */
export function formatPreviousPerformance(prev: PreviousExercisePerformance | null): string | null {
  if (!prev) return null;
  const weightText =
    prev.weightKg > 0
      ? `${Number.isInteger(prev.weightKg) ? prev.weightKg : prev.weightKg.toFixed(1)} kg`
      : 'Vücut Ağırlığı';
  return `Önceki: ${weightText} × ${prev.reps}`;
}

/**
 * Compute aggregate volume, sets, and estimated calories for a strength session.
 */
export function calculateSessionMetrics(
  session: StrengthWorkoutSession,
  userWeightKg = 75
): StrengthSessionMetrics {
  let totalSets = 0;
  let completedSets = 0;
  let totalVolumeKg = 0;

  for (const ex of session.exercises) {
    for (const set of ex.sets) {
      totalSets += 1;
      if (set.completed) {
        completedSets += 1;
        totalVolumeKg += Math.max(0, set.weightKg) * Math.max(0, set.reps);
      }
    }
  }

  // Conservative resistance training kcal estimate (~4.5 kcal/min scaled by body weight, or ~7 kcal per completed working set)
  const durationBased =
    session.durationMin > 0 ? (5.0 * 3.5 * Math.max(40, userWeightKg) / 200) * session.durationMin : 0;
  const setBased = completedSets * 8;
  const estimatedCaloriesBurned = Math.round(Math.max(setBased, completedSets > 0 ? durationBased : 0));

  return {
    exerciseCount: session.exercises.length,
    totalSets,
    completedSets,
    totalVolumeKg: Math.round(totalVolumeKg),
    estimatedCaloriesBurned,
  };
}

/**
 * Instantiate a fresh StrengthWorkoutSession from a WorkoutTemplate,
 * pre-filling weights/reps from the user's latest history when available.
 */
export function createSessionFromTemplate(
  template: WorkoutTemplate,
  date: string,
  pastSessions: StrengthWorkoutSession[],
  startedAt: string
): StrengthWorkoutSession {
  const stamp = Date.now();
  const exercises: StrengthExerciseLog[] = template.exercises.map((tplEx, idx) => {
    const prev = getPreviousExercisePerformance(pastSessions, tplEx.name, { beforeDate: date });
    const setCount = Math.max(1, tplEx.defaultSets || 3);
    const weightKg = prev ? prev.weightKg : tplEx.defaultWeightKg;
    const reps = prev ? prev.reps : tplEx.defaultReps;

    const sets: StrengthSet[] = Array.from({ length: setCount }, (_, sIdx) => ({
      id: `set-${stamp}-${idx}-${sIdx}-${Math.random().toString(36).slice(2, 5)}`,
      weightKg,
      reps,
      completed: false,
    }));

    return {
      id: `sex-${stamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      name: tplEx.name,
      sets,
    };
  });

  return {
    id: `sw-${stamp}-${Math.random().toString(36).slice(2, 6)}`,
    date,
    name: template.name,
    templateId: template.id,
    startedAt,
    durationMin: Math.max(30, exercises.length * 10),
    exercises,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Format rest timer countdown seconds into MM:SS (e.g. 90 -> "01:30").
 */
export function formatRestTimerMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
