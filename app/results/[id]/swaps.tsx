import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowRight,
  ExternalLink,
  Lightbulb,
  RefreshCw,
} from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Pressable,
  Text as RNText,
  useColorScheme,
  View,
} from "react-native";
import { FoodAssistantChat } from "@/components/food-assistant-chat";
import { ScoreBadge } from "@/components/graphics/score-badge";
import { ProFeaturePaywall } from "@/components/pro-feature-paywall";
import { ResultHeader } from "@/components/result-header";
import { ResultIntro, ResultPage } from "@/components/result-screen";
import { SproutHeroLoader } from "@/components/sprout-hero-loader";
import {
  GreenHero,
  IconBadge,
  SurfaceCard,
  useSurface,
} from "@/components/ui-surface";
import {
  buyQueryFromProduct,
  buyQueryFromSuggestion,
  isPurchasableSwapSuggestion,
  promptBuyWhere,
} from "@/lib/buy-links";
import { getDisplayBrand, getDisplayProductName } from "@/lib/product-display";
import { useSubscription } from "@/lib/revenuecat";
import { addToScanHistory, getHealthProfile } from "@/lib/storage";
import {
  fetchCandidatesForSwapTip,
  findProductForSwapTip,
  getLocalSwapTips,
  hydrateProductForSwapNavigation,
  type LocalSwapTip,
  makeSwapScanResult,
  pickSwapProductFromCandidates,
} from "@/lib/swaps";
import { THEME } from "@/lib/theme";
import { useScanResult } from "@/lib/use-scan-result";
import type { ProductResult } from "@/types/food";

function BuyButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Buy this product"
      hitSlop={8}
      onPress={(e) => {
        // Avoid triggering parent row press when nested.
        e?.stopPropagation?.();
        onPress();
      }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 10,
        backgroundColor: THEME.primary,
      }}
    >
      <ExternalLink size={13} color="#fff" />
      <RNText style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}>
        Buy
      </RNText>
    </Pressable>
  );
}

interface RecommendedProduct {
  product: ProductResult;
  score: number;
  label: string;
  tipSuggestion: string;
}

/** One row per swap tip: catalog match when found, else the tip text (opens search). */
type AlternativeRow = {
  tip: LocalSwapTip;
  productRec: RecommendedProduct | null;
};

