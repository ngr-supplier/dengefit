import { useState, type FormEvent } from 'react';
import { ChevronDown, Droplets, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { WaterLogEntry } from '../types/nutrition';
import { calculateDailyWaterSummary } from '../utils/stage2Calculations';

interface WaterTrackerCardProps {
  date: string;
  waterLogs: WaterLogEntry[];
  targetMl: number;
  onAddWater: (amountMl: number) => void;
  onDeleteWater: (id: string) => void;
}

export function WaterTrackerCard({
  date,
  waterLogs,
  targetMl,
  onAddWater,
  onDeleteWater,
}: WaterTrackerCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [customMl, setCustomMl] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const summary = calculateDailyWaterSummary(waterLogs, date, targetMl);
  const lastEntry = summary.entries[summary.entries.length - 1];
  const litersDone = (summary.totalMl / 1000).toFixed(2).replace('.', ',');
  const litersTarget = (summary.targetMl / 1000).toFixed(1).replace('.', ',');

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const val = parseInt(customMl, 10);
    if (!Number.isFinite(val) || val <= 0) return;
    onAddWater(val);
    setCustomMl('');
  };

  const toggleExpanded = () => setIsExpanded((prev) => !prev);

  return (
    <section
      aria-label="Günlük su takibi"
      data-testid="water-tracker-card"
      className="rounded-xl bg-[#1C1F26] border border-slate-800 overflow-hidden transition-colors"
    >
      {/* Compact Single-Row Header (Matches Meal Cards Exactly: h-[72px]) */}
      <div className="h-[72px] px-4 sm:px-5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={toggleExpanded}
          aria-expanded={isExpanded}
          aria-controls="water-tracker-panel"
          className="flex-1 min-w-0 h-full flex items-center gap-3.5 text-left cursor-pointer group"
        >
          {/* 40x40 Unified Icon Box with Subtle Live Fill Level */}
          <div
            className="relative w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 overflow-hidden shrink-0 flex items-end justify-center"
            aria-hidden="true"
          >
            <div
              className="w-full bg-sky-400/30 transition-all duration-500 ease-out"
              style={{ height: `${Math.max(0, summary.progressPct)}%` }}
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <Droplets className="w-5 h-5 text-sky-400" />
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-semibold text-[#F5F5F5] truncate">
                Su Takibi
              </h3>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                  isExpanded ? 'rotate-180 text-sky-400' : 'group-hover:text-slate-300'
                }`}
              />
            </div>
            <p className="text-xs tabular-nums text-slate-400 truncate mt-0.5">
              <span data-testid="water-total-ml" className="font-semibold text-slate-200">
                {summary.totalMl}
              </span>
              {' '}/ {summary.targetMl} ml · %{summary.progressPct} ({litersDone} L)
            </p>
          </div>
        </button>

        {/* Prominent Right '+' Action Button (Identical 40x40 Geometry to Meal Cards) */}
        <button
          type="button"
          onClick={toggleExpanded}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? 'Su ekleme panelini kapat' : 'Su ekle'}
          className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            isExpanded
              ? 'bg-sky-500 text-slate-950'
              : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300'
          }`}
        >
          <Plus
            className={`w-5 h-5 transition-transform duration-200 ${
              isExpanded ? 'rotate-45' : ''
            }`}
          />
        </button>
      </div>

      {/* Smooth Expandable Accordion Body */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            id="water-tracker-panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="px-4 sm:px-5 pb-4 pt-3.5 border-t border-slate-800/80 space-y-4">
              {/* Visual Water Fill Progress Bar + Stats */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="tabular-nums text-slate-300">
                    <strong className="text-[#F5F5F5]">{litersDone}</strong> / {litersTarget} L · {summary.glassesCount} bardak
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {summary.remainingMl > 0 ? (
                      <span className="tabular-nums text-slate-400">
                        {summary.remainingMl} ml kaldı
                      </span>
                    ) : (
                      <span className="font-semibold text-emerald-400">
                        Hedefe ulaşıldı
                      </span>
                    )}
                    {lastEntry && (
                      <button
                        type="button"
                        onClick={() => onDeleteWater(lastEntry.id)}
                        aria-label={`Son su kaydını geri al (${lastEntry.amountMl} ml)`}
                        title={`Geri al (${lastEntry.amountMl} ml)`}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Animated Visual Fill Bar */}
                <div
                  role="progressbar"
                  aria-valuenow={summary.progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Günlük su doluluk oranı"
                  className="h-3 w-full rounded-full bg-sky-950/50 overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-sky-300 transition-all duration-500 ease-out"
                    style={{ width: `${Math.max(summary.totalMl > 0 ? 4 : 0, summary.progressPct)}%` }}
                  />
                </div>
              </div>

              {/* Quick Water Buttons + Custom Input */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => onAddWater(250)}
                  className="h-9 px-3.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  +250 ml
                </button>
                <button
                  type="button"
                  onClick={() => onAddWater(500)}
                  className="h-9 px-3.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  +500 ml
                </button>
                <button
                  type="button"
                  onClick={() => onAddWater(1000)}
                  className="h-9 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  +1 L
                </button>

                <form onSubmit={handleCustomSubmit} className="flex items-center gap-1.5 ml-auto">
                  <input
                    type="number"
                    min="50"
                    max="3000"
                    step="50"
                    value={customMl}
                    onChange={(e) => setCustomMl(e.target.value)}
                    placeholder="Özel ml"
                    aria-label="Özel su miktarı (ml)"
                    className="w-24 h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                  <button
                    type="submit"
                    aria-label="Özel su miktarı ekle"
                    className="h-9 px-3.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Ekle
                  </button>
                </form>
              </div>

              {/* Optional Water Log History Toggle */}
              {summary.entries.length > 0 && (
                <div className="pt-2 border-t border-slate-800/70">
                  <button
                    type="button"
                    onClick={() => setShowHistory((v) => !v)}
                    className="text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    {showHistory
                      ? 'Su kayıt geçmişini gizle'
                      : `Bugünkü su kayıtlarını göster (${summary.entries.length})`}
                  </button>

                  {showHistory && (
                    <ul className="mt-2 divide-y divide-slate-800/70 max-h-36 overflow-y-auto">
                      {summary.entries
                        .slice()
                        .reverse()
                        .map((w) => (
                          <li key={w.id} className="py-1.5 flex items-center justify-between text-xs">
                            <span className="tabular-nums text-slate-300">
                              <span className="text-slate-400 mr-2">{w.time}</span>
                              +{w.amountMl} ml
                            </span>
                            <button
                              type="button"
                              onClick={() => onDeleteWater(w.id)}
                              aria-label={`Su kaydını sil: ${w.amountMl} ml`}
                              className="h-7 w-7 inline-flex items-center justify-center rounded text-slate-400 hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
