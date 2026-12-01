import type {
  AppDataState,
  FoodLogEntry,
  MealCategory,
  NutrientValues,
  WeightLogEntry,
} from '../types/nutrition';
import { emptyNutrients, round0, round1, shiftDateKey, sumNutrients } from './calculations';

export interface DailyReportPoint {
  date: string;
  totals: NutrientValues;
  burnedCalories: number;
  netCalories: number;
  effectiveGoalCalories: number;
  waterMl: number;
  entryCount: number;
  isLogged: boolean;
  withinCalorieGoal: boolean;
  hitProteinGoal: boolean;
  hitWaterGoal: boolean;
}

export interface MealDistributionSlice {
  mealId: string;
  mealName: string;
  totalCalories: number;
  avgCalories: number;
  percentage: number;
  color: string;
}

export interface PeriodReportSummary {
  startDate: string;
  endDate: string;
  totalDays: number;
  loggedDaysCount: number;
  waterLoggedDaysCount: number;
  dailySeries: DailyReportPoint[];
  averages: {
    calories: number;
    burnedCalories: number;
    netCalories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    sugar: number;
    saturatedFat: number;
    sodium: number;
    waterMl: number;
  };
  macroCalorieShares: {
    proteinPct: number;
    carbsPct: number;
    fatPct: number;
  };
  mealDistribution: MealDistributionSlice[];
  adherence: {
    caloriePct: number;
    proteinPct: number;
    waterPct: number;
    overallPct: number;
    calorieHitDays: number;
    proteinHitDays: number;
    waterHitDays: number;
  };
  weightInRange: WeightLogEntry[];
  weightSummary: {
    startWeightKg: number | null;
    endWeightKg: number | null;
    deltaKg: number | null;
  };
  filteredFoodLogs: FoodLogEntry[];
}

const MEAL_PALETTE = [
  '#2ECC71', // FatSecret green
  '#38BDF8', // sky-400
  '#F59E0B', // amber-500
  '#A78BFA', // violet-400
  '#FB7185', // rose-400
  '#2DD4BF', // teal-400
  '#818CF8', // indigo-400
];

/**
 * Generate inclusive YYYY-MM-DD array from startDate to endDate (max 366 days).
 */
export function getDateRangeKeys(startDate: string, endDate: string): string[] {
  const [from, to] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
  const result: string[] = [];
  let cursor = from;
  for (let i = 0; i < 366; i++) {
    result.push(cursor);
    if (cursor >= to) break;
    cursor = shiftDateKey(cursor, 1);
  }
  return result;
}

