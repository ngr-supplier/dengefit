import type { FoodItem, ServingUnit } from '../types/nutrition';
import { round0, round1 } from '../utils/calculations';

interface OFFProduct {
  code?: string;
  product_name_tr?: string;
  product_name?: string;
  brands?: string;
  serving_quantity?: number | string;
  serving_size?: string;
  nutriments?: Record<string, number | string | undefined>;
}

function num(val: number | string | undefined): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = parseFloat(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function normalizeOFFProduct(p: OFFProduct): FoodItem | null {
  const name = (p.product_name_tr || p.product_name || '').trim();
  if (!name || !p.code) return null;

  const n = p.nutriments ?? {};
  const kcal =
    num(n['energy-kcal_100g']) ||
    (num(n['energy-kj_100g']) ? num(n['energy-kj_100g']) / 4.184 : 0) ||
    num(n['energy-kcal']);

  const protein = num(n['proteins_100g']);
  const carbs = num(n['carbohydrates_100g']);
  const fat = num(n['fat_100g']);

  // Skip entries with zero nutritional info completely
  if (kcal === 0 && protein === 0 && carbs === 0 && fat === 0) return null;

  const fiber = num(n['fiber_100g']);
  const sugar = num(n['sugars_100g']);
  const saturatedFat = num(n['saturated-fat_100g']);
  // Open Food Facts sodium_100g is in grams -> convert to mg
  const sodiumG = num(n['sodium_100g']) || num(n['salt_100g']) / 2.5;
  const sodiumMg = round0(sodiumG * 1000);

  const servingGrams = num(p.serving_quantity);
  const units: ServingUnit[] = [{ id: 'g', label: 'Gram', gramsEquivalent: 1 }];
  if (servingGrams >= 5 && servingGrams <= 1000) {
    units.unshift({
      id: 'porsiyon',
      label: p.serving_size ? `Porsiyon (${p.serving_size.slice(0, 20)})` : `Porsiyon (${Math.round(servingGrams)} g)`,
      gramsEquivalent: Math.round(servingGrams),
    });
  }

  return {
    id: `off-${p.code}`,
    name,
    brand: p.brands ? p.brands.split(',')[0].trim() : undefined,
    category: 'Open Food Facts',
    barcode: p.code,
    source: 'openfoodfacts',
    per100g: {
      calories: round0(kcal),
      protein: round1(protein),
      carbs: round1(carbs),
      fat: round1(fat),
      fiber: round1(fiber),
      sugar: round1(sugar),
      saturatedFat: round1(saturatedFat),
      sodium: sodiumMg,
    },
    units,
    defaultUnitId: units[0].id,
    defaultAmount: units[0].id === 'g' ? 100 : 1,
  };
}

export interface OpenFoodFactsSearchResult {
  items: FoodItem[];
  offline?: boolean;
  error?: string;
}

export async function searchOpenFoodFacts(
  query: string,
  signal?: AbortSignal
): Promise<OpenFoodFactsSearchResult> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return { items: [] };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      items: [],
      offline: true,
      error: 'İnternet bağlantısı yok. Yerel veritabanını kullanabilirsiniz.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort);

  try {
    const params = new URLSearchParams({
      search_terms: trimmed,
      search_simple: '1',
      action: 'process',
      json: '1',
      page_size: '15',
      fields: 'code,product_name,product_name_tr,brands,serving_quantity,serving_size,nutriments',
    });

    const response = await fetch(`https://tr.openfoodfacts.org/cgi/search.pl?${params.toString()}`, {
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as { products?: OFFProduct[] };
    const items = (data.products ?? [])
      .map(normalizeOFFProduct)
      .filter((item): item is FoodItem => item !== null);

    return { items };
  } catch (err) {
    if (signal?.aborted) {
      return { items: [] };
    }
    return {
      items: [],
      error: 'Open Food Facts yanıt vermedi. Yerel veritabanı ve özel besinlerinizle devam edebilirsiniz.',
    };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

export async function lookupBarcodeOpenFoodFacts(barcode: string): Promise<FoodItem | null> {
  const clean = barcode.trim();
  if (!clean) return null;
  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json?fields=code,product_name,product_name_tr,brands,serving_quantity,serving_size,nutriments`
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { status?: number; product?: OFFProduct };
    if (data.status !== 1 || !data.product) return null;
    return normalizeOFFProduct({ ...data.product, code: clean });
  } catch {
    return null;
  }
}
