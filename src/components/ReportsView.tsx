import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Flame,
  Scale,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AppDataState, MealCategory } from '../types/nutrition';
import { formatDateKey, shiftDateKey } from '../utils/calculations';
import { generateNutritionPdfBlob } from '../utils/pdfReportRenderer';
import {
  calculatePeriodReport,
  exportDateRangeReportToCSV,
} from '../utils/stage4Reports';

interface ReportsViewProps {
  state: AppDataState;
  meals: MealCategory[];
}

type RangePreset = '7d' | '14d' | '30d' | 'custom';

function formatShortDate(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return `${d}.${m}`;
}

function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Helper to build SVG donut arc path for a slice
 */
function describeArc(
  cx: number,
  cy: number,
  radius: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const startX = cx + radius * Math.cos(toRad(endAngleDeg));
  const startY = cy + radius * Math.sin(toRad(endAngleDeg));
  const endX = cx + radius * Math.cos(toRad(startAngleDeg));
  const endY = cy + radius * Math.sin(toRad(startAngleDeg));
  const largeArc = endAngleDeg - startAngleDeg > 180 ? 1 : 0;
  return `M ${startX} ${startY} A ${radius} ${radius} 0 ${largeArc} 0 ${endX} ${endY}`;
}

export function ReportsView({ state, meals }: ReportsViewProps) {
  const todayKey = useMemo(() => formatDateKey(new Date()), []);
  const [preset, setPreset] = useState<RangePreset>('7d');
  const [startDate, setStartDate] = useState<string>(() => shiftDateKey(todayKey, -6));
  const [endDate, setEndDate] = useState<string>(todayKey);
  const [activeMealId, setActiveMealId] = useState<string | null>(null);
  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string>('');

  const applyPreset = (next: Exclude<RangePreset, 'custom'>) => {
    setPreset(next);
    const daysBack = next === '7d' ? 6 : next === '14d' ? 13 : 29;
    setStartDate(shiftDateKey(todayKey, -daysBack));
    setEndDate(todayKey);
    setSelectedDayDate(null);
  };

  const report = useMemo(
    () => calculatePeriodReport(state, startDate, endDate),
    [state, startDate, endDate]
  );

  const activeSlice = useMemo(
    () => report.mealDistribution.find((m) => m.mealId === activeMealId) ?? null,
    [report.mealDistribution, activeMealId]
  );

  const inspectedDay = useMemo(() => {
    if (selectedDayDate) {
      return report.dailySeries.find((d) => d.date === selectedDayDate) ?? null;
    }
    // Default to latest logged day in range
    const reversed = report.dailySeries.slice().reverse();
    return reversed.find((d) => d.isLogged) ?? null;
  }, [report.dailySeries, selectedDayDate]);

  const handleExportCSV = () => {
    const csv = exportDateRangeReportToCSV(report, meals);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const filename = `denge-rapor-${report.startDate}_${report.endDate}.csv`;
    triggerFileDownload(blob, filename);
    setExportNotice(`CSV raporu indirildi: ${filename}`);
    setTimeout(() => setExportNotice(''), 4000);
  };

  const handleExportPDF = () => {
    const blob = generateNutritionPdfBlob({
      report,
      goals: state.goals,
      profile: state.profile,
      meals,
    });
    const filename = `denge-rapor-${report.startDate}_${report.endDate}.pdf`;
    triggerFileDownload(blob, filename);
    setExportNotice(`PDF raporu indirildi: ${filename}`);
    setTimeout(() => setExportNotice(''), 4000);
  };

  // Calorie bar chart scaling
  const maxBarKcal = useMemo(() => {
    const maxData = Math.max(
      state.goals.dailyCalories,
      ...report.dailySeries.map((d) => Math.max(d.totals.calories, d.effectiveGoalCalories))
    );
    return Math.ceil((maxData * 1.12) / 100) * 100 || 2500;
  }, [report.dailySeries, state.goals.dailyCalories]);

  // Micronutrient rows config
  const microRows = [
    {
      label: 'Lif',
      avg: report.averages.fiber,
      target: state.goals.micros.fiberG,
      unit: 'g',
      isUpperLimit: false,
    },
    {
      label: 'Şeker',
      avg: report.averages.sugar,
      target: state.goals.micros.sugarG,
      unit: 'g',
      isUpperLimit: true,
    },
    {
      label: 'Doymuş Yağ',
      avg: report.averages.saturatedFat,
      target: state.goals.micros.saturatedFatG,
      unit: 'g',
      isUpperLimit: true,
    },
    {
      label: 'Sodyum',
      avg: report.averages.sodium,
      target: state.goals.micros.sodiumMg,
      unit: 'mg',
      isUpperLimit: true,
    },
  ];

  // Weight chart geometry
  const weightChart = useMemo(() => {
    const pts = report.weightInRange;
    if (pts.length === 0) return null;
    const W = 560;
    const H = 170;
    const padL = 42;
    const padR = 18;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const allValues = [...pts.map((p) => p.weightKg), state.profile.targetWeightKg];
    const minV = Math.floor(Math.min(...allValues) - 0.8);
    const maxV = Math.ceil(Math.max(...allValues) + 0.8);
    const span = Math.max(1, maxV - minV);
    const xAt = (i: number) =>
      pts.length === 1 ? padL + plotW / 2 : padL + (i / (pts.length - 1)) * plotW;
    const yAt = (v: number) => padT + plotH - ((v - minV) / span) * plotH;

    const coords = pts.map((p, i) => ({
      x: xAt(i),
      y: yAt(p.weightKg),
      date: p.date,
      weightKg: p.weightKg,
    }));
    const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const targetY = yAt(state.profile.targetWeightKg);
    return { W, H, padL, padR, padT, padB, plotW, plotH, minV, maxV, coords, polyline, targetY };
  }, [report.weightInRange, state.profile.targetWeightKg]);

  return (
    <div className="space-y-6">
      {/* Range Picker & Export Toolbar */}
      <section className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Quick Period Presets */}
          <div
            role="group"
            aria-label="Rapor zaman aralığı"
            className="inline-flex p-1 rounded-lg bg-[#0F1115] border border-slate-800 self-start"
          >
            {(
              [
                { id: '7d', label: 'Son 7 Gün' },
                { id: '14d', label: 'Son 14 Gün' },
                { id: '30d', label: 'Son 30 Gün' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => applyPreset(opt.id)}
                className={`h-8 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  preset === opt.id
                    ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Export Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCSV}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#222630] hover:bg-slate-800 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              CSV İndir
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              PDF Raporu İndir
            </button>
          </div>
        </div>

        {/* Custom Date Inputs */}
        <div className="flex flex-wrap items-end justify-between gap-3 pt-3 border-t border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label
                htmlFor="report-start-date"
                className="block text-[11px] font-medium text-slate-400 mb-1"
              >
                Başlangıç Tarihi
              </label>
              <input
                id="report-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setStartDate(e.target.value);
                  setPreset('custom');
                }}
                className="h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs text-[#F5F5F5]"
              />
            </div>
            <div>
              <label
                htmlFor="report-end-date"
                className="block text-[11px] font-medium text-slate-400 mb-1"
              >
                Bitiş Tarihi
              </label>
              <input
                id="report-end-date"
                type="date"
                value={endDate}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setEndDate(e.target.value);
                  setPreset('custom');
                }}
                className="h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs text-[#F5F5F5]"
              />
            </div>
          </div>

          <p className="text-xs tabular-nums text-slate-400">
            {report.loggedDaysCount} / {report.totalDays} gün beslenme kaydı · {report.filteredFoodLogs.length} öğe
          </p>
        </div>

        {exportNotice && (
          <div
            role="status"
            className="px-3.5 py-2.5 rounded-lg bg-emerald-950/40 border border-emerald-900/60 text-xs font-medium text-emerald-300 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>{exportNotice}</span>
          </div>
        )}
      </section>

      {/* 4 KPI Summary Cards */}
      <section aria-label="Dönem özet göstergeleri" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Avg Calories */}
        <div className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Günlük Ort. Kalori</span>
            <Flame className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-[#F5F5F5]">
            {report.averages.calories}
            <span className="text-xs font-normal text-slate-400 ml-1">kcal</span>
          </p>
          <p className="text-[11px] tabular-nums text-slate-400">
            Hedef {state.goals.dailyCalories} · Yakılan {report.averages.burnedCalories} kcal
          </p>
        </div>

        {/* Card 2: Goal Adherence */}
        <div className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Hedefe Uyum</span>
            <Target className="w-4 h-4 text-sky-400" />
          </div>
          <p
            data-testid="adherence-overall-pct"
            className="text-2xl font-bold tabular-nums text-[#F5F5F5]"
          >
            %{report.adherence.overallPct}
          </p>
          <p className="text-[11px] tabular-nums text-slate-400">
            Kalori %{report.adherence.caloriePct} · Protein %{report.adherence.proteinPct} · Su %{report.adherence.waterPct}
          </p>
        </div>

        {/* Card 3: Avg Macros */}
        <div className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ortalama Makrolar</span>
            <span className="tabular-nums text-[11px] whitespace-nowrap">
              %{report.macroCalorieShares.proteinPct}/{report.macroCalorieShares.carbsPct}/{report.macroCalorieShares.fatPct}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1 tabular-nums">
            <div>
              <p className="text-[10px] text-slate-400">Protein</p>
              <p className="text-xs font-bold text-[#F5F5F5]">{report.averages.protein}g</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400">Karb</p>
              <p className="text-xs font-bold text-[#F5F5F5]">{report.averages.carbs}g</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400">Yağ</p>
              <p className="text-xs font-bold text-[#F5F5F5]">{report.averages.fat}g</p>
            </div>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden flex">
            <div
              style={{ width: `${report.macroCalorieShares.proteinPct}%` }}
              className="bg-emerald-400 h-full"
              title="Protein"
            />
            <div
              style={{ width: `${report.macroCalorieShares.carbsPct}%` }}
              className="bg-sky-400 h-full"
              title="Karbonhidrat"
            />
            <div
              style={{ width: `${report.macroCalorieShares.fatPct}%` }}
              className="bg-amber-400 h-full"
              title="Yağ"
            />
          </div>
        </div>

        {/* Card 4: Avg Water & Weight Change */}
        <div className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ort. Su & Kilo</span>
            <Scale className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-[#F5F5F5]">
            {(report.averages.waterMl / 1000).toFixed(2)}
            <span className="text-xs font-normal text-slate-400 ml-1">L/gün</span>
          </p>
          <p className="text-[11px] tabular-nums text-slate-400 flex items-center gap-1">
            {report.weightSummary.deltaKg !== null ? (
              <>
                {report.weightSummary.deltaKg <= 0 ? (
                  <TrendingDown className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <TrendingUp className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                )}
                <span>
                  Dönem kilo: {report.weightSummary.deltaKg > 0 ? '+' : ''}
                  {report.weightSummary.deltaKg} kg
                </span>
              </>
            ) : (
              <span>Bu aralıkta kilo kaydı yok</span>
            )}
          </p>
        </div>
      </section>

      {/* Main Charts Grid: Calorie Trend + Meal Distribution Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Daily Calorie Trend Bar Chart */}
        <section
          aria-label="Günlük kalori trend grafiği"
          className="lg:col-span-7 rounded-xl bg-[#1C1F26] border border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Günlük Kalori Trendi
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Hedef çizgisi: {state.goals.dailyCalories} kcal · Detay için bir güne dokunun
              </p>
            </div>
            {inspectedDay && (
              <div className="text-right tabular-nums">
                <p className="text-xs font-semibold text-[#F5F5F5]">
                  {formatShortDate(inspectedDay.date)} · {inspectedDay.totals.calories} kcal
                </p>
                <p className="text-[11px] text-slate-400">
                  P {inspectedDay.totals.protein}g · K {inspectedDay.totals.carbs}g · Y {inspectedDay.totals.fat}g
                </p>
              </div>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 560 210"
              className="w-full h-52 min-w-[320px]"
              role="img"
              aria-label="Seçilen aralıktaki günlük kalori çubuk grafiği"
            >
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = 174 - frac * 152;
                const val = Math.round(maxBarKcal * frac);
                return (
                  <g key={frac}>
                    <line
                      x1="44"
                      y1={y}
                      x2="548"
                      y2={y}
                      className="stroke-slate-800"
                      strokeWidth="1"
                    />
                    <text
                      x="38"
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px]"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Goal reference line */}
              {(() => {
                const goalY = 174 - (state.goals.dailyCalories / maxBarKcal) * 152;
                return (
                  <line
                    x1="44"
                    y1={goalY}
                    x2="548"
                    y2={goalY}
                    className="stroke-emerald-400"
                    strokeWidth="1.5"
                    strokeDasharray="5 4"
                  />
                );
              })()}

              {/* Bars */}
              {report.dailySeries.map((day, idx) => {
                const count = report.dailySeries.length;
                const plotW = 500;
                const step = plotW / Math.max(1, count);
                const barW = Math.max(4, Math.min(28, step * 0.62));
                const x = 46 + idx * step + (step - barW) / 2;
                const barH = Math.max(
                  day.totals.calories > 0 ? 4 : 0,
                  (day.totals.calories / maxBarKcal) * 152
                );
                const y = 174 - barH;
                const isSelected = inspectedDay?.date === day.date;

                const overLimit = day.totals.calories > day.effectiveGoalCalories * 1.1;
                const fillClass = !day.isLogged
                  ? 'fill-slate-800'
                  : overLimit
                    ? 'fill-amber-400'
                    : day.withinCalorieGoal
                      ? 'fill-emerald-400'
                      : 'fill-sky-400';

                // Show x-axis label smartly depending on day count
                const showLabel =
                  count <= 8 ||
                  idx === 0 ||
                  idx === count - 1 ||
                  idx % Math.ceil(count / 6) === 0;

                return (
                  <g
                    key={day.date}
                    onClick={() => setSelectedDayDate(day.date)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={Math.min(4, barW / 2)}
                      className={`${fillClass} transition-opacity ${
                        isSelected ? 'opacity-100' : 'opacity-80 hover:opacity-100'
                      }`}
                    />
                    {isSelected && day.totals.calories > 0 && (
                      <rect
                        x={x - 1.5}
                        y={y - 1.5}
                        width={barW + 3}
                        height={barH + 3}
                        rx={Math.min(5, barW / 2 + 1)}
                        fill="none"
                        className="stroke-white"
                        strokeWidth="1.5"
                      />
                    )}
                    {showLabel && (
                      <text
                        x={x + barW / 2}
                        y="194"
                        textAnchor="middle"
                        className="fill-slate-400 text-[10px]"
                      >
                        {formatShortDate(day.date)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400 pt-2 border-t border-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400" />
              Hedef bandında (%85–%110)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-sky-400" />
              Hedef altı
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-400" />
              Hedef üstü
            </span>
          </div>
        </section>

        {/* Meal Distribution Donut Chart */}
        <section
          aria-label="Öğün bazlı kalori dağılımı"
          className="lg:col-span-5 rounded-xl bg-[#1C1F26] border border-slate-800 p-5 flex flex-col gap-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              Öğün Bazlı Kalori Dağılımı
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Özel öğünler dahil toplam kalori payları
            </p>
          </div>

          {report.mealDistribution.length === 0 ? (
            <div className="flex-1 min-h-[190px] flex items-center justify-center text-xs text-slate-400 text-center">
              Seçilen tarih aralığında öğün kaydı bulunamadı.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col items-center gap-4">
              {/* SVG Donut */}
              <div className="relative w-36 h-36 shrink-0">
                <svg
                  viewBox="0 0 180 180"
                  className="w-full h-full"
                  role="img"
                  aria-label="Öğün bazlı kalori pasta grafiği"
                >
                  {(() => {
                    let currentAngle = 0;
                    return report.mealDistribution.map((slice) => {
                      // Cap sweep at 359.9 so single-slice 100% renders a full circle arc cleanly
                      const sweep = Math.min(359.9, (slice.percentage / 100) * 360);
                      const startDeg = currentAngle;
                      const endDeg = currentAngle + sweep;
                      currentAngle += sweep;
                      const isActive = activeMealId === slice.mealId;

                      return (
                        <path
                          key={slice.mealId}
                          d={describeArc(90, 90, 68, startDeg, endDeg)}
                          fill="none"
                          stroke={slice.color}
                          strokeWidth={isActive ? 26 : 22}
                          onMouseEnter={() => setActiveMealId(slice.mealId)}
                          onMouseLeave={() => setActiveMealId(null)}
                          onClick={() =>
                            setActiveMealId((prev) => (prev === slice.mealId ? null : slice.mealId))
                          }
                          className="cursor-pointer transition-all"
                        />
                      );
                    });
                  })()}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
                  <span className="text-lg font-bold tabular-nums text-[#F5F5F5] leading-tight">
                    {activeSlice ? `%${activeSlice.percentage}` : report.averages.calories}
                  </span>
                  <span className="text-[11px] text-slate-400 truncate max-w-[100px]">
                    {activeSlice ? activeSlice.mealName : 'ort. kcal/gün'}
                  </span>
                </div>
              </div>

              {/* Legend */}
              <ul className="w-full flex-1 space-y-2">
                {report.mealDistribution.map((slice) => {
                  const isActive = activeMealId === slice.mealId;
                  return (
                    <li key={slice.mealId}>
                      <button
                        type="button"
                        onMouseEnter={() => setActiveMealId(slice.mealId)}
                        onMouseLeave={() => setActiveMealId(null)}
                        onClick={() =>
                          setActiveMealId((prev) => (prev === slice.mealId ? null : slice.mealId))
                        }
                        className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-slate-800/80'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: slice.color }}
                          />
                          <span className="text-xs font-medium text-slate-200 truncate">
                            {slice.mealName}
                          </span>
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <span className="text-xs font-semibold text-[#F5F5F5]">
                            %{slice.percentage}
                          </span>
                          <span className="text-[11px] text-slate-400 ml-1.5">
                            {slice.avgCalories} kcal
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Row: Micronutrient Analysis + Weight Trend in Range */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Micronutrient Analysis */}
        <section
          aria-label="Mikro besin analizi"
          className="lg:col-span-6 rounded-xl bg-[#1C1F26] border border-slate-800 p-5 space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              Mikro Besin Analizi (Günlük Ortalama)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Lif için alt hedef, şeker / doymuş yağ / sodyum için günlük üst limit baz alınır.
            </p>
          </div>

          <div className="space-y-3.5">
            {microRows.map((m) => {
              const pct = m.target > 0 ? Math.round((m.avg / m.target) * 100) : 0;
              const isOver = m.isUpperLimit && m.avg > m.target;
              const isLowFiber = !m.isUpperLimit && m.avg < m.target * 0.75;
              const statusLabel = isOver
                ? 'Limit Üzerinde'
                : isLowFiber
                  ? 'Hedef Altında'
                  : 'Hedefinde';
              const statusColor = isOver
                ? 'text-red-400'
                : isLowFiber
                  ? 'text-amber-400'
                  : 'text-emerald-400';
              const barColor = isOver
                ? 'bg-red-500'
                : isLowFiber
                  ? 'bg-amber-500'
                  : 'bg-emerald-400';

              return (
                <div key={m.label} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-200">{m.label}</span>
                    <div className="flex items-center gap-2.5 tabular-nums">
                      <span className="text-[#F5F5F5] font-semibold">
                        {m.avg} / {m.target} {m.unit}
                      </span>
                      <span className={`text-[11px] font-sans font-medium ${statusColor}`}>
                        {statusLabel}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Weight Trend Preview (Matches PDF Export) */}
        <section
          aria-label="Seçilen aralıktaki kilo grafiği"
          className="lg:col-span-6 rounded-xl bg-[#1C1F26] border border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Kilo Değişimi ({formatShortDate(report.startDate)} – {formatShortDate(report.endDate)})
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Hedef kilo: {state.profile.targetWeightKg} kg · PDF ve CSV raporlarına dahildir
              </p>
            </div>
            {report.weightSummary.endWeightKg !== null && (
              <div className="text-right tabular-nums shrink-0">
                <p className="text-sm font-bold text-[#F5F5F5]">
                  {report.weightSummary.endWeightKg} kg
                </p>
                {report.weightSummary.deltaKg !== null && (
                  <p className="text-[11px] text-slate-400">
                    {report.weightSummary.deltaKg > 0 ? '+' : ''}
                    {report.weightSummary.deltaKg} kg değişim
                  </p>
                )}
              </div>
            )}
          </div>

          {!weightChart ? (
            <div className="flex-1 min-h-[150px] flex items-center justify-center text-xs text-slate-400 text-center">
              Seçilen tarih aralığında kilo kaydı bulunmuyor.
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${weightChart.W} ${weightChart.H}`}
              className="w-full h-44"
              role="img"
              aria-label="Seçilen aralıktaki kilo değişim çizgi grafiği"
            >
              {/* Grid lines */}
              {[0, 0.5, 1].map((frac) => {
                const y = weightChart.padT + weightChart.plotH * (1 - frac);
                const val = weightChart.minV + (weightChart.maxV - weightChart.minV) * frac;
                return (
                  <g key={frac}>
                    <line
                      x1={weightChart.padL}
                      y1={y}
                      x2={weightChart.W - weightChart.padR}
                      y2={y}
                      className="stroke-slate-800"
                      strokeWidth="1"
                    />
                    <text
                      x={weightChart.padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px]"
                    >
                      {val.toFixed(1)}
                    </text>
                  </g>
                );
              })}

              {/* Target line */}
              <line
                x1={weightChart.padL}
                y1={weightChart.targetY}
                x2={weightChart.W - weightChart.padR}
                y2={weightChart.targetY}
                className="stroke-emerald-400"
                strokeWidth="1.5"
                strokeDasharray="5 4"
              />

              {/* Weight polyline */}
              {weightChart.coords.length > 1 && (
                <polyline
                  points={weightChart.polyline}
                  fill="none"
                  className="stroke-sky-400"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {/* Points + X labels */}
              {weightChart.coords.map((pt, idx) => (
                <g key={pt.date}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4"
                    className="fill-sky-400 stroke-[#1C1F26]"
                    strokeWidth="2"
                  />
                  {(idx === 0 ||
                    idx === weightChart.coords.length - 1 ||
                    weightChart.coords.length <= 5) && (
                    <text
                      x={pt.x}
                      y={weightChart.H - 6}
                      textAnchor="middle"
                      className="fill-slate-400 text-[10px]"
                    >
                      {formatShortDate(pt.date)}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          )}

          <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <span>
              Kayıt sayısı: {report.weightInRange.length} ölçüm
            </span>
            <button
              type="button"
              onClick={handleExportPDF}
              className="inline-flex items-center gap-1 font-medium text-emerald-400 hover:underline cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Grafikli PDF İndir
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
