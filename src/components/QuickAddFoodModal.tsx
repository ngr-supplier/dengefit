import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bookmark,
  Flame,
  Globe,
  Plus,
  ScanBarcode,
  Search,
  Star,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { searchOpenFoodFacts } from '../services/openFoodFacts';
import type { FoodItem, MealCategory, MealTemplate } from '../types/nutrition';
import {
  calculateEntryNutrition,
  getCurrentTimeHHMM,
  getProteinPer100Kcal,
  normalizeTimeHHMM,
  sortFoodsByProteinDensity,
} from '../utils/calculations';

interface QuickAddFoodModalProps {
  isOpen: boolean;
  initialMealId: string;
  initialFood?: FoodItem | null;
  meals: MealCategory[];
  localFoods: FoodItem[];
  favoriteFoodIds: string[];
  frequentIds: string[];
  recentIds: string[];
  mealTemplates?: MealTemplate[];
  onClose: () => void;
  onLogFood: (params: {
    food: FoodItem;
    mealId: string;
    amount: number;
    unitId: string;
    time: string;
  }) => void;
  onLogQuickCalorie?: (params: {
    mealId: string;
    description?: string;
    calories: number;
    protein?: number;
    carbs?: number;
    fat?: number;
    time: string;
  }) => void;
  onApplyTemplate?: (params: { template: MealTemplate; mealId: string; time: string }) => void;
  onDeleteTemplate?: (templateId: string) => void;
  onToggleFavorite: (foodId: string) => void;
  onOpenCreateCustom: (prefillName: string) => void;
  onOpenBarcode?: () => void;
  modalTitle?: string;
  submitLabel?: string;
  hideTime?: boolean;
}

type SearchTab =
  | 'frequent'
  | 'all'
  | 'high_protein'
  | 'favorites'
  | 'templates'
  | 'quick_cal'
  | 'online';

