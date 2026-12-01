import test from 'node:test';
import assert from 'node:assert/strict';
import type { StrengthWorkoutSession, WorkoutTemplate } from '../types/nutrition';
import {
  calculateSessionMetrics,
  createSessionFromTemplate,
  formatPreviousPerformance,
  formatRestTimerMMSS,
  getPreviousExercisePerformance,
} from './workoutCalculations';

const sampleSessions: StrengthWorkoutSession[] = [
  {
    id: 'sw-old',
    date: '2026-11-25',
    name: 'İtiş',
    startedAt: '18:00',
    durationMin: 45,
    createdAt: '2026-11-25T18:00:00Z',
    exercises: [
      {
        id: 'e1',
        name: 'Bench Press',
        sets: [
          { id: 's1', weightKg: 55, reps: 10, completed: true },
          { id: 's2', weightKg: 57.5, reps: 8, completed: true },
        ],
      },
    ],
  },
  {
    id: 'sw-recent',
    date: '2026-11-29',
    name: 'İtiş',
    startedAt: '18:10',
    durationMin: 50,
    createdAt: '2026-11-29T18:10:00Z',
    exercises: [
      {
        id: 'e2',
        name: 'bench press',
        sets: [
          { id: 's3', weightKg: 60, reps: 10, completed: true },
          { id: 's4', weightKg: 60, reps: 8, completed: true },
          { id: 's5', weightKg: 65, reps: 6, completed: false },
        ],
      },
    ],
  },
];

test('getPreviousExercisePerformance finds latest completed working set case-insensitively', () => {
  const prev = getPreviousExercisePerformance(sampleSessions, 'Bench Press', {
    excludeSessionId: 'sw-today',
    beforeDate: '2026-12-01',
  });
  assert.ok(prev);
  assert.equal(prev.weightKg, 60);
  assert.equal(prev.reps, 10);
  assert.equal(prev.date, '2026-11-29');
  assert.equal(formatPreviousPerformance(prev), 'Önceki: 60 kg × 10');

  // Excluding sw-recent falls back to sw-old
  const older = getPreviousExercisePerformance(sampleSessions, 'Bench Press', {
    excludeSessionId: 'sw-recent',
  });
  assert.ok(older);
  assert.equal(older.weightKg, 57.5);
  assert.equal(older.reps, 8);
  assert.equal(formatPreviousPerformance(older), 'Önceki: 57.5 kg × 8');
});

test('calculateSessionMetrics aggregates completed sets, total volume, and estimated calories', () => {
  const metrics = calculateSessionMetrics(sampleSessions[1], 80);
  assert.equal(metrics.exerciseCount, 1);
  assert.equal(metrics.totalSets, 3);
  assert.equal(metrics.completedSets, 2);
  // 60*10 + 60*8 = 1080 kg (uncompleted 65x6 excluded)
  assert.equal(metrics.totalVolumeKg, 1080);
  assert.ok(metrics.estimatedCaloriesBurned > 0);
});

test('createSessionFromTemplate pre-fills weights from previous sessions and formats rest timer', () => {
  const tpl: WorkoutTemplate = {
    id: 'tpl-push',
    name: 'İtiş',
    createdAt: '2026-11-20T10:00:00Z',
    exercises: [
      { id: 'te1', name: 'Bench Press', defaultSets: 3, defaultReps: 8, defaultWeightKg: 50 },
      { id: 'te2', name: 'Lateral Raise', defaultSets: 4, defaultReps: 12, defaultWeightKg: 10 },
    ],
  };

  const session = createSessionFromTemplate(tpl, '2026-12-01', sampleSessions, '17:30');
  assert.equal(session.name, 'İtiş');
  assert.equal(session.exercises.length, 2);
  // Bench Press should inherit 60 kg x 10 from sw-recent
  assert.equal(session.exercises[0].sets.length, 3);
  assert.equal(session.exercises[0].sets[0].weightKg, 60);
  assert.equal(session.exercises[0].sets[0].reps, 10);
  assert.equal(session.exercises[0].sets[0].completed, false);
  // Lateral Raise has no history -> uses template defaults
  assert.equal(session.exercises[1].sets.length, 4);
  assert.equal(session.exercises[1].sets[0].weightKg, 10);
  assert.equal(session.exercises[1].sets[0].reps, 12);

  assert.equal(formatRestTimerMMSS(90), '01:30');
  assert.equal(formatRestTimerMMSS(60), '01:00');
  assert.equal(formatRestTimerMMSS(5), '00:05');
  assert.equal(formatRestTimerMMSS(-4), '00:00');
});
