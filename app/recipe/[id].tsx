import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  Clock3,
  ExternalLink,
  ListPlus,
  Sparkles,
  Undo2,
  Users,
} from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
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
  getSavedRecipe,
  isRecipeCompatibleWithProfile,
  recordRecipeShoppingListAdded,
  recordRecipeViewed,
  setRecipeCooked,
} from "@/lib/recipe-service";
import { useSubscription } from "@/lib/revenuecat";
import {
  addShoppingListItems,
  shoppingListLabelFromRecipeIngredient,
} from "@/lib/shopping-list";
import { getHealthProfile, getScanHistory } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { FONT } from "@/lib/typography";
import type { SavedRecipe } from "@/types/recipe";

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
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
  const [recipe, setRecipe] = React.useState<SavedRecipe | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [adding, setAdding] = React.useState(false);
  const [updatingCooked, setUpdatingCooked] = React.useState(false);

  useFocusEffect(
    React.useCallback(() => {
      void refreshSubscription();
      let mounted = true;
      setLoading(true);
      Promise.all([getSavedRecipe(id), getHealthProfile()])
        .then(async ([saved, profile]) => {
          if (!saved) return null;
          if (
            !saved.usedStaticFallback &&
            isRecipeCompatibleWithProfile(saved.adaptation, profile)
          ) {
            return saved;
          }
          const history = await getScanHistory();
          const sourceMeal = history.find(
            (scan) => scan.id === saved.sourceScanId,
          );
          if (sourceMeal) return createRecipeFromMeal(sourceMeal, profile);
          return isRecipeCompatibleWithProfile(saved.adaptation, profile)
            ? saved
            : null;
        })
        .then(async (saved) =>
          saved ? ((await recordRecipeViewed(saved.id)) ?? saved) : null,
        )
        .then((saved) => {
          if (mounted) setRecipe(saved);
        })
        .catch(() => {
          if (mounted) setRecipe(null);
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
      return () => {
        mounted = false;
      };
    }, [id, refreshSubscription]),
  );

  if (!isPro) {
    return (
      <ProFeaturePaywall
        title="Your saved recipe"
        subtitle="Open the full recipe, substitutions, safety notes, and shopping-list shortcut with FoodScan Pro."
        icon={ChefHat}
        benefits={[
          "Ingredients and step-by-step directions",
          "Connection to your original scanned meal",
          "Add every ingredient to your shopping list",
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

  const addAll = async () => {
    if (!recipe || adding) return;
    setAdding(true);
    try {
      const result = await addShoppingListItems(
        recipe.adaptation.ingredients.map((ingredient) =>
          shoppingListLabelFromRecipeIngredient(ingredient),
        ),
        {
          type: "recipe",
          id: recipe.id,
          title: recipe.adaptation.title,
        },
      );
      try {
        const updated = await recordRecipeShoppingListAdded(recipe.id);
        if (updated) setRecipe(updated);
      } catch {
        // The shopping-list action succeeded; metadata is best-effort only.
      }
      Alert.alert(
        "Shopping list updated",
        result.addedCount > 0
          ? `${result.addedCount} ingredient${result.addedCount === 1 ? "" : "s"} added${result.existingCount ? ` · ${result.existingCount} already listed` : ""}.`
          : "All ingredients were already on your list.",
      );
    } finally {
      setAdding(false);
    }
  };

  const toggleCooked = async () => {
    if (!recipe || updatingCooked) return;
    setUpdatingCooked(true);
    try {
      const updated = await setRecipeCooked(recipe.id, recipe.cookedAt == null);
      if (updated) setRecipe(updated);
    } catch {
      Alert.alert("Could not update recipe", "Please try again.");
    } finally {
      setUpdatingCooked(false);
    }
  };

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
          Recipe
        </RNText>
      </View>

      {loading ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ActivityIndicator color={THEME.primary} />
        </View>
      ) : !recipe ? (
        <View
          style={{
            flex: 1,
            padding: 24,
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
          }}
        >
          <ChefHat size={34} color={textMuted} />
          <RNText
            style={{
              color: textPrimary,
              fontSize: 18,
              fontFamily: FONT.bold,
            }}
          >
            Recipe not found
          </RNText>
          <Pressable
            onPress={() => router.replace("/recipes")}
            accessibilityRole="button"
          >
            <RNText
              style={{ color: THEME.primaryBright, fontFamily: FONT.bold }}
            >
              Open recipe book
            </RNText>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            padding: 16,
            paddingBottom: Math.max(insets.bottom, 16) + 28,
            gap: 14,
          }}
        >
          <View
            style={{
              borderRadius: 24,
              backgroundColor: THEME.primary,
              padding: 20,
              gap: 12,
              overflow: "hidden",
            }}
          >
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                width: 150,
                height: 150,
                borderRadius: 75,
                right: -45,
                top: -55,
                backgroundColor: "rgba(255,255,255,0.12)",
              }}
            />
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                backgroundColor: "rgba(255,255,255,0.17)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ChefHat size={25} color={THEME.white} />
            </View>
            <RNText
              style={{
                color: THEME.white,
                fontSize: 25,
                lineHeight: 31,
                fontFamily: FONT.bold,
                letterSpacing: -0.5,
              }}
            >
              {recipe.adaptation.title}
            </RNText>
            <View style={{ flexDirection: "row", gap: 16 }}>
              <Meta
                icon={Clock3}
                label={
                  recipe.baseRecipe.readyInMinutes
                    ? `${recipe.baseRecipe.readyInMinutes} min`
                    : "Time varies"
                }
              />
              <Meta
                icon={Users}
                label={
                  recipe.baseRecipe.servings
                    ? `${recipe.baseRecipe.servings} servings`
                    : "Flexible servings"
                }
              />
            </View>
          </View>

          <Pressable
            onPress={() => router.push(`/results/${recipe.sourceScanId}`)}
            accessibilityRole="button"
            accessibilityLabel={`Open original meal ${recipe.sourceMealTitle}`}
          >
            <SurfaceCard
              isDark={isDark}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <RNText
                  style={{
                    color: textMuted,
                    fontSize: 11,
                    fontFamily: FONT.bold,
                    textTransform: "uppercase",
                    letterSpacing: 0.7,
                  }}
                >
                  Inspired by your scan
                </RNText>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 15,
                    fontFamily: FONT.bold,
                  }}
                >
                  {recipe.sourceMealTitle}
                  {recipe.sourceMealScore != null
                    ? ` · ${Math.round(recipe.sourceMealScore)}/100`
                    : ""}
                </RNText>
              </View>
              <ExternalLink size={18} color={THEME.primaryBright} />
            </SurfaceCard>
          </Pressable>

          <Section title="Recipe activity" isDark={isDark}>
            <RNText style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}>
              {recipe.cookedAt
                ? `Cooked ${formatActivityDate(recipe.cookedAt)}`
                : "Not marked as cooked"}
              {recipe.lastViewedAt
                ? ` · Viewed ${formatActivityDate(recipe.lastViewedAt)}`
                : ""}
              {recipe.shoppingListAddedAt
                ? ` · Shopping list updated ${formatActivityDate(recipe.shoppingListAddedAt)}`
                : ""}
            </RNText>
            <Pressable
              onPress={() => void toggleCooked()}
              disabled={updatingCooked}
              accessibilityRole="button"
              accessibilityLabel={
                recipe.cookedAt
                  ? "Undo mark as cooked"
                  : "Mark recipe as cooked"
              }
              style={{
                minHeight: 46,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: recipe.cookedAt ? border : THEME.primary,
                backgroundColor: recipe.cookedAt
                  ? "transparent"
                  : THEME.primary,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                gap: 8,
                opacity: updatingCooked ? 0.65 : 1,
              }}
            >
              {recipe.cookedAt ? (
                <Undo2 size={18} color={textPrimary} />
              ) : (
                <CheckCircle2 size={18} color={THEME.white} />
              )}
              <RNText
                style={{
                  color: recipe.cookedAt ? textPrimary : THEME.white,
                  fontSize: 14,
                  fontFamily: FONT.bold,
                }}
              >
                {updatingCooked
                  ? "Updating…"
                  : recipe.cookedAt
                    ? "Undo cooked"
                    : "Mark as cooked"}
              </RNText>
            </Pressable>
          </Section>

          <Section title="Why this recipe" isDark={isDark}>
            <RNText style={{ color: textMuted, fontSize: 14, lineHeight: 21 }}>
              {recipe.rationale}
            </RNText>
            {recipe.adaptation.note ? (
              <RNText
                style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}
              >
                {recipe.adaptation.note}
              </RNText>
            ) : null}
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Sparkles size={14} color={THEME.primaryBright} />
              <RNText style={{ color: textMuted, fontSize: 12 }}>
                {recipe.usedAiAdaptation
                  ? "Adapted with your AI-sharing consent"
                  : recipe.usedStaticFallback
                    ? "Bundled recipe used for offline-safe access"
                    : "Retrieved recipe shown without AI adaptation"}
              </RNText>
            </View>
            {recipe.baseRecipe.sourceUrl &&
            recipe.baseRecipe.source !== "static" ? (
              <Pressable
                onPress={() =>
                  void Linking.openURL(recipe.baseRecipe.sourceUrl as string)
                }
                accessibilityRole="link"
                accessibilityLabel="Open the original recipe source"
                style={{
                  minHeight: 42,
                  alignSelf: "flex-start",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 7,
                  borderRadius: 12,
                  backgroundColor: isDark
                    ? "rgba(34,197,94,0.14)"
                    : THEME.primaryLight,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                }}
              >
                <ExternalLink size={16} color={THEME.primaryBright} />
                <RNText
                  style={{
                    color: THEME.primaryBright,
                    fontSize: 13,
                    fontFamily: FONT.bold,
                  }}
                >
                  View original online recipe
                </RNText>
              </Pressable>
            ) : null}
          </Section>

          <Section title="Substitutions" isDark={isDark}>
            {recipe.adaptation.changes.length > 0 ? (
              recipe.adaptation.changes.map((change, index) => (
                <View key={`${change.from}-${index}`} style={{ gap: 3 }}>
                  <RNText
                    style={{
                      color: textPrimary,
                      fontSize: 14,
                      fontFamily: FONT.bold,
                    }}
                  >
                    {change.from} → {change.to}
                  </RNText>
                  <RNText
                    style={{ color: textMuted, fontSize: 13, lineHeight: 18 }}
                  >
                    {change.reason}
                  </RNText>
                </View>
              ))
            ) : (
              <RNText
                style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}
              >
                No substitutions were applied. Check every ingredient against
                your needs before cooking.
              </RNText>
            )}
          </Section>

          <Section title="Ingredients" isDark={isDark}>
            {recipe.adaptation.ingredients.map((ingredient, index) => (
              <View
                key={`${ingredient.name}-${index}`}
                style={{
                  flexDirection: "row",
                  gap: 10,
                  alignItems: "flex-start",
                }}
              >
                <RNText
                  style={{
                    color: THEME.primaryBright,
                    fontSize: 16,
                    lineHeight: 20,
                  }}
                >
                  •
                </RNText>
                <RNText
                  style={{
                    flex: 1,
                    color: textPrimary,
                    fontSize: 14,
                    lineHeight: 20,
                  }}
                >
                  {ingredient.original || ingredient.name}
                </RNText>
              </View>
            ))}
            <Pressable
              onPress={() => void addAll()}
              disabled={adding}
              accessibilityRole="button"
              accessibilityLabel="Add all ingredients to shopping list"
              style={{
                minHeight: 50,
                borderRadius: 15,
                backgroundColor: THEME.primary,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: "row",
                gap: 8,
                marginTop: 4,
                opacity: adding ? 0.7 : 1,
              }}
            >
              {adding ? (
                <ActivityIndicator color={THEME.white} />
              ) : (
                <ListPlus size={19} color={THEME.white} />
              )}
              <RNText
                style={{
                  color: THEME.white,
                  fontSize: 14,
                  fontFamily: FONT.bold,
                }}
              >
                {adding ? "Adding…" : "Add all to shopping list"}
              </RNText>
            </Pressable>
          </Section>

          <Section title="Steps" isDark={isDark}>
            {recipe.adaptation.instructions.length > 0 ? (
              recipe.adaptation.instructions.map((step, index) => (
                <View
                  key={`${index}-${step.slice(0, 20)}`}
                  style={{ flexDirection: "row", gap: 11 }}
                >
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: isDark
                        ? "rgba(34,197,94,0.18)"
                        : THEME.primaryLight,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <RNText
                      style={{
                        color: THEME.primaryBright,
                        fontSize: 12,
                        fontFamily: FONT.bold,
                      }}
                    >
                      {index + 1}
                    </RNText>
                  </View>
                  <RNText
                    style={{
                      flex: 1,
                      color: textPrimary,
                      fontSize: 14,
                      lineHeight: 21,
                    }}
                  >
                    {step}
                  </RNText>
                </View>
              ))
            ) : (
              <RNText style={{ color: textMuted, fontSize: 13 }}>
                Follow the source recipe’s preparation guidance.
              </RNText>
            )}
          </Section>

          <View
            style={{
              borderRadius: 20,
              borderWidth: 1,
              borderColor: isDark ? "#5c3a10" : "#fde68a",
              backgroundColor: isDark ? "#1c1508" : "#fffbeb",
              padding: 15,
              gap: 9,
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <AlertTriangle size={18} color="#d97706" />
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 15,
                  fontFamily: FONT.bold,
                }}
              >
                Check before cooking
              </RNText>
            </View>
            {[
              ...recipe.adaptation.warnings,
              "FoodScan can miss allergens, cross-contact, or ingredient changes. Verify labels and use safe cooking temperatures.",
            ].map((warning, index) => (
              <RNText
                key={`${index}-${warning.slice(0, 20)}`}
                style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}
              >
                • {warning}
              </RNText>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

function Meta({ icon: Icon, label }: { icon: typeof Clock3; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon size={15} color="rgba(255,255,255,0.86)" />
      <RNText style={{ color: "rgba(255,255,255,0.9)", fontSize: 13 }}>
        {label}
      </RNText>
    </View>
  );
}

function formatActivityDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function Section({
  title,
  isDark,
  children,
}: {
  title: string;
  isDark: boolean;
  children: React.ReactNode;
}) {
  const { textPrimary } = useSurface(isDark);
  return (
    <SurfaceCard isDark={isDark} style={{ gap: 11 }}>
      <RNText
        style={{
          color: textPrimary,
          fontSize: 17,
          fontFamily: FONT.bold,
        }}
      >
        {title}
      </RNText>
      {children}
    </SurfaceCard>
  );
}
