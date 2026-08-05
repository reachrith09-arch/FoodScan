import { ActionSheetIOS, Alert, Linking, Platform } from "react-native";
import { getDisplayBrand, getDisplayProductName } from "@/lib/product-display";
import type { StoreChain, StoreChainId } from "@/lib/store-chains";
import type { ProductResult } from "@/types/food";

/** Amazon host by Open Food Facts country tag. */
const AMAZON_BY_COUNTRY: Record<string, string> = {
  "en:united-states": "www.amazon.com",
  "en:united-kingdom": "www.amazon.co.uk",
  "en:canada": "www.amazon.ca",
  "en:australia": "www.amazon.com.au",
  "en:germany": "www.amazon.de",
  "en:france": "www.amazon.fr",
  "en:italy": "www.amazon.it",
  "en:spain": "www.amazon.es",
  "en:netherlands": "www.amazon.nl",
  "en:sweden": "www.amazon.se",
  "en:poland": "www.amazon.pl",
  "en:japan": "www.amazon.co.jp",
  "en:india": "www.amazon.in",
  "en:brazil": "www.amazon.com.br",
  "en:mexico": "www.amazon.com.mx",
  "en:united-arab-emirates": "www.amazon.ae",
  "en:turkey": "www.amazon.com.tr",
};

export type BuyStoreOption = { label: string; url: string };

const PREFERRED_STORE_SEARCH: Partial<
  Record<StoreChainId, (query: string) => BuyStoreOption>
> = {
  trader_joes: (query) => ({
    label: "Trader Joe's",
    url: `https://www.traderjoes.com/home/search?q=${query}`,
  }),
  whole_foods: (query) => ({
    label: "Whole Foods",
    url: `https://www.wholefoodsmarket.com/search?text=${query}`,
  }),
  kroger: (query) => ({
    label: "Kroger",
    url: `https://www.kroger.com/search?query=${query}`,
  }),
  walmart: (query) => ({
    label: "Walmart",
    url: `https://www.walmart.com/search?q=${query}`,
  }),
  target: (query) => ({
    label: "Target",
    url: `https://www.target.com/s?searchTerm=${query}`,
  }),
  aldi: (query) => ({
    label: "Aldi",
    url: `https://new.aldi.us/results?q=${query}`,
  }),
  costco: (query) => ({
    label: "Costco",
    url: `https://www.costco.com/CatalogSearch?keyword=${query}`,
  }),
  safeway: (query) => ({
    label: "Safeway",
    url: `https://www.safeway.com/shop/search-results.html?q=${query}`,
  }),
  publix: (query) => ({
    label: "Publix",
    url: `https://www.publix.com/search?searchTerm=${query}`,
  }),
  sprouts: (query) => ({
    label: "Sprouts",
    url: `https://shop.sprouts.com/search?search_term=${query}`,
  }),
  heb: (query) => ({
    label: "H-E-B",
    url: `https://www.heb.com/search/?q=${query}`,
  }),
  meijer: (query) => ({
    label: "Meijer",
    url: `https://www.meijer.com/shopping/search.html?text=${query}`,
  }),
  wegmans: (query) => ({
    label: "Wegmans",
    url: `https://shop.wegmans.com/search?search_term=${query}`,
  }),
};

/** Tips that are advice/recipes, not products you can buy. */
export function isPurchasableSwapSuggestion(suggestion: string): boolean {
  const s = suggestion.toLowerCase().trim();
  if (s.length < 3) return false;
  if (
    /\b(homemade|make at home|cook (it |them )?yourself|diy\b|recipe\b)\b/i.test(
      s,
    )
  ) {
    return false;
  }
  if (/\beat the whole\b/i.test(s)) return false;
  if (/^eat\b/i.test(s) && /\b(fruit|vegetable|veggies)\b/i.test(s))
    return false;
  return true;
}

/** Search query for retailers from a catalog product. */
export function buyQueryFromProduct(product: ProductResult): string {
  const name = getDisplayProductName(product).trim();
  const brand = getDisplayBrand(product)?.trim() ?? "";
  if (brand && name && !name.toLowerCase().startsWith(brand.toLowerCase())) {
    return `${brand} ${name}`.replace(/\s+/g, " ").trim();
  }
  return (name || brand).replace(/\s+/g, " ").trim();
}

/** Search query from a tip string (branded suggestion). */
export function buyQueryFromSuggestion(suggestion: string): string {
  return suggestion
    .replace(/\s*\([^)]*\)\s*$/g, "") // drop trailing "(stevia sweetened)" etc.
    .replace(/\s+/g, " ")
    .trim();
}

export function getBuyStoreOptions(
  query: string,
  countryCode?: string,
  preferredStore?: StoreChain | null,
): BuyStoreOption[] {
  const q = encodeURIComponent(query.trim());
  if (!q) return [];

  const cc = countryCode?.toLowerCase().trim() ?? "";
  const amazonHost = AMAZON_BY_COUNTRY[cc] ?? "www.amazon.com";
  const options: BuyStoreOption[] = [
    { label: "Amazon", url: `https://${amazonHost}/s?k=${q}` },
    {
      label: "Google Shopping",
      url: `https://www.google.com/search?tbm=shop&q=${q}`,
    },
  ];

  if (!cc || cc === "en:united-states") {
    options.splice(1, 0, {
      label: "Walmart",
      url: `https://www.walmart.com/search?q=${q}`,
    });
    options.splice(2, 0, {
      label: "Target",
      url: `https://www.target.com/s?searchTerm=${q}`,
    });
  }

  const preferredSearch = preferredStore
    ? PREFERRED_STORE_SEARCH[preferredStore.id]
    : undefined;
  if (!preferredSearch) return options;

  const preferred = preferredSearch(q);
  return [
    preferred,
    ...options.filter(
      (option) =>
        option.label.toLocaleLowerCase() !==
        preferred.label.toLocaleLowerCase(),
    ),
  ];
}

async function openStoreUrl(url: string): Promise<void> {
  try {
    const can = await Linking.canOpenURL(url);
    if (can) await Linking.openURL(url);
    else await Linking.openURL(url);
  } catch {
    Alert.alert("Couldn’t open store", "Try again in a moment.");
  }
}

/**
 * Show a store picker, then open a retailer search for this product/suggestion.
 * Uses search URLs only (no affiliate tags).
 */
export function promptBuyWhere(
  query: string,
  countryCode?: string,
  preferredStore?: StoreChain | null,
): void {
  const trimmed = query.trim();
  if (!trimmed) return;

  const options = getBuyStoreOptions(trimmed, countryCode, preferredStore);
  if (options.length === 0) return;

  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: "Where to buy",
        message: trimmed,
        options: [...options.map((o) => o.label), "Cancel"],
        cancelButtonIndex: options.length,
      },
      (index) => {
        if (index == null || index >= options.length) return;
        void openStoreUrl(options[index].url);
      },
    );
    return;
  }

  Alert.alert("Where to buy", trimmed, [
    ...options.map((o) => ({
      text: o.label,
      onPress: () => void openStoreUrl(o.url),
    })),
    { text: "Cancel", style: "cancel" as const },
  ]);
}
