import { useFocusEffect } from "@react-navigation/native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ChefHat,
  ChevronRight,
  Crown,
  Flame,
  HeartPulse,
  List,
  MessageCircle,
  RefreshCw,
  Share2,
  Star,
  TrendingUp,
  UserRound,
  UtensilsCrossed,
} from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  Text as RNText,
  ScrollView,
  Share,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FoodAssistantChat } from "@/components/food-assistant-chat";
import { ScoreGauge } from "@/components/graphics/score-gauge";
import { SubscoreBars } from "@/components/graphics/subscore-bars";
import { ShoppingListButton } from "@/components/shopping-list-button";
import { Button } from "@/components/ui/button.native";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { confidenceLabel } from "@/lib/confidence-label";
import { getContextNote, getScanContext } from "@/lib/context-aware";
import { getPreferredStoreChain } from "@/lib/preferred-store";
import { getDisplayProductName } from "@/lib/product-display";
import { getProfileExplainedScore } from "@/lib/profile-explained-score";
import { getResultAction } from "@/lib/result-action";
import { useSubscription } from "@/lib/revenuecat";
import {
  getScanResultSubtitle,
  getScanResultTitle,
  isScannedMeal,
} from "@/lib/scan-display";
import { scoreBandLabel, scorePalette } from "@/lib/score-style";
import { analyzeProduct } from "@/lib/scoring";
import {
  addFavorite,
  getFavoriteNote,
  getHealthProfile,
  hasMinimumProfile,
  isFavorite,
  removeFavorite,
  setFavoriteNote,
  updateScanResult,
} from "@/lib/storage";
import type { StoreChain } from "@/lib/store-chains";
import { THEME } from "@/lib/theme";
import { useScanResult } from "@/lib/use-scan-result";
import type { HealthProfile, MealType, ScanResult } from "@/types/food";

const PRO_SECTIONS = new Set(["health", "swaps"]);

type SectionItem = {
  key: string;
  label: string;
  description: string;
  route: string;
  Icon: typeof TrendingUp;
};

const SECTION_ITEMS: SectionItem[] = [
  {
    key: "drivers",
    label: "Top drivers",
    description: "What raised or lowered the score",
    route: "drivers",
    Icon: TrendingUp,
  },
  {
    key: "health",
    label: "Profile notes",
    description: "Educational relevance for your profile",
    route: "health",
    Icon: HeartPulse,
  },
  {
    key: "diet",
    label: "Diet fit",
    description: "How it matches your preferences",
    route: "diet",
    Icon: UtensilsCrossed,
  },
  {
    key: "nutrition",
    label: "Nutrition",
    description: "Calories, sugar, sodium, and more",
    route: "nutrition",
    Icon: Flame,
  },
  {
    key: "ingredients",
    label: "Ingredients",
    description: "Plain-language ingredient list",
    route: "ingredients",
    Icon: List,
  },
  {
    key: "exposure",
    label: "Exposure",
    description: "Additives and long-term patterns",
    route: "exposure",
    Icon: BarChart3,
  },
  {
    key: "swaps",
    label: "Better matches",
    description: "Closer comparison options — store brands when known",
    route: "swaps",
    Icon: RefreshCw,
  },
];

/** Compact macro summary — home-style tiles. */
function MacroStrip({
  nutriments,
  isDark,
}: {
  nutriments: NonNullable<ScanResult["product"]["nutriments"]>;
  isDark: boolean;
}) {
  const kcal = nutriments["energy-kcal_100g"] ?? nutriments.energy;
  const items: { label: string; value: string }[] = [];
  if (kcal != null) items.push({ label: "kcal", value: `${Math.round(kcal)}` });
  const protein = nutriments.proteins_100g ?? nutriments.proteins;
  if (protein != null)
    items.push({ label: "protein", value: `${Math.round(protein)}g` });
  const carbs = nutriments.carbohydrates_100g ?? nutriments.carbohydrates;
  if (carbs != null)
    items.push({ label: "carbs", value: `${Math.round(carbs)}g` });
  const fat = nutriments.fat_100g ?? nutriments.fat;
  if (fat != null) items.push({ label: "fat", value: `${Math.round(fat)}g` });
  if (items.length === 0) return null;

  const border = isDark ? "#243328" : THEME.borderLight;
  const cardBg = isDark ? "#121a14" : THEME.white;
  const textPrimary = isDark ? "#f4f4f5" : THEME.darkGrey;
  const textMuted = isDark ? "#a1a1aa" : THEME.mutedGrey;

  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {items.map((item) => (
        <View
          key={item.label}
          style={{
            flex: 1,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: border,
            backgroundColor: cardBg,
            paddingVertical: 12,
            paddingHorizontal: 6,
            alignItems: "center",
            minHeight: 64,
            justifyContent: "center",
          }}
        >
          <RNText
            style={{
              fontSize: 16,
              fontWeight: "800",
              color: textPrimary,
              letterSpacing: -0.3,
            }}
          >
            {item.value}
          </RNText>
          <RNText style={{ color: textMuted, fontSize: 11, marginTop: 3 }}>
            {item.label}
          </RNText>
        </View>
      ))}
    </View>
  );
}

