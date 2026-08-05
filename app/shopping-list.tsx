import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import {
  Check,
  ChefHat,
  Circle,
  ExternalLink,
  ListChecks,
  Plus,
  Share2,
  ShoppingBasket,
  Trash2,
} from "lucide-react-native";
import * as React from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text as RNText,
  ScrollView,
  Share,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader } from "@/components/app-header";
import { SurfaceCard, useSurface } from "@/components/ui-surface";
import { promptBuyWhere } from "@/lib/buy-links";
import { getPreferredStoreChain } from "@/lib/preferred-store";
import { getSavedRecipes } from "@/lib/recipe-service";
import {
  addShoppingListItem,
  clearCompletedShoppingListItems,
  getShoppingList,
  normalizeShoppingListName,
  removeShoppingListItem,
  type ShoppingListItem,
  subscribeToShoppingList,
  toggleShoppingListItem,
} from "@/lib/shopping-list";
import { getHealthProfile } from "@/lib/storage";
import type { StoreChain } from "@/lib/store-chains";
import { THEME } from "@/lib/theme";
import type { SavedRecipe } from "@/types/recipe";

export default function ShoppingListScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === "dark";
  const insets = useSafeAreaInsets();
  const { pageBg, cardBg, textPrimary, textMuted, divider, inputBg } =
    useSurface(isDark);
  const [items, setItems] = React.useState<ShoppingListItem[]>([]);
  const [draft, setDraft] = React.useState("");
  const [countryCode, setCountryCode] = React.useState<string | undefined>();
  const [recipes, setRecipes] = React.useState<SavedRecipe[]>([]);
  const [preferredStore, setPreferredStore] = React.useState<StoreChain | null>(
    null,
  );

  const load = React.useCallback(async () => {
    const [list, profile, store, savedRecipes] = await Promise.all([
      getShoppingList(),
      getHealthProfile(),
      getPreferredStoreChain(),
      getSavedRecipes(),
    ]);
    setItems(list);
    setCountryCode(profile?.countryCode);
    setPreferredStore(store);
    setRecipes(savedRecipes);
  }, []);

  React.useEffect(() => subscribeToShoppingList(setItems), []);
  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load]),
  );

  const activeItems = items.filter((item) => !item.completed);
  const completedCount = items.length - activeItems.length;
  const itemGroups = React.useMemo(() => {
    const legacyRecipeByIngredient = new Map<
      string,
      { id: string; title: string }
    >();
    for (const recipe of recipes) {
      if (recipe.shoppingListAddedAt == null) continue;
      for (const ingredient of recipe.adaptation.ingredients) {
        const names = [ingredient.original, ingredient.name].filter(
          (name): name is string => !!name,
        );
        for (const name of names) {
          const key = normalizeShoppingListName(name).toLocaleLowerCase();
          if (!legacyRecipeByIngredient.has(key)) {
            legacyRecipeByIngredient.set(key, {
              id: recipe.id,
              title: recipe.adaptation.title,
            });
          }
        }
      }
    }

    const groups = new Map<
      string,
      { id: string; title: string; recipe: boolean; items: ShoppingListItem[] }
    >();
    for (const item of items) {
      const legacySource = legacyRecipeByIngredient.get(
        normalizeShoppingListName(item.name).toLocaleLowerCase(),
      );
      const source = item.source ?? legacySource;
      const id = source ? `recipe:${source.id}` : "other";
      const group = groups.get(id) ?? {
        id,
        title: source?.title ?? "Other items",
        recipe: !!source,
        items: [],
      };
      group.items.push(item);
      groups.set(id, group);
    }
    return [...groups.values()];
  }, [items, recipes]);

  const addDraft = async () => {
    const result = await addShoppingListItem(draft);
    if (result) setDraft("");
  };

  const shareList = async () => {
    if (items.length === 0) {
      Alert.alert("Shopping list is empty", "Add an item before sharing.");
      return;
    }
    const lines = itemGroups.flatMap((group) => [
      group.title,
      ...group.items.map(
        (item) => `${item.completed ? "✓" : "○"} ${item.name}`,
      ),
      "",
    ]);
    await Share.share({
      title: "FoodScan shopping list",
      message: `FoodScan shopping list\n\n${lines.join("\n").trim()}`,
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: pageBg }}
    >
      <AppHeader
        title="Shopping list"
        subtitle={`${activeItems.length} left to pick up`}
        showBack
        rightHref={null}
      />

      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 16) + 24,
          gap: 16,
        }}
      >
        <View
          style={{
            gap: 10,
          }}
        >
          <View
            style={{
              width: "100%",
              minHeight: 50,
              flexDirection: "row",
              alignItems: "center",
              borderRadius: 16,
              borderWidth: 1,
              borderColor: isDark ? THEME.borderDark : THEME.borderLight,
              backgroundColor: inputBg,
              paddingLeft: 15,
            }}
          >
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={() => void addDraft()}
              returnKeyType="done"
              placeholder="Add milk, apples, oats…"
              placeholderTextColor={textMuted}
              accessibilityLabel="New shopping list item"
              style={{
                flex: 1,
                color: textPrimary,
                fontSize: 16,
                paddingVertical: 12,
              }}
            />
            <Pressable
              onPress={() => void addDraft()}
              disabled={!draft.trim()}
              accessibilityRole="button"
              accessibilityLabel="Add item"
              accessibilityState={{ disabled: !draft.trim() }}
              style={{
                width: 48,
                height: 48,
                alignItems: "center",
                justifyContent: "center",
                opacity: draft.trim() ? 1 : 0.35,
              }}
            >
              <Plus size={22} color={THEME.primaryBright} strokeWidth={2.5} />
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable
              onPress={() => void shareList()}
              accessibilityRole="button"
              accessibilityLabel="Share shopping list"
              style={{
                flex: 1,
                minHeight: 46,
                borderRadius: 15,
                borderWidth: 1,
                borderColor: isDark ? THEME.borderDark : THEME.borderLight,
                backgroundColor: cardBg,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <Share2 size={18} color={THEME.primaryBright} />
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 14,
                  fontWeight: "700",
                }}
              >
                Share
              </RNText>
            </Pressable>
            <Pressable
              onPress={() => router.push("/recipes")}
              accessibilityRole="button"
              accessibilityLabel="Open recipe book"
              style={{
                flex: 1.4,
                minHeight: 46,
                borderRadius: 15,
                backgroundColor: THEME.primary,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <ChefHat size={18} color={THEME.white} />
              <RNText
                style={{
                  color: THEME.white,
                  fontSize: 14,
                  fontWeight: "800",
                }}
              >
                Recipe book
              </RNText>
            </Pressable>
          </View>
        </View>

        {preferredStore ? (
          <RNText style={{ color: textMuted, fontSize: 12, lineHeight: 17 }}>
            Buy options prefer {preferredStore.displayName}, based on your last
            recognized receipt.
          </RNText>
        ) : null}

        {items.length === 0 ? (
          <SurfaceCard
            isDark={isDark}
            style={{
              minHeight: 260,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: 36,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: isDark
                  ? "rgba(34,197,94,0.16)"
                  : "rgba(21,128,61,0.1)",
              }}
            >
              <ShoppingBasket size={34} color={THEME.primaryBright} />
            </View>
            <RNText
              style={{
                color: textPrimary,
                fontSize: 20,
                fontWeight: "800",
                marginTop: 18,
              }}
            >
              Your list is ready
            </RNText>
            <RNText
              style={{
                color: textMuted,
                fontSize: 14,
                lineHeight: 20,
                marginTop: 6,
                textAlign: "center",
              }}
            >
              Add items here or save products and healthier swaps as you scan.
            </RNText>
          </SurfaceCard>
        ) : (
          <View style={{ gap: 20 }}>
            {itemGroups.map((group) => (
              <View
                key={group.id}
                accessibilityLabel={`${group.title}, ${group.items.length} items`}
              >
                <View
                  style={{
                    minHeight: 40,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 9,
                    paddingHorizontal: 4,
                    marginBottom: 8,
                  }}
                >
                  {group.recipe ? (
                    <ChefHat size={18} color={THEME.primaryBright} />
                  ) : (
                    <ListChecks size={18} color={THEME.primaryBright} />
                  )}
                  <RNText
                    numberOfLines={2}
                    style={{
                      flex: 1,
                      color: textPrimary,
                      fontSize: 16,
                      fontWeight: "800",
                    }}
                  >
                    {group.title}
                  </RNText>
                  <RNText style={{ color: textMuted, fontSize: 12 }}>
                    {group.items.filter((item) => !item.completed).length} left
                  </RNText>
                </View>
                <View
                  style={{
                    borderRadius: 22,
                    backgroundColor: cardBg,
                    overflow: "hidden",
                    ...(isDark
                      ? { borderWidth: 1, borderColor: THEME.borderDark }
                      : THEME.shadowCard),
                  }}
                >
                  {group.items.map((item, index) => (
                    <View
                      key={item.id}
                      style={{
                        minHeight: 68,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        borderTopWidth: index === 0 ? 0 : 1,
                        borderTopColor: divider,
                      }}
                    >
                      <Pressable
                        onPress={() => void toggleShoppingListItem(item.id)}
                        accessibilityRole="checkbox"
                        accessibilityLabel={`Mark ${item.name} ${item.completed ? "not completed" : "completed"}`}
                        accessibilityState={{ checked: item.completed }}
                        hitSlop={8}
                        style={{
                          width: 36,
                          height: 44,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {item.completed ? (
                          <View
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 12,
                              alignItems: "center",
                              justifyContent: "center",
                              backgroundColor: THEME.primary,
                            }}
                          >
                            <Check
                              size={15}
                              color={THEME.white}
                              strokeWidth={3}
                            />
                          </View>
                        ) : (
                          <Circle
                            size={24}
                            color={textMuted}
                            strokeWidth={1.8}
                          />
                        )}
                      </Pressable>
                      <RNText
                        numberOfLines={2}
                        style={{
                          flex: 1,
                          color: item.completed ? textMuted : textPrimary,
                          fontSize: 15,
                          fontWeight: item.completed ? "500" : "700",
                          lineHeight: 20,
                          textDecorationLine: item.completed
                            ? "line-through"
                            : "none",
                        }}
                      >
                        {item.name}
                      </RNText>
                      <Pressable
                        onPress={() =>
                          promptBuyWhere(item.name, countryCode, preferredStore)
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Buy ${item.name}`}
                        hitSlop={6}
                        style={{
                          minHeight: 36,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                          borderRadius: 11,
                          backgroundColor: THEME.primary,
                          paddingHorizontal: 10,
                        }}
                      >
                        <ExternalLink size={13} color={THEME.white} />
                        <RNText
                          style={{
                            color: THEME.white,
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          Buy
                        </RNText>
                      </Pressable>
                      <Pressable
                        onPress={() => void removeShoppingListItem(item.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${item.name}`}
                        hitSlop={6}
                        style={{
                          width: 34,
                          height: 40,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Trash2 size={17} color={textMuted} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}

        {completedCount > 0 ? (
          <Pressable
            onPress={() => void clearCompletedShoppingListItems()}
            accessibilityRole="button"
            accessibilityLabel={`Clear ${completedCount} completed items`}
            style={({ pressed }) => ({
              minHeight: 46,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              borderRadius: 15,
              borderWidth: 1,
              borderColor: isDark ? THEME.borderDark : THEME.borderLight,
              backgroundColor: cardBg,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <ListChecks size={18} color={THEME.primaryBright} />
            <RNText
              style={{
                color: THEME.primaryBright,
                fontSize: 14,
                fontWeight: "700",
              }}
            >
              Clear completed ({completedCount})
            </RNText>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
