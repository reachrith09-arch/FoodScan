/**
 * Resolve receipt line items → scored products + same-store swap suggestions.
 */

import type { ReceiptLineItem } from "@/lib/read-receipt";
import { analyzeProduct } from "@/lib/scoring";
import { enrichProduct, searchProductsUnified } from "@/lib/search-products-online";
import {
  detectStoreChain,
  productMatchesStoreBrand,
  STORE_CHAINS,
  storeBiasedSwapQueries,
  storeDisplayLabel,
  type StoreChain,
  type StoreChainId,
} from "@/lib/store-chains";
import {
  getLocalSwapTips,
  pickBestProductForSwapTip,
  type LocalSwapTip,
} from "@/lib/swaps";
import type {
  HealthProfile,
  ProductAnalysis,
  ProductResult,
  ScanResult,
} from "@/types/food";

export type SwapAvailability = "in_store_likely" | "national_brand" | "generic_tip";

export interface ReceiptSwapSuggestion {
  tip: LocalSwapTip;
  product: ProductResult | null;
  score: number | null;
  label: string | null;
  availability: SwapAvailability;
}

export type ReceiptItemStatus =
  | "pending"
  | "resolving"
  | "matched"
  | "unmatched"
  | "skipped";

export interface ReceiptTripItem {
  id: string;
  line: ReceiptLineItem;
  status: ReceiptItemStatus;
  product: ProductResult | null;
  analysis: ProductAnalysis | null;
  matchConfidence: number;
  /** Saved scan id when opened / saved to history. */
  scanId: string | null;
  swaps: ReceiptSwapSuggestion[];
  error?: string;
}

export interface ReceiptTrip {
  id: string;
  createdAt: number;
  storeName: string | null;
  storeChainId: StoreChainId | null;
  storeLabel: string;
  purchasedAt: string | null;
  imageUri: string | null;
  ocrConfidence: number;
  items: ReceiptTripItem[];
}

const SWAP_SCORE_THRESHOLD = 65;
const RESOLVE_CONCURRENCY = 4;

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
      results[i] = await fn(items[i], i);
    }
  }
  const n = Math.min(concurrency, Math.max(1, items.length));
  await Promise.all(Array.from({ length: n }, () => worker()));
  return results;
}

function buildSearchQuery(line: ReceiptLineItem): string {
  return [line.brandHint, line.productHint]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 130);
}

function nameOverlap(a: string, b: string): number {
  const ta = new Set(
    a
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3),
  );
  const tb = b
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
  if (ta.size === 0 || tb.length === 0) return 0;
  let hits = 0;
  for (const t of tb) {
    if (ta.has(t)) hits++;
  }
  return hits / Math.max(ta.size, tb.length);
}

function pickBestMatch(
  line: ReceiptLineItem,
  candidates: ProductResult[],
): { product: ProductResult; confidence: number } | null {
  if (candidates.length === 0) return null;
  const hint = `${line.brandHint ?? ""} ${line.productHint}`.trim();
  let best = candidates[0];
  let bestScore = -1;
  for (const p of candidates) {
    const name = `${p.brands ?? ""} ${p.product_name ?? ""}`;
    let s = nameOverlap(hint, name) * 100;
    if (
      line.brandHint &&
      (p.brands ?? "").toLowerCase().includes(line.brandHint.toLowerCase())
    ) {
      s += 18;
    }
    if (s > bestScore) {
      bestScore = s;
      best = p;
    }
  }
  const confidence = Math.max(
    20,
    Math.min(95, Math.round(bestScore + line.confidence * 0.15)),
  );
  return { product: best, confidence };
}

async function resolveSwapsForProduct(
  product: ProductResult,
  analysis: ProductAnalysis,
  profile: HealthProfile | null,
  chain: StoreChain | null,
): Promise<ReceiptSwapSuggestion[]> {
  if (analysis.overallScore >= SWAP_SCORE_THRESHOLD) return [];

  const tips = getLocalSwapTips(product).slice(0, 2);
  if (tips.length === 0) return [];

  const out: ReceiptSwapSuggestion[] = [];

  for (const tip of tips) {
    const queries = storeBiasedSwapQueries(
      tip.suggestion,
      chain,
      tip.searchContext,
    );
    const byCode = new Map<string, ProductResult>();
    for (const q of queries.slice(0, 3)) {
      try {
        const results = await searchProductsUnified(q, {
          pageSize: 12,
          countryCode: profile?.countryCode,
        });
        for (const r of results) {
          if (r.code && !byCode.has(r.code)) byCode.set(r.code, r);
        }
      } catch {
        /* next query */
      }
    }

    const candidates = [...byCode.values()].filter(
      (c) => c.code !== product.code,
    );
    const picked = pickBestProductForSwapTip(
      product,
      tip,
      candidates,
      new Set(product.code ? [product.code] : []),
      profile,
    );

    if (picked) {
      const inStore = productMatchesStoreBrand(picked.product, chain);
      out.push({
        tip,
        product: picked.product,
        score: picked.score,
        label: picked.label,
        availability: inStore
          ? "in_store_likely"
          : chain
            ? "national_brand"
            : "generic_tip",
      });
    } else {
      out.push({
        tip,
        product: null,
        score: null,
        label: null,
        availability: chain ? "national_brand" : "generic_tip",
      });
    }
  }

  return out;
}