export function calculatePeriodReport(
  state: AppDataState,
  rawStartDate: string,
  rawEndDate: string
): PeriodReportSummary {
  const [startDate, endDate] =
    rawStartDate <= rawEndDate ? [rawStartDate, rawEndDate] : [rawEndDate, rawStartDate];
  const dateKeys = getDateRangeKeys(startDate, endDate);
  const dateSet = new Set(dateKeys);

  const filteredFoodLogs = state.foodLogs
    .filter((entry) => dateSet.has(entry.date))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const foodByDate = new Map<string, FoodLogEntry[]>();
  const exerciseByDate = new Map<string, number>();
  const waterByDate = new Map<string, number>();

  for (const entry of filteredFoodLogs) {
    const arr = foodByDate.get(entry.date);
    if (arr) arr.push(entry);
    else foodByDate.set(entry.date, [entry]);
  }

  for (const ex of state.exerciseLogs) {
    if (!dateSet.has(ex.date)) continue;
    exerciseByDate.set(ex.date, (exerciseByDate.get(ex.date) ?? 0) + ex.caloriesBurned);
  }

  for (const w of state.waterLogs) {
    if (!dateSet.has(w.date)) continue;
    waterByDate.set(w.date, (waterByDate.get(w.date) ?? 0) + w.amountMl);
  }

  const baseCalGoal = state.goals.dailyCalories;
  const proteinGoal = state.goals.macros.proteinG;
  const waterGoal = state.goals.waterTargetMl;
  const addEx = state.profile.addExerciseCaloriesToGoal;

  const dailySeries: DailyReportPoint[] = dateKeys.map((date) => {
    const entries = foodByDate.get(date) ?? [];
    const totals = entries.length > 0 ? sumNutrients(entries.map((e) => e.nutrients)) : emptyNutrients();
    const burnedCalories = round0(exerciseByDate.get(date) ?? 0);
    const effectiveGoalCalories = baseCalGoal + (addEx ? burnedCalories : 0);
    const netCalories = totals.calories - burnedCalories;
    const waterMl = round0(waterByDate.get(date) ?? 0);
    const isLogged = entries.length > 0;

    // Realistic adherence bands: calories within 85%–110% of effective target
    const withinCalorieGoal =
      isLogged &&
      effectiveGoalCalories > 0 &&
      totals.calories >= effectiveGoalCalories * 0.85 &&
      totals.calories <= effectiveGoalCalories * 1.1;

    const hitProteinGoal =
      isLogged && proteinGoal > 0 && totals.protein >= proteinGoal * 0.85;

    const hitWaterGoal = waterMl > 0 && waterGoal > 0 && waterMl >= waterGoal * 0.8;

    return {
      date,
      totals,
      burnedCalories,
      netCalories,
      effectiveGoalCalories,
      waterMl,
      entryCount: entries.length,
      isLogged,
      withinCalorieGoal,
      hitProteinGoal,
      hitWaterGoal,
    };
  });

  const loggedDays = dailySeries.filter((d) => d.isLogged);
  const loggedDaysCount = loggedDays.length;
  const waterLoggedDays = dailySeries.filter((d) => d.waterMl > 0);
  const waterLoggedDaysCount = waterLoggedDays.length;

  const divisor = Math.max(1, loggedDaysCount);
  const waterDivisor = Math.max(1, waterLoggedDaysCount);

  const avgCalories = loggedDaysCount > 0
    ? round0(loggedDays.reduce((s, d) => s + d.totals.calories, 0) / divisor)
    : 0;
  const avgBurned = loggedDaysCount > 0
    ? round0(loggedDays.reduce((s, d) => s + d.burnedCalories, 0) / divisor)
    : 0;
  const avgNet = loggedDaysCount > 0
    ? round0(loggedDays.reduce((s, d) => s + d.netCalories, 0) / divisor)
    : 0;
  const avgProtein = loggedDaysCount > 0
    ? round1(loggedDays.reduce((s, d) => s + d.totals.protein, 0) / divisor)
    : 0;
  const avgCarbs = loggedDaysCount > 0
    ? round1(loggedDays.reduce((s, d) => s + d.totals.carbs, 0) / divisor)
    : 0;
  const avgFat = loggedDaysCount > 0
    ? round1(loggedDays.reduce((s, d) => s + d.totals.fat, 0) / divisor)
    : 0;
  const avgFiber = loggedDaysCount > 0
    ? round1(loggedDays.reduce((s, d) => s + d.totals.fiber, 0) / divisor)
    : 0;
  const avgSugar = loggedDaysCount > 0
    ? round1(loggedDays.reduce((s, d) => s + d.totals.sugar, 0) / divisor)
    : 0;
  const avgSatFat = loggedDaysCount > 0
    ? round1(loggedDays.reduce((s, d) => s + d.totals.saturatedFat, 0) / divisor)
    : 0;
  const avgSodium = loggedDaysCount > 0
    ? round0(loggedDays.reduce((s, d) => s + d.totals.sodium, 0) / divisor)
    : 0;
  const avgWaterMl = waterLoggedDaysCount > 0
    ? round0(waterLoggedDays.reduce((s, d) => s + d.waterMl, 0) / waterDivisor)
    : 0;

  // Macro calorie shares
  const pCal = avgProtein * 4;
  const cCal = avgCarbs * 4;
  const fCal = avgFat * 9;
  const totalMacroCal = pCal + cCal + fCal;
  const proteinPctShare = totalMacroCal > 0 ? Math.round((pCal / totalMacroCal) * 100) : 0;
  const carbsPctShare = totalMacroCal > 0 ? Math.round((cCal / totalMacroCal) * 100) : 0;
  const fatPctShare = totalMacroCal > 0 ? Math.max(0, 100 - proteinPctShare - carbsPctShare) : 0;

  // Meal distribution across period
  const mealNameMap = new Map(state.meals.map((m) => [m.id, m.name]));
  const mealCaloriesMap = new Map<string, number>();
  for (const entry of filteredFoodLogs) {
    mealCaloriesMap.set(
      entry.mealId,
      (mealCaloriesMap.get(entry.mealId) ?? 0) + entry.nutrients.calories
    );
  }
  const totalMealCal = Array.from(mealCaloriesMap.values()).reduce((s, v) => s + v, 0);

  const mealDistribution: MealDistributionSlice[] = Array.from(mealCaloriesMap.entries())
    .filter(([, cal]) => cal > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([mealId, totalCalories], idx) => ({
      mealId,
      mealName: mealNameMap.get(mealId) ?? mealId,
      totalCalories: round0(totalCalories),
      avgCalories: round0(totalCalories / divisor),
      percentage: totalMealCal > 0 ? round1((totalCalories / totalMealCal) * 100) : 0,
      color: MEAL_PALETTE[idx % MEAL_PALETTE.length],
    }));

  // Adherence calculations
  const calorieHitDays = loggedDays.filter((d) => d.withinCalorieGoal).length;
  const proteinHitDays = loggedDays.filter((d) => d.hitProteinGoal).length;
  const waterHitDays = waterLoggedDays.filter((d) => d.hitWaterGoal).length;

  const calorieAdherencePct =
    loggedDaysCount > 0 ? Math.round((calorieHitDays / loggedDaysCount) * 100) : 0;
  const proteinAdherencePct =
    loggedDaysCount > 0 ? Math.round((proteinHitDays / loggedDaysCount) * 100) : 0;
  const waterAdherencePct =
    waterLoggedDaysCount > 0 ? Math.round((waterHitDays / waterLoggedDaysCount) * 100) : 0;

  const adherenceComponents = [
    loggedDaysCount > 0 ? calorieAdherencePct : null,
    loggedDaysCount > 0 ? proteinAdherencePct : null,
    waterLoggedDaysCount > 0 ? waterAdherencePct : null,
  ].filter((v): v is number => v !== null);

  const overallAdherencePct =
    adherenceComponents.length > 0
      ? Math.round(adherenceComponents.reduce((s, v) => s + v, 0) / adherenceComponents.length)
      : 0;

  // Weight logs in range
  const weightInRange = state.weightLogs
    .filter((w) => w.date >= startDate && w.date <= endDate)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  const startWeightKg = weightInRange.length > 0 ? weightInRange[0].weightKg : null;
  const endWeightKg =
    weightInRange.length > 0 ? weightInRange[weightInRange.length - 1].weightKg : null;
  const deltaKg =
    startWeightKg !== null && endWeightKg !== null ? round1(endWeightKg - startWeightKg) : null;

  return {
    startDate,
    endDate,
    totalDays: dateKeys.length,
    loggedDaysCount,
    waterLoggedDaysCount,
    dailySeries,
    averages: {
      calories: avgCalories,
      burnedCalories: avgBurned,
      netCalories: avgNet,
      protein: avgProtein,
      carbs: avgCarbs,
      fat: avgFat,
      fiber: avgFiber,
      sugar: avgSugar,
      saturatedFat: avgSatFat,
      sodium: avgSodium,
      waterMl: avgWaterMl,
    },
    macroCalorieShares: {
      proteinPct: proteinPctShare,
      carbsPct: carbsPctShare,
      fatPct: fatPctShare,
    },
    mealDistribution,
    adherence: {
      caloriePct: calorieAdherencePct,
      proteinPct: proteinAdherencePct,
      waterPct: waterAdherencePct,
      overallPct: overallAdherencePct,
      calorieHitDays,
      proteinHitDays,
      waterHitDays,
    },
    weightInRange,
    weightSummary: {
      startWeightKg,
      endWeightKg,
      deltaKg,
    },
    filteredFoodLogs,
  };
}

