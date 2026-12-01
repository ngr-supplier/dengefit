import type { MealCategory, NutritionGoals, UserProfile } from '../types/nutrition';
import { buildPdfFromJpegPages, type PeriodReportSummary } from './stage4Reports';

const PAGE_W = 1240;
const PAGE_H = 1754;
const PAD = 64;

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createBlankPage(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  return { canvas, ctx };
}

function formatShortTrDate(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return `${d}.${m}`;
}

/**
 * Generates a high-resolution, Turkish-safe A4 PDF Blob summarizing
 * the selected date range: KPIs, Meal Distribution Donut Chart, Weight Trend Line Chart,
 * Micronutrient Averages, and Food Log Table.
 */
export function generateNutritionPdfBlob(params: {
  report: PeriodReportSummary;
  goals: NutritionGoals;
  profile: UserProfile;
  meals: MealCategory[];
}): Blob {
  const { report, goals, profile, meals } = params;
  const mealNameMap = new Map(meals.map((m) => [m.id, m.name]));
  const pages: Array<{ bytes: Uint8Array; widthPx: number; heightPx: number }> = [];

  // ======================== PAGE 1: SUMMARY & CHARTS ========================
  const p1 = createBlankPage();
  const ctx = p1.ctx;

  // Header band
  ctx.fillStyle = '#047857';
  ctx.fillRect(0, 0, PAGE_W, 12);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 34px "Roboto", system-ui, sans-serif';
  ctx.fillText('Denge — Beslenme ve Kilo Raporu', PAD, 76);

  ctx.fillStyle = '#475569';
  ctx.font = '500 18px "Roboto", system-ui, sans-serif';
  ctx.fillText(
    `Tarih Aralığı: ${report.startDate} – ${report.endDate}  |  Kayıtlı Gün: ${report.loggedDaysCount}/${report.totalDays}  |  Günlük Hedef: ${goals.dailyCalories} kcal`,
    PAD,
    112
  );

  // Subtle divider
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, 134);
  ctx.lineTo(PAGE_W - PAD, 134);
  ctx.stroke();

  // 4 KPI cards
  const kpiTop = 160;
  const kpiGap = 18;
  const kpiW = (PAGE_W - PAD * 2 - kpiGap * 3) / 4;
  const kpiH = 112;

  const kpis = [
    {
      label: 'Günlük Ort. Kalori',
      value: `${report.averages.calories} kcal`,
      sub: `Hedef: ${goals.dailyCalories} · Yakılan: ${report.averages.burnedCalories}`,
    },
    {
      label: 'Hedefe Uyum',
      value: `%${report.adherence.overallPct}`,
      sub: `Kalori %${report.adherence.caloriePct} · Protein %${report.adherence.proteinPct}`,
    },
    {
      label: 'Ort. Makrolar',
      value: `P ${report.averages.protein}g`,
      sub: `K ${report.averages.carbs}g · Y ${report.averages.fat}g`,
    },
    {
      label: 'Su & Kilo Değişimi',
      value: `${(report.averages.waterMl / 1000).toFixed(2)} L`,
      sub:
        report.weightSummary.deltaKg !== null
          ? `Kilo: ${report.weightSummary.deltaKg > 0 ? '+' : ''}${report.weightSummary.deltaKg} kg`
          : `Mevcut: ${profile.weightKg} kg`,
    },
  ];

  kpis.forEach((k, idx) => {
    const x = PAD + idx * (kpiW + kpiGap);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, x, kpiTop, kpiW, kpiH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '600 15px "Roboto", system-ui, sans-serif';
    ctx.fillText(k.label, x + 18, kpiTop + 32);

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 28px "Roboto", system-ui, sans-serif';
    ctx.fillText(k.value, x + 18, kpiTop + 68);

    ctx.fillStyle = '#475569';
    ctx.font = '500 14px "Roboto", system-ui, sans-serif';
    ctx.fillText(k.sub, x + 18, kpiTop + 94);
  });

  // Two side-by-side chart panels
  const chartTop = 298;
  const chartH = 330;
  const chartGap = 24;
  const chartW = (PAGE_W - PAD * 2 - chartGap) / 2;

  // Left chart: Meal Distribution Donut
  const leftX = PAD;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, leftX, chartTop, chartW, chartH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 19px "Roboto", system-ui, sans-serif';
  ctx.fillText('Öğün Bazlı Kalori Dağılımı', leftX + 24, chartTop + 38);

  if (report.mealDistribution.length === 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 16px "Roboto", system-ui, sans-serif';
    ctx.fillText('Bu aralıkta öğün kaydı bulunamadı.', leftX + 24, chartTop + 165);
  } else {
    const cx = leftX + 135;
    const cy = chartTop + 185;
    const outerR = 92;
    const innerR = 54;
    let angle = -Math.PI / 2;

    for (const slice of report.mealDistribution) {
      const sweep = (slice.percentage / 100) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, outerR, angle, angle + sweep);
      ctx.closePath();
      ctx.fillStyle = slice.color;
      ctx.fill();
      angle += sweep;
    }

    // Center cutout
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '700 22px "Roboto", system-ui, sans-serif';
    ctx.fillText(`${report.averages.calories}`, cx, cy + 4);
    ctx.fillStyle = '#64748b';
    ctx.font = '500 13px "Roboto", system-ui, sans-serif';
    ctx.fillText('ort. kcal', cx, cy + 24);
    ctx.textAlign = 'left';

    // Legend on right side of left card
    const legX = leftX + 260;
    report.mealDistribution.slice(0, 6).forEach((slice, idx) => {
      const ly = chartTop + 92 + idx * 38;
      ctx.fillStyle = slice.color;
      drawRoundedRect(ctx, legX, ly - 11, 14, 14, 4);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.font = '600 15px "Roboto", system-ui, sans-serif';
      const label = slice.mealName.length > 18 ? `${slice.mealName.slice(0, 17)}…` : slice.mealName;
      ctx.fillText(label, legX + 22, ly + 1);

      ctx.fillStyle = '#475569';
      ctx.font = '500 13px "Roboto", system-ui, sans-serif';
      ctx.fillText(`%${slice.percentage} · ${slice.avgCalories} kcal/gün`, legX + 22, ly + 19);
    });
  }

  // Right chart: Weight Line Chart
  const rightX = PAD + chartW + chartGap;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, rightX, chartTop, chartW, chartH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 19px "Roboto", system-ui, sans-serif';
  ctx.fillText('Kilo Değişim Grafiği', rightX + 24, chartTop + 38);

  const weights = report.weightInRange;
  if (weights.length === 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 16px "Roboto", system-ui, sans-serif';
    ctx.fillText('Bu tarih aralığında kilo kaydı yok.', rightX + 24, chartTop + 165);
  } else {
    const plotX = rightX + 58;
    const plotY = chartTop + 68;
    const plotW = chartW - 86;
    const plotH = 200;

    const allVals = [...weights.map((w) => w.weightKg), profile.targetWeightKg];
    const minW = Math.floor(Math.min(...allVals) - 1);
    const maxW = Math.ceil(Math.max(...allVals) + 1);
    const span = Math.max(1, maxW - minW);

    const yFor = (val: number) => plotY + plotH - ((val - minW) / span) * plotH;
    const xFor = (idx: number) =>
      weights.length === 1 ? plotX + plotW / 2 : plotX + (idx / (weights.length - 1)) * plotW;

    // Horizontal grid lines
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let step = 0; step <= 4; step++) {
      const val = minW + (span * step) / 4;
      const gy = yFor(val);
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '500 12px "Roboto", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(val.toFixed(1), plotX - 10, gy + 4);
    }
    ctx.textAlign = 'left';

    // Target dashed line
    const targetY = yFor(profile.targetWeightKg);
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(plotX, targetY);
    ctx.lineTo(plotX + plotW, targetY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#047857';
    ctx.font = '600 12px "Roboto", system-ui, sans-serif';
    ctx.fillText(`Hedef ${profile.targetWeightKg} kg`, plotX + 6, Math.max(plotY + 14, targetY - 6));

    // Line stroke
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    weights.forEach((w, idx) => {
      const px = xFor(idx);
      const py = yFor(w.weightKg);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Points & X labels
    weights.forEach((w, idx) => {
      const px = xFor(idx);
      const py = yFor(w.weightKg);
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (idx === 0 || idx === weights.length - 1 || weights.length <= 6) {
        ctx.fillStyle = '#64748b';
        ctx.font = '500 12px "Roboto", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(formatShortTrDate(w.date), px, plotY + plotH + 22);
      }
    });
    ctx.textAlign = 'left';
  }

  // Micronutrients Summary Box
  const microTop = 654;
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, PAD, microTop, PAGE_W - PAD * 2, 134, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 18px "Roboto", system-ui, sans-serif';
  ctx.fillText('Mikro Besin Günlük Ortalamaları', PAD + 24, microTop + 34);

  const micros = [
    { name: 'Lif', avg: `${report.averages.fiber} g`, target: `Hedef: ${goals.micros.fiberG} g` },
    { name: 'Şeker', avg: `${report.averages.sugar} g`, target: `Üst limit: ${goals.micros.sugarG} g` },
    { name: 'Doymuş Yağ', avg: `${report.averages.saturatedFat} g`, target: `Üst limit: ${goals.micros.saturatedFatG} g` },
    { name: 'Sodyum', avg: `${report.averages.sodium} mg`, target: `Üst limit: ${goals.micros.sodiumMg} mg` },
  ];
  const mColW = (PAGE_W - PAD * 2 - 48) / 4;
  micros.forEach((m, idx) => {
    const mx = PAD + 24 + idx * mColW;
    ctx.fillStyle = '#64748b';
    ctx.font = '600 14px "Roboto", system-ui, sans-serif';
    ctx.fillText(m.name, mx, microTop + 68);
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 22px "Roboto", system-ui, sans-serif';
    ctx.fillText(m.avg, mx, microTop + 96);
    ctx.fillStyle = '#475569';
    ctx.font = '500 13px "Roboto", system-ui, sans-serif';
    ctx.fillText(m.target, mx, microTop + 118);
  });

  // Food Log Table on Page 1 (and overflow to Page 2 if needed)
  const drawFoodTableHeader = (c: CanvasRenderingContext2D, y: number, title: string) => {
    c.fillStyle = '#0f172a';
    c.font = '700 19px "Roboto", system-ui, sans-serif';
    c.fillText(title, PAD, y);

    const hy = y + 18;
    c.fillStyle = '#f1f5f9';
    drawRoundedRect(c, PAD, hy, PAGE_W - PAD * 2, 34, 8);
    c.fill();

    c.fillStyle = '#334155';
    c.font = '700 13px "Roboto", system-ui, sans-serif';
    c.fillText('Tarih / Saat', PAD + 14, hy + 22);
    c.fillText('Öğün', PAD + 175, hy + 22);
    c.fillText('Besin', PAD + 335, hy + 22);
    c.fillText('Miktar', PAD + 700, hy + 22);
    c.fillText('Kalori', PAD + 845, hy + 22);
    c.fillText('P / K / Y (g)', PAD + 950, hy + 22);
    return hy + 42;
  };

  let curY = drawFoodTableHeader(ctx, 830, `Beslenme Günlüğü (${report.filteredFoodLogs.length} kayıt)`);
  const rowH = 34;
  let overflowLogs: typeof report.filteredFoodLogs = [];

  if (report.filteredFoodLogs.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '500 15px "Roboto", system-ui, sans-serif';
    ctx.fillText('Seçilen tarih aralığında besin kaydı bulunmamaktadır.', PAD + 14, curY + 20);
  } else {
    for (let i = 0; i < report.filteredFoodLogs.length; i++) {
      if (curY + rowH > PAGE_H - 72) {
        overflowLogs = report.filteredFoodLogs.slice(i);
        break;
      }
      const e = report.filteredFoodLogs[i];
      if (i % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(PAD, curY - 4, PAGE_W - PAD * 2, rowH);
      }
      ctx.fillStyle = '#334155';
      ctx.font = '500 13px "Roboto", system-ui, sans-serif';
      ctx.fillText(`${e.date} ${e.time}`, PAD + 14, curY + 18);

      const mName = mealNameMap.get(e.mealId) ?? e.mealId;
      ctx.fillText(mName.length > 17 ? `${mName.slice(0, 16)}…` : mName, PAD + 175, curY + 18);

      ctx.fillStyle = '#0f172a';
      ctx.font = '600 13px "Roboto", system-ui, sans-serif';
      const fName = e.foodName.length > 36 ? `${e.foodName.slice(0, 35)}…` : e.foodName;
      ctx.fillText(fName, PAD + 335, curY + 18);

      ctx.fillStyle = '#475569';
      ctx.font = '500 13px "Roboto", system-ui, sans-serif';
      ctx.fillText(`${e.gramsTotal} g`, PAD + 700, curY + 18);

      ctx.fillStyle = '#047857';
      ctx.font = '700 13px "Roboto", system-ui, sans-serif';
      ctx.fillText(`${e.nutrients.calories} kcal`, PAD + 845, curY + 18);

      ctx.fillStyle = '#334155';
      ctx.font = '500 13px "Roboto", system-ui, sans-serif';
      ctx.fillText(
        `${e.nutrients.protein} / ${e.nutrients.carbs} / ${e.nutrients.fat}`,
        PAD + 950,
        curY + 18
      );

      curY += rowH;
    }
  }

  // Footer Page 1
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 12px "Roboto", system-ui, sans-serif';
  ctx.fillText('Denge — Kalori ve Beslenme Takibi · Sayfa 1', PAD, PAGE_H - 30);

  pages.push({
    bytes: dataUrlToUint8Array(p1.canvas.toDataURL('image/jpeg', 0.92)),
    widthPx: PAGE_W,
    heightPx: PAGE_H,
  });

  // ======================== PAGE 2+ (IF OVERFLOW) ========================
  let pageNum = 2;
  while (overflowLogs.length > 0 && pageNum <= 5) {
    const px = createBlankPage();
    const c = px.ctx;
    c.fillStyle = '#047857';
    c.fillRect(0, 0, PAGE_W, 10);

    let y = drawFoodTableHeader(
      c,
      68,
      `Beslenme Günlüğü — Devam (${report.startDate} – ${report.endDate})`
    );

    let nextOverflow: typeof report.filteredFoodLogs = [];
    for (let i = 0; i < overflowLogs.length; i++) {
      if (y + rowH > PAGE_H - 72) {
        nextOverflow = overflowLogs.slice(i);
        break;
      }
      const e = overflowLogs[i];
      if (i % 2 === 1) {
        c.fillStyle = '#f8fafc';
        c.fillRect(PAD, y - 4, PAGE_W - PAD * 2, rowH);
      }
      c.fillStyle = '#334155';
      c.font = '500 13px "Roboto", system-ui, sans-serif';
      c.fillText(`${e.date} ${e.time}`, PAD + 14, y + 18);

      const mName = mealNameMap.get(e.mealId) ?? e.mealId;
      c.fillText(mName.length > 17 ? `${mName.slice(0, 16)}…` : mName, PAD + 175, y + 18);

      c.fillStyle = '#0f172a';
      c.font = '600 13px "Roboto", system-ui, sans-serif';
      const fName = e.foodName.length > 36 ? `${e.foodName.slice(0, 35)}…` : e.foodName;
      c.fillText(fName, PAD + 335, y + 18);

      c.fillStyle = '#475569';
      c.font = '500 13px "Roboto", system-ui, sans-serif';
      c.fillText(`${e.gramsTotal} g`, PAD + 700, y + 18);

      c.fillStyle = '#00A859';
      c.font = '600 13px "Roboto", system-ui, sans-serif';
      c.fillText(`${e.nutrients.calories} kcal`, PAD + 845, y + 18);

      c.fillStyle = '#334155';
      c.font = '500 13px "Roboto", system-ui, sans-serif';
      c.fillText(
        `${e.nutrients.protein} / ${e.nutrients.carbs} / ${e.nutrients.fat}`,
        PAD + 950,
        y + 18
      );
      y += rowH;
    }

    c.fillStyle = '#94a3b8';
    c.font = '500 12px "Roboto", system-ui, sans-serif';
    c.fillText(`Denge — Kalori ve Beslenme Takibi · Sayfa ${pageNum}`, PAD, PAGE_H - 30);

    pages.push({
      bytes: dataUrlToUint8Array(px.canvas.toDataURL('image/jpeg', 0.92)),
      widthPx: PAGE_W,
      heightPx: PAGE_H,
    });

    overflowLogs = nextOverflow;
    pageNum++;
  }

  const pdfBytes = buildPdfFromJpegPages(pages);
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