export function createReceiptTrip(input: {
  storeName: string | null;
  purchasedAt: string | null;
  items: ReceiptLineItem[];
  ocrConfidence: number;
  imageUri?: string | null;
}): ReceiptTrip {
  const chain = detectStoreChain(input.storeName);
  const ts = Date.now();
  return {
    id: `receipt-${ts}`,
    createdAt: ts,
    storeName: input.storeName,
    storeChainId: chain?.id ?? null,
    storeLabel: storeDisplayLabel(input.storeName, chain),
    purchasedAt: input.purchasedAt,
    imageUri: input.imageUri ?? null,
    ocrConfidence: input.ocrConfidence,
    items: input.items.map((line, i) => ({
      id: `${ts}-${i}`,
      line,
      status: "pending" as const,
      product: null,
      analysis: null,
      matchConfidence: 0,
      scanId: null,
      swaps: [],
    })),
  };
}

export async function resolveReceiptTripItem(
  item: ReceiptTripItem,
  profile: HealthProfile | null,
  chain: StoreChain | null,
): Promise<ReceiptTripItem> {
  const q = buildSearchQuery(item.line);
  if (!q) {
    return {
      ...item,
      status: "unmatched",
      error: "No product name to search",
    };
  }

  try {
    const results = await searchProductsUnified(q, {
      pageSize: 16,
      countryCode: profile?.countryCode,
      brandText: item.line.brandHint ?? undefined,
    });
    const picked = pickBestMatch(item.line, results);
    if (!picked) {
      return { ...item, status: "unmatched", error: "No catalog match" };
    }
    const full = await enrichProduct(picked.product);
    const analysis = analyzeProduct(profile, full);
    const swaps = await resolveSwapsForProduct(full, analysis, profile, chain);
    return {
      ...item,
      status: "matched",
      product: full,
      analysis,
      matchConfidence: picked.confidence,
      swaps,
      error: undefined,
    };
  } catch (e) {
    return {
      ...item,
      status: "unmatched",
      error: e instanceof Error ? e.message : "Lookup failed",
    };
  }
}

/**
 * Resolve all trip items (mutates progress via onItem if provided).
 */
export async function resolveReceiptTrip(
  trip: ReceiptTrip,
  profile: HealthProfile | null,
  onItem?: (item: ReceiptTripItem, index: number) => void,
): Promise<ReceiptTrip> {
  const chain =
    (trip.storeChainId
      ? STORE_CHAINS.find((c) => c.id === trip.storeChainId) ?? null
      : null) ?? detectStoreChain(trip.storeName);

  const resolved = await mapPool(
    trip.items,
    RESOLVE_CONCURRENCY,
    async (item, index) => {
      const working: ReceiptTripItem = { ...item, status: "resolving" };
      onItem?.(working, index);
      const done = await resolveReceiptTripItem(working, profile, chain);
      onItem?.(done, index);
      return done;
    },
  );

  return { ...trip, items: resolved };
}

export function tripSummary(trip: ReceiptTrip): {
  matched: number;
  unmatched: number;
  avgScore: number | null;
  belowThreshold: number;
  swapCount: number;
} {
  const matched = trip.items.filter((i) => i.status === "matched" && i.analysis);
  const scores = matched.map((i) => i.analysis!.overallScore);
  const avgScore =
    scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : null;
  return {
    matched: matched.length,
    unmatched: trip.items.filter((i) => i.status === "unmatched").length,
    avgScore,
    belowThreshold: matched.filter(
      (i) => (i.analysis?.overallScore ?? 100) < SWAP_SCORE_THRESHOLD,
    ).length,
    swapCount: matched.reduce((n, i) => n + i.swaps.length, 0),
  };
}

export function makeReceiptScanResult(
  product: ProductResult,
  analysis: ProductAnalysis,
): ScanResult {
  return {
    id: `${Date.now()}-${product.code}`,
    timestamp: Date.now(),
    source: "receipt",
    barcode: product.code,
    product,
    healthRisks: analysis.healthRisks,
    analysis,
  };
}

export { SWAP_SCORE_THRESHOLD };
