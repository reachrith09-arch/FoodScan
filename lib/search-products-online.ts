/**
 * Unified Search and Describe pipeline.
 * Returns relevance-ranked results from Open Food Facts (+ optional Supabase).
 * Does not invent matches from popular products when the query has no hit.
 *
 * Uses static imports (no dynamic import()) so Metro never requests extra JS
 * chunks during search — avoids LoadBundleFromServerRequestError when the dev
 * server is flaky or unreachable.
 */
import type { ProductResult } from "@/types/food";
import { lookupProductOnline } from "@/lib/lookup-product-online";
import {
  filterResultsByQuery,
  getPopularProductsInCountry,
  getProductByBarcode,
  parseQueryForBrand,
  searchProducts,
  searchProductsWithSimilar,
} from "@/lib/open-food-facts";
import {
  isGenericQuery,
  isWholeFoodQuery,
  rankProducts,
} from "@/lib/search-ranking";
import { getHealthProfile } from "@/lib/storage";
import { supabase } from "@/lib/supabase";

const DEBUG = __DEV__;

function log(...args: unknown[]) {
  if (DEBUG) console.log("[SearchProducts]", ...args);
}

function logError(...args: unknown[]) {
  console.error("[SearchProducts]", ...args);
}

function hasCompleteInfo(p: ProductResult): boolean {
  const hasIngredients =
    (p.ingredients_text && p.ingredients_text.trim().length > 10) ||
    (p.ingredients_tags && p.ingredients_tags.length > 0);
  const hasNutriments =
    p.nutriments &&
    (p.nutriments["energy-kcal_100g"] != null ||
      p.nutriments.proteins_100g != null ||
      p.nutriments.carbohydrates_100g != null);
  return Boolean(hasIngredients && hasNutriments);
}

function dedupeKey(p: ProductResult): string {
  const code = (p.code || "").trim();
  if (code) return `code:${code}`;
  return `name:${(p.product_name ?? "").toLowerCase()}|${(p.brands ?? "").toLowerCase()}`;
}

export async function enrichProduct(p: ProductResult): Promise<ProductResult> {
  try {
    if (hasCompleteInfo(p)) return p;
    const q = [p.product_name, p.brands].filter(Boolean).join(" ").trim();
    if (!q) return p;
    const lookedUp = await lookupProductOnline(q);
    if (!lookedUp) return p;
    return {
      ...p,
      ingredients_text: p.ingredients_text || lookedUp.ingredients_text,
      ingredients_text_en:
        p.ingredients_text_en ||
        lookedUp.ingredients_text_en ||
        p.ingredients_text ||
        lookedUp.ingredients_text,
      ingredients_tags: p.ingredients_tags?.length
        ? p.ingredients_tags
        : lookedUp.ingredients_tags,
      nutriments: mergeNutriments(p.nutriments, lookedUp.nutriments),
      serving_size: p.serving_size || lookedUp.serving_size,
      image_url: p.image_url || lookedUp.image_url,
      image_small_url: p.image_small_url || lookedUp.image_small_url,
      allergens_tags: p.allergens_tags?.length
        ? p.allergens_tags
        : lookedUp.allergens_tags,
      generic_name: p.generic_name || lookedUp.generic_name,
      generic_name_en: p.generic_name_en || lookedUp.generic_name_en,
    };
  } catch (e) {
    logError("enrichProduct error:", e);
    return p;
  }
}

function mergeNutriments(
  a: ProductResult["nutriments"],
  b: ProductResult["nutriments"],
): ProductResult["nutriments"] | undefined {
  if (!a && !b) return undefined;
  const merged = { ...(a ?? {}), ...(b ?? {}) };
  const keys = [
    "energy-kcal_100g",
    "proteins_100g",
    "carbohydrates_100g",
    "fat_100g",
    "sodium_100g",
    "sugars_100g",
  ] as const;
  for (const k of keys) {
    const av = a?.[k];
    const bv = b?.[k];
    if (av != null && typeof av === "number" && Number.isFinite(av))
      (merged as Record<string, number>)[k] = av;
    else if (bv != null && typeof bv === "number" && Number.isFinite(bv))
      (merged as Record<string, number>)[k] = bv;
  }
  return Object.keys(merged).length > 0 ? merged : undefined;
}

