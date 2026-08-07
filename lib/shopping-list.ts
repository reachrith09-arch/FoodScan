import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  normalizeShoppingListName,
  shoppingListDedupeKey,
} from "@/lib/shopping-list-normalize";

export {
  normalizeShoppingListName,
  shoppingListLabelFromRecipeIngredient,
} from "@/lib/shopping-list-normalize";

const SHOPPING_LIST_KEY = "SHOPPING_LIST";

export interface ShoppingListSource {
  type: "recipe";
  id: string;
  title: string;
}

export interface ShoppingListItem {
  id: string;
  name: string;
  completed: boolean;
  createdAt: number;
  source?: ShoppingListSource;
}

export interface AddShoppingListResult {
  item: ShoppingListItem;
  added: boolean;
}

export interface AddShoppingListItemsResult {
  addedCount: number;
  existingCount: number;
}

type ShoppingListListener = (items: ShoppingListItem[]) => void;

const listeners = new Set<ShoppingListListener>();
let mutationQueue: Promise<unknown> = Promise.resolve();

function dedupeKey(name: string, source?: ShoppingListSource): string {
  return `${source?.type ?? "other"}:${source?.id ?? ""}:${shoppingListDedupeKey(name)}`;
}

function isShoppingListItem(value: unknown): value is ShoppingListItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<ShoppingListItem>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.completed === "boolean" &&
    typeof item.createdAt === "number"
  );
}

function sanitizeSource(value: unknown): ShoppingListSource | undefined {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Partial<ShoppingListSource>;
  if (
    source.type !== "recipe" ||
    typeof source.id !== "string" ||
    typeof source.title !== "string"
  ) {
    return undefined;
  }
  const id = source.id.trim().slice(0, 120);
  const title = source.title.trim().slice(0, 240);
  return id && title ? { type: "recipe", id, title } : undefined;
}

function sanitizeItems(value: unknown): ShoppingListItem[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const items: ShoppingListItem[] = [];
  for (const item of value) {
    if (!isShoppingListItem(item)) continue;
    const name = normalizeShoppingListName(item.name);
    const source = sanitizeSource(item.source);
    const key = dedupeKey(name, source);
    if (!name || seen.has(key)) continue;
    seen.add(key);
    items.push({ ...item, name, source });
  }
  return items.sort((a, b) => a.createdAt - b.createdAt);
}

function notify(items: ShoppingListItem[]): void {
  for (const listener of listeners) listener(items);
}

async function persist(items: ShoppingListItem[]): Promise<ShoppingListItem[]> {
  await AsyncStorage.setItem(SHOPPING_LIST_KEY, JSON.stringify(items));
  notify(items);
  return items;
}

function enqueue<T>(mutation: () => Promise<T>): Promise<T> {
  const next = mutationQueue.then(mutation, mutation);
  mutationQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export async function getShoppingList(): Promise<ShoppingListItem[]> {
  try {
    const raw = await AsyncStorage.getItem(SHOPPING_LIST_KEY);
    return raw ? sanitizeItems(JSON.parse(raw) as unknown) : [];
  } catch {
    return [];
  }
}

export function subscribeToShoppingList(
  listener: ShoppingListListener,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function addShoppingListItem(
  itemName: string,
  source?: ShoppingListSource,
): Promise<AddShoppingListResult | null> {
  const name = normalizeShoppingListName(itemName);
  if (!name) return null;
  const safeSource = sanitizeSource(source);

  return enqueue(async () => {
    const items = await getShoppingList();
    const existingIndex = items.findIndex(
      (item) =>
        dedupeKey(item.name, item.source) === dedupeKey(name, safeSource),
    );
    if (existingIndex >= 0) {
      const existing = items[existingIndex];
      if (existing.completed) {
        const restored = { ...existing, completed: false };
        const next = [...items];
        next[existingIndex] = restored;
        await persist(next);
        return { item: restored, added: false };
      }
      notify(items);
      return { item: existing, added: false };
    }

    const item: ShoppingListItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      completed: false,
      createdAt: Date.now(),
      source: safeSource,
    };
    await persist([...items, item]);
    return { item, added: true };
  });
}

export async function addShoppingListItems(
  itemNames: readonly string[],
  source?: ShoppingListSource,
): Promise<AddShoppingListItemsResult> {
  let addedCount = 0;
  let existingCount = 0;
  for (const name of itemNames) {
    const result = await addShoppingListItem(name, source);
    if (!result) continue;
    if (result.added) addedCount += 1;
    else existingCount += 1;
  }
  return { addedCount, existingCount };
}

export async function toggleShoppingListItem(
  id: string,
  completed?: boolean,
): Promise<void> {
  await enqueue(async () => {
    const items = await getShoppingList();
    const next = items.map((item) =>
      item.id === id
        ? { ...item, completed: completed ?? !item.completed }
        : item,
    );
    await persist(next);
  });
}

export async function removeShoppingListItem(id: string): Promise<void> {
  await enqueue(async () => {
    const items = await getShoppingList();
    await persist(items.filter((item) => item.id !== id));
  });
}

export async function clearCompletedShoppingListItems(): Promise<void> {
  await enqueue(async () => {
    const items = await getShoppingList();
    await persist(items.filter((item) => !item.completed));
  });
}

export async function clearShoppingList(): Promise<void> {
  await enqueue(async () => {
    await AsyncStorage.removeItem(SHOPPING_LIST_KEY);
    notify([]);
  });
}
