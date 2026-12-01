import { useEffect, useRef, useState } from 'react';
import { Bell, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { formatRestTimerMMSS } from '../utils/workoutCalculations';

interface RestTimerWidgetProps {
  /** Incremented whenever a set is marked completed to auto-start the timer */
  triggerKey: number;
  defaultDurationSec?: number;
}

function playRestCompleteChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Soft two-note chime (C6 -> E6)
    const notes = [1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.36);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio context restrictions gracefully
  }
}

function triggerRestCompleteVibration() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([200, 100, 200]);
    }
  } catch {
    // Ignore unsupported vibration gracefully
  }
}

export function RestTimerWidget({
  triggerKey,
  defaultDurationSec = 90,
}: RestTimerWidgetProps) {
  const [visible, setVisible] = useState(false);
  const [totalSec, setTotalSec] = useState(defaultDurationSec);
  const [remainingSec, setRemainingSec] = useState(defaultDurationSec);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const lastTriggerRef = useRef(0);

  // Auto-start countdown whenever a set is marked completed
  useEffect(() => {
    if (triggerKey > 0 && triggerKey !== lastTriggerRef.current) {
      lastTriggerRef.current = triggerKey;
      setVisible(true);
      setTotalSec(defaultDurationSec);
      setRemainingSec(defaultDurationSec);
      setFinished(false);
      setRunning(true);
    }
  }, [triggerKey, defaultDurationSec]);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setRunning(false);
          setFinished(true);
          playRestCompleteChime();
          triggerRestCompleteVibration();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  if (!visible) return null;

  const progressPct =
    totalSec > 0 ? Math.min(100, Math.max(0, Math.round(((totalSec - remainingSec) / totalSec) * 100))) : 100;

  const setPreset = (seconds: number) => {
    setTotalSec(seconds);
    setRemainingSec(seconds);
    setFinished(false);
    setRunning(true);
  };

  const add15Seconds = () => {
    setRemainingSec((prev) => prev + 15);
    setTotalSec((prev) => Math.max(prev, remainingSec + 15));
    setFinished(false);
    setRunning(true);
  };

  const handleReset = () => {
    setRunning(false);
    setFinished(false);
    setRemainingSec(totalSec);
  };

  return (
    <aside
      data-testid="rest-timer-widget"
      aria-label="Set arası dinlenme sayacı"
      className={`fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-40 w-[290px] sm:w-[310px] rounded-xl bg-[#1C1F26] border shadow-2xl overflow-hidden transition-colors ${
        finished ? 'border-emerald-500' : 'border-slate-700'
      }`}
    >
      {/* Top Progress Bar */}
      <div className="h-1 w-full bg-slate-800">
        <div
          className={`h-full transition-all duration-300 ${
            finished ? 'bg-emerald-400' : 'bg-emerald-500'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                finished
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-[#161920] border border-slate-800 text-emerald-400'
              }`}
            >
              {finished ? <Bell className="w-4 h-4" /> : <Timer className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-400 truncate">
                {finished ? 'Dinlenme Tamamlandı!' : 'Dinlenme Sayacı'}
              </p>
              <p
                data-testid="rest-timer-display"
                className={`text-xl font-bold tabular-nums leading-tight ${
                  finished ? 'text-emerald-400' : 'text-[#F5F5F5]'
                }`}
              >
                {formatRestTimerMMSS(remainingSec)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (remainingSec === 0) {
                  setPreset(totalSec);
                } else {
                  setRunning((r) => !r);
                }
              }}
              aria-label={running ? 'Sayacı duraklat' : 'Sayacı başlat'}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-[#161920] border border-slate-700 hover:bg-slate-800 text-slate-200 transition-colors cursor-pointer"
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Sayacı sıfırla"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-[#161920] border border-slate-700 hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setVisible(false);
              }}
              aria-label="Dinlenme sayacını kapat"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Preset & +15s Controls */}
        <div className="grid grid-cols-4 gap-1.5">
          {[60, 90, 120].map((sec) => {
            const isActive = totalSec === sec && !finished;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => setPreset(sec)}
                className={`h-8 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                    : 'bg-[#161920] border border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {sec}sn
              </button>
            );
          })}
          <button
            type="button"
            onClick={add15Seconds}
            className="h-8 rounded-lg bg-[#161920] border border-slate-800 hover:bg-slate-800 text-xs font-medium tabular-nums text-emerald-400 transition-colors cursor-pointer"
          >
            +15sn
          </button>
        </div>
      </div>
    </aside>
  );
}