export function QuickAddFoodModal({
  isOpen,
  initialMealId,
  initialFood = null,
  meals,
  localFoods,
  favoriteFoodIds,
  frequentIds,
  recentIds,
  mealTemplates = [],
  onClose,
  onLogFood,
  onLogQuickCalorie,
  onApplyTemplate,
  onDeleteTemplate,
  onToggleFavorite,
  onOpenCreateCustom,
  onOpenBarcode,
  modalTitle = 'Besin Ekle',
  submitLabel = 'Günlüğe Ekle',
  hideTime = false,
}: QuickAddFoodModalProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<SearchTab>('frequent');
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(initialFood);
  const [mealId, setMealId] = useState(initialMealId);
  const [amountStr, setAmountStr] = useState('1');
  const [unitId, setUnitId] = useState('g');
  const [time, setTime] = useState(getCurrentTimeHHMM());

  // Quick Calorie tab state
  const [qcDesc, setQcDesc] = useState('');
  const [qcCalories, setQcCalories] = useState('');
  const [qcProtein, setQcProtein] = useState('');
  const [qcCarbs, setQcCarbs] = useState('');
  const [qcFat, setQcFat] = useState('');
  const [qcError, setQcError] = useState('');

  const [onlineItems, setOnlineItems] = useState<FoodItem[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState('');

  // Reset modal context when opened
  useEffect(() => {
    if (!isOpen) return;
    setMealId(initialMealId || meals[0]?.id || 'breakfast');
    const targetMeal = meals.find((m) => m.id === initialMealId);
    setTime(getCurrentTimeHHMM() || targetMeal?.defaultTime || '12:00');
    setQuery('');
    setOnlineItems([]);
    setOnlineError('');
    setQcDesc('');
    setQcCalories('');
    setQcProtein('');
    setQcCarbs('');
    setQcFat('');
    setQcError('');

    if (initialFood) {
      setSelectedFood(initialFood);
      setUnitId(initialFood.defaultUnitId);
      setAmountStr(String(initialFood.defaultAmount));
      setTab('frequent');
    } else {
      setSelectedFood(null);
      setTab('frequent');
    }
  }, [isOpen, initialMealId, initialFood, meals]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Debounced Open Food Facts search when on online tab
  useEffect(() => {
    if (!isOpen || tab !== 'online') return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setOnlineItems([]);
      setOnlineError('');
      setOnlineLoading(false);
      return;
    }

    const controller = new AbortController();
    setOnlineLoading(true);
    setOnlineError('');

    const timer = setTimeout(async () => {
      const res = await searchOpenFoodFacts(trimmed, controller.signal);
      if (controller.signal.aborted) return;
      setOnlineItems(res.items);
      setOnlineError(res.error ?? '');
      setOnlineLoading(false);
    }, 380);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, tab, query]);

  const selectFoodItem = (food: FoodItem) => {
    setSelectedFood(food);
    setUnitId(food.defaultUnitId);
    setAmountStr(String(food.defaultAmount));
  };

  const filteredFoods = useMemo(() => {
    if (tab === 'online') return onlineItems;
    if (tab === 'templates' || tab === 'quick_cal') return [];

    const q = query.trim().toLocaleLowerCase('tr-TR');
    let pool: FoodItem[] = localFoods;

    if (tab === 'high_protein') {
      pool = sortFoodsByProteinDensity(localFoods);
    } else if (tab === 'favorites') {
      const favSet = new Set(favoriteFoodIds);
      pool = localFoods.filter((f) => favSet.has(f.id));
    } else if (tab === 'frequent' && !q) {
      const orderedIds = Array.from(new Set([...frequentIds, ...recentIds]));
      const byId = new Map(localFoods.map((f) => [f.id, f]));
      const prioritized = orderedIds
        .map((id) => byId.get(id))
        .filter((f): f is FoodItem => Boolean(f));
      if (prioritized.length > 0) {
        pool = prioritized;
      }
    }

    if (!q) return pool;

    const matched = localFoods.filter((f) => {
      const hay = `${f.name} ${f.brand ?? ''} ${f.category}`.toLocaleLowerCase('tr-TR');
      return hay.includes(q);
    });

    return tab === 'high_protein' ? sortFoodsByProteinDensity(matched) : matched;
  }, [tab, query, localFoods, favoriteFoodIds, frequentIds, recentIds, onlineItems]);

  const preview = useMemo(() => {
    if (!selectedFood) return null;
    const unit = selectedFood.units.find((u) => u.id === unitId) ?? selectedFood.units[0];
    const parsedAmount = parseFloat(amountStr);
    const safeAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
    return {
      unit,
      amount: safeAmount,
      ...calculateEntryNutrition(selectedFood, safeAmount, unit),
    };
  }, [selectedFood, unitId, amountStr]);

  if (!isOpen) return null;

  const handleConfirmAdd = () => {
    if (!selectedFood || !preview || preview.amount <= 0) return;
    onLogFood({
      food: selectedFood,
      mealId,
      amount: preview.amount,
      unitId: preview.unit.id,
      time: normalizeTimeHHMM(time, getCurrentTimeHHMM()),
    });
    onClose();
  };

  const handleQuickCalorieSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!onLogQuickCalorie) return;
    const cal = parseFloat(qcCalories);
    if (!Number.isFinite(cal) || cal <= 0) {
      setQcError('Lütfen 0’dan büyük geçerli bir kalori değeri girin.');
      return;
    }
    onLogQuickCalorie({
      mealId,
      description: qcDesc.trim() || undefined,
      calories: cal,
      protein: qcProtein ? parseFloat(qcProtein) : undefined,
      carbs: qcCarbs ? parseFloat(qcCarbs) : undefined,
      fat: qcFat ? parseFloat(qcFat) : undefined,
      time: normalizeTimeHHMM(time, getCurrentTimeHHMM()),
    });
    onClose();
  };

  const isGramUnit =
    preview?.unit.id === 'g' ||
    preview?.unit.label.toLocaleLowerCase('tr-TR') === 'gram';
  const quickAmountPresets = isGramUnit ? [50, 100, 150, 200] : [0.5, 1, 1.5, 2];

  const availableTabs: Array<{ id: SearchTab; label: string }> = [
    { id: 'frequent', label: 'Sık & Son' },
    { id: 'all', label: 'Tümü' },
    { id: 'high_protein', label: 'Yüksek Protein' },
    { id: 'favorites', label: 'Favoriler' },
    ...(onApplyTemplate ? [{ id: 'templates' as const, label: 'Şablonlarım' }] : []),
    ...(onLogQuickCalorie ? [{ id: 'quick_cal' as const, label: 'Hızlı Kalori' }] : []),
    { id: 'online', label: 'Open Food Facts' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-xl bg-[#1C1F26] border border-slate-800 shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <h2 id="quick-add-modal-title" className="text-base font-semibold text-[#F5F5F5] truncate">
              {modalTitle}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Öğün seçimi"
              value={mealId}
              onChange={(e) => setMealId(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs font-medium text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            >
              {meals.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label="Pencereyi kapat"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Segmented Tabs */}
        <div className="px-5 pt-4 pb-3 space-y-3 border-b border-slate-800 shrink-0">
          {tab !== 'quick_cal' && tab !== 'templates' && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  tab === 'online'
                    ? 'Open Food Facts veritabanında ürün veya marka ara...'
                    : tab === 'high_protein'
                      ? 'Yüksek proteinli besinlerde ara (100 kcal başına protein sırası)...'
                      : 'Besin ara (örn: Yumurta, Tavuk, Yulaf, Muz)...'
                }
                aria-label="Besin ara"
                autoFocus
                className="w-full h-11 pl-10 pr-4 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex items-center p-1 rounded-lg bg-[#0F1115] gap-1 flex-wrap">
              {availableTabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    tab === item.id
                      ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.id === 'online' && <Globe className="w-3.5 h-3.5" />}
                  {item.id === 'quick_cal' && <Zap className="w-3.5 h-3.5 text-emerald-400" />}
                  {item.id === 'templates' && <Bookmark className="w-3.5 h-3.5 text-emerald-400" />}
                  {item.id === 'high_protein' && <Flame className="w-3.5 h-3.5 text-emerald-400" />}
                  {item.label}
                  {item.id === 'templates' && mealTemplates.length > 0 && (
                    <span className="text-[10px] tabular-nums text-emerald-400">
                      ({mealTemplates.length})
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {onOpenBarcode && (
                <button
                  type="button"
                  onClick={onOpenBarcode}
                  className="text-xs font-medium text-slate-300 hover:text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer py-1"
                >
                  <ScanBarcode className="w-3.5 h-3.5" />
                  Barkod Tara
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenCreateCustom(query)}
                className="text-xs font-medium text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer py-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Özel Besin
              </button>
            </div>
          </div>
        </div>

        {/* Body: Quick Calorie Form OR Meal Templates OR Food Search Results */}
        {tab === 'quick_cal' && onLogQuickCalorie ? (
          <form onSubmit={handleQuickCalorieSubmit} className="p-5 space-y-4">
            <p className="text-xs text-slate-400">
              Besin veritabanına kaydetmeden kalori ve isteğe bağlı makroları seçili öğüne hızlıca ekleyin.
            </p>

            {qcError && (
              <div className="px-3.5 py-2 rounded-lg bg-red-950/40 border border-red-900/60 text-xs font-medium text-red-300">
                {qcError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <label htmlFor="qc-desc" className="block text-xs font-medium text-slate-300 mb-1">
                  Açıklama (İsteğe Bağlı)
                </label>
                <input
                  id="qc-desc"
                  type="text"
                  value={qcDesc}
                  onChange={(e) => setQcDesc(e.target.value)}
                  placeholder="Örn: Dışarıda yemek"
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="qc-cal" className="block text-xs font-medium text-slate-300 mb-1">
                  Kalori (kcal) *
                </label>
                <input
                  id="qc-cal"
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={qcCalories}
                  onChange={(e) => {
                    setQcCalories(e.target.value);
                    setQcError('');
                  }}
                  placeholder="450"
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>

              {!hideTime && (
                <div className="sm:col-span-3">
                  <label htmlFor="qc-time" className="block text-xs font-medium text-slate-300 mb-1">
                    Saat (24s)
                  </label>
                  <input
                    id="qc-time"
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    value={time}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^\d:]/g, '');
                      if (raw.length === 4 && !raw.includes(':')) {
                        setTime(`${raw.slice(0, 2)}:${raw.slice(2, 4)}`);
                      } else {
                        setTime(raw);
                      }
                    }}
                    onBlur={() => setTime((prev) => normalizeTimeHHMM(prev, getCurrentTimeHHMM()))}
                    placeholder="13:00"
                    className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="qc-pro" className="block text-xs font-medium text-slate-400 mb-1">
                  Protein (g)
                </label>
                <input
                  id="qc-pro"
                  type="number"
                  min="0"
                  step="0.1"
                  value={qcProtein}
                  onChange={(e) => setQcProtein(e.target.value)}
                  placeholder="İsteğe bağlı"
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
              <div>
                <label htmlFor="qc-carb" className="block text-xs font-medium text-slate-400 mb-1">
                  Karbonhidrat (g)
                </label>
                <input
                  id="qc-carb"
                  type="number"
                  min="0"
                  step="0.1"
                  value={qcCarbs}
                  onChange={(e) => setQcCarbs(e.target.value)}
                  placeholder="İsteğe bağlı"
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
              <div>
                <label htmlFor="qc-fat" className="block text-xs font-medium text-slate-400 mb-1">
                  Yağ (g)
                </label>
                <input
                  id="qc-fat"
                  type="number"
                  min="0"
                  step="0.1"
                  value={qcFat}
                  onChange={(e) => setQcFat(e.target.value)}
                  placeholder="İsteğe bağlı"
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-11 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
            >
              Hızlı Kalori Kaydı Ekle
            </button>
          </form>
        ) : tab === 'templates' && onApplyTemplate ? (
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/80">
            {mealTemplates.length === 0 ? (
              <div className="px-5 py-10 text-center space-y-1.5">
                <p className="text-sm font-medium text-slate-300">
                  Henüz kaydedilmiş öğün şablonunuz yok.
                </p>
                <p className="text-xs text-slate-400">
                  Ana ekranda herhangi bir öğünü açıp &ldquo;Şablon Kaydet&rdquo; butonuna tıklayarak kombinasyon oluşturabilirsiniz.
                </p>
              </div>
            ) : (
              mealTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-800/40 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onApplyTemplate({
                        template: tpl,
                        mealId,
                        time: normalizeTimeHHMM(time, getCurrentTimeHHMM()),
                      });
                      onClose();
                    }}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-[#F5F5F5] truncate">
                      {tpl.name}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 tabular-nums truncate">
                      {tpl.items.length} besin · P {tpl.totalProtein}g · K {tpl.totalCarbs}g · Y {tpl.totalFat}g
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {tpl.items.map((i) => i.foodName).join(', ')}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-semibold tabular-nums text-emerald-400">
                      {tpl.totalCalories} <span className="text-xs font-normal text-slate-400">kcal</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyTemplate({
                          template: tpl,
                          mealId,
                          time: normalizeTimeHHMM(time, getCurrentTimeHHMM()),
                        });
                        onClose();
                      }}
                      className="h-8 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Ekle
                    </button>
                    {onDeleteTemplate && (
                      <button
                        type="button"
                        onClick={() => onDeleteTemplate(tpl.id)}
                        aria-label={`Şablonu sil: ${tpl.name}`}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <>
        {/* Scrollable List */}
        <div className="max-h-60 overflow-y-auto divide-y divide-slate-800/80">
          {tab === 'online' && query.trim().length < 2 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-slate-300">
                Open Food Facts ile paketli ürün arayın
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Arama başlatmak için en az 2 karakter yazın (örn: Eti, Ülker, Pınar Süt).
              </p>
            </div>
          ) : onlineLoading ? (
            <div className="p-5 space-y-3" aria-live="polite">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 rounded-lg bg-slate-800/60 animate-pulse" />
              ))}
            </div>
          ) : tab === 'online' && onlineError ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm text-amber-400 font-medium">{onlineError}</p>
            </div>
          ) : filteredFoods.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-3">
              <p className="text-sm text-slate-400">
                &ldquo;{query}&rdquo; için sonuç bulunamadı.
              </p>
              <div className="flex items-center justify-center gap-3 flex-wrap">
                {tab !== 'online' && query.trim().length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setTab('online')}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Open Food Facts&apos;te Ara
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenCreateCustom(query)}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                >
                  Özel Besin Olarak Ekle
                </button>
              </div>
            </div>
          ) : (
            filteredFoods.map((food) => {
              const isSelected = selectedFood?.id === food.id;
              const isFav = favoriteFoodIds.includes(food.id);
              const defUnit = food.units.find((u) => u.id === food.defaultUnitId) ?? food.units[0];
              const defCalc = calculateEntryNutrition(food, food.defaultAmount, defUnit);

              return (
                <div
                  key={food.id}
                  className={`flex items-center justify-between gap-3 px-5 py-3 transition-colors ${
                    isSelected
                      ? 'bg-emerald-950/30'
                      : 'hover:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectFoodItem(food)}
                    className="flex-1 min-w-0 text-left cursor-pointer py-0.5"
                  >
                    <p className="text-sm font-medium text-[#F5F5F5] truncate">
                      {food.name}
                      {food.brand ? (
                        <span className="font-normal text-slate-400"> · {food.brand}</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 tabular-nums truncate">
                      {food.defaultAmount} {defUnit.label} ({defCalc.gramsTotal}g) · P {defCalc.nutrients.protein}g · K {defCalc.nutrients.carbs}g · Y {defCalc.nutrients.fat}g
                    </p>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right tabular-nums">
                      <span className="block text-sm font-semibold text-[#F5F5F5] leading-tight">
                        {defCalc.nutrients.calories} <span className="text-xs font-normal text-slate-400">kcal</span>
                      </span>
                      {tab === 'high_protein' && (
                        <span className="block text-[11px] font-medium text-emerald-400 whitespace-nowrap mt-0.5">
                          {getProteinPer100Kcal(food)}g P / 100 kcal
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(food.id)}
                      aria-label={isFav ? `Favorilerden çıkar: ${food.name}` : `Favorilere ekle: ${food.name}`}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-amber-500 hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Portion Configurator Footer (Appears immediately on selection -> 2-tap confirm) */}
        {selectedFood && preview ? (
          <div className="px-5 py-4 bg-[#161920] border-t border-slate-800 space-y-3.5 shrink-0">
            <div className="flex items-baseline justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F5F5F5] truncate">
                  {selectedFood.name}
                </p>
                <p className="text-xs text-slate-400 tabular-nums">
                  {preview.gramsTotal} g · Protein {preview.nutrients.protein}g · Karb {preview.nutrients.carbs}g · Yağ {preview.nutrients.fat}g · Lif {preview.nutrients.fiber}g
                </p>
              </div>
              <p className="text-lg font-bold tabular-nums text-emerald-400 shrink-0">
                {preview.nutrients.calories} <span className="text-xs font-medium">kcal</span>
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-12 gap-2.5 items-end">
                <div className={hideTime ? 'col-span-4' : 'col-span-3'}>
                  <label htmlFor="qa-amount" className="block text-[11px] font-medium text-slate-400 mb-1">
                    Miktar
                  </label>
                  <input
                    id="qa-amount"
                    type="number"
                    min="0.1"
                    step="any"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-lg border border-slate-700 bg-[#1C1F26] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                  />
                </div>

                <div className={hideTime ? 'col-span-8' : 'col-span-5'}>
                  <label htmlFor="qa-unit" className="block text-[11px] font-medium text-slate-400 mb-1">
                    Ölçü Birimi
                  </label>
                  <select
                    id="qa-unit"
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-lg border border-slate-700 bg-[#1C1F26] text-sm text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                  >
                    {selectedFood.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label} ({u.gramsEquivalent}g)
                      </option>
                    ))}
                  </select>
                </div>

                {!hideTime && (
                  <div className="col-span-4">
                    <label htmlFor="qa-time" className="block text-[11px] font-medium text-slate-400 mb-1">
                      Saat (24s)
                    </label>
                    <input
                      id="qa-time"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={time}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^\d:]/g, '');
                        if (raw.length === 4 && !raw.includes(':')) {
                          setTime(`${raw.slice(0, 2)}:${raw.slice(2, 4)}`);
                        } else {
                          setTime(raw);
                        }
                      }}
                      onBlur={() => setTime((prev) => normalizeTimeHHMM(prev, getCurrentTimeHHMM()))}
                      placeholder="14:30"
                      aria-label="Saat (SS:DD)"
                      className="w-full h-10 px-2.5 rounded-lg border border-slate-700 bg-[#1C1F26] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                    />
                  </div>
                )}
              </div>

              {/* Dynamic Unit-Aware Quick Amount Buttons */}
              <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Hızlı miktar seçimi">
                <span className="text-[11px] text-slate-400 mr-1">Hızlı:</span>
                {quickAmountPresets.map((preset) => {
                  const isActive = preview.amount === preset;
                  const label = isGramUnit ? `${preset}g` : String(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountStr(String(preset))}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium tabular-nums border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 font-semibold'
                          : 'bg-[#1C1F26] border-slate-700 text-slate-300 hover:border-slate-600 hover:text-[#F5F5F5]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmAdd}
              disabled={preview.amount <= 0}
              className="w-full h-11 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitLabel}
            </button>
          </div>
        ) : (
          <div className="px-5 py-3 bg-[#161920] border-t border-slate-800 text-xs text-slate-400 shrink-0">
            Miktar ve saat ayarlamak için listeden bir besin seçin.
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}
