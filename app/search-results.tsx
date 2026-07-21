import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, ChevronRight } from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Pressable,
  Text as RNText,
  ScrollView,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getDisplayBrand, getDisplayProductName } from "@/lib/product-display";
import { analyzeProduct } from "@/lib/scoring";
import {
  enrichProduct,
  searchProductsUnified,
} from "@/lib/search-products-online";
import { getLastSearchResults } from "@/lib/search-results-store";
import { addToScanHistory, getHealthProfile } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import type { ProductResult, ScanResult } from "@/types/food";

function kcalFor(product: ProductResult): number | null {
  const n = product.nutriments;
  if (!n) return null;
  const v = n["energy-kcal_100g"] ?? n.energy;
  return v != null && Number.isFinite(v) ? Math.round(v) : null;
}

export default function SearchResultsScreen() {
  const router = useRouter();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const [products, setProducts] = React.useState<ProductResult[]>(() =>
    getLastSearchResults(),
  );
  const [loading, setLoading] = React.useState(false);
  const [selecting, setSelecting] = React.useState(false);

  const pageBg = isDark ? THEME.darkBg : THEME.bgLight;
  const cardBg = isDark ? "#121a14" : THEME.white;
  const border = isDark ? "#243328" : THEME.borderLight;
  const textPrimary = isDark ? "#f4f4f5" : THEME.darkGrey;
  const textMuted = isDark ? "#a1a1aa" : THEME.mutedGrey;

  const query = typeof q === "string" ? decodeURIComponent(q || "").trim() : "";

  React.useEffect(() => {
    if (products.length > 0) return;
    if (!query) {
      setProducts([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getHealthProfile()
      .then((profile) =>
        searchProductsUnified(query, {
          pageSize: 30,
          countryCode: profile?.countryCode,
        }),
      )
      .then((list) => {
        if (!cancelled) setProducts(list);
      })
      .catch(() => {
        if (!cancelled) setProducts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, products.length]);

  const onSelectProduct = async (product: ProductResult) => {
    setSelecting(true);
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
      setSelecting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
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
        <View style={{ flexDirection: "row", alignItems: "center" }}>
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
          <View style={{ flex: 1, marginLeft: 4 }}>
            <RNText
              style={{ fontSize: 18, fontWeight: "700", color: textPrimary }}
              numberOfLines={1}
            >
              Pick a product
            </RNText>
            {query ? (
              <RNText
                style={{ color: textMuted, fontSize: 13, marginTop: 1 }}
                numberOfLines={1}
              >
                Results for &quot;{query}&quot;
              </RNText>
            ) : null}
          </View>
        </View>
      </View>

      {loading ? (
        <View style={{ paddingVertical: 48, alignItems: "center" }}>
          <ActivityIndicator size="large" color={THEME.primaryBright} />
          <RNText style={{ color: textMuted, fontSize: 14, marginTop: 12 }}>
            Searching…
          </RNText>
        </View>
      ) : products.length === 0 ? (
        <View
          style={{
            paddingVertical: 48,
            alignItems: "center",
            paddingHorizontal: 24,
            gap: 16,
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
            No matches for that search. Try another term or check your
            connection.
          </RNText>
          <Pressable
            onPress={() => router.back()}
            style={{
              borderRadius: 14,
              borderWidth: 1,
              borderColor: border,
              paddingHorizontal: 16,
              paddingVertical: 12,
            }}
          >
            <RNText
              style={{ color: textPrimary, fontSize: 15, fontWeight: "600" }}
            >
              Back to search
            </RNText>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
          }}
          keyboardShouldPersistTaps="handled"
        >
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
            {products.map((item, index) => {
              const brand = getDisplayBrand(item);
              const kcal = kcalFor(item);
              return (
                <Pressable
                  key={item.code}
                  onPress={() => void onSelectProduct(item)}
                  disabled={selecting}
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
                    opacity: selecting ? 0.6 : 1,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <RNText
                      style={{
                        color: textPrimary,
                        fontSize: 15,
                        fontWeight: "600",
                      }}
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
                        style={{
                          color: textMuted,
                          fontSize: 12,
                          fontWeight: "600",
                        }}
                      >
                        {kcal} kcal
                      </RNText>
                    </View>
                  ) : null}
                  <ChevronRight size={16} color={textMuted} />
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}

      {selecting ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0,0,0,0.35)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ActivityIndicator size="large" color={THEME.primaryBright} />
          <RNText style={{ color: "#fff", fontSize: 14, marginTop: 10 }}>
            Opening product…
          </RNText>
        </View>
      ) : null}
    </View>
  );
}