export default function SwapsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const isDark = useColorScheme() === "dark";
  const { textPrimary, textMuted, border, inputBg } = useSurface(isDark);
  const {
    isPro,
    showPaywall,
    restorePurchases,
    refresh: refreshSubscription,
  } = useSubscription();
  const { result, loading } = useScanResult(id);

  const openSwapProductResult = React.useCallback(
    async (product: ProductResult) => {
      const p = await getHealthProfile();
      const hydrated = await hydrateProductForSwapNavigation(product);
      const scan = makeSwapScanResult(hydrated, p);
      await addToScanHistory(scan);
      const path = `/results/${encodeURIComponent(scan.id)}`;
      requestAnimationFrame(() => {
        router.push(path);
      });
    },
    [router],
  );

  useFocusEffect(
    React.useCallback(() => {
      refreshSubscription();
    }, [refreshSubscription]),
  );
  const [profile, setProfile] = React.useState<Awaited<
    ReturnType<typeof getHealthProfile>
  > | null>(null);
  const [chatOpen, setChatOpen] = React.useState(false);
  const [localTips, setLocalTips] = React.useState<LocalSwapTip[]>([]);
  const [recommended, setRecommended] = React.useState<RecommendedProduct[]>(
    [],
  );
  const [loadingRecs, setLoadingRecs] = React.useState(true);
  /** Tip row key while resolving catalog product for navigation */
  const [openingTipKey, setOpeningTipKey] = React.useState<string | null>(null);

  React.useEffect(() => {
    getHealthProfile().then(setProfile);
  }, []);

  React.useEffect(() => {
    if (!result) return;
    setLocalTips(getLocalSwapTips(result.product));
  }, [result]);

  React.useEffect(() => {
    if (!result) {
      setLoadingRecs(false);
      return;
    }
    if (localTips.length === 0) {
      setLoadingRecs(false);
      return;
    }
    const sourceProduct = result.product;
    let mounted = true;
    setLoadingRecs(true);

    const timeout = setTimeout(() => {
      if (mounted) setLoadingRecs(false);
    }, 12_000);

    (async () => {
      try {
        const p = await getHealthProfile();
        const seen = new Set<string>();
        const recs: RecommendedProduct[] = [];

        for (const tip of localTips.slice(0, 4)) {
          if (!mounted) break;
          try {
            const merged = await fetchCandidatesForSwapTip(
              sourceProduct,
              tip,
              p,
            );
            const picked = pickSwapProductFromCandidates(
              sourceProduct,
              tip,
              merged,
              seen,
              p,
            );
            if (picked?.product.code) {
              seen.add(picked.product.code);
              recs.push({
                product: picked.product,
                score: picked.score,
                label: picked.label,
                tipSuggestion: tip.suggestion,
              });
            }
          } catch {
            /* skip this tip */
          }
        }

        if (mounted) {
          setRecommended(recs);
          setLoadingRecs(false);
          clearTimeout(timeout);
        }
      } catch {
        if (mounted) setLoadingRecs(false);
        clearTimeout(timeout);
      }
    })();

    return () => {
      mounted = false;
      clearTimeout(timeout);
    };
  }, [localTips, result]);

  const alternativeRows = React.useMemo((): AlternativeRow[] => {
    if (localTips.length === 0) return [];
    const bySuggestion = new Map<string, RecommendedProduct>();
    for (const r of recommended) {
      bySuggestion.set(r.tipSuggestion, r);
    }
    return localTips.slice(0, 4).map((tip) => ({
      tip,
      productRec: bySuggestion.get(tip.suggestion) ?? null,
    }));
  }, [localTips, recommended]);

  if (loading) {
    return <ResultPage loading header={null} />;
  }
  if (!result) {
    return <ResultPage notFound onBack={() => router.back()} header={null} />;
  }

  if (!isPro) {
    return (
      <ProFeaturePaywall
        title="Smarter swaps"
        subtitle="Find healthier alternatives that fit this product and your goals."
        icon={RefreshCw}
        benefits={[
          "Better product alternatives nearby",
          "Clear swap tips for this item",
          "Guidance matched to your health profile",
        ]}
        onClose={() => router.back()}
        onUnlock={async () => {
          await showPaywall();
          await refreshSubscription();
        }}
        onRestore={async () => {
          await restorePurchases();
          await refreshSubscription();
        }}
      />
    );
  }

  const showLoadingHero = loadingRecs && localTips.length > 0;
  const showEmptyHero = !loadingRecs && alternativeRows.length === 0;

  return (
    <>
      <ResultPage
        header={
          <ResultHeader
            display={result}
            title="Smarter swaps"
            onChatOpen={() => setChatOpen(true)}
          />
        }
      >
        <ResultIntro
          title="Healthier swaps"
          subtitle="Similar options with better scores, plus tips for this product."
        />

        <SurfaceCard isDark={isDark}>
          <RNText
            style={{
              color: textPrimary,
              fontSize: 16,
              fontWeight: "700",
            }}
          >
            Healthier alternatives
          </RNText>
          <RNText
            style={{
              color: textMuted,
              fontSize: 13,
              marginTop: 4,
              lineHeight: 18,
            }}
          >
            Tap a row to open that product. We look it up in the database first;
            if it is not found, we open search.
          </RNText>

          <View style={{ marginTop: 14, gap: 10 }}>
            {showLoadingHero ? (
              <View style={{ marginTop: 4 }}>
                <SproutHeroLoader
                  height={140}
                  size={64}
                  label="Finding products…"
                />
                <RNText
                  style={{
                    color: textMuted,
                    fontSize: 13,
                    lineHeight: 18,
                    marginTop: 8,
                  }}
                >
                  Matching swap tips to catalog alternatives.
                </RNText>
              </View>
            ) : null}

            {showEmptyHero ? (
              <GreenHero isDark={isDark} icon={RefreshCw} minHeight={120}>
                <View>
                  <RNText
                    style={{
                      color: THEME.white,
                      fontSize: 16,
                      fontWeight: "700",
                    }}
                  >
                    No swap suggestions
                  </RNText>
                  <RNText
                    style={{
                      color: "rgba(255,255,255,0.8)",
                      fontSize: 13,
                      marginTop: 6,
                      lineHeight: 18,
                    }}
                  >
                    We don’t have healthier alternatives for this product yet.
                  </RNText>
                </View>
              </GreenHero>
            ) : null}

            {!loadingRecs &&
              alternativeRows.map(({ tip, productRec: rec }, idx) =>
                rec ? (
                  <View
                    key={rec.product.code}
                    style={{
                      padding: 14,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: border,
                      backgroundColor: inputBg,
                      gap: 12,
                    }}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${getDisplayProductName(rec.product)}`}
                      onPress={() => openSwapProductResult(rec.product)}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <RNText
                          style={{
                            color: textPrimary,
                            fontSize: 15,
                            fontWeight: "600",
                          }}
                          numberOfLines={2}
                          ellipsizeMode="tail"
                        >
                          {getDisplayProductName(rec.product)}
                        </RNText>
                        <RNText
                          style={{
                            color: textMuted,
                            fontSize: 12,
                            marginTop: 2,
                          }}
                          numberOfLines={1}
                        >
                          {getDisplayBrand(rec.product) ?? ""}
                        </RNText>
                        <RNText
                          style={{
                            color: textMuted,
                            fontSize: 11,
                            marginTop: 6,
                            lineHeight: 16,
                          }}
                          numberOfLines={2}
                        >
                          For: {rec.tipSuggestion}
                        </RNText>
                      </View>
                      <ScoreBadge score={rec.score} isDark={isDark} size={46} />
                      <ArrowRight size={16} color={textMuted} />
                    </Pressable>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "flex-end",
                      }}
                    >
                      <BuyButton
                        onPress={() =>
                          promptBuyWhere(
                            buyQueryFromProduct(rec.product),
                            profile?.countryCode,
                          )
                        }
                      />
                    </View>
                  </View>
                ) : (
                  <View
                    key={`tip-fallback-${idx}-${tip.suggestion}`}
                    style={{
                      padding: 14,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: border,
                      backgroundColor: inputBg,
                      gap: 12,
                      opacity:
                        openingTipKey !== null && openingTipKey !== `tip-${idx}`
                          ? 0.55
                          : 1,
                    }}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Search for ${tip.suggestion}`}
                      disabled={openingTipKey !== null}
                      onPress={async () => {
                        if (!result) return;
                        const rowKey = `tip-${idx}`;
                        setOpeningTipKey(rowKey);
                        try {
                          const p = await getHealthProfile();
                          const found = await findProductForSwapTip(
                            result.product,
                            tip,
                            p,
                          );
                          if (found) {
                            await openSwapProductResult(found.product);
                            return;
                          }
                          router.push({
                            pathname: "/search",
                            params: { q: tip.suggestion },
                          });
                        } finally {
                          setOpeningTipKey(null);
                        }
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <RNText
                          style={{
                            color: textPrimary,
                            fontSize: 15,
                            fontWeight: "600",
                          }}
                          numberOfLines={2}
                          ellipsizeMode="tail"
                        >
                          {tip.suggestion}
                        </RNText>
                        <RNText
                          style={{
                            color: textMuted,
                            fontSize: 11,
                            marginTop: 6,
                            lineHeight: 16,
                          }}
                          numberOfLines={3}
                        >
                          {tip.reason}
                        </RNText>
                      </View>
                      {openingTipKey === `tip-${idx}` ? (
                        <ActivityIndicator
                          size="small"
                          color={THEME.primaryBright}
                        />
                      ) : (
                        <ArrowRight size={16} color={textMuted} />
                      )}
                    </Pressable>
                    {isPurchasableSwapSuggestion(tip.suggestion) ? (
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "flex-end",
                        }}
                      >
                        <BuyButton
                          onPress={() =>
                            promptBuyWhere(
                              buyQueryFromSuggestion(tip.suggestion),
                              profile?.countryCode,
                            )
                          }
                        />
                      </View>
                    ) : null}
                  </View>
                ),
              )}
          </View>
        </SurfaceCard>

        {localTips.length > 0 ? (
          <SurfaceCard isDark={isDark}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <IconBadge icon={Lightbulb} isDark={isDark} />
              <View style={{ flex: 1 }}>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  Swap tips
                </RNText>
                <RNText
                  style={{ color: textMuted, fontSize: 13, marginTop: 2 }}
                >
                  Why these are better choices
                </RNText>
              </View>
            </View>
            <View style={{ marginTop: 14, gap: 10 }}>
              {localTips.map((tip, i) => (
                <View
                  key={`${tip.suggestion}-${i}`}
                  style={{
                    padding: 14,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: border,
                    backgroundColor: inputBg,
                  }}
                >
                  <RNText
                    style={{
                      color: THEME.primaryBright,
                      fontSize: 11,
                      fontWeight: "700",
                      textTransform: "uppercase",
                      letterSpacing: 0.5,
                    }}
                  >
                    {tip.original}
                  </RNText>
                  <RNText
                    style={{
                      color: textPrimary,
                      fontSize: 14,
                      fontWeight: "600",
                      marginTop: 6,
                    }}
                  >
                    → {tip.suggestion}
                  </RNText>
                  <RNText
                    style={{
                      color: textMuted,
                      fontSize: 12,
                      marginTop: 6,
                      lineHeight: 17,
                    }}
                  >
                    {tip.reason}
                  </RNText>
                  {isPurchasableSwapSuggestion(tip.suggestion) ? (
                    <View
                      style={{
                        marginTop: 10,
                        flexDirection: "row",
                        justifyContent: "flex-end",
                      }}
                    >
                      <BuyButton
                        onPress={() =>
                          promptBuyWhere(
                            buyQueryFromSuggestion(tip.suggestion),
                            profile?.countryCode,
                          )
                        }
                      />
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          </SurfaceCard>
        ) : null}
      </ResultPage>
      <FoodAssistantChat
        visible={chatOpen}
        onClose={() => setChatOpen(false)}
        product={result.product}
        analysis={result.analysis ?? undefined}
        profile={profile}
      />
    </>
  );
}
