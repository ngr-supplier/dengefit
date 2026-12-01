import type { Gender, WeightLogEntry } from '../types/nutrition';
import { round1 } from './calculations';
import { calculateBMI } from './stage2Calculations';

export type BodyChartMetric =
  | 'weightKg'
  | 'skeletalMuscleKg'
  | 'bodyFatPct'
  | 'leanBodyMassKg'
  | 'visceralFat'
  | 'bodyWaterPct'
  | 'bmrKcal';

export interface BodyChartMetricMeta {
  id: BodyChartMetric;
  label: string;
  shortLabel: string;
  unit: string;
  decimals: number;
  strokeClass: string;
  gradientColor: string;
}

export const BODY_CHART_METRICS: BodyChartMetricMeta[] = [
  {
    id: 'weightKg',
    label: 'Kilo',
    shortLabel: 'Kilo',
    unit: 'kg',
    decimals: 1,
    strokeClass: 'stroke-emerald-400',
    gradientColor: '#10B981',
  },
  {
    id: 'skeletalMuscleKg',
    label: 'İskelet Kası',
    shortLabel: 'İskelet Kası',
    unit: 'kg',
    decimals: 1,
    strokeClass: 'stroke-sky-400',
    gradientColor: '#38BDF8',
  },
  {
    id: 'bodyFatPct',
    label: 'Yağ Oranı',
    shortLabel: 'Yağ %',
    unit: '%',
    decimals: 1,
    strokeClass: 'stroke-amber-400',
    gradientColor: '#FBBF24',
  },
  {
    id: 'leanBodyMassKg',
    label: 'Yağsız Kütle',
    shortLabel: 'Yağsız Kütle',
    unit: 'kg',
    decimals: 1,
    strokeClass: 'stroke-teal-400',
    gradientColor: '#2DD4BF',
  },
  {
    id: 'visceralFat',
    label: 'Viseral Yağ',
    shortLabel: 'Viseral Yağ',
    unit: 'seviye',
    decimals: 0,
    strokeClass: 'stroke-orange-400',
    gradientColor: '#FB923C',
  },
  {
    id: 'bodyWaterPct',
    label: 'Vücut Su Oranı',
    shortLabel: 'Su %',
    unit: '%',
    decimals: 1,
    strokeClass: 'stroke-cyan-400',
    gradientColor: '#22D3EE',
  },
  {
    id: 'bmrKcal',
    label: 'Bazal Metabolizma',
    shortLabel: 'BMR',
    unit: 'kcal',
    decimals: 0,
    strokeClass: 'stroke-violet-400',
    gradientColor: '#A78BFA',
  },
];

export type BodyCompositionSummaryKey =
  | 'bodyFatPct'
  | 'skeletalMuscleKg'
  | 'leanBodyMassKg'
  | 'visceralFat'
  | 'bodyWaterPct'
  | 'boneMassKg'
  | 'proteinPct'
  | 'bmrKcal'
  | 'waistCm';

export type ReferenceTone = 'emerald' | 'amber' | 'red' | 'slate';

export interface MetricReferenceStatus {
  label: string;
  tone: ReferenceTone;
}

export interface BodyCompositionSummaryCard {
  key: BodyCompositionSummaryKey;
  label: string;
  value: number;
  formattedValue: string;
  unit: string;
  delta: number | null;
  deltaFormatted: string | null;
  /** Whether a positive delta is generally favorable (e.g. muscle up = good, fat up = warn) */
  higherIsBetter: boolean | null;
  reference: MetricReferenceStatus;
  date: string;
}

/**
 * Estimate lean body mass from weight & body fat percentage:
 * weightKg * (1 - bodyFatPct / 100)
 */
export function estimateLeanBodyMassKg(
  weightKg: number,
  bodyFatPct?: number
): number | undefined {
  if (
    !Number.isFinite(weightKg) ||
    weightKg <= 0 ||
    bodyFatPct === undefined ||
    !Number.isFinite(bodyFatPct) ||
    bodyFatPct <= 0 ||
    bodyFatPct >= 80
  ) {
    return undefined;
  }
  return round1(weightKg * (1 - bodyFatPct / 100));
}

/**
 * Resolve Lean Body Mass for an entry: explicit value first, else formula fallback.
 */
export function resolveLeanBodyMassKg(entry: WeightLogEntry): number | undefined {
  if (entry.leanBodyMassKg !== undefined && Number.isFinite(entry.leanBodyMassKg)) {
    return round1(entry.leanBodyMassKg);
  }
  return estimateLeanBodyMassKg(entry.weightKg, entry.bodyFatPct);
}

/**
 * Resolve BMI for an entry: explicit smart-scale BMI if logged, otherwise computed from height & weight.
 */
