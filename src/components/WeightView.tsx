import { useMemo, useState, type FormEvent } from 'react';
import { Activity, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Gender, WeightLogEntry } from '../types/nutrition';
import { formatDateKey, shiftDateKey } from '../utils/calculations';
import {
  BODY_CHART_METRICS,
  buildLatestBodyCompositionCards,
  estimateLeanBodyMassKg,
  extractBodyChartSeries,
  hasDetailedBodyAnalysis,
  resolveEntryBMI,
  resolveLeanBodyMassKg,
  type BodyChartMetric,
  type ReferenceTone,
} from '../utils/bodyComposition';
import { calculateBMI, calculateWeightStats } from '../utils/stage2Calculations';

interface WeightViewProps {
  weightLogs: WeightLogEntry[];
  currentWeightKg: number;
  targetWeightKg: number;
  heightCm: number;
  gender?: Gender;
  onAddWeightLog: (params: {
    date: string;
    weightKg: number;
    waistCm?: number;
    bodyFatPct?: number;
    skeletalMuscleKg?: number;
    visceralFat?: number;
    bmi?: number;
    bmrKcal?: number;
    bodyWaterPct?: number;
    boneMassKg?: number;
    proteinPct?: number;
    leanBodyMassKg?: number;
    note?: string;
  }) => void;
  onDeleteWeightLog: (id: string) => void;
  onUpdateTargetWeight: (targetKg: number) => void;
}

type RangeFilter = '14d' | '30d' | 'all';

function formatShortTRDate(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return `${d}.${m}`;
}

