import { useRouter } from "expo-router";
import { Check, ShoppingBasket } from "lucide-react-native";
import * as React from "react";
import { Pressable, Text as RNText, type ViewStyle } from "react-native";
import {
  addShoppingListItem,
  getShoppingList,
  subscribeToShoppingList,
} from "@/lib/shopping-list";
import { shoppingListDedupeKey } from "@/lib/shopping-list-normalize";
import { THEME } from "@/lib/theme";

export function ShoppingListButton({
  itemName,
  compact = false,
  style,
}: {
  itemName: string;
  compact?: boolean;
  style?: ViewStyle;
}) {
  const router = useRouter();
  const [added, setAdded] = React.useState(false);

  React.useEffect(() => {
    let mounted = true;
    const update = (items: Awaited<ReturnType<typeof getShoppingList>>) => {
      if (!mounted) return;
      const key = shoppingListDedupeKey(itemName);
      setAdded(
        items.some(
          (item) => !item.completed && shoppingListDedupeKey(item.name) === key,
        ),
      );
    };
    void getShoppingList().then(update);
    const unsubscribe = subscribeToShoppingList(update);
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [itemName]);

  const addItem = async () => {
    if (added) {
      router.push("/shopping-list");
      return;
    }
    const result = await addShoppingListItem(itemName);
    if (!result) return;
    setAdded(true);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        added
          ? `${itemName} is on your shopping list. Open shopping list`
          : `Add ${itemName} to shopping list`
      }
      accessibilityState={{ selected: added }}
      hitSlop={compact ? 8 : undefined}
      onPress={(event) => {
        event?.stopPropagation?.();
        void addItem();
      }}
      style={({ pressed }) => [
        {
          minHeight: compact ? 32 : 44,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          borderRadius: compact ? 12 : 16,
          borderWidth: added ? 1 : 0,
          borderColor: "rgba(21,128,61,0.28)",
          backgroundColor: added ? "rgba(22,163,74,0.13)" : THEME.primary,
          paddingHorizontal: compact ? 11 : 16,
          paddingVertical: compact ? 6 : 10,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      {added ? (
        <Check size={compact ? 14 : 17} color={THEME.primaryBright} />
      ) : (
        <ShoppingBasket size={compact ? 14 : 17} color={THEME.white} />
      )}
      <RNText
        style={{
          color: added ? THEME.primaryBright : THEME.white,
          fontSize: compact ? 12 : 14,
          fontWeight: "700",
        }}
      >
        {added
          ? compact
            ? "On list"
            : "View shopping list"
          : compact
            ? "Add to list"
            : "Add to shopping list"}
      </RNText>
    </Pressable>
  );
}