export async function searchProductsOnline(
  query: string,
): Promise<ProductResult[]> {
  try {
    if (!supabase) return [];
    const trimmed = query.trim();
    if (!trimmed) return [];
    const result = await supabase.functions.invoke("search-products-online", {
      body: { query: trimmed },
    });
    if (
      result.error ||
      !result.data?.products ||
      !Array.isArray(result.data.products)
    )
      return [];
    return result.data.products.map(
      (p: Record<string, unknown>, i: number) =>
        ({
          code: (p.code as string) ?? `online-${Date.now()}-${i}`,
          product_name: (p.product_name as string) ?? "Unknown product",
          product_name_en:
            (p.product_name_en as string) ?? (p.product_name as string),
          generic_name: p.generic_name as string | undefined,
          generic_name_en: p.generic_name_en as string | undefined,
          brands: p.brands ? String(p.brands) : undefined,
          ingredients_text: p.ingredients_text
            ? String(p.ingredients_text)
            : undefined,
          ingredients_text_en:
            (p.ingredients_text_en as string) ?? (p.ingredients_text as string),
          nutriments: p.nutriments as ProductResult["nutriments"],
          serving_size: p.serving_size as string | undefined,
          image_url: p.image_url as string | undefined,
          image_small_url: p.image_small_url as string | undefined,
        }) as ProductResult,
    );
  } catch (e) {
    logError("searchProductsOnline error:", e);
    return [];
  }
}

const SEARCH_TIMEOUT_MS = 6000;
const ONLINE_TIMEOUT_MS = 3000;

const QUERY_VARIANTS: Record<string, string[]> = {
  poptart: ["pop-tart", "pop tart", "pop tarts"],
  "pop-tart": ["pop tart", "poptart", "pop tarts"],
  bacon: ["bacon strips", "smoked bacon"],
  coffee: ["ground coffee", "instant coffee"],
  pancake: ["pancake mix", "pancakes"],
  granola: ["granola bar"],
  chocolate: ["chocolate bar"],
  kitkat: ["kit kat", "kit-kat"],
  "kit kat": ["kitkat", "kit-kat"],
  "coca cola": ["coca-cola", "coke"],
  "coca-cola": ["coca cola", "coke"],
  oreo: ["oreo cookies", "oreo biscuit"],
  apple: ["fresh apple", "apples", "apple fruit"],
  apples: ["apple", "fresh apple"],
  banana: ["fresh banana", "bananas"],
  bananas: ["banana", "fresh banana"],
  egg: ["eggs", "chicken egg"],
  eggs: ["egg", "chicken egg"],
  milk: ["cow milk", "whole milk"],
  rice: ["white rice", "brown rice"],
  chicken: ["chicken breast", "chicken meat"],
  yogurt: ["plain yogurt", "greek yogurt"],
  yoghurt: ["yogurt", "plain yogurt"],
};

function getQueryVariants(query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [query];
  const variants = QUERY_VARIANTS[q];
  const out = variants ? [query, ...variants] : [query];
  if (isWholeFoodQuery(q) && !out.some((v) => v.startsWith("fresh "))) {
    out.push(`fresh ${q.replace(/s$/, "")}`);
  }
  return out;
}

function looksLikeBarcode(query: string): boolean {
  const digits = query.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 14 && /^\d[\d\s-]*$/.test(query.trim());
}

/** Cap parallel network reads — iOS/Hermes fails above ~6 concurrent body reads. */
async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!, i);
    }
  }
  const n = Math.min(concurrency, Math.max(1, items.length));
  await Promise.all(Array.from({ length: n }, () => worker()));
  return results;
}

function isBlobRaceError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return /Unable to resolve data for blob|specified blob is invalid/i.test(msg);
}

async function fetchCandidates(
  queryText: string,
  brandText: string | undefined,
  countryCode: string | undefined,
  pageSize: number,
): Promise<ProductResult[]> {
  const seen = new Set<string>();
  const variants = getQueryVariants(queryText);
  const { brand: parsedBrand } = parseQueryForBrand(queryText);
  const effectiveBrand = brandText?.trim() || parsedBrand || undefined;

  type Task = () => Promise<ProductResult[]>;
  const tasks: Task[] = [
    () =>
      searchProductsWithSimilar(
        queryText,
        pageSize * 2,
        SEARCH_TIMEOUT_MS,
        countryCode,
      ),
  ];

  // One spelling/variant pass only (main query already covered by WithSimilar).
  const altVariant = variants.find(
    (q) => q.trim().toLowerCase() !== queryText.trim().toLowerCase(),
  );
  if (altVariant) {
    tasks.push(() =>
      searchProducts(altVariant, pageSize, SEARCH_TIMEOUT_MS, countryCode),
    );
  }

  if (countryCode) {
    tasks.push(() =>
      searchProducts(queryText, pageSize, SEARCH_TIMEOUT_MS, undefined),
    );
  }
  if (
    effectiveBrand &&
    effectiveBrand.toLowerCase() !== queryText.toLowerCase()
  ) {
    tasks.push(() =>
      searchProducts(effectiveBrand, 20, SEARCH_TIMEOUT_MS, countryCode),
    );
  }

  const onlinePromise = Promise.race([
    searchProductsOnline(queryText),
    new Promise<ProductResult[]>((_, rej) =>
      setTimeout(() => rej(new Error("timeout")), ONLINE_TIMEOUT_MS),
    ),
  ]).catch(() => [] as ProductResult[]);

  const offlineResults = await mapPool(tasks, 2, async (task, i) => {
    try {
      const list = await task();
      if (DEBUG) log(`fetchCandidates source ${i}: ${list.length} items`);
      return list;
    } catch (e) {
      if (isBlobRaceError(e)) {
        log("fetchCandidates blob race on source", i, "— skipping");
        return [] as ProductResult[];
      }
      throw e;
    }
  });

  const onlineList = await onlinePromise;
  if (DEBUG) log(`fetchCandidates online: ${onlineList.length} items`);

  const merged: ProductResult[] = [];
  for (const list of [...offlineResults, onlineList]) {
    for (const p of list) {
      const key = dedupeKey(p);
      if (key !== "name:|" && !seen.has(key)) {
        seen.add(key);
        merged.push(p);
      }
    }
  }

  return merged;
}

