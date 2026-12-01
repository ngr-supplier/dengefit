import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBMI,
  calculateDailyExerciseSummary,
  calculateDailyWaterSummary,
  calculateWeightStats,
  estimateExerciseCalories,
} from './stage2Calculations';
import type { ExerciseLogEntry, WaterLogEntry, WeightLogEntry } from '../types/nutrition';

test('Water summary aggregates ml, remaining, glasses, and caps percentage at 100', () => {
  const logs: WaterLogEntry[] = [
    { id: '1', date: '2026-12-01', amountMl: 500, time: '10:00' },
    { id: '2', date: '2026-12-01', amountMl: 250, time: '08:30' },
    { id: '3', date: '2026-11-30', amountMl: 1000, time: '12:00' },
  ];

  const summary = calculateDailyWaterSummary(logs, '2026-12-01', 2500);
  assert.equal(summary.totalMl, 750);
  assert.equal(summary.remainingMl, 1750);
  assert.equal(summary.progressPct, 30);
  assert.equal(summary.glassesCount, 3);
  assert.equal(summary.entries[0].id, '2'); // sorted by time

  const overGoal = calculateDailyWaterSummary(
    [{ id: '4', date: '2026-12-01', amountMl: 3500, time: '18:00' }],
    '2026-12-01',
    2500
  );
  assert.equal(overGoal.remainingMl, 0);
  assert.equal(overGoal.progressPct, 100);
});

test('Exercise MET formula estimates burned calories accurately', () => {
  // 8.3 MET * 3.5 * 80kg / 200 * 30 min = 11.62 * 30 = 348.6 -> 349
  assert.equal(estimateExerciseCalories(8.3, 80, 30), 349);
  assert.equal(estimateExerciseCalories(5.5, 70, 0), 0);
});

test('Daily exercise summary totals minutes and calories for selected date', () => {
  const logs: ExerciseLogEntry[] = [
    { id: 'e1', date: '2026-12-01', name: 'Koşu', durationMin: 30, caloriesBurned: 340, time: '07:30' },
    { id: 'e2', date: '2026-12-01', name: 'Yürüyüş', durationMin: 20, caloriesBurned: 110, time: '18:00' },
    { id: 'e3', date: '2026-11-30', name: 'Bisiklet', durationMin: 45, caloriesBurned: 400, time: '17:00' },
  ];
  const summary = calculateDailyExerciseSummary(logs, '2026-12-01');
  assert.equal(summary.totalMinutes, 50);
  assert.equal(summary.totalCaloriesBurned, 450);
  assert.equal(summary.entries.length, 2);
});

test('Weight stats and BMI calculation sort chronologically and compute deltas', () => {
  const bmiNormal = calculateBMI(72, 178);
  assert.equal(bmiNormal.bmi, 22.7);
  assert.equal(bmiNormal.label, 'Normal');

  const logs: WeightLogEntry[] = [
    { id: 'w2', date: '2026-12-01', weightKg: 79.2, waistCm: 85 },
    { id: 'w1', date: '2026-11-20', weightKg: 80.5, waistCm: 87 },
  ];
  const stats = calculateWeightStats(logs, 80, 74, 178);
  assert.equal(stats.startWeightKg, 80.5);
  assert.equal(stats.latestWeightKg, 79.2);
  assert.equal(stats.changeFromStartKg, -1.3);
  assert.equal(stats.remainingToTargetKg, 5.2);
  assert.equal(stats.sortedLogs[0].id, 'w1');
});
