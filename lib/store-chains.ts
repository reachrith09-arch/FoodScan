/**
 * Detect grocery chains from receipt headers and bias swap search
 * toward store / private brands commonly stocked there.
 */

export type StoreChainId =
  | "trader_joes"
  | "whole_foods"
  | "kroger"
  | "walmart"
  | "target"
  | "aldi"
  | "costco"
  | "safeway"
  | "publix"
  | "sprouts"
  | "heb"
  | "meijer"
  | "wegmans"
  | "other";

export interface StoreChain {
  id: StoreChainId;
  displayName: string;
  /** Substrings matched against storeName / receipt header (lowercase). */
  matchers: string[];
  /** Private / house brands to prefer in swap search. */
  privateBrands: string[];
  /** Extra query tokens that help OFF find chain-specific SKUs. */
  searchBoosts: string[];
}

export const STORE_CHAINS: StoreChain[] = [
  {
    id: "trader_joes",
    displayName: "Trader Joe's",
    matchers: ["trader joe", "trader joe's", "trader joes", "tjs "],
    privateBrands: ["Trader Joe's", "Trader Joes"],
    searchBoosts: ["Trader Joe's"],
  },
  {
    id: "whole_foods",
    displayName: "Whole Foods",
    matchers: ["whole foods", "wholefoods", "wfm"],
    privateBrands: ["365", "365 Everyday Value", "Whole Foods Market"],
    searchBoosts: ["365", "Whole Foods"],
  },
  {
    id: "kroger",
    displayName: "Kroger",
    matchers: ["kroger", "ralphs", "fred meyer", "king soopers", "smith's", "fry's"],
    privateBrands: ["Simple Truth", "Private Selection", "Kroger"],
    searchBoosts: ["Simple Truth", "Private Selection", "Kroger"],
  },
  {
    id: "walmart",
    displayName: "Walmart",
    matchers: ["walmart", "wal-mart", "walmart supercenter"],
    privateBrands: ["Great Value", "Good & Gather", "Marketside"],
    searchBoosts: ["Great Value", "Good & Gather"],
  },
  {
    id: "target",
    displayName: "Target",
    matchers: ["target", "super target"],
    privateBrands: ["Good & Gather", "Favorite Day", "Market Pantry"],
    searchBoosts: ["Good & Gather", "Favorite Day"],
  },
  {
    id: "aldi",
    displayName: "Aldi",
    matchers: ["aldi"],
    privateBrands: ["Simply Nature", "Specially Selected", "Friendly Farms", "Never Any"],
    searchBoosts: ["Simply Nature", "Aldi"],
  },
  {
    id: "costco",
    displayName: "Costco",
    matchers: ["costco", "warehouse"],
    privateBrands: ["Kirkland", "Kirkland Signature"],
    searchBoosts: ["Kirkland"],
  },
  {
    id: "safeway",
    displayName: "Safeway",
    matchers: ["safeway", "albertsons", "vons", "jewel-osco", "jewel osco"],
    privateBrands: ["O Organics", "Signature Select", "Open Nature"],
    searchBoosts: ["O Organics", "Signature Select"],
  },
  {
    id: "publix",
    displayName: "Publix",
    matchers: ["publix"],
    privateBrands: ["Publix", "GreenWise"],
    searchBoosts: ["Publix", "GreenWise"],
  },
  {
    id: "sprouts",
    displayName: "Sprouts",
    matchers: ["sprouts"],
    privateBrands: ["Sprouts", "Sprouts Farmers Market"],
    searchBoosts: ["Sprouts"],
  },
  {
    id: "heb",
    displayName: "H-E-B",
    matchers: ["h-e-b", "heb ", "h-e-b."],
    privateBrands: ["H-E-B", "Central Market", "Hill Country Fare"],
    searchBoosts: ["H-E-B", "Central Market"],
  },
  {
    id: "meijer",
    displayName: "Meijer",
    matchers: ["meijer"],
    privateBrands: ["Meijer", "True Goodness"],
    searchBoosts: ["Meijer", "True Goodness"],
  },
  {
    id: "wegmans",
    displayName: "Wegmans",
    matchers: ["wegmans"],
    privateBrands: ["Wegmans"],
    searchBoosts: ["Wegmans"],
  },
];

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Match a receipt store header to a known chain. */
export function detectStoreChain(storeName: string | null | undefined): StoreChain | null {
  const n = normalize(storeName ?? "");
  if (!n) return null;
  for (const chain of STORE_CHAINS) {
    for (const m of chain.matchers) {
      if (n.includes(m)) return chain;
    }
  }
  return null;
}

export function storeDisplayLabel(
  storeName: string | null | undefined,
  chain: StoreChain | null,
): string {
  if (chain) return chain.displayName;
  const t = (storeName ?? "").trim();
  return t || "This store";
}

/** True when product brands/name look like a house brand for the chain. */
export function productMatchesStoreBrand(
  product: { brands?: string; product_name?: string },
  chain: StoreChain | null,
): boolean {
  if (!chain) return false;
  const hay = normalize(
    `${product.brands ?? ""} ${product.product_name ?? ""}`,
  );
  return chain.privateBrands.some((b) => hay.includes(normalize(b)));
}

/**
 * Build search queries for a swap suggestion, preferring store brands first.
 */
export function storeBiasedSwapQueries(
  suggestion: string,
  chain: StoreChain | null,
  categoryHint?: string,
): string[] {
  const base = suggestion
    .replace(/\s*\(.*?\)\s*/g, " ")
    .replace(/\s*—.*$/, "")
    .trim()
    .slice(0, 90);
  if (!base) return [];
  const ctx = (categoryHint ?? "").trim();
  const withCtx = ctx && !base.toLowerCase().includes(ctx.toLowerCase())
    ? `${base} ${ctx}`
    : base;

  const out: string[] = [];
  const push = (q: string) => {
    const t = q.replace(/\s+/g, " ").trim().slice(0, 130);
    if (t && !out.includes(t)) out.push(t);
  };

  if (chain) {
    for (const brand of chain.privateBrands.slice(0, 3)) {
      push(`${brand} ${withCtx}`);
    }
    for (const boost of chain.searchBoosts.slice(0, 2)) {
      push(`${boost} ${base}`);
    }
  }
  push(withCtx);
  push(base);
  return out;
}
