import { useEffect, useMemo, useState } from 'react';
import { Globe, Plus, Search, Star, Trash2 } from 'lucide-react';
import { searchOpenFoodFacts } from '../services/openFoodFacts';
import type { FoodItem } from '../types/nutrition';

interface FoodLibraryViewProps {
  localFoods: FoodItem[];
  favoriteFoodIds: string[];
  onToggleFavorite: (foodId: string) => void;
  onDeleteCustomFood: (foodId: string) => void;
  onQuickLogFood: (food: FoodItem) => void;
  onOpenCreateCustom: (prefillName?: string) => void;
}

type LibraryFilter = 'all' | 'favorites' | 'recipes' | 'custom' | 'online';

export function FoodLibraryView({
  localFoods,
  favoriteFoodIds,
  onToggleFavorite,
  onDeleteCustomFood,
  onQuickLogFood,
  onOpenCreateCustom,
}: FoodLibraryViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [onlineItems, setOnlineItems] = useState<FoodItem[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState('');

  useEffect(() => {
    if (filter !== 'online') return;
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
  }, [filter, query]);

  const displayedFoods = useMemo(() => {
    if (filter === 'online') return onlineItems;

    const favSet = new Set(favoriteFoodIds);
    let pool = localFoods;
    if (filter === 'favorites') {
      pool = localFoods.filter((f) => favSet.has(f.id));
    } else if (filter === 'recipes') {
      pool = localFoods.filter((f) => f.source === 'recipe');
    } else if (filter === 'custom') {
      pool = localFoods.filter((f) => f.source === 'custom');
    }

    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return pool;

    return pool.filter((f) => {
      const hay = `${f.name} ${f.brand ?? ''} ${f.category}`.toLocaleLowerCase('tr-TR');
      return hay.includes(q);
    });
  }, [filter, query, localFoods, favoriteFoodIds, onlineItems]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="md:hidden text-lg font-semibold text-[#F5F5F5]">
            Besin Kütüphanesi
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 md:mt-0">
            Çevrimdışı yerel veritabanı, özel besinleriniz ve Open Food Facts araması.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenCreateCustom(query)}
          className="h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Yeni Özel Besin
        </button>
      </div>

      {/* Search + Segmented Filter */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Besin kütüphanesinde ara"
            placeholder={
              filter === 'online'
                ? 'Open Food Facts ürün veya marka ara...'
                : 'Besin adı, marka veya kategori ara...'
            }
            className="w-full h-10 pl-10 pr-4 rounded-lg border border-slate-800 bg-[#1C1F26] text-sm text-[#F5F5F5] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
          />
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[#1C1F26] border border-slate-800 gap-1 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'Tümü' },
              { id: 'favorites', label: 'Favoriler' },
              { id: 'recipes', label: 'Tariflerim' },
              { id: 'custom', label: 'Özel' },
              { id: 'online', label: 'Open Food Facts' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                filter === tab.id
                  ? 'bg-[#262A34] text-[#F5F5F5] shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.id === 'online' && <Globe className="w-3.5 h-3.5" />}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Data Table / List */}
      <div className="rounded-xl bg-[#1C1F26] border border-slate-800 overflow-hidden">
        {filter === 'online' && query.trim().length < 2 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-300">
              Open Food Facts veritabanında arama yapın
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Ürün veya marka adını yukarıdaki arama kutusuna yazın (en az 2 karakter).
            </p>
          </div>
        ) : onlineLoading ? (
          <div className="p-5 space-y-2.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-11 rounded-lg bg-slate-800/60 animate-pulse" />
            ))}
          </div>
        ) : filter === 'online' && onlineError ? (
          <div className="p-10 text-center text-sm text-amber-400">
            {onlineError}
          </div>
        ) : displayedFoods.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-400">
              {filter === 'custom'
                ? 'Henüz özel besin oluşturmadınız.'
                : 'Aramanızla eşleşen besin bulunamadı.'}
            </p>
            <button
              type="button"
              onClick={() => onOpenCreateCustom(query)}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
            >
              Özel Besin Oluştur
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-semibold text-slate-400">
                  <th className="py-3 px-4">Besin (100 g bazında)</th>
                  <th className="py-3 px-3 text-right">Kalori</th>
                  <th className="py-3 px-3 text-right hidden sm:table-cell">Protein</th>
                  <th className="py-3 px-3 text-right hidden sm:table-cell">Karb</th>
                  <th className="py-3 px-3 text-right hidden sm:table-cell">Yağ</th>
                  <th className="py-3 px-3 text-right hidden md:table-cell">Lif</th>
                  <th className="py-3 px-4 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {displayedFoods.map((food) => {
                  const isFav = favoriteFoodIds.includes(food.id);
                  return (
                    <tr
                      key={food.id}
                      className="hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 max-w-[260px]">
                        <p className="font-medium text-[#F5F5F5] truncate">
                          {food.name}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          {food.category}
                          {food.brand ? ` · ${food.brand}` : ''}
                          {food.source === 'custom' ? ' · Özel' : ''}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-semibold text-[#F5F5F5] whitespace-nowrap">
                        {food.per100g.calories} kcal
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-slate-300 hidden sm:table-cell">
                        {food.per100g.protein}g
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-slate-300 hidden sm:table-cell">
                        {food.per100g.carbs}g
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-slate-300 hidden sm:table-cell">
                        {food.per100g.fat}g
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-slate-400 hidden md:table-cell">
                        {food.per100g.fiber}g
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onQuickLogFood(food)}
                            aria-label={`Günlüğe ekle: ${food.name}`}
                            className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md text-xs font-semibold text-emerald-400 hover:bg-emerald-950/40 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Ekle
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(food.id)}
                            aria-label={isFav ? `Favorilerden çıkar: ${food.name}` : `Favorilere ekle: ${food.name}`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-amber-500 hover:bg-slate-800 cursor-pointer"
                          >
                            <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                          </button>
                          {food.source === 'custom' && (
                            <button
                              type="button"
                              onClick={() => onDeleteCustomFood(food.id)}
                              aria-label={`Özel besini sil: ${food.name}`}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-red-400 hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