function getToneClasses(tone: ReferenceTone): string {
  switch (tone) {
    case 'emerald':
      return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25';
    case 'amber':
      return 'text-amber-400 bg-amber-500/10 border-amber-500/25';
    case 'red':
      return 'text-red-400 bg-red-500/10 border-red-500/25';
    default:
      return 'text-slate-300 bg-slate-800/70 border-slate-700';
  }
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return undefined;
  const num = parseFloat(trimmed);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

export function WeightView({
  weightLogs,
  currentWeightKg,
  targetWeightKg,
  heightCm,
  gender = 'male',
  onAddWeightLog,
  onDeleteWeightLog,
  onUpdateTargetWeight,
}: WeightViewProps) {
  // Quick weight entry state
  const [date, setDate] = useState(formatDateKey(new Date()));
  const [weightStr, setWeightStr] = useState(String(currentWeightKg));
  const [note, setNote] = useState('');

  // Accordion detailed smart-scale / InBody state
  const [showDetailedForm, setShowDetailedForm] = useState(false);
  const [bodyFatStr, setBodyFatStr] = useState('');
  const [skeletalMuscleStr, setSkeletalMuscleStr] = useState('');
  const [leanMassStr, setLeanMassStr] = useState('');
  const [visceralFatStr, setVisceralFatStr] = useState('');
  const [bodyWaterStr, setBodyWaterStr] = useState('');
  const [boneMassStr, setBoneMassStr] = useState('');
  const [proteinStr, setProteinStr] = useState('');
  const [bmrStr, setBmrStr] = useState('');
  const [bmiStr, setBmiStr] = useState('');
  const [waistStr, setWaistStr] = useState('');

  // Chart & UI state
  const [selectedMetric, setSelectedMetric] = useState<BodyChartMetric>('weightKg');
  const [range, setRange] = useState<RangeFilter>('all');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [expandedLogIds, setExpandedLogIds] = useState<Set<string>>(() => new Set());
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState(String(targetWeightKg));
  const [error, setError] = useState('');

  const stats = useMemo(
    () => calculateWeightStats(weightLogs, currentWeightKg, targetWeightKg, heightCm),
    [weightLogs, currentWeightKg, targetWeightKg, heightCm]
  );

  const latestLog = stats.sortedLogs[stats.sortedLogs.length - 1];
  const latestBMI = useMemo(() => {
    if (latestLog) return resolveEntryBMI(latestLog, heightCm);
    const calc = calculateBMI(currentWeightKg, heightCm);
    const tone: ReferenceTone =
      calc.bmi < 18.5 ? 'amber' : calc.bmi < 25 ? 'emerald' : calc.bmi < 30 ? 'amber' : 'red';
    return { bmi: calc.bmi, label: calc.label, tone };
  }, [latestLog, heightCm, currentWeightKg]);

  const bodyAnalysisCards = useMemo(
    () => buildLatestBodyCompositionCards(stats.sortedLogs, gender),
    [stats.sortedLogs, gender]
  );

  // Live auto-calculated previews inside detailed form
  const parsedWeightDraft = parseOptionalNumber(weightStr);
  const parsedFatDraft = parseOptionalNumber(bodyFatStr);
  const autoLeanPreview = useMemo(
    () =>
      parsedWeightDraft !== undefined
        ? estimateLeanBodyMassKg(parsedWeightDraft, parsedFatDraft)
        : undefined,
    [parsedWeightDraft, parsedFatDraft]
  );
  const autoBmiPreview = useMemo(
    () =>
      parsedWeightDraft !== undefined && parsedWeightDraft >= 25
        ? calculateBMI(parsedWeightDraft, heightCm).bmi
        : undefined,
    [parsedWeightDraft, heightCm]
  );

  const filledDetailedCount = [
    bodyFatStr,
    skeletalMuscleStr,
    leanMassStr,
    visceralFatStr,
    bodyWaterStr,
    boneMassStr,
    proteinStr,
    bmrStr,
    bmiStr,
    waistStr,
  ].filter((v) => v.trim() !== '').length;

  const rangeFilteredLogs = useMemo(() => {
    if (range === 'all') return stats.sortedLogs;
    const today = formatDateKey(new Date());
    const cutoff = shiftDateKey(today, range === '14d' ? -14 : -30);
    return stats.sortedLogs.filter((l) => l.date >= cutoff);
  }, [stats.sortedLogs, range]);

  const activeMetricMeta =
    BODY_CHART_METRICS.find((m) => m.id === selectedMetric) ?? BODY_CHART_METRICS[0];

  const chartSeries = useMemo(
    () => extractBodyChartSeries(rangeFilteredLogs, selectedMetric),
    [rangeFilteredLogs, selectedMetric]
  );

  const toggleRowExpanded = (id: string) => {
    setExpandedLogIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    const wNum = parseOptionalNumber(weightStr);
    if (wNum === undefined || wNum < 25 || wNum > 300) {
      setError('Lütfen 25–300 kg aralığında geçerli bir kilo değeri girin.');
      return;
    }

    const visceralNum = parseOptionalNumber(visceralFatStr);
    if (visceralNum !== undefined && (visceralNum < 1 || visceralNum > 59)) {
      setError('Viseral yağ seviyesi 1 ile 59 arasında olmalıdır.');
      return;
    }

    onAddWeightLog({
      date,
      weightKg: wNum,
      waistCm: parseOptionalNumber(waistStr),
      bodyFatPct: parseOptionalNumber(bodyFatStr),
      skeletalMuscleKg: parseOptionalNumber(skeletalMuscleStr),
      visceralFat: visceralNum,
      bmi: parseOptionalNumber(bmiStr),
      bmrKcal: parseOptionalNumber(bmrStr),
      bodyWaterPct: parseOptionalNumber(bodyWaterStr),
      boneMassKg: parseOptionalNumber(boneMassStr),
      proteinPct: parseOptionalNumber(proteinStr),
      leanBodyMassKg: parseOptionalNumber(leanMassStr),
      note,
    });

    setWaistStr('');
    setBodyFatStr('');
    setSkeletalMuscleStr('');
    setLeanMassStr('');
    setVisceralFatStr('');
    setBodyWaterStr('');
    setBoneMassStr('');
    setProteinStr('');
    setBmrStr('');
    setBmiStr('');
    setNote('');
    setError('');
  };

  const handleSaveTarget = (e: FormEvent) => {
    e.preventDefault();
    const val = parseFloat(targetDraft);
    if (Number.isFinite(val) && val >= 30 && val <= 250) {
      onUpdateTargetWeight(Math.round(val * 10) / 10);
      setEditingTarget(false);
    }
  };

  // SVG Chart Geometry (adapts dynamically to any selected metric)
  const svgW = 720;
  const svgH = 240;
  const padL = 52;
  const padR = 24;
  const padT = 22;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const isWeightMetric = selectedMetric === 'weightKg';
  const yValues = isWeightMetric
    ? [...chartSeries.map((pt) => pt.value), targetWeightKg]
    : chartSeries.map((pt) => pt.value);

  const rawMin = yValues.length > 0 ? Math.min(...yValues) : 0;
  const rawMax = yValues.length > 0 ? Math.max(...yValues) : 100;
  const rawRange = Math.max(0, rawMax - rawMin);
  const padDelta =
    selectedMetric === 'bmrKcal'
      ? Math.max(40, Math.round(rawRange * 0.25))
      : selectedMetric === 'visceralFat'
        ? Math.max(2, Math.ceil(rawRange * 0.35))
        : Math.max(1.2, rawRange * 0.2);

  const yMin = Math.max(0, Math.floor((rawMin - padDelta) * 10) / 10);
  const yMax = Math.ceil((rawMax + padDelta) * 10) / 10;
  const ySpan = Math.max(1, yMax - yMin);

  const toX = (idx: number, count: number) => {
    if (count <= 1) return padL + plotW / 2;
    return padL + (idx / (count - 1)) * plotW;
  };
  const toY = (val: number) => padT + ((yMax - val) / ySpan) * plotH;

  const linePath = chartSeries
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(i, chartSeries.length).toFixed(1)} ${toY(pt.value).toFixed(1)}`)
    .join(' ');

  const areaPath =
    chartSeries.length >= 2
      ? `${linePath} L ${toX(chartSeries.length - 1, chartSeries.length).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${toX(0, chartSeries.length).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const targetY = toY(targetWeightKg);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const raw = yMin + t * ySpan;
    return activeMetricMeta.decimals === 0 ? Math.round(raw) : Math.round(raw * 10) / 10;
  });

  const safeHoverIdx = hoveredIdx !== null && hoveredIdx < chartSeries.length ? hoveredIdx : null;
  const activePoint =
    safeHoverIdx !== null ? chartSeries[safeHoverIdx] : chartSeries[chartSeries.length - 1];

  const formatChartVal = (v: number) => {
    const num = activeMetricMeta.decimals === 0 ? Math.round(v) : v;
    if (activeMetricMeta.unit === '%') return `%${num}`;
    return `${num} ${activeMetricMeta.unit}`;
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4">
          <p className="text-xs text-slate-400">Güncel Kilo</p>
          <p data-testid="latest-weight-kg" className="text-2xl font-bold tabular-nums text-[#F5F5F5] mt-1">
            {stats.latestWeightKg} <span className="text-xs font-normal text-slate-500">kg</span>
          </p>
        </div>

        <div className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-400">Hedef Kilo</p>
            {!editingTarget && (
              <button
                type="button"
                onClick={() => {
                  setTargetDraft(String(targetWeightKg));
                  setEditingTarget(true);
                }}
                className="text-[11px] font-medium text-emerald-400 hover:underline cursor-pointer"
              >
                Düzenle
              </button>
            )}
          </div>
          {editingTarget ? (
            <form onSubmit={handleSaveTarget} className="flex items-center gap-1.5 mt-1">
              <input
                type="number"
                step="0.1"
                min="30"
                max="250"
                aria-label="Hedef kilo"
                value={targetDraft}
                onChange={(e) => setTargetDraft(e.target.value)}
                className="w-20 h-8 px-2 rounded-md border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
              />
              <button
                type="submit"
                className="h-8 px-2.5 rounded-md bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Kaydet
              </button>
            </form>
          ) : (
            <p className="text-2xl font-bold tabular-nums text-[#F5F5F5] mt-1">
              {targetWeightKg} <span className="text-xs font-normal text-slate-500">kg</span>
            </p>
          )}
        </div>

        <div className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4">
          <p className="text-xs text-slate-400">Toplam Değişim</p>
          <p
            className={`text-2xl font-bold tabular-nums mt-1 ${
              stats.changeFromStartKg < 0
                ? 'text-emerald-400'
                : stats.changeFromStartKg > 0
                  ? 'text-amber-400'
                  : 'text-[#F5F5F5]'
            }`}
          >
            {stats.changeFromStartKg > 0 ? `+${stats.changeFromStartKg}` : stats.changeFromStartKg}{' '}
            <span className="text-xs font-normal text-slate-500">kg</span>
          </p>
          <p className="text-[11px] tabular-nums text-slate-400 mt-0.5">
            Hedefe kalan: {Math.abs(stats.remainingToTargetKg)} kg
          </p>
        </div>

        <div className="rounded-xl bg-[#1C1F26] border border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-400">VKİ</p>
            <span
              className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${getToneClasses(latestBMI.tone)}`}
            >
              {latestBMI.label}
            </span>
          </div>
          <p className="text-2xl font-bold tabular-nums text-[#F5F5F5] mt-1">
            {latestBMI.bmi}
          </p>
          <p className="text-[11px] tabular-nums text-slate-400 mt-0.5">
            Boy: {heightCm} cm
          </p>
        </div>
      </section>

      {/* Latest Body Composition Analysis Grid (Shows only recorded metrics) */}
      {bodyAnalysisCards.length > 0 && (
        <section
          aria-label="Son vücut analizi özeti"
          data-testid="latest-body-analysis"
          className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Son Vücut Analizi
              </h2>
            </div>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {bodyAnalysisCards.length} aktif metrik
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {bodyAnalysisCards.map((card) => {
              const deltaColor =
                card.delta === null || card.delta === 0
                  ? 'text-slate-400'
                  : card.higherIsBetter === null
                    ? 'text-slate-300'
                    : (card.delta > 0) === card.higherIsBetter
                      ? 'text-emerald-400'
                      : 'text-amber-400';

              return (
                <div
                  key={card.key}
                  data-testid={`body-metric-card-${card.key}`}
                  className="rounded-xl bg-[#161920] border border-slate-800/90 p-3.5 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-[11px] font-medium text-slate-400 leading-tight">
                      {card.label}
                    </span>
                    <span
                      className={`text-[10px] font-medium px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${getToneClasses(card.reference.tone)}`}
                    >
                      {card.reference.label}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 mt-0.5">
                    <span className="text-lg font-bold tabular-nums text-[#F5F5F5]">
                      {card.formattedValue}
                    </span>
                    {card.deltaFormatted && (
                      <span className={`text-[11px] font-semibold tabular-nums ${deltaColor}`}>
                        {card.deltaFormatted}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Multi-Metric Body Composition Trend Line Chart */}
      <section className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 data-testid="chart-title" className="text-sm font-semibold text-[#F5F5F5]">
              {activeMetricMeta.label} Değişim Grafiği
            </h2>
            {activePoint && (
              <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                {activePoint.log.date} ·{' '}
                <strong className="text-[#F5F5F5]">{formatChartVal(activePoint.value)}</strong>
                {selectedMetric !== 'weightKg' ? ` · Kilo ${activePoint.log.weightKg} kg` : ''}
                {selectedMetric === 'weightKg' && activePoint.log.bodyFatPct
                  ? ` · Yağ %${activePoint.log.bodyFatPct}`
                  : ''}
                {selectedMetric === 'weightKg' && activePoint.log.skeletalMuscleKg
                  ? ` · Kas ${activePoint.log.skeletalMuscleKg} kg`
                  : ''}
              </p>
            )}
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-[#0F1115] gap-1 self-start">
            {(
              [
                { id: '14d', label: '14 Gün' },
                { id: '30d', label: '30 Gün' },
                { id: 'all', label: 'Tümü' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  range === opt.id
                    ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Chart Metric Selector */}
        <div
          role="tablist"
          aria-label="Grafik metriği seç"
          className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-[#0F1115] border border-slate-800/80"
        >
          {BODY_CHART_METRICS.map((m) => {
            const active = selectedMetric === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedMetric(m.id);
                  setHoveredIdx(null);
                }}
                className={`h-8 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#262A34] text-[#F5F5F5] font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.shortLabel}
              </button>
            );
          })}
        </div>

        {chartSeries.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Seçili aralıkta <strong className="text-slate-200">{activeMetricMeta.label}</strong> kaydı bulunmuyor.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto min-w-[420px]"
              role="img"
              aria-label={`Zaman içinde ${activeMetricMeta.label} değişim çizgi grafiği`}
            >
              <defs>
                <linearGradient id={`bodyMetricGrad-${selectedMetric}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={activeMetricMeta.gradientColor} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={activeMetricMeta.gradientColor} stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid Lines & Y-Axis Labels */}
              {yTicks.map((tick, idx) => {
                const y = toY(tick);
                return (
                  <g key={`${tick}-${idx}`}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      className="stroke-slate-800"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px]"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Target Weight Dashed Reference Line (shown on Kilo chart) */}
              {isWeightMetric && (
                <>
                  <line
                    x1={padL}
                    y1={targetY}
                    x2={svgW - padR}
                    y2={targetY}
                    strokeDasharray="5 5"
                    strokeWidth="1.5"
                    className="stroke-amber-400/80"
                  />
                  <text
                    x={svgW - padR}
                    y={targetY - 6}
                    textAnchor="end"
                    className="fill-amber-400 text-[10px] font-medium"
                  >
                    Hedef {targetWeightKg} kg
                  </text>
                </>
              )}

              {/* Area & Line */}
              {areaPath && (
                <path d={areaPath} fill={`url(#bodyMetricGrad-${selectedMetric})`} />
              )}
              {chartSeries.length >= 2 && (
                <path
                  d={linePath}
                  fill="none"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={activeMetricMeta.strokeClass}
                />
              )}

              {/* Data Points + X-Axis Labels */}
              {chartSeries.map((pt, i) => {
                const cx = toX(i, chartSeries.length);
                const cy = toY(pt.value);
                const isHovered = safeHoverIdx === i;
                const showLabel =
                  chartSeries.length <= 8 ||
                  i === 0 ||
                  i === chartSeries.length - 1 ||
                  i % Math.ceil(chartSeries.length / 6) === 0;

                return (
                  <g
                    key={pt.log.id}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle cx={cx} cy={cy} r="14" fill="transparent" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? 5.5 : 4}
                      className={`fill-[#1C1F26] ${activeMetricMeta.strokeClass}`}
                      strokeWidth="2.5"
                    />
                    {showLabel && (
                      <text
                        x={cx}
                        y={svgH - 10}
                        textAnchor="middle"
                        className="fill-slate-500 text-[10px]"
                      >
                        {formatShortTRDate(pt.log.date)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </section>

      {/* Log Daily Weight & Smart-Scale Body Composition Form */}
      <form
        onSubmit={handleAddSubmit}
        className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#F5F5F5]">
            Yeni Kilo ve Vücut Ölçümü Ekle
          </h3>
          <span className="text-[11px] text-slate-400">
            Hızlı tartım veya InBody / akıllı tartı verisi
          </span>
        </div>

        {error && (
          <p className="px-3.5 py-2.5 rounded-lg bg-red-950/40 border border-red-900/60 text-xs font-medium text-red-300">
            {error}
          </p>
        )}

        {/* Always-Open Simple Quick Entry Row */}
        <div className="grid grid-cols-2 sm:grid-cols-12 gap-3.5 items-end">
          <div className="col-span-1 sm:col-span-3">
            <label htmlFor="w-date" className="block text-xs font-medium text-slate-400 mb-1.5">
              Tarih
            </label>
            <input
              id="w-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-10 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
            />
          </div>

          <div className="col-span-1 sm:col-span-3">
            <label htmlFor="w-kg" className="block text-xs font-medium text-slate-400 mb-1.5">
              Kilo (kg) *
            </label>
            <input
              id="w-kg"
              type="number"
              step="0.1"
              min="25"
              max="300"
              required
              value={weightStr}
              onChange={(e) => setWeightStr(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </div>

          <div className="col-span-2 sm:col-span-4">
            <label htmlFor="w-note" className="block text-xs font-medium text-slate-400 mb-1.5">
              Not (İsteğe Bağlı)
            </label>
            <input
              id="w-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Örn: Sabah aç karnına tartım"
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-xs text-[#F5F5F5]"
            />
          </div>

          <button
            type="submit"
            className="col-span-2 sm:col-span-2 h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Ölçüm Ekle
          </button>
        </div>

        {/* Collapsible Accordion: Detailed Body Composition Analysis */}
        <div className="rounded-xl bg-[#161920] border border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDetailedForm((v) => !v)}
            aria-expanded={showDetailedForm}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left text-xs font-medium text-slate-300 hover:text-[#F5F5F5] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span>Detaylı Vücut Analizi (İsteğe Bağlı)</span>
              {filledDetailedCount > 0 && (
                <span className="text-[11px] font-semibold tabular-nums text-emerald-400">
                  · {filledDetailedCount} alan dolu
                </span>
              )}
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                showDetailedForm ? 'rotate-180 text-emerald-400' : ''
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {showDetailedForm && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div>
                    <label htmlFor="w-fat" className="block text-xs font-medium text-slate-400 mb-1">
                      Yağ Oranı (%)
                    </label>
                    <input
                      id="w-fat"
                      type="number"
                      step="0.1"
                      min="3"
                      max="65"
                      placeholder="Örn: 17.0"
                      value={bodyFatStr}
                      onChange={(e) => setBodyFatStr(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                    />
                  </div>

                  <div>
                    <label htmlFor="w-muscle" className="block text-xs font-medium text-slate-400 mb-1">
                      İskelet Kası (kg)
                    </label>
                    <input
                      id="w-muscle"
                      type="number"
                      step="0.1"
                      min="10"
                      max="120"
                      placeholder="Örn: 37.7"
                      value={skeletalMuscleStr}
                      onChange={(e) => setSkeletalMuscleStr(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                    />
                  </div>

                  <div>
                    <label htmlFor="w-lean" className="block text-xs font-medium text-slate-400 mb-1">
                      Yağsız Kütle (kg)
                    </label>
                    <input
                      id="w-lean"
                      type="number"
                      step="0.1"
                      min="20"
                      max="150"
                      placeholder={
                        autoLeanPreview !== undefined
                          ? `Oto: ${autoLeanPreview} kg`
                          : 'Örn: 66.0'
                      }
                      value={leanMassStr}
                      onChange={(e) => setLeanMassStr(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                    />
                    {autoLeanPreview !== undefined && !leanMassStr.trim() && (
                      <p
                        data-testid="auto-lean-preview"
                        className="text-[10px] text-emerald-400 tabular-nums mt-1"
                      >
                        Otomatik hesap: {autoLeanPreview} kg
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="w-visceral" className="block text-xs font-medium text-slate-400 mb-1">
                      Viseral Yağ (1–59)
                    </label>
                    <input
                      id="w-visceral"
                      type="number"
                      step="1"
                      min="1"
                      max="59"
                      placeholder="Örn: 8"
                      value={visceralFatStr}
                      onChange={(e) => setVisceralFatStr(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                    />
                  </div>

                  <div>
                    <label htmlFor="w-water" className="block text-xs font-medium text-slate-400 mb-1">
                      Vücut Su Oranı (%)
                    </label>
                    <input
                      id="w-water"
                      type="number"
                      step="0.1"
                      min="25"
                      max="80"
                      placeholder="Örn: 58.4"
                      value={bodyWaterStr}
                      onChange={(e) => setBodyWaterStr(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                    />
                  </div>

                  <div>
                    <label htmlFor="w-bone" className="block text-xs font-medium text-slate-400 mb-1">
                      Kemik Mineral Kütlesi (kg)
                    </label>
                    <input
                      id="w-bone"
                      type="number"
                      step="0.1"
                      min="1"
                      max="10"
                      placeholder="Örn: 3.3"
                      value={boneMassStr}
                      onChange={(e) => setBoneMassStr(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                    />
                  </div>

                  <div>
                    <label htmlFor="w-protein" className="block text-xs font-medium text-slate-400 mb-1">
                      Protein Oranı (%)
                    </label>
                    <input
                      id="w-protein"
                      type="number"
                      step="0.1"
                      min="5"
                      max="35"
                      placeholder="Örn: 18.5"
                      value={proteinStr}
                      onChange={(e) => setProteinStr(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                    />
                  </div>

                  <div>
                    <label htmlFor="w-bmr" className="block text-xs font-medium text-slate-400 mb-1">
                      Bazal Metabolizma (kcal)
                    </label>
                    <input
                      id="w-bmr"
                      type="number"
                      step="1"
                      min="800"
                      max="5000"
                      placeholder="Örn: 1840"
                      value={bmrStr}
                      onChange={(e) => setBmrStr(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                    />
                  </div>

                  <div>
                    <label htmlFor="w-bmi" className="block text-xs font-medium text-slate-400 mb-1">
                      VKİ (Oto / Manuel)
                    </label>
                    <input
                      id="w-bmi"
                      type="number"
                      step="0.1"
                      min="10"
                      max="70"
                      placeholder={
                        autoBmiPreview !== undefined ? `Oto: ${autoBmiPreview}` : 'Otomatik'
                      }
                      value={bmiStr}
                      onChange={(e) => setBmiStr(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                    />
                  </div>

                  <div>
                    <label htmlFor="w-waist" className="block text-xs font-medium text-slate-400 mb-1">
                      Bel Çevresi (cm)
                    </label>
                    <input
                      id="w-waist"
                      type="number"
                      step="0.5"
                      min="40"
                      max="200"
                      placeholder="Örn: 86.0"
                      value={waistStr}
                      onChange={(e) => setWaistStr(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5]"
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </form>

      {/* Expandable Weight & Body Analysis History */}
      <section className="rounded-xl bg-[#1C1F26] border border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F5]">
              Ölçüm Geçmişi
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Detaylı analiz girilmiş satırlara tıklayarak tüm vücut verilerini görüntüleyin.
            </p>
          </div>
          <span className="text-xs tabular-nums text-slate-400">
            {stats.sortedLogs.length} kayıt
          </span>
        </div>

        <ul className="divide-y divide-slate-800/80">
          {stats.sortedLogs
            .slice()
            .reverse()
            .map((log) => {
              const detailed = hasDetailedBodyAnalysis(log);
              const isExpanded = expandedLogIds.has(log.id);
              const resolvedLean = resolveLeanBodyMassKg(log);
              const resolvedBmi = resolveEntryBMI(log, heightCm);

              const detailChips: Array<{ label: string; value: string }> = [
                { label: 'VKİ', value: `${resolvedBmi.bmi} (${resolvedBmi.label})` },
                ...(log.bodyFatPct !== undefined
                  ? [{ label: 'Yağ Oranı', value: `%${log.bodyFatPct}` }]
                  : []),
                ...(log.skeletalMuscleKg !== undefined
                  ? [{ label: 'İskelet Kası', value: `${log.skeletalMuscleKg} kg` }]
                  : []),
                ...(resolvedLean !== undefined
                  ? [{ label: 'Yağsız Kütle', value: `${resolvedLean} kg` }]
                  : []),
                ...(log.visceralFat !== undefined
                  ? [{ label: 'Viseral Yağ', value: `Seviye ${log.visceralFat}` }]
                  : []),
                ...(log.bodyWaterPct !== undefined
                  ? [{ label: 'Vücut Su Oranı', value: `%${log.bodyWaterPct}` }]
                  : []),
                ...(log.boneMassKg !== undefined
                  ? [{ label: 'Kemik Kütlesi', value: `${log.boneMassKg} kg` }]
                  : []),
                ...(log.proteinPct !== undefined
                  ? [{ label: 'Protein Oranı', value: `%${log.proteinPct}` }]
                  : []),
                ...(log.bmrKcal !== undefined
                  ? [{ label: 'Bazal Metabolizma', value: `${log.bmrKcal} kcal` }]
                  : []),
                ...(log.waistCm !== undefined
                  ? [{ label: 'Bel Çevresi', value: `${log.waistCm} cm` }]
                  : []),
              ];

              return (
                <li key={log.id} data-testid={`weight-history-row-${log.date}`}>
                  <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors">
                    {detailed ? (
                      <button
                        type="button"
                        onClick={() => toggleRowExpanded(log.id)}
                        aria-expanded={isExpanded}
                        className="flex-1 min-w-0 flex items-center justify-between gap-3 text-left cursor-pointer group"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-medium tabular-nums text-slate-300">
                              {log.date}
                            </span>
                            <span className="text-sm font-semibold tabular-nums text-[#F5F5F5]">
                              {log.weightKg} kg
                            </span>
                            {log.bodyFatPct !== undefined && (
                              <span className="text-xs tabular-nums text-amber-400/90">
                                · Yağ %{log.bodyFatPct}
                              </span>
                            )}
                            {log.skeletalMuscleKg !== undefined && (
                              <span className="text-xs tabular-nums text-sky-400/90 hidden sm:inline">
                                · Kas {log.skeletalMuscleKg} kg
                              </span>
                            )}
                          </div>
                          {log.note && (
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">{log.note}</p>
                          )}
                        </div>

                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                            isExpanded
                              ? 'rotate-180 text-emerald-400'
                              : 'group-hover:text-slate-200'
                          }`}
                        />
                      </button>
                    ) : (
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-medium tabular-nums text-slate-300">
                            {log.date}
                          </span>
                          <span className="text-sm font-semibold tabular-nums text-[#F5F5F5]">
                            {log.weightKg} kg
                          </span>
                        </div>
                        {log.note && (
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">{log.note}</p>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteWeightLog(log.id)}
                      aria-label={`Kilo kaydını sil: ${log.date}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/40 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Expanded Full Body Analysis Details */}
                  <AnimatePresence initial={false}>
                    {detailed && isExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div
                          data-testid={`weight-history-details-${log.date}`}
                          className="px-4 sm:px-5 py-3.5 bg-[#161920] border-t border-slate-800/70 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
                        >
                          {detailChips.map((chip) => (
                            <div key={chip.label} className="space-y-0.5">
                              <p className="text-[11px] text-slate-400">{chip.label}</p>
                              <p className="text-xs font-semibold tabular-nums text-[#F5F5F5]">
                                {chip.value}
                              </p>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
        </ul>
      </section>
    </div>
  );
}
