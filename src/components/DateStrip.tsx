import { useRef } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDateKey, shiftDateKey } from '../utils/calculations';

interface DateStripProps {
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
}

const WEEKDAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const MONTHS_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatTurkishFullDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  const today = formatDateKey(new Date());
  const yesterday = shiftDateKey(today, -1);
  const tomorrow = shiftDateKey(today, 1);

  const dateText = `${dt.getDate()} ${MONTHS_TR[dt.getMonth()]} ${dt.getFullYear()}`;
  if (dateKey === today) return `Bugün · ${dateText}`;
  if (dateKey === yesterday) return `Dün · ${dateText}`;
  if (dateKey === tomorrow) return `Yarın · ${dateText}`;
  return `${WEEKDAYS_SHORT[dt.getDay()]} · ${dateText}`;
}

export function DateStrip({ selectedDate, onSelectDate }: DateStripProps) {
  const todayKey = formatDateKey(new Date());
  const dateInputRef = useRef<HTMLInputElement>(null);

  // 7-day strip centered around selectedDate (-3 .. +3)
  const days = [-3, -2, -1, 0, 1, 2, 3].map((offset) => {
    const key = shiftDateKey(selectedDate, offset);
    const dt = parseDateKey(key);
    return {
      key,
      weekday: WEEKDAYS_SHORT[dt.getDay()],
      dayNum: dt.getDate(),
      isToday: key === todayKey,
      isSelected: key === selectedDate,
    };
  });

  const handleOpenCalendar = () => {
    const input = dateInputRef.current;
    if (!input) return;
    if (typeof input.showPicker === 'function') {
      try {
        input.showPicker();
        return;
      } catch {
        // Fallback for browsers that disallow programmatic showPicker
      }
    }
    input.focus();
    input.click();
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onSelectDate(shiftDateKey(selectedDate, -1))}
          aria-label="Önceki gün"
          className="h-10 w-10 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-lg border border-slate-800 bg-[#1C1F26] text-slate-300 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="relative min-w-0">
          <button
            type="button"
            onClick={handleOpenCalendar}
            aria-label="Takvimden tarih seç"
            className="h-10 sm:h-9 px-3 rounded-lg inline-flex items-center gap-2 text-sm font-semibold text-[#F5F5F5] hover:bg-[#1C1F26] border border-transparent hover:border-slate-800 transition-colors cursor-pointer max-w-full"
          >
            <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">{formatTurkishFullDate(selectedDate)}</span>
          </button>
          <input
            ref={dateInputRef}
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
                onSelectDate(e.target.value);
              }
            }}
            aria-label="Hızlı tarih seçici"
            data-testid="quick-date-picker"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>

        <button
          type="button"
          onClick={() => onSelectDate(shiftDateKey(selectedDate, 1))}
          aria-label="Sonraki gün"
          className="h-10 w-10 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-lg border border-slate-800 bg-[#1C1F26] text-slate-300 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {selectedDate !== todayKey && (
          <button
            type="button"
            onClick={() => onSelectDate(todayKey)}
            className="px-3 h-9 text-xs font-medium text-emerald-400 hover:bg-emerald-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Bugüne Dön
          </button>
        )}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:flex sm:items-center sm:gap-1.5" role="group" aria-label="Haftalık tarih seçici">
        {days.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => onSelectDate(d.key)}
            aria-label={`${d.weekday} ${d.dayNum}`}
            aria-pressed={d.isSelected}
            className={`flex flex-col items-center justify-center min-h-[44px] sm:min-h-[40px] sm:w-11 rounded-lg text-xs transition-colors cursor-pointer ${
              d.isSelected
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : d.isToday
                  ? 'bg-slate-800 text-[#F5F5F5] font-medium'
                  : 'text-slate-400 hover:bg-slate-800/60'
            }`}
          >
            <span className="text-[11px] leading-none opacity-80">{d.weekday}</span>
            <span className="mt-1 tabular-nums text-xs leading-none">{d.dayNum}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
