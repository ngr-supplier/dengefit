import test from 'node:test';
import assert from 'node:assert/strict';
import type { WeightLogEntry } from '../types/nutrition';
import {
  buildLatestBodyCompositionCards,
  estimateLeanBodyMassKg,
  extractBodyChartSeries,
  getBodyMetricReference,
  hasDetailedBodyAnalysis,
  resolveEntryBMI,
  resolveLeanBodyMassKg,
} from './bodyComposition';

test('estimateLeanBodyMassKg and resolveLeanBodyMassKg calculate lean mass accurately', () => {
  assert.equal(estimateLeanBodyMassKg(80, 20), 64);
  assert.equal(estimateLeanBodyMassKg(79.5, 16.8), 66.1);
  assert.equal(estimateLeanBodyMassKg(80, undefined), undefined);

  const entryWithAuto: WeightLogEntry = {
    id: 'w1',
    date: '2026-11-28',
    weightKg: 80,
    bodyFatPct: 18,
  };
  assert.equal(resolveLeanBodyMassKg(entryWithAuto), 65.6);

  const entryWithExplicit: WeightLogEntry = {
    id: 'w2',
    date: '2026-12-01',
    weightKg: 80,
    bodyFatPct: 18,
    leanBodyMassKg: 66.2,
  };
  assert.equal(resolveLeanBodyMassKg(entryWithExplicit), 66.2);
});

test('resolveEntryBMI uses explicit BMI when provided or computes from height', () => {
  const autoBmi = resolveEntryBMI({ id: 'a', date: '2026-12-01', weightKg: 79.5 }, 178);
  assert.equal(autoBmi.bmi, 25.1);
  assert.equal(autoBmi.label, 'Fazla');

  const manualBmi = resolveEntryBMI(
    { id: 'b', date: '2026-12-01', weightKg: 79.5, bmi: 24.4 },
    178
  );
  assert.equal(manualBmi.bmi, 24.4);
  assert.equal(manualBmi.label, 'Normal');
});

test('getBodyMetricReference classifies visceral fat and body fat accurately', () => {
  assert.equal(getBodyMetricReference('visceralFat', 8).label, 'Normal (1–12)');
  assert.equal(getBodyMetricReference('visceralFat', 12).label, 'Normal (1–12)');
  assert.equal(getBodyMetricReference('visceralFat', 14).label, 'Yüksek (13+)');
  assert.equal(getBodyMetricReference('bodyFatPct', 16, 'male').label, 'Normal');
  assert.equal(getBodyMetricReference('bodyFatPct', 24, 'female').label, 'Normal');
  assert.equal(getBodyMetricReference('bodyWaterPct', 58, 'male').label, 'Normal');
});

test('buildLatestBodyCompositionCards and extractBodyChartSeries handle mixed legacy & detailed logs', () => {
  const logs: WeightLogEntry[] = [
    { id: '1', date: '2026-11-20', weightKg: 81.0 },
    {
      id: '2',
      date: '2026-11-25',
      weightKg: 80.2,
      bodyFatPct: 18.0,
      skeletalMuscleKg: 37.2,
      visceralFat: 9,
      bmrKcal: 1820,
    },
    {
      id: '3',
      date: '2026-12-01',
      weightKg: 79.5,
      bodyFatPct: 17.4,
      skeletalMuscleKg: 37.6,
      visceralFat: 8,
      bodyWaterPct: 58.2,
    },
  ];

  assert.equal(hasDetailedBodyAnalysis(logs[0]), false);
  assert.equal(hasDetailedBodyAnalysis(logs[1]), true);

  const cards = buildLatestBodyCompositionCards(logs, 'male');
  const fatCard = cards.find((c) => c.key === 'bodyFatPct');
  const muscleCard = cards.find((c) => c.key === 'skeletalMuscleKg');
  const waterCard = cards.find((c) => c.key === 'bodyWaterPct');
  const boneCard = cards.find((c) => c.key === 'boneMassKg');

  assert.ok(fatCard);
  assert.equal(fatCard.value, 17.4);
  assert.equal(fatCard.delta, -0.6);
  assert.equal(fatCard.deltaFormatted, '-0.6%');

  assert.ok(muscleCard);
  assert.equal(muscleCard.value, 37.6);
  assert.equal(muscleCard.delta, 0.4);
  assert.equal(muscleCard.deltaFormatted, '+0.4 kg');

  assert.ok(waterCard);
  assert.equal(waterCard.delta, null); // Only logged once

  assert.equal(boneCard, undefined); // Never logged -> omitted

  const muscleSeries = extractBodyChartSeries(logs, 'skeletalMuscleKg');
  assert.equal(muscleSeries.length, 2);
  assert.equal(muscleSeries[0].value, 37.2);
  assert.equal(muscleSeries[1].value, 37.6);

  const leanSeries = extractBodyChartSeries(logs, 'leanBodyMassKg');
  assert.equal(leanSeries.length, 2); // Auto-computed for both entries with bodyFatPct
});