export function resolveEntryBMI(
  entry: WeightLogEntry,
  heightCm: number
): { bmi: number; label: string; tone: ReferenceTone } {
  const computed = calculateBMI(entry.weightKg, heightCm);
  const bmi =
    entry.bmi !== undefined && Number.isFinite(entry.bmi) && entry.bmi > 0
      ? round1(entry.bmi)
      : computed.bmi;

  if (bmi < 18.5) return { bmi, label: 'Zayıf', tone: 'amber' };
  if (bmi < 25) return { bmi, label: 'Normal', tone: 'emerald' };
  if (bmi < 30) return { bmi, label: 'Fazla', tone: 'amber' };
  return { bmi, label: 'Yüksek', tone: 'red' };
}

/**
 * Check if a weight log entry contains any detailed body composition or measurement fields.
 */
export function hasDetailedBodyAnalysis(entry: WeightLogEntry): boolean {
  return (
    entry.bodyFatPct !== undefined ||
    entry.skeletalMuscleKg !== undefined ||
    entry.leanBodyMassKg !== undefined ||
    entry.visceralFat !== undefined ||
    entry.bodyWaterPct !== undefined ||
    entry.boneMassKg !== undefined ||
    entry.proteinPct !== undefined ||
    entry.bmrKcal !== undefined ||
    entry.bmi !== undefined ||
    entry.waistCm !== undefined
  );
}

/**
 * Return standard smart-scale / InBody reference status labels for body composition metrics.
 */
export function getBodyMetricReference(
  key: BodyCompositionSummaryKey,
  value: number,
  gender: Gender = 'male'
): MetricReferenceStatus {
  switch (key) {
    case 'visceralFat':
      if (value <= 12) return { label: 'Normal (1–12)', tone: 'emerald' };
      if (value <= 17) return { label: 'Yüksek (13+)', tone: 'amber' };
      return { label: 'Çok Yüksek', tone: 'red' };

    case 'bodyFatPct':
      if (gender === 'female') {
        if (value < 15) return { label: 'Düşük', tone: 'amber' };
        if (value <= 28) return { label: 'Normal', tone: 'emerald' };
        if (value <= 33) return { label: 'Yüksek', tone: 'amber' };
        return { label: 'Çok Yüksek', tone: 'red' };
      }
      if (value < 8) return { label: 'Düşük', tone: 'amber' };
      if (value <= 20) return { label: 'Normal', tone: 'emerald' };
      if (value <= 25) return { label: 'Yüksek', tone: 'amber' };
      return { label: 'Çok Yüksek', tone: 'red' };

    case 'bodyWaterPct':
      if (gender === 'female') {
        if (value < 45) return { label: 'Düşük', tone: 'amber' };
        if (value <= 60) return { label: 'Normal', tone: 'emerald' };
        return { label: 'Yüksek', tone: 'emerald' };
      }
      if (value < 50) return { label: 'Düşük', tone: 'amber' };
      if (value <= 65) return { label: 'Normal', tone: 'emerald' };
      return { label: 'Yüksek', tone: 'emerald' };

    case 'proteinPct':
      if (value < 16) return { label: 'Düşük', tone: 'amber' };
      if (value <= 20) return { label: 'Normal', tone: 'emerald' };
      return { label: 'Yüksek', tone: 'emerald' };

    case 'boneMassKg':
      if (gender === 'female') {
        if (value < 1.9) return { label: 'Düşük', tone: 'amber' };
        return { label: 'Normal', tone: 'emerald' };
      }
      if (value < 2.5) return { label: 'Düşük', tone: 'amber' };
      return { label: 'Normal', tone: 'emerald' };

    case 'waistCm':
      if (gender === 'female') {
        if (value < 80) return { label: 'Normal', tone: 'emerald' };
        if (value <= 88) return { label: 'Riskli', tone: 'amber' };
        return { label: 'Yüksek', tone: 'red' };
      }
      if (value < 94) return { label: 'Normal', tone: 'emerald' };
      if (value <= 102) return { label: 'Riskli', tone: 'amber' };
      return { label: 'Yüksek', tone: 'red' };

    case 'skeletalMuscleKg':
      return { label: 'Kas Kütlesi', tone: 'slate' };

    case 'leanBodyMassKg':
      return { label: 'Yağsız Kütle', tone: 'slate' };

    case 'bmrKcal':
      return { label: 'Günlük Bazal', tone: 'slate' };
  }
}

interface SummarySpec {
  key: BodyCompositionSummaryKey;
  label: string;
  unit: string;
  decimals: number;
  higherIsBetter: boolean | null;
  extract: (entry: WeightLogEntry) => number | undefined;
}