/**
 * Date-range comprehensive CSV report (UTF-8 BOM, Turkish Excel compatible)
 */
export function exportDateRangeReportToCSV(
  report: PeriodReportSummary,
  meals: MealCategory[]
): string {
  const mealMap = new Map(meals.map((m) => [m.id, m.name]));
  const escapeCell = (val: string | number): string => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const row = (cells: Array<string | number>) => cells.map(escapeCell).join(',');

  const lines: string[] = [];

  lines.push(row(['DENGE BESLENME VE KİLO RAPORU']));
  lines.push(row(['Tarih Aralığı', `${report.startDate} / ${report.endDate}`]));
  lines.push(row(['Kayıtlı Gün Sayısı', `${report.loggedDaysCount} / ${report.totalDays}`]));
  lines.push(row(['Genel Hedefe Uyum (%)', `%${report.adherence.overallPct}`]));
  lines.push(
    row([
      'Günlük Ort. Kalori (kcal)',
      report.averages.calories,
      'Ort. Yakılan (kcal)',
      report.averages.burnedCalories,
      'Ort. Su (ml)',
      report.averages.waterMl,
    ])
  );
  lines.push(
    row([
      'Ort. Protein (g)',
      report.averages.protein,
      'Ort. Karbonhidrat (g)',
      report.averages.carbs,
      'Ort. Yağ (g)',
      report.averages.fat,
    ])
  );
  lines.push(
    row([
      'Ort. Lif (g)',
      report.averages.fiber,
      'Ort. Şeker (g)',
      report.averages.sugar,
      'Ort. Doymuş Yağ (g)',
      report.averages.saturatedFat,
      'Ort. Sodyum (mg)',
      report.averages.sodium,
    ])
  );
  lines.push('');

  // Section: Daily Summary
  lines.push(row(['GÜNLÜK ÖZET']));
  lines.push(
    row([
      'Tarih',
      'Alınan (kcal)',
      'Yakılan (kcal)',
      'Hedef (kcal)',
      'Protein (g)',
      'Karbonhidrat (g)',
      'Yağ (g)',
      'Lif (g)',
      'Şeker (g)',
      'Doymuş Yağ (g)',
      'Sodyum (mg)',
      'Su (ml)',
    ])
  );
  for (const d of report.dailySeries) {
    if (!d.isLogged && d.waterMl === 0 && d.burnedCalories === 0) continue;
    lines.push(
      row([
        d.date,
        d.totals.calories,
        d.burnedCalories,
        d.effectiveGoalCalories,
        d.totals.protein,
        d.totals.carbs,
        d.totals.fat,
        d.totals.fiber,
        d.totals.sugar,
        d.totals.saturatedFat,
        d.totals.sodium,
        d.waterMl,
      ])
    );
  }
  lines.push('');

  // Section: Weight Logs
  lines.push(row(['KİLO VE ÖLÇÜM KAYITLARI']));
  lines.push(row(['Tarih', 'Kilo (kg)', 'Bel Çevresi (cm)', 'Vücut Yağ (%)', 'Not']));
  for (const w of report.weightInRange) {
    lines.push(row([w.date, w.weightKg, w.waistCm ?? '', w.bodyFatPct ?? '', w.note ?? '']));
  }
  lines.push('');

  // Section: Detailed Food Log
  lines.push(row(['BESLENME GÜNLÜĞÜ DETAYI']));
  lines.push(
    row([
      'Tarih',
      'Saat',
      'Öğün',
      'Besin',
      'Miktar',
      'Birim',
      'Gram (g)',
      'Kalori (kcal)',
      'Protein (g)',
      'Karbonhidrat (g)',
      'Yağ (g)',
      'Lif (g)',
      'Şeker (g)',
      'Doymuş Yağ (g)',
      'Sodyum (mg)',
    ])
  );
  for (const e of report.filteredFoodLogs) {
    lines.push(
      row([
        e.date,
        e.time,
        mealMap.get(e.mealId) ?? e.mealId,
        e.foodName,
        e.amount,
        e.unitLabel,
        e.gramsTotal,
        e.nutrients.calories,
        e.nutrients.protein,
        e.nutrients.carbs,
        e.nutrients.fat,
        e.nutrients.fiber,
        e.nutrients.sugar,
        e.nutrients.saturatedFat,
        e.nutrients.sodium,
      ])
    );
  }

  return '\uFEFF' + lines.join('\n');
}