export interface SearchOptions {
  pageSize?: number;
  countryCode?: string;
  /** For Describe: optional brand to prioritize */
  brandText?: string;
}

/**
 * Unified Search/Describe pipeline.
 * Empty query → popular products. Non-empty → only relevance-matched products.
 */
export async function searchProductsUnified(
  query: string,
  options: SearchOptions = {},
): Promise<ProductResult[]> {
  const trimmed = query.trim();
  const pageSize = options.pageSize ?? 30;
  const countryCode = options.countryCode;
  const brandText = options.brandText?.trim();

  if (!trimmed) {
    try {
      const profile = await getHealthProfile().catch(() => null);
      const cc = profile?.countryCode ?? countryCode;
      return getPopularProductsInCountry(cc, pageSize, SEARCH_TIMEOUT_MS);
    } catch {
      return [];
    }
  }

  // Barcode pasted into search → resolve the product directly.
  if (looksLikeBarcode(trimmed)) {
    try {
      const byCode = await getProductByBarcode(trimmed.replace(/\D/g, "") || trimmed);
      if (byCode) return [byCode];
    } catch {
      /* fall through to text search */
    }
  }

  try {
    const profile = await getHealthProfile().catch(() => null);
    const effectiveCountry = profile?.countryCode ?? countryCode;
    const parsedBrand = parseQueryForBrand(trimmed).brand;
    // Don't treat whole-food words (Apple, Milk) as brands.
    const effectiveBrand =
      brandText ||
      (parsedBrand && !isWholeFoodQuery(trimmed) ? parsedBrand : undefined);

    log("searchProductsUnified:", {
      query: trimmed,
      countryCode: effectiveCountry ?? "(none)",
      brandText: effectiveBrand ?? "(none)",
      generic: isGenericQuery(trimmed),
      wholeFood: isWholeFoodQuery(trimmed),
    });

    const candidates = await fetchCandidates(
      trimmed,
      effectiveBrand,
      effectiveCountry,
      pageSize,
    );

    if (DEBUG) {
      log("Candidates:", candidates.length);
      if (candidates.length > 0) {
        log(
          "Top 5 raw:",
          candidates.slice(0, 5).map((p) => p.product_name?.slice(0, 40)),
        );
      }
    }

    const matched = filterResultsByQuery(candidates, trimmed);
    const pool =
      matched.length > 0
        ? matched
        : isGenericQuery(trimmed)
          ? candidates
          : candidates.filter((p) => {
              const name = `${p.product_name ?? ""} ${p.brands ?? ""}`.toLowerCase();
              const q = trimmed.toLowerCase();
              return q.split(/\s+/).some((w) => w.length >= 3 && name.includes(w));
            });

    let ranked = rankProducts(pool, {
      queryText: trimmed,
      brandText: effectiveBrand,
      countryCode: effectiveCountry,
      pageSize,
    });

    // Specific queries: never pad with unrelated popular products.
    if (ranked.length === 0 && isGenericQuery(trimmed) && candidates.length > 0) {
      ranked = rankProducts(candidates, {
        queryText: trimmed,
        brandText: undefined,
        countryCode: effectiveCountry,
        pageSize,
      });
    }

    const final = ranked.slice(0, pageSize);

    try {
      const toEnrich = final.filter((p) => !hasCompleteInfo(p)).slice(0, 4);
      if (toEnrich.length > 0) {
        const enriched = await mapPool(toEnrich, 2, (p) => enrichProduct(p));
        return final.map((p) => {
          const key = dedupeKey(p);
          const e = enriched.find((x) => dedupeKey(x) === key);
          return e ?? p;
        });
      }
    } catch (e) {
      if (!isBlobRaceError(e)) logError("Enrich error:", e);
    }

    return final;
  } catch (e) {
    // Blob races are already recovered via retries/throttling; don't LogBox spam.
    if (isBlobRaceError(e)) {
      log("searchProductsUnified blob race — returning empty");
      return [];
    }
    logError("searchProductsUnified error:", e);
    return [];
  }
}