const SUMMARY_SPECS: SummarySpec[] = [
  {
    key: 'bodyFatPct',
    label: 'Yağ Oranı',
    unit: '%',
    decimals: 1,
    higherIsBetter: false,
    extract: (e) => e.bodyFatPct,
  },
  {
    key: 'skeletalMuscleKg',
    label: 'İskelet Kası',
    unit: 'kg',
    decimals: 1,
    higherIsBetter: true,
    extract: (e) => e.skeletalMuscleKg,
  },
  {
    key: 'leanBodyMassKg',
    label: 'Yağsız Kütle',
    unit: 'kg',
    decimals: 1,
    higherIsBetter: true,
    extract: (e) => resolveLeanBodyMassKg(e),
  },
  {
    key: 'visceralFat',
    label: 'Viseral Yağ',
    unit: '',
    decimals: 0,
    higherIsBetter: false,
    extract: (e) => e.visceralFat,
  },
  {
    key: 'bodyWaterPct',
    label: 'Vücut Su Oranı',
    unit: '%',
    decimals: 1,
    higherIsBetter: true,
    extract: (e) => e.bodyWaterPct,
  },
  {
    key: 'boneMassKg',
    label: 'Kemik Kütlesi',
    unit: 'kg',
    decimals: 1,
    higherIsBetter: true,
    extract: (e) => e.boneMassKg,
  },
  {
    key: 'proteinPct',
    label: 'Protein Oranı',
    unit: '%',
    decimals: 1,
    higherIsBetter: true,
    extract: (e) => e.proteinPct,
  },
  {
    key: 'bmrKcal',
    label: 'Bazal Metabolizma',
    unit: 'kcal',
    decimals: 0,
    higherIsBetter: true,
    extract: (e) => e.bmrKcal,
  },
  {
    key: 'waistCm',
    label: 'Bel Çevresi',
    unit: 'cm',
    decimals: 1,
    higherIsBetter: false,
    extract: (e) => e.waistCm,
  },
];

function formatMetricValue(val: number, unit: string, decimals: number): string {
  const numStr = decimals === 0 ? String(Math.round(val)) : String(round1(val));
  if (unit === '%') return `%${numStr}`;
  if (!unit) return numStr;
  return `${numStr} ${unit}`;
}

function formatMetricDelta(delta: number, unit: string, decimals: number): string {
  const rounded = decimals === 0 ? Math.round(delta) : round1(delta);
  if (rounded === 0) return unit === '%' ? '0%' : unit ? `0 ${unit}` : '0';
  const sign = rounded > 0 ? '+' : '';
  if (unit === '%') return `${sign}${rounded}%`;
  if (!unit) return `${sign}${rounded}`;
  return `${sign}${rounded} ${unit}`;
}

/**
 * Build compact "Son Vücut Analizi" summary cards using only metrics that have recorded data.
 * Each card includes the latest value, delta vs the immediately preceding measurement of that metric,
 * and its clinical reference status.
 */
export function buildLatestBodyCompositionCards(
  sortedLogs: WeightLogEntry[],
  gender: Gender = 'male'
): BodyCompositionSummaryCard[] {
  const cards: BodyCompositionSummaryCard[] = [];

  for (const spec of SUMMARY_SPECS) {
    let latest: { value: number; date: string } | null = null;
    let previous: { value: number; date: string } | null = null;

    for (let i = sortedLogs.length - 1; i >= 0; i -= 1) {
      const val = spec.extract(sortedLogs[i]);
      if (val !== undefined && Number.isFinite(val)) {
        if (!latest) {
          latest = { value: val, date: sortedLogs[i].date };
        } else {
          previous = { value: val, date: sortedLogs[i].date };
          break;
        }
      }
    }

    if (!latest) continue;

    const delta = previous !== null ? round1(latest.value - previous.value) : null;
    cards.push({
      key: spec.key,
      label: spec.label,
      value: latest.value,
      formattedValue: formatMetricValue(latest.value, spec.unit, spec.decimals),
      unit: spec.unit,
      delta,
      deltaFormatted:
        delta !== null ? formatMetricDelta(delta, spec.unit, spec.decimals) : null,
      higherIsBetter: spec.higherIsBetter,
      reference: getBodyMetricReference(spec.key, latest.value, gender),
      date: latest.date,
    });
  }

  return cards;
}

export interface ChartSeriesPoint {
  log: WeightLogEntry;
  value: number;
}

/**
 * Extract chronologically ordered points for the selected body chart metric.
 */
export function extractBodyChartSeries(
  logs: WeightLogEntry[],
  metric: BodyChartMetric
): ChartSeriesPoint[] {
  const pts: ChartSeriesPoint[] = [];
  for (const log of logs) {
    let val: number | undefined;
    switch (metric) {
      case 'weightKg':
        val = log.weightKg;
        break;
      case 'skeletalMuscleKg':
        val = log.skeletalMuscleKg;
        break;
      case 'bodyFatPct':
        val = log.bodyFatPct;
        break;
      case 'leanBodyMassKg':
        val = resolveLeanBodyMassKg(log);
        break;
      case 'visceralFat':
        val = log.visceralFat;
        break;
      case 'bodyWaterPct':
        val = log.bodyWaterPct;
        break;
      case 'bmrKcal':
        val = log.bmrKcal;
        break;
    }
    if (val !== undefined && Number.isFinite(val)) {
      pts.push({ log, value: val });
    }
  }
  return pts;
}
