import { useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react';
import type { FoodItem, Recipe, RecipeIngredient } from '../types/nutrition';
import { calculateEntryNutrition } from '../utils/calculations';
import { calculateRecipeNutrition, recipeToFoodItem } from '../utils/stage3Calculations';

interface RecipeBuilderViewProps {
  recipes: Recipe[];
  allFoods: FoodItem[];
  onSaveRecipe: (params: {
    id?: string;
    name: string;
    servings: number;
    ingredients: RecipeIngredient[];
  }) => Recipe | null;
  onDeleteRecipe: (recipeId: string) => void;
  onQuickLogRecipe: (food: FoodItem) => void;
}

export function RecipeBuilderView({
  recipes,
  allFoods,
  onSaveRecipe,
  onDeleteRecipe,
  onQuickLogRecipe,
}: RecipeBuilderViewProps) {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [servingsStr, setServingsStr] = useState('2');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [gramInputMap, setGramInputMap] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Exclude recipe items from ingredient search to avoid circular recipes
  const ingredientPool = useMemo(
    () => allFoods.filter((f) => f.source !== 'recipe'),
    [allFoods]
  );

  const matchingFoods = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return ingredientPool.slice(0, 8);
    return ingredientPool
      .filter((f) => `${f.name} ${f.brand ?? ''} ${f.category}`.toLocaleLowerCase('tr-TR').includes(q))
      .slice(0, 10);
  }, [ingredientPool, searchQuery]);

  const servingsNum = Math.max(1, parseInt(servingsStr, 10) || 1);
  const liveCalc = useMemo(
    () => calculateRecipeNutrition(ingredients, servingsNum),
    [ingredients, servingsNum]
  );

  const addIngredient = (food: FoodItem) => {
    const rawGrams = parseFloat(gramInputMap[food.id] ?? '100');
    const grams = Number.isFinite(rawGrams) && rawGrams > 0 ? Math.round(rawGrams) : 100;
    const { nutrients } = calculateEntryNutrition(food, grams, {
      id: 'g',
      label: 'Gram',
      gramsEquivalent: 1,
    });

    setIngredients((prev) => {
      const existing = prev.find((i) => i.foodId === food.id);
      if (existing) {
        const nextGrams = existing.grams + grams;
        const recalculated = calculateEntryNutrition(food, nextGrams, {
          id: 'g',
          label: 'Gram',
          gramsEquivalent: 1,
        });
        return prev.map((i) =>
          i.foodId === food.id ? { ...i, grams: nextGrams, nutrients: recalculated.nutrients } : i
        );
      }
      return [...prev, { foodId: food.id, foodName: food.name, grams, nutrients }];
    });
    setError('');
  };

  const updateIngredientGrams = (foodId: string, nextGrams: number) => {
    const safeGrams = Math.max(1, Math.round(nextGrams || 0));
    const food = ingredientPool.find((f) => f.id === foodId);
    setIngredients((prev) =>
      prev.map((ing) => {
        if (ing.foodId !== foodId) return ing;
        if (food) {
          const { nutrients } = calculateEntryNutrition(food, safeGrams, {
            id: 'g',
            label: 'Gram',
            gramsEquivalent: 1,
          });
          return { ...ing, grams: safeGrams, nutrients };
        }
        const ratio = ing.grams > 0 ? safeGrams / ing.grams : 1;
        return {
          ...ing,
          grams: safeGrams,
          nutrients: {
            calories: Math.round(ing.nutrients.calories * ratio),
            protein: Math.round(ing.nutrients.protein * ratio * 10) / 10,
            carbs: Math.round(ing.nutrients.carbs * ratio * 10) / 10,
            fat: Math.round(ing.nutrients.fat * ratio * 10) / 10,
            fiber: Math.round(ing.nutrients.fiber * ratio * 10) / 10,
            sugar: Math.round(ing.nutrients.sugar * ratio * 10) / 10,
            saturatedFat: Math.round(ing.nutrients.saturatedFat * ratio * 10) / 10,
            sodium: Math.round(ing.nutrients.sodium * ratio),
          },
        };
      })
    );
  };

  const removeIngredient = (foodId: string) => {
    setIngredients((prev) => prev.filter((i) => i.foodId !== foodId));
  };

  const startEditRecipe = (recipe: Recipe) => {
    setEditingId(recipe.id);
    setName(recipe.name);
    setServingsStr(String(recipe.servings));
    setIngredients(recipe.ingredients);
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setEditingId(undefined);
    setName('');
    setServingsStr('2');
    setIngredients([]);
    setSearchQuery('');
    setError('');
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Lütfen tarif adını girin.');
      return;
    }
    if (ingredients.length === 0) {
      setError('Tarife en az bir malzeme eklemelisiniz.');
      return;
    }

    const saved = onSaveRecipe({
      id: editingId,
      name,
      servings: servingsNum,
      ingredients,
    });
    if (saved) {
      setNotice(`"${saved.name}" tarifi kaydedildi (1 porsiyon: ${saved.perServing.calories} kcal).`);
      resetForm();
      setTimeout(() => setNotice(''), 4000);
    }
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          className="px-4 py-3 rounded-lg bg-emerald-950/40 border border-emerald-900/60 text-xs font-medium text-emerald-300 flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Recipe Builder Form */}
      <form
        onSubmit={handleSave}
        className="rounded-xl bg-[#1C1F26] border border-slate-800 p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              {editingId ? 'Tarifi Düzenle' : 'Yeni Tarif Oluştur'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Malzemeleri gramajlarıyla ekleyin; porsiyon başına kalori, makro ve mikro değerler otomatik hesaplanır.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              Düzenlemeyi İptal Et
            </button>
          )}
        </div>

        {error && (
          <p className="px-3.5 py-2.5 rounded-lg bg-red-950/40 border border-red-900/60 text-xs font-medium text-red-300">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
          <div className="sm:col-span-8">
            <label htmlFor="recipe-name" className="block text-xs font-medium text-slate-400 mb-1.5">
              Tarif Adı *
            </label>
            <input
              id="recipe-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Örn: Tavuklu Bulgur Kasesi, Protein Pancake"
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="recipe-servings" className="block text-xs font-medium text-slate-400 mb-1.5">
              Toplam Porsiyon Sayısı
            </label>
            <input
              id="recipe-servings"
              type="number"
              min="1"
              max="50"
              value={servingsStr}
              onChange={(e) => setServingsStr(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm tabular-nums text-[#F5F5F5] focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </div>
        </div>

        {/* Two-column Ingredient Picker + Selected Ingredients */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
          {/* Left: Search & Add Ingredient */}
          <div className="lg:col-span-6 space-y-2.5">
            <label htmlFor="recipe-ing-search" className="block text-xs font-semibold text-slate-200">
              1. Malzeme Ara ve Ekle
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="recipe-ing-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Malzeme ara (örn: Tavuk, Yulaf, Zeytinyağı)..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-700 bg-[#0F1115] text-sm text-[#F5F5F5]"
              />
            </div>

            <div className="rounded-lg border border-slate-800 divide-y divide-slate-800/80 max-h-60 overflow-y-auto">
              {matchingFoods.map((food) => (
                <div
                  key={food.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[#F5F5F5] truncate">
                      {food.name}
                    </p>
                    <p className="text-[11px] tabular-nums text-slate-400">
                      100g: {food.per100g.calories} kcal · P {food.per100g.protein}g
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="1"
                      max="5000"
                      aria-label={`${food.name} gram miktarı`}
                      value={gramInputMap[food.id] ?? '100'}
                      onChange={(e) =>
                        setGramInputMap((prev) => ({ ...prev, [food.id]: e.target.value }))
                      }
                      className="w-16 h-8 px-2 rounded-md border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
                    />
                    <span className="text-[11px] text-slate-400">g</span>
                    <button
                      type="button"
                      onClick={() => addIngredient(food)}
                      aria-label={`Malzeme ekle: ${food.name}`}
                      className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Ekle
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Selected Ingredients & Per-Serving Summary */}
          <div className="lg:col-span-6 space-y-2.5 flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                2. Seçilen Malzemeler ({ingredients.length})
              </span>
              <span className="text-xs tabular-nums text-slate-400">
                Toplam {liveCalc.totalGrams} g
              </span>
            </div>

            {ingredients.length === 0 ? (
              <div className="flex-1 min-h-[140px] rounded-lg border border-dashed border-slate-800 flex items-center justify-center p-4 text-center text-xs text-slate-400">
                Sol listeden gramaj girerek malzeme ekleyin.
              </div>
            ) : (
              <ul className="rounded-lg border border-slate-800 divide-y divide-slate-800/80 max-h-60 overflow-y-auto">
                {ingredients.map((ing) => (
                  <li key={ing.foodId} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-[#F5F5F5] truncate">
                        {ing.foodName}
                      </p>
                      <p className="text-[11px] tabular-nums text-slate-400">
                        {ing.nutrients.calories} kcal · P {ing.nutrients.protein}g · K {ing.nutrients.carbs}g · Y {ing.nutrients.fat}g
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min="1"
                        max="5000"
                        aria-label={`${ing.foodName} gramajını güncelle`}
                        value={ing.grams}
                        onChange={(e) => updateIngredientGrams(ing.foodId, Number(e.target.value))}
                        className="w-16 h-8 px-2 rounded-md border border-slate-700 bg-[#0F1115] text-xs tabular-nums text-[#F5F5F5]"
                      />
                      <span className="text-[11px] text-slate-400">g</span>
                      <button
                        type="button"
                        onClick={() => removeIngredient(ing.foodId)}
                        aria-label={`Malzemeyi çıkar: ${ing.foodName}`}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Auto-calculated Per-Serving Banner + Save */}
        <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs text-slate-400">
              1 Porsiyon Başına ({liveCalc.perServingGrams} g · Toplam {servingsNum} porsiyon)
            </p>
            <p data-testid="recipe-per-serving-preview" className="text-sm tabular-nums text-[#F5F5F5]">
              <strong className="text-emerald-400">{liveCalc.perServing.calories} kcal</strong>
              {' · '}P {liveCalc.perServing.protein}g · K {liveCalc.perServing.carbs}g · Y {liveCalc.perServing.fat}g · Lif {liveCalc.perServing.fiber}g
            </p>
          </div>

          <button
            type="submit"
            className="h-10 px-5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {editingId ? 'Tarifi Güncelle' : 'Tarifi Kaydet'}
          </button>
        </div>
      </form>

      {/* Saved Recipes List */}
      <section className="rounded-xl bg-[#1C1F26] border border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#F5F5F5]">
            Kayıtlı Tariflerim
          </h3>
          <span className="text-xs tabular-nums text-slate-400">
            {recipes.length} tarif
          </span>
        </div>

        {recipes.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Henüz kayıtlı tarifiniz yok. Yukarıdaki formdan ilk tarifinizi oluşturabilirsiniz.
          </div>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {recipes.map((recipe) => {
              const perServingGrams = Math.round(recipe.totalGrams / Math.max(1, recipe.servings));
              return (
                <li
                  key={recipe.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <UtensilsCrossed className="w-4 h-4 text-emerald-400 shrink-0" />
                      <p className="text-sm font-semibold text-[#F5F5F5] truncate">
                        {recipe.name}
                      </p>
                      <span className="text-xs tabular-nums text-slate-400 shrink-0">
                        {recipe.servings} porsiyon · {recipe.totalGrams}g
                      </span>
                    </div>
                    <p className="text-xs tabular-nums text-slate-300">
                      1 Porsiyon ({perServingGrams}g): <strong>{recipe.perServing.calories} kcal</strong> · P {recipe.perServing.protein}g · K {recipe.perServing.carbs}g · Y {recipe.perServing.fat}g · Lif {recipe.perServing.fiber}g
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      Malzemeler: {recipe.ingredients.map((i) => `${i.foodName} (${i.grams}g)`).join(', ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onQuickLogRecipe(recipeToFoodItem(recipe))}
                      className="h-9 px-3 inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Günlüğe Ekle
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditRecipe(recipe)}
                      aria-label={`Tarifi düzenle: ${recipe.name}`}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRecipe(recipe.id)}
                      aria-label={`Tarifi sil: ${recipe.name}`}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
