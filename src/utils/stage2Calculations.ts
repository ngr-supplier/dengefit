import type { ExerciseLogEntry, WaterLogEntry, WeightLogEntry } from '../types/nutrition';
import { round1 } from './calculations';

export interface ExercisePreset {
  id: string;
  name: string;
  category: string;
  met: number;
  defaultDurationMin: number;
}

export const EXERCISE_PRESETS: ExercisePreset[] = [
  { id: 'walk-brisk', name: 'Tempolu Yürüyüş', category: 'Kardiyo', met: 4.3, defaultDurationMin: 40 },
  { id: 'run-moderate', name: 'Tempolu Koşu (8 km/sa)', category: 'Kardiyo', met: 8.3, defaultDurationMin: 30 },
  { id: 'run-fast', name: 'Hızlı Koşu (10+ km/sa)', category: 'Kardiyo', met: 10.5, defaultDurationMin: 25 },
  { id: 'weights', name: 'Ağırlık / Direnç Antrenmanı', category: 'Kuvvet', met: 5.5, defaultDurationMin: 45 },
  { id: 'hiit', name: 'HIIT / Fonksiyonel Antrenman', category: 'Kardiyo', met: 8.8, defaultDurationMin: 25 },
  { id: 'cycling', name: 'Bisiklet (Orta Tempo)', category: 'Kardiyo', met: 6.8, defaultDurationMin: 40 },
  { id: 'swimming', name: 'Yüzme (Serbest)', category: 'Kardiyo', met: 7.0, defaultDurationMin: 35 },
  { id: 'pilates', name: 'Pilates / Core', category: 'Esneklik', met: 3.5, defaultDurationMin: 45 },
  { id: 'yoga', name: 'Yoga / Esneme', category: 'Esneklik', met: 2.8, defaultDurationMin: 30 },
  { id: 'jump-rope', name: 'İp Atlama', category: 'Kardiyo', met: 11.0, defaultDurationMin: 15 },
  { id: 'football', name: 'Halı Saha / Basketbol', category: 'Spor', met: 7.5, defaultDurationMin: 60 },
  { id: 'elliptical', name: 'Eliptik Bisiklet', category: 'Kardiyo', met: 5.8, defaultDurationMin: 30 },
];

/**
 * Standard ACSM MET calorie formula:
 * kcal = (MET * 3.5 * weightKg / 200) * durationMin
 */
export function estimateExerciseCalories(met: number, weightKg: number, durationMin: number): number {
  const safeMet = Math.max(1, met);
  const safeWeight = Math.max(30, weightKg);
  const safeDuration = Math.max(0, durationMin);
  return Math.round(((safeMet * 3.5 * safeWeight) / 200) * safeDuration);
}

export interface DailyWaterSummary {
  totalMl: number;
  targetMl: number;
  remainingMl: number;
  progressPct: number;
  glassesCount: number; // 250ml units
  entries: WaterLogEntry[];
}

export function calculateDailyWaterSummary(
  waterLogs: WaterLogEntry[],
  date: string,
  targetMl: number
): DailyWaterSummary {
  const entries = waterLogs
    .filter((w) => w.date === date)
    .slice()
    .sort((a, b) => a.time.localeCompare(b.time));

  const totalMl = entries.reduce((sum, w) => sum + Math.max(0, w.amountMl), 0);
  const safeTarget = Math.max(250, targetMl);
  const remainingMl = Math.max(0, safeTarget - totalMl);
  const progressPct = Math.min(100, Math.round((totalMl / safeTarget) * 100));
  const glassesCount = round1(totalMl / 250);

  return {
    totalMl,
    targetMl: safeTarget,
    remainingMl,
    progressPct,
    glassesCount,
    entries,
  };
}

export interface DailyExerciseSummary {
  totalMinutes: number;
  totalCaloriesBurned: number;
  entries: ExerciseLogEntry[];
}

export function calculateDailyExerciseSummary(
  exerciseLogs: ExerciseLogEntry[],
  date: string
): DailyExerciseSummary {
  const entries = exerciseLogs
    .filter((e) => e.date === date)
    .slice()
    .sort((a, b) => a.time.localeCompare(b.time));

  const totalMinutes = entries.reduce((sum, e) => sum + Math.max(0, e.durationMin), 0);
  const totalCaloriesBurned = entries.reduce((sum, e) => sum + Math.max(0, e.caloriesBurned), 0);

  return {
    totalMinutes,
    totalCaloriesBurned,
    entries,
  };
}

export interface WeightStats {
  sortedLogs: WeightLogEntry[];
  latestWeightKg: number;
  startWeightKg: number;
  changeFromStartKg: number;
  remainingToTargetKg: number; // current - target (positive = need to lose, negative = need to gain)
  bmi: number;
  bmiLabel: string;
}

export function calculateBMI(weightKg: number, heightCm: number): { bmi: number; label: string } {
  const heightM = Math.max(0.8, heightCm / 100);
  const bmi = round1(weightKg / (heightM * heightM));
  if (bmi < 18.5) return { bmi, label: 'Zayıf' };
  if (bmi < 25) return { bmi, label: 'Normal' };
  if (bmi < 30) return { bmi, label: 'Fazla Kilolu' };
  return { bmi, label: 'Obez' };
}

export function calculateWeightStats(
  weightLogs: WeightLogEntry[],
  fallbackWeightKg: number,
  targetWeightKg: number,
  heightCm: number
): WeightStats {
  const sortedLogs = weightLogs
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  const latestWeightKg =
    sortedLogs.length > 0 ? sortedLogs[sortedLogs.length - 1].weightKg : fallbackWeightKg;
  const startWeightKg = sortedLogs.length > 0 ? sortedLogs[0].weightKg : fallbackWeightKg;
  const changeFromStartKg = round1(latestWeightKg - startWeightKg);
  const remainingToTargetKg = round1(latestWeightKg - targetWeightKg);
  const { bmi, label: bmiLabel } = calculateBMI(latestWeightKg, heightCm);

  return {
    sortedLogs,
    latestWeightKg,
    startWeightKg,
    changeFromStartKg,
    remainingToTargetKg,
    bmi,
    bmiLabel,
  };
}
