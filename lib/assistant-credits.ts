/**
 * Bonus AI assistant chats earned from clearing weekly quests / unlocking seals.
 * Intentionally modest so Pro (unlimited) stays clearly more valuable.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "BONUS_ASSISTANT_CHATS";

/** Chats granted when a weekly quest is cleared. */
export const CHATS_PER_QUEST = 1;
/** Chats granted when a seal is unlocked. */
export const CHATS_PER_SEAL = 1;
/** Hard cap on banked bonus chats — enough for a taste, not a free Pro. */
export const MAX_BONUS_CHATS = 5;

type Listener = (remaining: number) => void;
const listeners = new Set<Listener>();

function emit(remaining: number) {
  for (const listener of listeners) {
    try {
      listener(remaining);
    } catch {
      // ignore
    }
  }
}

export function subscribeBonusAssistantChats(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function getBonusAssistantChats(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const n = Number.parseInt(raw ?? "0", 10);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(MAX_BONUS_CHATS, Math.floor(n));
  } catch {
    return 0;
  }
}

/** Grant chats, capped at MAX_BONUS_CHATS. Returns the new balance. */
export async function grantBonusAssistantChats(
  amount: number,
): Promise<number> {
  if (!Number.isFinite(amount) || amount <= 0) {
    return getBonusAssistantChats();
  }
  const current = await getBonusAssistantChats();
  const next = Math.min(MAX_BONUS_CHATS, current + Math.floor(amount));
  await AsyncStorage.setItem(STORAGE_KEY, String(next));
  emit(next);
  return next;
}

/** Spend one bonus chat. Returns false if none left. */
export async function consumeBonusAssistantChat(): Promise<boolean> {
  const current = await getBonusAssistantChats();
  if (current <= 0) return false;
  const next = current - 1;
  await AsyncStorage.setItem(STORAGE_KEY, String(next));
  emit(next);
  return true;
}

export function chatsForEarnKind(kind: "seal" | "quest"): number {
  return kind === "seal" ? CHATS_PER_SEAL : CHATS_PER_QUEST;
}

export function prizeLabelForEarnKind(kind: "seal" | "quest"): string {
  const n = chatsForEarnKind(kind);
  return `+${n} assistant chat${n === 1 ? "" : "s"}`;
}

export async function clearBonusAssistantChats(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
  emit(0);
}
