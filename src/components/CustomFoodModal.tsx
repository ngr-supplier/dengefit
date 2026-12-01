import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { FoodItem, ServingUnit } from '../types/nutrition';
import { normalizeCustomFoodNutrients } from '../utils/calculations';

interface CustomFoodModalProps {
  isOpen: boolean;
  initialName?: string;
  initialBarcode?: string;
  onClose: () => void;
  onSave: (food: Omit<FoodItem, 'id' | 'source' | 'createdAt'>) => void;
}

const CATEGORIES = [
  'Özel Besin',
  'Kahvaltılık',
  'Et & Balık',
  'Ev Yemekleri',
  'Tahıllar',
  'Süt Ürünleri',
  'Sebzeler',
  'Meyveler',
  'Kuruyemiş & Yağ',
  'Atıştırmalık',
  'İçecekler',
  'Sporcu Besini',
];

export function CustomFoodModal({
  isOpen,
  initialName = '',
  initialBarcode = '',
  onClose,
  onSave,
}: CustomFoodModalProps) {
  const [name, setName] = useState(initialName);
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState(initialBarcode);
  const [category, setCategory] = useState('Özel Besin');
  const [unitLabel, setUnitLabel] = useState('Porsiyon');
  const [unitGrams, setUnitGrams] = useState('100');

  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('0');
  const [sugar, setSugar] = useState('0');
  const [saturatedFat, setSaturatedFat] = useState('0');
  const [sodium, setSodium] = useState('0');
  const [nutrientBasis, setNutrientBasis] = useState<'per100g' | 'perServing'>('per100g');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const calNum = parseFloat(calories);
    const proNum = parseFloat(protein || '0');
    const carbNum = parseFloat(carbs || '0');
    const fatNum = parseFloat(fat || '0');
    const gEquiv = parseFloat(unitGrams || '100');

    if (!cleanName) {
      setError('Lütfen besin adını girin.');
      return;
    }
    if (!Number.isFinite(calNum) || calNum < 0) {
      setError('Lütfen geçerli bir kalori değeri girin.');
      return;
    }
    if (!Number.isFinite(gEquiv) || gEquiv <= 0) {
      setError('Porsiyon gram karşılığı sıfırdan büyük olmalıdır.');
      return;
    }

    const units: ServingUnit[] = [{ id: 'g', label: 'Gram', gramsEquivalent: 1 }];
    const cleanUnitLabel = unitLabel.trim();
    if (cleanUnitLabel && cleanUnitLabel.toLowerCase() !== 'gram') {
      units.unshift({
        id: 'custom-unit',
        label: cleanUnitLabel,
        gramsEquivalent: gEquiv,
      });
    }

    const normalizedPer100g = normalizeCustomFoodNutrients(
      {
        calories: calNum,
        protein: proNum,
        carbs: carbNum,
        fat: fatNum,
        fiber: parseFloat(fiber) || 0,
        sugar: parseFloat(sugar) || 0,
        saturatedFat: parseFloat(saturatedFat) || 0,
        sodium: parseFloat(sodium) || 0,
      },
      nutrientBasis,
      gEquiv
    );

    onSave({
      name: cleanName,
      brand: brand.trim() || undefined,
      barcode: barcode.trim() || undefined,
      category,
      per100g: normalizedPer100g,
      units,
      defaultUnitId: units[0].id,
      defaultAmount: units[0].id === 'g' ? 100 : 1,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-food-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-xl bg-[#1C1F26] border border-slate-800 shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#1C1F26] border-b border-slate-800">
          <h2 id="custom-food-modal-title" className="text-base font-semibold text-[#F5F5F5]">
            Özel Besin Oluştur
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Pencereyi kapat"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-950/40 border border-red-900/60 text-xs font-medium text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label htmlFor="cf-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Besin Adı *
              </label>
              <input
                id="cf-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
                placeholder="Örn: Ev Yapımı Granola"
                required
                className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="cf-brand" className="block text-xs font-medium text-slate-300 mb-1.5">
                Marka (İsteğe Bağlı)
              </label>
              <input
                id="cf-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Örn: Ev Yapımı"
                className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="cf-category" className="block text-xs font-medium text-slate-300 mb-1.5">
                Kategori
              </label>
              <select
                id="cf-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cf-barcode" className="block text-xs font-medium text-slate-300 mb-1.5">
                Barkod (İsteğe Bağlı)
              </label>
              <input
                id="cf-barcode"
                type="text"
                inputMode="numeric"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Örn: 8690526014011"
                className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800">
            <p className="text-xs font-semibold text-[#F5F5F5] mb-3">
              Varsayılan Porsiyon Ölçüsü
            </p>
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="cf-unit-label" className="block text-xs font-medium text-slate-400 mb-1.5">
                  Birim Adı
                </label>
                <input
                  id="cf-unit-label"
                  type="text"
                  value={unitLabel}
                  onChange={(e) => setUnitLabel(e.target.value)}
                  placeholder="Porsiyon / Adet / Kase"
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="cf-unit-grams" className="block text-xs font-medium text-slate-400 mb-1.5">
                  1 Birim Gramajı (g)
                </label>
                <input
                  id="cf-unit-grams"
                  type="number"
                  min="1"
                  step="any"
                  value={unitGrams}
                  onChange={(e) => setUnitGrams(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <p className="text-xs font-semibold text-[#F5F5F5]">
                  {nutrientBasis === 'per100g'
                    ? '100 Gram İçin Besin Değerleri'
                    : `1 ${unitLabel.trim() || 'Porsiyon'} (${parseFloat(unitGrams) > 0 ? unitGrams : '100'} g) İçin Besin Değerleri`}
                </p>
                {nutrientBasis === 'perServing' && (
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Kaydederken 100 g karşılığı otomatik hesaplanır.
                  </p>
                )}
              </div>

              <div
                className="inline-flex p-1 rounded-lg bg-[#0F1115] border border-slate-800 self-start sm:self-auto shrink-0"
                role="group"
                aria-label="Besin değeri giriş ölçütü"
              >
                <button
                  type="button"
                  onClick={() => setNutrientBasis('per100g')}
                  aria-pressed={nutrientBasis === 'per100g'}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    nutrientBasis === 'per100g'
                      ? 'bg-[#262A34] text-[#F5F5F5] font-semibold'
                      : 'text-slate-400 hover:text-[#F5F5F5]'
                  }`}
                >
                  100 g İçin
                </button>
                <button
                  type="button"
                  onClick={() => setNutrientBasis('perServing')}
                  aria-pressed={nutrientBasis === 'perServing'}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    nutrientBasis === 'perServing'
                      ? 'bg-[#262A34] text-[#F5F5F5] font-semibold'
                      : 'text-slate-400 hover:text-[#F5F5F5]'
                  }`}
                >
                  1 Porsiyon İçin
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="cf-cal" className="block text-xs font-medium text-slate-400 mb-1">
                  Kalori (kcal) *
                </label>
                <input
                  id="cf-cal"
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={calories}
                  onChange={(e) => setCalories(e.target.value)}
                  placeholder="250"
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
              <div>
                <label htmlFor="cf-pro" className="block text-xs font-medium text-slate-400 mb-1">
                  Protein (g)
                </label>
                <input
                  id="cf-pro"
                  type="number"
                  min="0"
                  step="0.1"
                  value={protein}
                  onChange={(e) => setProtein(e.target.value)}
                  placeholder="10"
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
              <div>
                <label htmlFor="cf-carb" className="block text-xs font-medium text-slate-400 mb-1">
                  Karbonhidrat (g)
                </label>
                <input
                  id="cf-carb"
                  type="number"
                  min="0"
                  step="0.1"
                  value={carbs}
                  onChange={(e) => setCarbs(e.target.value)}
                  placeholder="30"
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
              <div>
                <label htmlFor="cf-fat" className="block text-xs font-medium text-slate-400 mb-1">
                  Yağ (g)
                </label>
                <input
                  id="cf-fat"
                  type="number"
                  min="0"
                  step="0.1"
                  value={fat}
                  onChange={(e) => setFat(e.target.value)}
                  placeholder="8"
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
              <div>
                <label htmlFor="cf-fiber" className="block text-xs font-medium text-slate-400 mb-1">
                  Lif (g)
                </label>
                <input
                  id="cf-fiber"
                  type="number"
                  min="0"
                  step="0.1"
                  value={fiber}
                  onChange={(e) => setFiber(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
              <div>
                <label htmlFor="cf-sugar" className="block text-xs font-medium text-slate-400 mb-1">
                  Şeker (g)
                </label>
                <input
                  id="cf-sugar"
                  type="number"
                  min="0"
                  step="0.1"
                  value={sugar}
                  onChange={(e) => setSugar(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
              <div>
                <label htmlFor="cf-satfat" className="block text-xs font-medium text-slate-400 mb-1">
                  Doymuş Yağ (g)
                </label>
                <input
                  id="cf-satfat"
                  type="number"
                  min="0"
                  step="0.1"
                  value={saturatedFat}
                  onChange={(e) => setSaturatedFat(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
              <div>
                <label htmlFor="cf-sodium" className="block text-xs font-medium text-slate-400 mb-1">
                  Sodyum (mg)
                </label>
                <input
                  id="cf-sodium"
                  type="number"
                  min="0"
                  step="1"
                  value={sodium}
                  onChange={(e) => setSodium(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              İptal
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-slate-950 bg-emerald-500 hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Besini Kaydet
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
