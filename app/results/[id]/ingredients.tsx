import { useLocalSearchParams, useRouter } from "expo-router";
import { List } from "lucide-react-native";
import * as React from "react";
import { Text as RNText, useColorScheme, View } from "react-native";
import { FoodAssistantChat } from "@/components/food-assistant-chat";
import { IngredientsDropdown } from "@/components/ingredients-dropdown";
import { ResultHeader } from "@/components/result-header";
import { ResultIntro, ResultPage } from "@/components/result-screen";
import { IconBadge, SurfaceCard, useSurface } from "@/components/ui-surface";
import { confidenceLabel } from "@/lib/confidence-label";
import {
  getDisplayIngredientsFromProduct,
  getIngredientDetail,
} from "@/lib/ingredients";
import { lookupProductOnline } from "@/lib/lookup-product-online";
import { isScannedMeal } from "@/lib/scan-display";
import { getHealthProfile } from "@/lib/storage";
import { useScanResult } from "@/lib/use-scan-result";
import type { ProductResult } from "@/types/food";

export default function IngredientsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const isDark = useColorScheme() === "dark";
  const { textPrimary, textMuted, divider } = useSurface(isDark);
  const { result, loading } = useScanResult(id);
  const [profile, setProfile] =
    React.useState<Awaited<ReturnType<typeof getHealthProfile>>>(null);

  const [chatOpen, setChatOpen] = React.useState(false);
  const [enrichedProduct, setEnrichedProduct] =
    React.useState<ProductResult | null>(null);
  const [fetchingEnriched, setFetchingEnriched] = React.useState(false);

  React.useEffect(() => {
    getHealthProfile().then(setProfile);
  }, []);

  React.useEffect(() => {
    if (!result || !result.product) return;
    const { raw } = getDisplayIngredientsFromProduct(result.product);
    if (raw.length > 0) return;
    const q = [result.product.product_name, result.product.brands]
      .filter(Boolean)
      .join(" ")
      .trim();
    if (!q) return;
    setFetchingEnriched(true);
    lookupProductOnline(q)
      .then((p) => p && setEnrichedProduct(p))
      .finally(() => setFetchingEnriched(false));
  }, [result]);

  const productToUse = React.useMemo(() => {
    if (enrichedProduct) {
      const { raw } = getDisplayIngredientsFromProduct(enrichedProduct);
      if (raw.length > 0) return enrichedProduct;
    }
    return result?.product ?? null;
  }, [result?.product, enrichedProduct]);

  if (loading) {
    return <ResultPage loading header={null} />;
  }
  if (!result) {
    return <ResultPage notFound onBack={() => router.back()} header={null} />;
  }

  const { raw: ingredientsRaw, display: ingredients } =
    getDisplayIngredientsFromProduct(productToUse ?? result.product);
  const mealScan = isScannedMeal(result);
  const mealLines = result.mealIngredients ?? [];

  return (
    <>
      <ResultPage
        header={
          <ResultHeader
            display={result}
            title="Ingredients"
            onChatOpen={() => setChatOpen(true)}
          />
        }
      >
        <ResultIntro
          title="Ingredients"
          subtitle="Plain-language list from product data or your meal scan."
        />

        {mealScan && mealLines.length > 0 ? (
          <SurfaceCard isDark={isDark}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                marginBottom: 4,
              }}
            >
              <IconBadge icon={List} isDark={isDark} />
              <View style={{ flex: 1 }}>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  Your ingredients
                </RNText>
                <RNText
                  style={{ color: textMuted, fontSize: 13, marginTop: 2 }}
                >
                  Lines from your AI scan and confirm step — not a packaged
                  product ingredient list.
                </RNText>
              </View>
            </View>
            <View style={{ marginTop: 14 }}>
              {mealLines.map((line, idx) => (
                <View
                  key={`${line.name}-${idx}`}
                  style={{
                    paddingVertical: 14,
                    borderTopWidth: idx > 0 ? 1 : 0,
                    borderTopColor: divider,
                  }}
                >
                  <RNText
                    style={{
                      color: textPrimary,
                      fontSize: 15,
                      fontWeight: "600",
                    }}
                  >
                    {line.name}
                  </RNText>
                  <View
                    style={{
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 10,
                      marginTop: 6,
                    }}
                  >
                    {line.portion ? (
                      <RNText style={{ color: textMuted, fontSize: 13 }}>
                        {line.portion}
                      </RNText>
                    ) : null}
                    {line.confidence != null ? (
                      <RNText style={{ color: textMuted, fontSize: 13 }}>
                        {line.confidence}% · {confidenceLabel(line.confidence)}
                      </RNText>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          </SurfaceCard>
        ) : ingredients.length > 0 ? (
          <SurfaceCard isDark={isDark}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                marginBottom: 4,
              }}
            >
              <IconBadge icon={List} isDark={isDark} />
              <View style={{ flex: 1 }}>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  Ingredients
                </RNText>
                <RNText
                  style={{ color: textMuted, fontSize: 13, marginTop: 2 }}
                >
                  From product data; check the package for the official list.
                </RNText>
              </View>
            </View>
            <View style={{ marginTop: 14 }}>
              <IngredientsDropdown
                ingredients={ingredients}
                ingredientsRaw={ingredientsRaw}
                getDetail={getIngredientDetail}
                isDark={isDark}
                profile={profile}
              />
            </View>
          </SurfaceCard>
        ) : (
          <SurfaceCard
            isDark={isDark}
            style={{ paddingVertical: 28, alignItems: "center" }}
          >
            <List
              size={44}
              color={isDark ? "#525252" : "#94a3b8"}
              strokeWidth={1.5}
            />
            {fetchingEnriched ? (
              <RNText
                style={{
                  color: textMuted,
                  fontSize: 14,
                  textAlign: "center",
                  marginTop: 14,
                }}
              >
                Looking up ingredients…
              </RNText>
            ) : (
              <RNText
                style={{
                  color: textMuted,
                  fontSize: 14,
                  textAlign: "center",
                  marginTop: 14,
                  lineHeight: 20,
                  paddingHorizontal: 8,
                }}
              >
                No ingredients data available. Scan the barcode or add them on
                the label screen for full details.
              </RNText>
            )}
          </SurfaceCard>
        )}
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