/**
 * Pure TypeScript PDF 1.4 binary builder that embeds one or more JPEG canvas pages
 * into a standard A4 portrait PDF document with valid xref table.
 */
export function buildPdfFromJpegPages(
  pages: Array<{ bytes: Uint8Array; widthPx: number; heightPx: number }>
): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushStr = (str: string) => {
    const b = encoder.encode(str);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };

  // A4 portrait dimensions in PDF points (72 pt/in)
  const pageWidthPt = 595.28;
  const pageHeightPt = 841.89;

  // Objects layout:
  // 1: Catalog, 2: Pages
  // For each page i (0..N-1):
  //   imgObj = 3 + i*3
  //   contentObj = 4 + i*3
  //   pageObj = 5 + i*3
  const totalObjects = 2 + pages.length * 3;
  const offsets: number[] = new Array(totalObjects + 1).fill(0);

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Obj 1: Catalog
  offsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  offsets[2] = offset;
  const kidsRefs = pages.map((_, i) => `${5 + i * 3} 0 R`).join(' ');
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${pages.length} >>\nendobj\n`);

  pages.forEach((p, i) => {
    const imgId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const pageId = 5 + i * 3;

    // Image XObject (DCTDecode = raw JPEG bytes)
    offsets[imgId] = offset;
    pushStr(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`
    );
    pushBytes(p.bytes);
    pushStr('\nendstream\nendobj\n');

    // Content stream drawing image full-bleed onto A4 page
    const drawCmd = `q\n${pageWidthPt.toFixed(2)} 0 0 ${pageHeightPt.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    const drawBytes = encoder.encode(drawCmd);
    offsets[contentId] = offset;
    pushStr(`${contentId} 0 obj\n<< /Length ${drawBytes.length} >>\nstream\n`);
    pushBytes(drawBytes);
    pushStr('endstream\nendobj\n');

    // Page object
    offsets[pageId] = offset;
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt.toFixed(2)} ${pageHeightPt.toFixed(2)}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
  });

  // Cross-reference table
  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id <= totalObjects; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  // Merge chunks into single Uint8Array
  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}
