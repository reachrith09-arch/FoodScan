import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  ChefHat,
  ChevronRight,
  Clock3,
  Crown,
  Sparkles,
} from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text as RNText,
  ScrollView,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProFeaturePaywall } from "@/components/pro-feature-paywall";
import { SurfaceCard, useSurface } from "@/components/ui-surface";
import {
  createRecipeFromMeal,
  getSavedRecipes,
  isRecipeCompatibleWithProfile,
  selectRecipeSourceMeals,
} from "@/lib/recipe-service";
import { useSubscription } from "@/lib/revenuecat";
import { getHealthProfile, getScanHistory } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { FONT } from "@/lib/typography";
import type { ScanResult } from "@/types/food";
import type { SavedRecipe } from "@/types/recipe";

export default function RecipesScreen() {
  const { scanId } = useLocalSearchParams<{ scanId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { pageBg, textPrimary, textMuted, border } = useSurface(isDark);
  const {
    isPro,
    showPaywall,
    restorePurchases,
    refresh: refreshSubscription,
  } = useSubscription();
  const [loading, setLoading] = React.useState(true);
  const [creatingId, setCreatingId] = React.useState<string | null>(null);
  const [meals, setMeals] = React.useState<ScanResult[]>([]);
  const [recipes, setRecipes] = React.useState<SavedRecipe[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(
    scanId ?? null,
  );

  const load = React.useCallback(async () => {
    const [history, saved, profile] = await Promise.all([
      getScanHistory(),
      getSavedRecipes(),
      getHealthProfile(),
    ]);
    const sources = selectRecipeSourceMeals(history);
    setMeals(sources);
    setRecipes(
      saved.filter((recipe) =>
        isRecipeCompatibleWithProfile(recipe.adaptation, profile),
      ),
    );
    setSelectedId((current) =>
      current && sources.some((meal) => meal.id === current)
        ? current
        : (sources[0]?.id ?? null),
    );
    setLoading(false);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void refreshSubscription();
      void load();
    }, [load, refreshSubscription]),
  );

  const create = React.useCallback(
    async (meal: ScanResult) => {
      setCreatingId(meal.id);
      try {
        const profile = await getHealthProfile();
        const recipe = await createRecipeFromMeal(meal, profile);
        await load();
        router.push(`/recipe/${encodeURIComponent(recipe.id)}`);
      } catch (error) {
        Alert.alert(
          "Recipe unavailable",
          error instanceof Error
            ? error.message
            : "Please try again when you’re ready.",
        );
      } finally {
        setCreatingId(null);
      }
    },
    [load, router],
  );

  if (!isPro) {
    return (
      <ProFeaturePaywall
        title="Recipes from your meals"
        subtitle="Turn a previous photo meal into a healthier, easy home-cook alternative and keep it offline."
        icon={ChefHat}
        benefits={[
          "Recipe ideas connected to your meal history",
          "Profile-aware substitutions when AI sharing is enabled",
          "A saved recipe book and one-tap shopping list",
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

  const selectedMeal = meals.find((meal) => meal.id === selectedId) ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderBottomWidth: 1,
          borderBottomColor: border,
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
          <ArrowLeft size={22} color={textPrimary} />
        </Pressable>
        <RNText
          style={{
            flex: 1,
            textAlign: "center",
            color: textPrimary,
            fontSize: 17,
            fontFamily: FONT.bold,
            marginRight: 40,
          }}
        >
          Recipe book
        </RNText>
      </View>

      {loading ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ActivityIndicator color={THEME.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            padding: 16,
            paddingBottom: Math.max(insets.bottom, 16) + 28,
            gap: 14,
          }}
        >
          <View style={{ gap: 5 }}>
            <RNText
              style={{
                color: textPrimary,
                fontSize: 24,
                fontFamily: FONT.bold,
                letterSpacing: -0.5,
              }}
            >
              Cook from a past meal
            </RNText>
            <RNText style={{ color: textMuted, fontSize: 14, lineHeight: 20 }}>
              Meals with the clearest opportunity are shown first. Your score
              itself is never changed.
            </RNText>
          </View>

          {meals.length > 0 ? (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 9, paddingRight: 12 }}
              >
                {meals.map((meal) => {
                  const selected = meal.id === selectedId;
                  return (
                    <Pressable
                      key={meal.id}
                      onPress={() => setSelectedId(meal.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      style={{
                        width: 190,
                        borderRadius: 18,
                        borderWidth: 1,
                        borderColor: selected ? THEME.primary : border,
                        backgroundColor: selected
                          ? isDark
                            ? "rgba(34,197,94,0.14)"
                            : "#ecfdf3"
                          : isDark
                            ? THEME.darkCard
                            : THEME.white,
                        padding: 13,
                        gap: 6,
                      }}
                    >
                      <RNText
                        numberOfLines={2}
                        style={{
                          color: textPrimary,
                          fontSize: 14,
                          fontFamily: FONT.bold,
                          lineHeight: 19,
                        }}
                      >
                        {meal.mealDishSummary ?? meal.product.product_name}
                      </RNText>
                      <RNText style={{ color: textMuted, fontSize: 12 }}>
                        {meal.mealType ?? "Meal"}
                        {meal.analysis
                          ? ` · ${Math.round(meal.analysis.overallScore)}/100`
                          : ""}
                      </RNText>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {selectedMeal ? (
                <Pressable
                  onPress={() => void create(selectedMeal)}
                  disabled={creatingId != null}
                  accessibilityRole="button"
                  accessibilityLabel={`Create a recipe from ${selectedMeal.mealDishSummary ?? "selected meal"}`}
                  style={{
                    minHeight: 52,
                    borderRadius: 16,
                    backgroundColor: THEME.primary,
                    paddingHorizontal: 18,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: creatingId ? 0.7 : 1,
                    flexDirection: "row",
                    gap: 9,
                  }}
                >
                  {creatingId ? (
                    <ActivityIndicator color={THEME.white} />
                  ) : (
                    <Sparkles size={19} color={THEME.white} />
                  )}
                  <RNText
                    style={{
                      color: THEME.white,
                      fontSize: 15,
                      fontFamily: FONT.bold,
                    }}
                  >
                    {creatingId ? "Preparing recipe…" : "Create recipe"}
                  </RNText>
                </Pressable>
              ) : null}
            </>
          ) : (
            <SurfaceCard isDark={isDark} style={{ gap: 7 }}>
              <ChefHat size={24} color={THEME.primaryBright} />
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 15,
                  fontFamily: FONT.bold,
                }}
              >
                No photo meals yet
              </RNText>
              <RNText
                style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}
              >
                Scan a meal photo and confirm its ingredients to create a recipe
                from it.
              </RNText>
            </SurfaceCard>
          )}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: 4,
            }}
          >
            <RNText
              style={{
                color: textPrimary,
                fontSize: 18,
                fontFamily: FONT.bold,
              }}
            >
              Saved recipes
            </RNText>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
            >
              <Crown size={14} color={THEME.primaryBright} />
              <RNText
                style={{
                  color: THEME.primaryBright,
                  fontSize: 12,
                  fontFamily: FONT.bold,
                }}
              >
                Pro
              </RNText>
            </View>
          </View>

          {recipes.length > 0 ? (
            recipes.map((recipe) => (
              <Pressable
                key={recipe.id}
                onPress={() =>
                  router.push(`/recipe/${encodeURIComponent(recipe.id)}`)
                }
                accessibilityRole="button"
                accessibilityLabel={`Open recipe ${recipe.adaptation.title}`}
              >
                <SurfaceCard
                  isDark={isDark}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <View
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 15,
                      backgroundColor: isDark
                        ? "rgba(34,197,94,0.16)"
                        : THEME.primaryLight,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <ChefHat size={22} color={THEME.primaryBright} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <RNText
                      numberOfLines={2}
                      style={{
                        color: textPrimary,
                        fontSize: 15,
                        fontFamily: FONT.bold,
                      }}
                    >
                      {recipe.adaptation.title}
                    </RNText>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      <Clock3 size={13} color={textMuted} />
                      <RNText style={{ color: textMuted, fontSize: 12 }}>
                        {recipe.baseRecipe.readyInMinutes
                          ? `${recipe.baseRecipe.readyInMinutes} min`
                          : "Flexible timing"}
                        {" · "}From {recipe.sourceMealTitle}
                      </RNText>
                    </View>
                  </View>
                  <ChevronRight size={19} color={THEME.primaryBright} />
                </SurfaceCard>
              </Pressable>
            ))
          ) : (
            <RNText style={{ color: textMuted, fontSize: 13 }}>
              Recipes you create will stay here after reload and while offline.
            </RNText>
          )}
        </ScrollView>
      )}
    </View>
  );
}
