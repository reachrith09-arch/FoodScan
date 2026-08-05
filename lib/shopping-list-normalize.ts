/** Stable display normalization used before shopping-list persistence. */
export function normalizeShoppingListName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function shoppingListDedupeKey(name: string): string {
  return normalizeShoppingListName(name).toLocaleLowerCase();
}
