import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPdfFromJpegPages,
  calculatePeriodReport,
  exportDateRangeReportToCSV,
  getDateRangeKeys,
} from './stage4Reports';
import { createInitialAppState } from '../data/seedData';
import { formatDateKey, shiftDateKey } from './calculations';

test('getDateRangeKeys generates inclusive range and handles reversed inputs', () => {
  const keys = getDateRangeKeys('2026-11-28', '2026-12-01');
  assert.deepEqual(keys, ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01']);

  const reversed = getDateRangeKeys('2026-12-01', '2026-11-29');
  assert.deepEqual(reversed, ['2026-11-29', '2026-11-30', '2026-12-01']);
});

test('calculatePeriodReport computes daily averages, meal distribution, adherence, and weight delta', () => {
  const state = createInitialAppState();
  const today = formatDateKey(new Date());
  const start = shiftDateKey(today, -6);

  const report = calculatePeriodReport(state, start, today);

  assert.equal(report.totalDays, 7);
  assert.ok(report.loggedDaysCount >= 2, 'Should have at least 2 logged days from seed data');
  assert.ok(report.averages.calories > 0);
  assert.ok(report.averages.protein > 0);
  assert.ok(report.mealDistribution.length > 0);

  const pctSum = report.mealDistribution.reduce((s, m) => s + m.percentage, 0);
  assert.ok(pctSum >= 99 && pctSum <= 101, `Meal distribution percentages should sum near 100, got ${pctSum}`);

  const shareSum =
    report.macroCalorieShares.proteinPct +
    report.macroCalorieShares.carbsPct +
    report.macroCalorieShares.fatPct;
  assert.equal(shareSum, 100);

  assert.ok(report.weightInRange.length >= 2);
  assert.ok(report.weightSummary.deltaKg !== null);
});

test('exportDateRangeReportToCSV includes UTF-8 BOM, summary, weight logs, and food logs', () => {
  const state = createInitialAppState();
  const today = formatDateKey(new Date());
  const start = shiftDateKey(today, -6);
  const report = calculatePeriodReport(state, start, today);

  const csv = exportDateRangeReportToCSV(report, state.meals);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV should start with UTF-8 BOM for Turkish Excel');
  assert.ok(csv.includes('DENGE BESLENME VE KİLO RAPORU'));
  assert.ok(csv.includes('KİLO VE ÖLÇÜM KAYITLARI'));
  assert.ok(csv.includes('BESLENME GÜNLÜĞÜ DETAYI'));
  assert.ok(csv.includes('Haşlanmış Yumurta'));
});

test('buildPdfFromJpegPages creates a valid multi-page PDF 1.4 binary structure', () => {
  const dummyJpeg1 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const dummyJpeg2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);

  const pdfBytes = buildPdfFromJpegPages([
    { bytes: dummyJpeg1, widthPx: 1240, heightPx: 1754 },
    { bytes: dummyJpeg2, widthPx: 1240, heightPx: 1754 },
  ]);

  const text = new TextDecoder('latin1').decode(pdfBytes);
  assert.ok(text.startsWith('%PDF-1.4\n'), 'Must start with PDF-1.4 header');
  assert.ok(text.includes('/Count 2'), 'Must declare 2 pages');
  assert.ok(text.includes('/Filter /DCTDecode'), 'Must embed JPEG streams');
  assert.ok(text.includes('xref\n'), 'Must contain cross-reference table');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'Must end with %%EOF trailer');
});