export default function ResultIndexScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const textWhite = isDark ? { color: "#ffffff" as const } : undefined;
  const textMuted = isDark ? { color: "#a1a1aa" as const } : undefined;
  const iconColor = isDark ? "#ffffff" : "#111827";
  const insets = useSafeAreaInsets();
  const headerRowHeight = 44;
  const headerHeight = headerRowHeight;

  const { result, loading } = useScanResult(id);
  const {
    isPro,
    showPaywall,
    refresh: refreshSubscription,
  } = useSubscription();
  const [storeChain, setStoreChain] = React.useState<StoreChain | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      refreshSubscription();
    }, [refreshSubscription]),
  );
  const [display, setDisplay] = React.useState<ScanResult | null>(null);
  const [fav, setFav] = React.useState(false);
  const [favoriteNote, setFavoriteNoteState] = React.useState("");
  const [profileExists, setProfileExists] = React.useState<boolean | null>(
    null,
  );
  const [profile, setProfile] = React.useState<HealthProfile | null>(null);
  const [chatOpen, setChatOpen] = React.useState(false);
  const [contextNote, setContextNote] = React.useState<string | null>(null);
  const [imageExpanded, setImageExpanded] = React.useState(false);

  React.useEffect(() => {
    setDisplay(result);
  }, [result]);

  React.useEffect(() => {
    // Reset contextual UI whenever a different result route is opened.
    void id;
    setChatOpen(false);
  }, [id]);

  React.useEffect(() => {
    if (!result) return;
    let mounted = true;
    (async () => {
      const p = await getHealthProfile();
      if (!mounted) return;
      setProfile(p);
      setProfileExists(hasMinimumProfile(p));
      const nextAnalysis = analyzeProduct(p, result.product);
      const same =
        JSON.stringify(result.analysis ?? null) ===
        JSON.stringify(nextAnalysis);
      if (same) return;
      const next: ScanResult = {
        ...result,
        analysis: nextAnalysis,
        healthRisks: nextAnalysis.healthRisks,
      };
      setDisplay(next);
      updateScanResult(next).catch(() => {});
    })();
    return () => {
      mounted = false;
    };
  }, [result]);

  React.useEffect(() => {
    if (!id) return;
    isFavorite(id).then(setFav);
  }, [id]);

  React.useEffect(() => {
    getPreferredStoreChain().then(setStoreChain);
  }, []);

  React.useEffect(() => {
    if (!display?.id || !fav) {
      setFavoriteNoteState("");
      return;
    }
    getFavoriteNote(display.id).then(setFavoriteNoteState);
  }, [display?.id, fav]);

  const displayId = display?.id;
  const displayMealType = display?.mealType;
  const displayTimestamp = display?.timestamp;

  React.useEffect(() => {
    if (!displayId || displayTimestamp == null) return;
    let mounted = true;
    (async () => {
      const [ctx, p] = await Promise.all([
        getScanContext(displayMealType, displayTimestamp),
        getHealthProfile(),
      ]);
      if (!mounted) return;
      setContextNote(getContextNote(ctx, p));
    })();
    return () => {
      mounted = false;
    };
  }, [displayId, displayMealType, displayTimestamp]);

  const toggleFavorite = async () => {
    if (!display) return;
    if (fav) {
      await removeFavorite(display.id);
      setFav(false);
    } else {
      await addFavorite(display);
      setFav(true);
    }
  };

  if (loading) {
    return (
      <View
        className="flex-1 items-center justify-center bg-background"
        style={isDark ? { backgroundColor: "#000000" } : undefined}
      >
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!display) {
    return (
      <View
        className="flex-1 items-center justify-center bg-background p-4"
        style={isDark ? { backgroundColor: "#000000" } : undefined}
      >
        <Text className="text-center text-muted-foreground" style={textMuted}>
          Result not found.
        </Text>
        <Button
          className="mt-4"
          onPress={() => router.back()}
          style={
            isDark ? { borderWidth: 1, borderColor: "#525252" } : undefined
          }
        >
          <Text className="text-primary-foreground">Back</Text>
        </Button>
      </View>
    );
  }

  const { product } = display;
  const analysis = display.analysis;
  const scannedMeal = isScannedMeal(display);
  const mealConfidenceValues = (display.mealIngredients ?? [])
    .map((ingredient) => ingredient.confidence)
    .filter((confidence): confidence is number => confidence != null);
  const mealConfidence =
    mealConfidenceValues.length > 0
      ? Math.round(
          mealConfidenceValues.reduce((sum, value) => sum + value, 0) /
            mealConfidenceValues.length,
        )
      : null;
  const heroTitle = getScanResultTitle(display);
  const heroSubtitle = getScanResultSubtitle(display);
  const expandImageUri = scannedMeal
    ? (display.mealPhotoUri ??
      product.image_url ??
      product.image_small_url ??
      undefined)
    : (product.image_url ?? product.image_small_url ?? undefined);

  const shareMessage = () => {
    const score = analysis?.overallScore ?? 0;
    if (scannedMeal && display.mealIngredients?.length) {
      const lines = display.mealIngredients
        .map((i) => `• ${i.name}${i.portion ? ` (${i.portion})` : ""}`)
        .join("\n");
      return `${heroTitle}\nFoodScan comparison score: ${score}/100\n\n${lines}\n\nAlgorithmic estimate—not a clinical health grade.`;
    }
    return `${getDisplayProductName(product)} — FoodScan comparison score: ${score}/100. Algorithmic comparison—not a clinical health grade.`;
  };

  return (
    <View
      className="flex-1 bg-[#F3FBF7] dark:bg-background"
      style={isDark ? { backgroundColor: "#000000" } : undefined}
    >
      <View
        className="bg-card px-4"
        style={{
          height: headerHeight,
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 20,
          shadowColor: "#000",
          shadowOpacity: 0.06,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 3 },
          elevation: 2,
          justifyContent: "center",
        }}
      >
        <View
          className="flex-row items-center justify-between"
          style={{ height: headerRowHeight }}
        >
          <Button
            variant="ghost"
            size="icon"
            onPress={() => router.back()}
            accessibilityLabel="Go back"
          >
            <ArrowLeft size={20} color={iconColor} />
          </Button>
          <View className="flex-1" />
          <View className="flex-row items-center">
            <Button
              variant="ghost"
              size="icon"
              onPress={() =>
                router.push({
                  pathname: "/reaction",
                  params: { scanId: display.id },
                })
              }
              accessibilityLabel="Log a body reaction"
            >
              <HeartPulse size={20} color={THEME.primaryBright} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onPress={() => {
                Share.share({
                  message: shareMessage(),
                  title: "FoodScan result",
                });
              }}
              accessibilityLabel="Share result"
            >
              <Share2 size={20} color={iconColor} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onPress={() => void toggleFavorite()}
              accessibilityLabel={
                fav ? "Remove from favorites" : "Save to favorites"
              }
            >
              <Star
                size={20}
                color={fav ? THEME.primaryBright : iconColor}
                fill={fav ? THEME.primaryBright : "transparent"}
              />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onPress={() => setChatOpen(true)}
              accessibilityLabel="Ask about this food"
            >
              <MessageCircle size={20} color={iconColor} />
            </Button>
          </View>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 24,
          paddingTop: headerHeight + 4,
        }}
      >
        {/* Hero: small expandable thumbnail + title */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            marginBottom: 12,
          }}
        >
          {scannedMeal ? (
            display.mealPhotoUri ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => expandImageUri && setImageExpanded(true)}
                accessibilityRole="button"
                accessibilityLabel="View full photo"
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 12,
                  overflow: "hidden",
                  backgroundColor: "#e5e7eb",
                  flexShrink: 0,
                }}
              >
                <Image
                  source={{ uri: display.mealPhotoUri }}
                  style={{ width: 64, height: 64 }}
                  contentFit="cover"
                />
              </TouchableOpacity>
            ) : (
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 12,
                  flexShrink: 0,
                  backgroundColor: isDark
                    ? "rgba(34,197,94,0.15)"
                    : "rgba(22,128,61,0.12)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <UtensilsCrossed
                  size={30}
                  color={THEME.primary}
                  strokeWidth={2}
                />
              </View>
            )
          ) : product.image_small_url || product.image_url ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setImageExpanded(true)}
              accessibilityRole="button"
              accessibilityLabel="View full photo"
              style={{
                width: 64,
                height: 64,
                borderRadius: 12,
                overflow: "hidden",
                backgroundColor: "#e5e7eb",
                flexShrink: 0,
              }}
            >
              <Image
                source={{
                  uri:
                    product.image_small_url ?? product.image_url ?? undefined,
                }}
                style={{ width: 64, height: 64 }}
                contentFit="cover"
              />
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text
              className="font-bold text-foreground"
              style={[textWhite, { fontSize: 22, lineHeight: 27 }]}
            >
              {heroTitle}
            </Text>
            <Text
              className="text-muted-foreground"
              style={[textMuted, { fontSize: 16, marginTop: 2 }]}
            >
              {heroSubtitle}
            </Text>
          </View>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            alignItems: "center",
            gap: 7,
            paddingTop: 4,
            paddingRight: 12,
          }}
        >
          <Text className="text-muted-foreground text-xs" style={textMuted}>
            Log as
          </Text>
          {(
            ["breakfast", "lunch", "dinner", "snack", "other"] as MealType[]
          ).map((meal) => (
            <Pressable
              key={meal}
              onPress={async () => {
                const next = { ...display, mealType: meal };
                setDisplay(next);
                await updateScanResult(next);
              }}
              className="rounded-full border px-3 py-1.5"
              style={{
                borderColor:
                  display.mealType === meal
                    ? "#16a34a"
                    : isDark
                      ? "#333"
                      : "#e5e7eb",
                backgroundColor:
                  display.mealType === meal
                    ? "rgba(34,197,94,0.15)"
                    : isDark
                      ? "#1a1a1a"
                      : "transparent",
              }}
            >
              <Text
                className="text-xs capitalize"
                style={{
                  color:
                    display.mealType === meal
                      ? "#22c55e"
                      : isDark
                        ? "#a1a1aa"
                        : "#64748b",
                }}
              >
                {meal}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {!scannedMeal ? (
          <ShoppingListButton
            itemName={getDisplayProductName(product)}
            style={{ marginTop: 12, alignSelf: "flex-start" }}
          />
        ) : null}

        {scannedMeal ? (
          <Pressable
            onPress={() =>
              router.push({
                pathname: "/recipes",
                params: { scanId: display.id },
              })
            }
            accessibilityRole="button"
            accessibilityLabel={`Create a recipe from ${heroTitle}${isPro ? "" : ". Pro feature"}`}
            style={{
              marginTop: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: isDark ? "#243328" : THEME.borderLight,
              backgroundColor: isDark ? "#121a14" : THEME.white,
              padding: 14,
            }}
          >
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: isDark
                  ? "rgba(34,197,94,0.16)"
                  : "rgba(21,128,61,0.1)",
              }}
            >
              {isPro ? (
                <ChefHat size={21} color={THEME.primaryBright} />
              ) : (
                <Crown size={18} color={THEME.primaryBright} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <RNText
                style={{
                  color: isDark ? "#f4f4f5" : THEME.darkGrey,
                  fontSize: 15,
                  fontWeight: "700",
                }}
              >
                Make a recipe from this meal{isPro ? "" : " · Pro"}
              </RNText>
              <RNText
                style={{
                  color: isDark ? "#a1a1aa" : THEME.mutedGrey,
                  fontSize: 12.5,
                  marginTop: 2,
                }}
              >
                Ingredients, substitutions, steps, and shopping list
              </RNText>
            </View>
            <ChevronRight size={18} color={THEME.primaryBright} />
          </Pressable>
        ) : null}

        {fav && display && (
          <View className="mt-3">
            <Text
              className="mb-1 text-muted-foreground text-xs"
              style={textMuted}
            >
              Note for this favorite
            </Text>
            <Input
              className="min-h-0 border-border bg-muted/30"
              value={favoriteNote}
              onChangeText={setFavoriteNoteState}
              onBlur={() =>
                display.id && setFavoriteNote(display.id, favoriteNote)
              }
              placeholder="e.g. good for road trips"
              style={
                isDark
                  ? { borderColor: "#525252", color: "#f4f4f5" }
                  : undefined
              }
            />
          </View>
        )}

        {profileExists === false && (
          <Pressable
            onPress={() => router.push("/(tabs)/profile")}
            accessibilityRole="button"
            accessibilityLabel="Create a health profile for personalized analysis"
            style={{
              marginTop: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: isDark ? "#243328" : THEME.borderLight,
              backgroundColor: isDark ? "#121a14" : THEME.white,
              paddingHorizontal: 14,
              paddingVertical: 14,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: isDark
                  ? "rgba(34,197,94,0.16)"
                  : "rgba(21,128,61,0.1)",
              }}
            >
              <UserRound
                size={22}
                color={THEME.primaryBright}
                strokeWidth={2.2}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: isDark ? "#f4f4f5" : THEME.darkGrey,
                  fontSize: 15,
                  fontWeight: "700",
                }}
              >
                Make this score personal
              </Text>
              <Text
                style={{
                  color: isDark ? "#a1a1aa" : THEME.mutedGrey,
                  fontSize: 12.5,
                  marginTop: 3,
                  lineHeight: 17,
                }}
              >
                Add allergies, conditions, or goals
              </Text>
            </View>
            <ChevronRight size={18} color={THEME.primaryBright} />
          </Pressable>
        )}

        {analysis && (
          <View style={{ marginTop: 14, gap: 12 }}>
            {(() => {
              const palette = scorePalette(analysis.overallScore);
              return (
                <View
                  style={{
                    borderRadius: 24,
                    overflow: "hidden",
                    backgroundColor: isDark ? palette.to : palette.to,
                    padding: 18,
                    shadowColor: palette.to,
                    shadowOffset: { width: 0, height: 8 },
                    shadowOpacity: isDark ? 0.35 : 0.28,
                    shadowRadius: 16,
                    elevation: 6,
                  }}
                >
                  <View
                    pointerEvents="none"
                    style={{
                      position: "absolute",
                      right: -36,
                      top: -36,
                      width: 140,
                      height: 140,
                      borderRadius: 70,
                      backgroundColor: "rgba(255,255,255,0.14)",
                    }}
                  />
                  <View
                    pointerEvents="none"
                    style={{
                      position: "absolute",
                      left: -24,
                      bottom: -48,
                      width: 110,
                      height: 110,
                      borderRadius: 55,
                      backgroundColor: "rgba(0,0,0,0.1)",
                    }}
                  />
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 14,
                    }}
                  >
                    <View style={{ flex: 1, gap: 8 }}>
                      <RNText
                        style={{
                          color: "rgba(255,255,255,0.9)",
                          fontSize: 13,
                          fontWeight: "600",
                        }}
                      >
                        FoodScan comparison score
                      </RNText>
                      <View
                        style={{
                          alignSelf: "flex-start",
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                          backgroundColor: "rgba(255,255,255,0.22)",
                        }}
                      >
                        <RNText
                          style={{
                            color: "#ffffff",
                            fontSize: 11,
                            fontWeight: "800",
                            letterSpacing: 1.1,
                          }}
                        >
                          {scoreBandLabel(analysis.overallScore)}
                        </RNText>
                      </View>
                      <RNText
                        style={{
                          color: "rgba(255,255,255,0.92)",
                          fontSize: 13,
                          lineHeight: 18,
                        }}
                      >
                        {contextNote ?? "A quick summary of this food"}
                      </RNText>
                    </View>
                    <View
                      style={{
                        backgroundColor: isDark
                          ? "rgba(0,0,0,0.28)"
                          : "rgba(255,255,255,0.94)",
                        borderRadius: 999,
                        padding: 8,
                      }}
                    >
                      <ScoreGauge
                        score={analysis.overallScore}
                        size={112}
                        isDark={isDark}
                        showLabel={false}
                      />
                    </View>
                  </View>
                </View>
              );
            })()}

            <RNText
              style={{
                color: isDark ? "#a1a1aa" : THEME.mutedGrey,
                fontSize: 12,
                lineHeight: 17,
              }}
            >
              Algorithm-based comparison within FoodScan—not an absolute health
              measure, clinical grade, or medical advice.
            </RNText>

            {scannedMeal ? (
              <RNText
                style={{
                  color: isDark ? "#a1a1aa" : THEME.mutedGrey,
                  fontSize: 12,
                  lineHeight: 17,
                }}
              >
                {mealConfidence != null
                  ? `Photo estimate confidence: ${confidenceLabel(mealConfidence)} (${mealConfidence}%). `
                  : "Photo estimate confidence: not reported. "}
                Portions, cooking oils, preparation methods, and hidden
                ingredients can change this comparison—treat photo meals as
                uncertain estimates, not exact nutrition.
              </RNText>
            ) : null}

            {analysis.dataConfidence &&
            analysis.dataConfidence.level !== "high" ? (
              <RNText
                style={{
                  color: isDark ? "#a1a1aa" : THEME.mutedGrey,
                  fontSize: 12,
                  lineHeight: 16,
                }}
              >
                {analysis.dataConfidence.level === "low"
                  ? "Limited nutrition data — score capped until more fields are known."
                  : `Partial data (missing ${analysis.dataConfidence.missing.join(", ") || "some fields"}). Score may change if the product is updated.`}
              </RNText>
            ) : null}

            {(() => {
              const explained = getProfileExplainedScore(
                profile,
                product,
                analysis,
              );
              if (!explained && !profileExists) return null;

              if (!isPro) {
                return (
                  <Pressable
                    onPress={() => void showPaywall()}
                    accessibilityRole="button"
                    accessibilityLabel="Unlock profile-explained scoring with FoodScan Pro"
                    style={{
                      borderRadius: 20,
                      borderWidth: 1,
                      borderColor: isDark ? "#243328" : THEME.borderLight,
                      backgroundColor: isDark ? "#121a14" : THEME.white,
                      padding: 14,
                      gap: 8,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <Crown size={18} color={THEME.primaryBright} />
                      <RNText
                        style={{
                          flex: 1,
                          color: isDark ? "#f4f4f5" : THEME.darkGrey,
                          fontSize: 15,
                          fontWeight: "700",
                        }}
                      >
                        Why this score for you
                      </RNText>
                      <RNText
                        style={{
                          color: THEME.primaryBright,
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        Pro
                      </RNText>
                    </View>
                    <RNText
                      style={{
                        color: isDark ? "#a1a1aa" : THEME.mutedGrey,
                        fontSize: 13,
                        lineHeight: 18,
                      }}
                    >
                      See “because of your allergies, conditions, and goals…”
                      explanations for this product.
                    </RNText>
                  </Pressable>
                );
              }

              if (!explained) return null;
              const toneIcon = explained.lines.some(
                (l) => l.severity === "critical",
              )
                ? AlertTriangle
                : explained.lines.some((l) => l.severity === "warning")
                  ? AlertTriangle
                  : CheckCircle2;
              const ToneIcon = toneIcon;
              const iconColor = explained.lines.some(
                (l) => l.severity === "critical",
              )
                ? "#ef4444"
                : explained.lines.some((l) => l.severity === "warning")
                  ? "#d97706"
                  : THEME.primaryBright;

              return (
                <Pressable
                  onPress={() => router.push(`/results/${id}/health`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${explained.headline}. ${explained.summary}`}
                  style={{
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: isDark ? "#243328" : THEME.borderLight,
                    backgroundColor: isDark ? "#121a14" : THEME.white,
                    padding: 14,
                    gap: 10,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <ToneIcon size={18} color={iconColor} strokeWidth={2.2} />
                    <View style={{ flex: 1 }}>
                      <RNText
                        style={{
                          color: isDark ? "#a1a1aa" : THEME.mutedGrey,
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        Because of your profile
                      </RNText>
                      <RNText
                        style={{
                          color: isDark ? "#f4f4f5" : THEME.darkGrey,
                          fontSize: 15,
                          fontWeight: "700",
                          marginTop: 2,
                        }}
                      >
                        {explained.headline}
                      </RNText>
                    </View>
                    <ChevronRight size={18} color={iconColor} />
                  </View>
                  <RNText
                    style={{
                      color: isDark ? "#a1a1aa" : THEME.mutedGrey,
                      fontSize: 13,
                      lineHeight: 18,
                    }}
                  >
                    {explained.summary}
                  </RNText>
                  {explained.lines.slice(0, 3).map((line, i) => (
                    <RNText
                      key={`${line.becauseOf}-${i}`}
                      style={{
                        color: isDark ? "#d4d4d8" : "#3f3f46",
                        fontSize: 12.5,
                        lineHeight: 17,
                      }}
                    >
                      Because of your {line.becauseOf}: {line.effect}
                    </RNText>
                  ))}
                  <RNText
                    style={{
                      color: THEME.primaryBright,
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    See all health notes →
                  </RNText>
                </Pressable>
              );
            })()}

            {isPro
              ? (() => {
                  const action = getResultAction(
                    product,
                    analysis,
                    profile,
                    storeChain?.displayName,
                  );
                  const goSwaps = () => router.push(`/results/${id}/swaps`);
                  const onPrimary = () => {
                    if (action.kind === "ok" && !action.tip) return;
                    if (action.kind === "skip" && !action.tip) {
                      router.push(
                        isPro ? `/results/${id}/health` : "/(tabs)/profile",
                      );
                      return;
                    }
                    goSwaps();
                  };
                  return (
                    <View
                      style={{
                        borderRadius: 20,
                        backgroundColor: THEME.primary,
                        padding: 16,
                        gap: 10,
                        shadowColor: THEME.primary,
                        shadowOffset: { width: 0, height: 6 },
                        shadowOpacity: 0.24,
                        shadowRadius: 12,
                        elevation: 5,
                      }}
                    >
                      <RNText
                        style={{
                          color: "rgba(255,255,255,0.8)",
                          fontSize: 12,
                          fontWeight: "700",
                          letterSpacing: 0.3,
                        }}
                      >
                        Next step
                      </RNText>
                      <RNText
                        style={{
                          color: THEME.white,
                          fontSize: 18,
                          fontWeight: "800",
                          letterSpacing: -0.3,
                        }}
                      >
                        {action.title}
                      </RNText>
                      <RNText
                        style={{
                          color: "rgba(255,255,255,0.88)",
                          fontSize: 13,
                          lineHeight: 18,
                        }}
                      >
                        {action.detail}
                      </RNText>
                      {action.storeHint ? (
                        <RNText
                          style={{
                            color: "rgba(255,255,255,0.75)",
                            fontSize: 12,
                            fontWeight: "600",
                          }}
                        >
                          {action.storeHint}
                        </RNText>
                      ) : null}
                      <Pressable
                        onPress={onPrimary}
                        accessibilityRole="button"
                        accessibilityLabel={action.ctaLabel}
                        style={{
                          marginTop: 4,
                          alignSelf: "flex-start",
                          backgroundColor: THEME.white,
                          borderRadius: 12,
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                        }}
                      >
                        <RNText
                          style={{
                            color: THEME.primary,
                            fontSize: 14,
                            fontWeight: "800",
                          }}
                        >
                          {action.ctaLabel}
                        </RNText>
                      </Pressable>
                    </View>
                  );
                })()
              : null}

            {display.product.nutriments ? (
              <MacroStrip
                nutriments={display.product.nutriments}
                isDark={isDark}
              />
            ) : null}

            <View
              style={{
                borderRadius: 20,
                borderWidth: 1,
                borderColor: isDark ? "#243328" : THEME.borderLight,
                backgroundColor: isDark ? "#121a14" : THEME.white,
                padding: 12,
              }}
            >
              <SubscoreBars subscores={analysis.subscores} isDark={isDark} />
            </View>

            <Pressable
              onPress={() => router.push("/(tabs)/settings")}
              style={{ paddingVertical: 2 }}
            >
              <RNText
                style={{
                  color: THEME.primaryBright,
                  fontSize: 13,
                  fontWeight: "600",
                }}
              >
                How scores are calculated
              </RNText>
            </Pressable>

            <RNText
              style={{
                color: isDark ? "#f4f4f5" : THEME.darkGrey,
                fontSize: 17,
                fontWeight: "700",
                marginTop: 4,
              }}
            >
              Explore
            </RNText>

            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              {SECTION_ITEMS.filter((s) => s.route !== "swaps").map(
                ({ key, label, description, route, Icon }) => {
                  const isLocked = PRO_SECTIONS.has(route) && !isPro;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => router.push(`/results/${id}/${route}`)}
                      accessibilityRole="button"
                      accessibilityLabel={`${label}. ${description}`}
                      style={{
                        width: "48%",
                        flexGrow: 1,
                        borderRadius: 20,
                        borderWidth: 1,
                        borderColor: isDark ? "#243328" : THEME.borderLight,
                        backgroundColor: isDark ? "#121a14" : THEME.white,
                        padding: 14,
                        minHeight: 112,
                        justifyContent: "space-between",
                      }}
                    >
                      <View
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 13,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: isDark
                            ? "rgba(34,197,94,0.16)"
                            : "rgba(21,128,61,0.1)",
                        }}
                      >
                        {isLocked ? (
                          <Crown
                            size={18}
                            color={THEME.primaryBright}
                            strokeWidth={2.2}
                          />
                        ) : (
                          <Icon
                            size={20}
                            color={THEME.primaryBright}
                            strokeWidth={2.2}
                          />
                        )}
                      </View>
                      <View>
                        <RNText
                          style={{
                            color: isDark ? "#f4f4f5" : THEME.darkGrey,
                            fontSize: 15,
                            fontWeight: "700",
                          }}
                          numberOfLines={1}
                        >
                          {label}
                          {isLocked ? " · Pro" : ""}
                        </RNText>
                        <RNText
                          style={{
                            color: isDark ? "#8e939b" : THEME.mutedGrey,
                            fontSize: 11.5,
                            marginTop: 2,
                          }}
                          numberOfLines={2}
                        >
                          {description}
                        </RNText>
                      </View>
                    </Pressable>
                  );
                },
              )}
            </View>

            {(() => {
              const swaps = SECTION_ITEMS.find((s) => s.route === "swaps");
              if (!swaps) return null;
              const Icon = swaps.Icon;
              const isLocked = !isPro;
              return (
                <Pressable
                  onPress={() =>
                    isLocked
                      ? void showPaywall()
                      : router.push(`/results/${id}/swaps`)
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${swaps.label}${isLocked ? ". Pro feature" : ""}. ${swaps.description}`}
                  style={{
                    marginTop: 2,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: isDark ? "#243328" : THEME.borderLight,
                    backgroundColor: isDark ? "#121a14" : THEME.white,
                    paddingVertical: 14,
                    paddingHorizontal: 16,
                  }}
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 13,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: isDark
                        ? "rgba(34,197,94,0.16)"
                        : "rgba(21,128,61,0.1)",
                    }}
                  >
                    {isLocked ? (
                      <Crown
                        size={18}
                        color={THEME.primaryBright}
                        strokeWidth={2.2}
                      />
                    ) : (
                      <Icon
                        size={20}
                        color={THEME.primaryBright}
                        strokeWidth={2.2}
                      />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <RNText
                      style={{
                        color: isDark ? "#f4f4f5" : THEME.darkGrey,
                        fontSize: 15,
                        fontWeight: "700",
                      }}
                    >
                      {swaps.label}
                      {isLocked ? " · Pro" : ""}
                    </RNText>
                    <RNText
                      style={{
                        color: isDark ? "#8e939b" : THEME.mutedGrey,
                        fontSize: 12,
                        marginTop: 2,
                      }}
                      numberOfLines={1}
                    >
                      {storeChain
                        ? `Biased to ${storeChain.displayName} brands`
                        : swaps.description}
                    </RNText>
                  </View>
                  <ChevronRight size={18} color={THEME.primaryBright} />
                </Pressable>
              );
            })()}
          </View>
        )}
      </ScrollView>

      <FoodAssistantChat
        visible={chatOpen}
        onClose={() => setChatOpen(false)}
        product={product}
        analysis={analysis ?? undefined}
        profile={profile}
      />

      {/* Full-screen image modal */}
      <Modal
        visible={imageExpanded && !!expandImageUri}
        transparent
        animationType="fade"
        onRequestClose={() => setImageExpanded(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.92)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {expandImageUri ? (
            <Image
              source={{ uri: expandImageUri }}
              style={{ width: "90%", height: "70%", borderRadius: 16 }}
              contentFit="contain"
            />
          ) : null}
          <TouchableOpacity
            onPress={() => setImageExpanded(false)}
            accessibilityRole="button"
            accessibilityLabel="Close image"
            style={{
              position: "absolute",
              top: insets.top + 12,
              right: 20,
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: "rgba(255,255,255,0.15)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                color: "#ffffff",
                fontSize: 18,
                fontWeight: "600",
                lineHeight: 20,
              }}
            >
              ✕
            </Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
}
