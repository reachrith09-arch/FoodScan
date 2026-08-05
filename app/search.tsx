import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  ChevronRight,
  Mic,
  Search as SearchIcon,
  UtensilsCrossed,
} from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  Text as RNText,
  ScrollView,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMatchingSuggestions } from "@/data/search-suggestions";
import { getDisplayBrand, getDisplayProductName } from "@/lib/product-display";
import { analyzeProduct } from "@/lib/scoring";
import {
  enrichProduct,
  searchProductsUnified,
} from "@/lib/search-products-online";
import {
  addRecentSearch,
  addToScanHistory,
  getHealthProfile,
  getRecentSearches,
} from "@/lib/storage";
import { THEME } from "@/lib/theme";
import type { ProductResult, ScanResult } from "@/types/food";

const SUGGEST_DEBOUNCE_MS = 300;
const MIN_CHARS_FOR_SUGGEST = 2;
const SUGGEST_RESULTS_COUNT = 6;

function kcalFor(product: ProductResult): number | null {
  const n = product.nutriments;
  if (!n) return null;
  const v = n["energy-kcal_100g"] ?? n.energy;
  return v != null && Number.isFinite(v) ? Math.round(v) : null;
}

export default function SearchScreen() {
  const router = useRouter();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const isDark = useColorScheme() === "dark";
  const insets = useSafeAreaInsets();

  const pageBg = isDark ? THEME.darkBg : THEME.bgLight;
  const cardBg = isDark ? "#121a14" : THEME.white;
  const border = isDark ? "#243328" : THEME.borderLight;
  const textPrimary = isDark ? "#f4f4f5" : THEME.darkGrey;
  const textMuted = isDark ? "#a1a1aa" : THEME.mutedGrey;
  const inputBg = isDark ? "#0a0a0a" : "#f7fcf9";

  const [query, setQuery] = React.useState("");
  const [products, setProducts] = React.useState<ProductResult[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [searching, setSearching] = React.useState(false);
  /** True after the user submits Search (or deep-link q). Avoids "No matches" while typing. */
  const [hasSearched, setHasSearched] = React.useState(false);
  const [recentSearches, setRecentSearches] = React.useState<string[]>([]);
  const [suggestions, setSuggestions] = React.useState<ProductResult[]>([]);
  const [suggesting, setSuggesting] = React.useState(false);
  const [showSuggestions, setShowSuggestions] = React.useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = React.useState(false);
  const [voiceDraft, setVoiceDraft] = React.useState("");
  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryRef = React.useRef(query);
  queryRef.current = query;

  React.useEffect(() => {
    getRecentSearches().then(setRecentSearches);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: only react when route param arrives
  React.useEffect(() => {
    if (typeof q === "string" && q.trim()) {
      setQuery(q.trim());
      void search(q.trim());
    }
  }, [q]);

  React.useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < MIN_CHARS_FOR_SUGGEST) {
      setSuggestions([]);
      setSuggesting(false);
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      debounceRef.current = null;
      const queryForRequest = trimmed;
      setSuggestions([]);
      setSuggesting(true);
      try {
        const profile = await getHealthProfile().catch(() => null);
        const list = await searchProductsUnified(queryForRequest, {
          pageSize: SUGGEST_RESULTS_COUNT,
          countryCode: profile?.countryCode,
        });
        if (queryRef.current.trim() === queryForRequest) {
          setSuggestions(list.slice(0, SUGGEST_RESULTS_COUNT));
        }
      } catch {
        if (queryRef.current.trim() === queryForRequest) {
          setSuggestions([]);
        }
      } finally {
        if (queryRef.current.trim() === queryForRequest) {
          setSuggesting(false);
        }
      }
    }, SUGGEST_DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const search = async (overrideQuery?: string) => {
    const trimmed = (overrideQuery ?? query).trim();
    if (!trimmed) return;
    if (overrideQuery) setQuery(overrideQuery);
    setShowSuggestions(false);
    setHasSearched(true);
    setSearching(true);
    setProducts([]);
    try {
      const profile = await getHealthProfile().catch(() => null);
      let list = await searchProductsUnified(trimmed, {
        pageSize: 30,
        countryCode: profile?.countryCode,
      });
      // If full search is empty but live suggestions already matched, surface those.
      if (list.length === 0 && suggestions.length > 0) {
        list = suggestions;
      }
      setProducts(list);
      await addRecentSearch(trimmed);
      setRecentSearches((prev) =>
        [
          trimmed,
          ...prev.filter((s) => s.toLowerCase() !== trimmed.toLowerCase()),
        ].slice(0, 5),
      );
    } catch (e) {
      console.error("[Search] search error:", e);
      setProducts(suggestions.length > 0 ? suggestions : []);
    } finally {
      setSearching(false);
    }
  };

  const onSelectProduct = async (product: ProductResult) => {
    setShowSuggestions(false);
    const searchQuery = query.trim();
    if (searchQuery) {
      await addRecentSearch(searchQuery);
      setRecentSearches((prev) =>
        [
          searchQuery,
          ...prev.filter((s) => s.toLowerCase() !== searchQuery.toLowerCase()),
        ].slice(0, 5),
      );
    }
    setLoading(true);
    try {
      const fullProduct = await enrichProduct(product);
      const profile = await getHealthProfile();
      const analysis = analyzeProduct(profile, fullProduct);
      const result: ScanResult = {
        id: `${Date.now()}-${fullProduct.code}`,
        timestamp: Date.now(),
        source: "search",
        barcode: fullProduct.code,
        product: fullProduct,
        healthRisks: analysis.healthRisks,
        analysis,
      };
      await addToScanHistory(result);
      router.replace(`/results/${result.id}`);
    } finally {
      setLoading(false);
    }
  };

  const recentFiltered = query.trim()
    ? recentSearches.filter((s) =>
        s.toLowerCase().startsWith(query.trim().toLowerCase()),
      )
    : recentSearches.slice(0, 5);
  const wordSuggestions = getMatchingSuggestions(query, 6);
  const showDropdown =
    showSuggestions &&
    (wordSuggestions.length > 0 ||
      recentFiltered.length > 0 ||
      query.length >= 1 ||
      suggestions.length > 0 ||
      suggesting);

  const renderProductRow = (item: ProductResult, index: number) => {
    const brand = getDisplayBrand(item);
    const kcal = kcalFor(item);
    return (
      <Pressable
        key={item.code}
        onPress={() => void onSelectProduct(item)}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={`Open ${getDisplayProductName(item)}`}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 14,
          paddingVertical: 12,
          borderTopWidth: index === 0 ? 0 : 1,
          borderTopColor: isDark ? "#1e2a22" : "#eef5f0",
          opacity: loading ? 0.6 : 1,
        }}
      >
        <View style={{ flex: 1 }}>
          <RNText
            style={{ color: textPrimary, fontSize: 15, fontWeight: "600" }}
            numberOfLines={1}
          >
            {getDisplayProductName(item)}
          </RNText>
          {brand ? (
            <RNText
              style={{ color: textMuted, fontSize: 12, marginTop: 2 }}
              numberOfLines={1}
            >
              {brand}
            </RNText>
          ) : null}
        </View>
        {kcal != null ? (
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 10,
              backgroundColor: isDark
                ? "rgba(255,255,255,0.05)"
                : "rgba(0,0,0,0.04)",
            }}
          >
            <RNText
              style={{ color: textMuted, fontSize: 12, fontWeight: "600" }}
            >
              {kcal} kcal
            </RNText>
          </View>
        ) : null}
        <ChevronRight size={16} color={textMuted} />
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      {/* Header */}
      <View
        style={{
          paddingTop: 8,
          backgroundColor: isDark ? THEME.darkCard : THEME.cardLight,
          borderBottomWidth: 1,
          borderBottomColor: isDark ? THEME.borderDark : THEME.borderLight,
          paddingHorizontal: 12,
          paddingBottom: 12,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginBottom: 10,
          }}
        >
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              width: 40,
              height: 40,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ArrowLeft size={22} color={textPrimary} strokeWidth={2} />
          </Pressable>
          <RNText
            style={{
              flex: 1,
              marginLeft: 4,
              fontSize: 18,
              fontWeight: "700",
              color: textPrimary,
            }}
          >
            Search foods
          </RNText>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              borderRadius: 14,
              borderWidth: 1,
              borderColor: border,
              backgroundColor: inputBg,
              paddingHorizontal: 12,
              minHeight: 48,
            }}
          >
            <SearchIcon size={18} color={textMuted} />
            <TextInput
              value={query}
              onChangeText={(t) => {
                setQuery(t);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 220)}
              placeholder="Product name or brand"
              placeholderTextColor={textMuted}
              onSubmitEditing={() => void search()}
              returnKeyType="search"
              editable={!loading}
              style={{
                flex: 1,
                marginLeft: 8,
                color: textPrimary,
                fontSize: 16,
                paddingVertical: 10,
              }}
            />
            <Pressable
              onPress={() => {
                setVoiceDraft("");
                setVoiceModalOpen(true);
              }}
              accessibilityLabel="Voice or paste search"
              hitSlop={8}
              style={{ paddingLeft: 6 }}
            >
              <Mic size={20} color={textMuted} />
            </Pressable>
          </View>
          <Pressable
            onPress={() => void search()}
            disabled={searching || loading || !query.trim()}
            accessibilityRole="button"
            accessibilityLabel="Search"
            style={{
              backgroundColor: THEME.primary,
              borderRadius: 14,
              paddingHorizontal: 16,
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              opacity: searching || loading || !query.trim() ? 0.6 : 1,
            }}
          >
            {searching ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <RNText
                style={{ color: THEME.white, fontSize: 15, fontWeight: "700" }}
              >
                Search
              </RNText>
            )}
          </Pressable>
        </View>
      </View>

      {showDropdown ? (
        <View
          style={{
            marginHorizontal: 16,
            marginTop: 12,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: border,
            backgroundColor: cardBg,
            maxHeight: 280,
            overflow: "hidden",
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            style={{ maxHeight: 276 }}
          >
            {wordSuggestions.length > 0 ? (
              <View
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderBottomColor: border,
                }}
              >
                <RNText
                  style={{
                    color: textMuted,
                    fontSize: 11,
                    fontWeight: "700",
                    letterSpacing: 0.4,
                    marginBottom: 4,
                  }}
                >
                  SUGGESTIONS
                </RNText>
                {wordSuggestions.map((term) => (
                  <Pressable
                    key={term}
                    onPress={() => {
                      setQuery(term);
                      void search(term);
                    }}
                    style={{ paddingVertical: 9 }}
                  >
                    <RNText style={{ color: textPrimary, fontSize: 15 }}>
                      {term}
                    </RNText>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {recentFiltered.length > 0 ? (
              <View
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderBottomColor: border,
                }}
              >
                <RNText
                  style={{
                    color: textMuted,
                    fontSize: 11,
                    fontWeight: "700",
                    letterSpacing: 0.4,
                    marginBottom: 4,
                  }}
                >
                  RECENT
                </RNText>
                {recentFiltered.slice(0, 5).map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => void search(s)}
                    style={{ paddingVertical: 9 }}
                  >
                    <RNText style={{ color: textPrimary, fontSize: 15 }}>
                      {s}
                    </RNText>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {query.trim().length >= MIN_CHARS_FOR_SUGGEST ? (
              <View style={{ paddingVertical: 6 }}>
                <RNText
                  style={{
                    color: textMuted,
                    fontSize: 11,
                    fontWeight: "700",
                    letterSpacing: 0.4,
                    paddingHorizontal: 14,
                    paddingVertical: 6,
                  }}
                >
                  PRODUCTS
                </RNText>
                {suggesting ? (
                  <View style={{ paddingVertical: 18, alignItems: "center" }}>
                    <ActivityIndicator
                      size="small"
                      color={THEME.primaryBright}
                    />
                  </View>
                ) : suggestions.length === 0 ? (
                  <RNText
                    style={{
                      color: textMuted,
                      fontSize: 13,
                      paddingHorizontal: 14,
                      paddingBottom: 12,
                    }}
                  >
                    Tap Search to find products
                  </RNText>
                ) : (
                  suggestions.map((p, idx) => renderProductRow(p, idx))
                )}
              </View>
            ) : query.length >= 1 ? (
              <View style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
                <RNText style={{ color: textMuted, fontSize: 13 }}>
                  Type 2+ characters for product suggestions
                </RNText>
              </View>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      {loading ? (
        <View style={{ paddingVertical: 20, alignItems: "center" }}>
          <ActivityIndicator size="large" color={THEME.primaryBright} />
          <RNText style={{ color: textMuted, fontSize: 13, marginTop: 8 }}>
            Opening product…
          </RNText>
        </View>
      ) : null}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 14,
          paddingBottom: Math.max(insets.bottom, 16) + 8,
          flexGrow: 1,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {products.length > 0 ? (
          <>
            <RNText
              style={{
                color: textMuted,
                fontSize: 13,
                marginBottom: 8,
                fontWeight: "600",
              }}
            >
              {products.length} result{products.length === 1 ? "" : "s"}
            </RNText>
            <View
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: border,
                backgroundColor: cardBg,
                overflow: "hidden",
              }}
            >
              {products.map((p, i) => renderProductRow(p, i))}
            </View>
          </>
        ) : searching && query.trim() ? (
          <View style={{ paddingVertical: 40, alignItems: "center" }}>
            <ActivityIndicator size="large" color={THEME.primaryBright} />
            <RNText style={{ color: textMuted, marginTop: 12, fontSize: 14 }}>
              Searching…
            </RNText>
          </View>
        ) : hasSearched && !searching && query.trim() && !showSuggestions ? (
          <View
            style={{
              paddingVertical: 40,
              alignItems: "center",
              paddingHorizontal: 24,
            }}
          >
            <RNText
              style={{
                color: textMuted,
                fontSize: 15,
                textAlign: "center",
                lineHeight: 22,
              }}
            >
              No matches. Try another name or brand, or describe the label.
            </RNText>
            <Pressable
              onPress={() => router.push("/label")}
              accessibilityRole="button"
              accessibilityLabel="Describe the label instead"
              style={{
                marginTop: 16,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 12,
                backgroundColor: THEME.primary,
              }}
            >
              <RNText
                style={{ color: THEME.white, fontWeight: "700", fontSize: 14 }}
              >
                Describe instead
              </RNText>
            </Pressable>
          </View>
        ) : !searching && !query.trim() ? (
          <View
            style={{
              paddingVertical: 48,
              alignItems: "center",
              paddingHorizontal: 32,
            }}
          >
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: isDark
                  ? "rgba(34,197,94,0.14)"
                  : "rgba(21,128,61,0.1)",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 16,
              }}
            >
              <UtensilsCrossed size={28} color={THEME.primaryBright} />
            </View>
            <RNText
              style={{
                color: textPrimary,
                fontSize: 18,
                fontWeight: "700",
                marginBottom: 6,
                textAlign: "center",
              }}
            >
              Find a food
            </RNText>
            <RNText
              style={{
                color: textMuted,
                fontSize: 14,
                textAlign: "center",
                lineHeight: 20,
              }}
            >
              Search by product name or brand for a comparison score and
              personalized insights.
            </RNText>
          </View>
        ) : null}
      </ScrollView>

      <Modal visible={voiceModalOpen} transparent animationType="fade">
        <Pressable
          style={{
            flex: 1,
            justifyContent: "center",
            backgroundColor: "rgba(0,0,0,0.5)",
            paddingHorizontal: 24,
          }}
          onPress={() => setVoiceModalOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              borderRadius: 18,
              padding: 16,
              backgroundColor: cardBg,
              borderWidth: 1,
              borderColor: border,
            }}
          >
            <RNText
              style={{
                color: textPrimary,
                fontSize: 15,
                fontWeight: "600",
                marginBottom: 10,
              }}
            >
              Paste or type what you said
            </RNText>
            <TextInput
              value={voiceDraft}
              onChangeText={setVoiceDraft}
              placeholder="e.g. from voice dictation"
              placeholderTextColor={textMuted}
              style={{
                borderRadius: 12,
                borderWidth: 1,
                borderColor: border,
                backgroundColor: inputBg,
                paddingHorizontal: 12,
                paddingVertical: 10,
                color: textPrimary,
                fontSize: 15,
              }}
            />
            <View
              style={{
                marginTop: 14,
                flexDirection: "row",
                justifyContent: "flex-end",
                gap: 16,
              }}
            >
              <Pressable onPress={() => setVoiceModalOpen(false)}>
                <RNText style={{ color: textMuted, fontSize: 15 }}>
                  Cancel
                </RNText>
              </Pressable>
              <Pressable
                onPress={() => {
                  const t = voiceDraft.trim();
                  if (t) void search(t);
                  setVoiceModalOpen(false);
                }}
                style={{
                  backgroundColor: THEME.primary,
                  borderRadius: 10,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                }}
              >
                <RNText
                  style={{
                    color: THEME.white,
                    fontSize: 15,
                    fontWeight: "600",
                  }}
                >
                  Search
                </RNText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
