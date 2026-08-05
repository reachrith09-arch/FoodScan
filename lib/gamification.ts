/**
 * Light gamification: scan streaks, milestone badges, and weekly challenges.
 * Derived from scan history — health-aligned, not arcade points.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  chatsForEarnKind,
  grantBonusAssistantChats,
  prizeLabelForEarnKind,
} from "@/lib/assistant-credits";
import {
  pickWeeklyQuests,
  QUEST_BANK,
  type QuestDef,
  type QuestMetric,
} from "@/lib/quest-bank";
import type { ScanResult } from "@/types/food";

const STORAGE_KEY = "GAMIFICATION";
const SCAN_HISTORY_KEY = "SCAN_HISTORY";

export type BadgeId =
  | "first_scan"
  | "scans_10"
  | "scans_50"
  | "streak_3"
  | "streak_7"
  | "streak_14"
  | "high_score"
  | "score_90"
  | "morning_scout"
  | "twilight_taster"
  | "double_helping"
  | "week_warrior";

export type ChallengeId = string;

export type BadgeIconKey =
  | "sprout"
  | "compass"
  | "search"
  | "flame"
  | "sun"
  | "moon"
  | "sparkles"
  | "gem"
  | "layers"
  | "trophy"
  | "leaf"
  | "zap";

export type ChallengeIconKey = import("@/lib/quest-bank").QuestIconKey;

export interface BadgeDef {
  id: BadgeId;
  title: string;
  description: string;
  icon: BadgeIconKey;
  /** Warm FoodScan-adjacent accent (not purple). */
  accent: string;
  seal: string;
}

export interface ChallengeDef {
  id: ChallengeId;
  title: string;
  description: string;
  target: number;
  icon: ChallengeIconKey;
  accent: string;
  hook: string;
  metric: import("@/lib/quest-bank").QuestMetric;
  scoreFloor?: number;
  minScans?: number;
}

export interface ChallengeProgress {
  id: ChallengeId;
  title: string;
  description: string;
  target: number;
  current: number;
  done: boolean;
  icon: ChallengeIconKey;
  accent: string;
  hook: string;
  metric: import("@/lib/quest-bank").QuestMetric;
}

export type EarnCelebrationKind = "seal" | "quest";

export interface EarnCelebration {
  id: string;
  kind: EarnCelebrationKind;
  title: string;
  detail: string;
  accent: string;
  /** Two-letter seal mark when kind === "seal". */
  seal?: string;
}

export interface GamificationSnapshot {
  currentStreak: number;
  longestStreak: number;
  streakAlive: boolean;
  badges: Array<BadgeDef & { unlocked: boolean; unlockedAt?: number }>;
  challenges: ChallengeProgress[];
  weekLabel: string;
  newlyUnlocked: BadgeId[];
  /** Set when today's first scan continues/extends the streak — UI should celebrate once. */
  pendingStreakCelebration: number | null;
  pendingEarnCelebrations: EarnCelebration[];
}

interface PersistedGamification {
  unlockedBadges: Partial<Record<BadgeId, number>>;
  longestStreak: number;
  completedChallengeKeys: string[];
  /** Date key we already celebrated for (once per day). */
  lastCelebratedStreakDateKey?: string;
  pendingStreakCelebration?: number | null;
  pendingEarnCelebrations?: EarnCelebration[];
}

type StreakCelebrationListener = (days: number) => void;
const streakCelebrationListeners = new Set<StreakCelebrationListener>();

export function subscribeStreakCelebration(
  listener: StreakCelebrationListener,
): () => void {
  streakCelebrationListeners.add(listener);
  return () => {
    streakCelebrationListeners.delete(listener);
  };
}

function emitStreakCelebration(days: number) {
  for (const listener of streakCelebrationListeners) {
    try {
      listener(days);
    } catch {
      // ignore listener errors
    }
  }
}

type EarnCelebrationListener = (item: EarnCelebration) => void;
const earnCelebrationListeners = new Set<EarnCelebrationListener>();

export function subscribeEarnCelebration(
  listener: EarnCelebrationListener,
): () => void {
  earnCelebrationListeners.add(listener);
  return () => {
    earnCelebrationListeners.delete(listener);
  };
}

function emitEarnCelebration(item: EarnCelebration) {
  for (const listener of earnCelebrationListeners) {
    try {
      listener(item);
    } catch {
      // ignore listener errors
    }
  }
}

/** True when celebration id is a Settings preview (do not persist/consume). */
export function isPreviewCelebrationId(id: string): boolean {
  return id.startsWith("preview:");
}

let streakPreviewActive = false;

/** Preview streak overlay without touching persisted pending state. */
export function previewStreakCelebration(days = 5): void {
  streakPreviewActive = true;
  emitStreakCelebration(Math.max(1, Math.round(days)));
}

/** Call from streak host on dismiss — returns whether this play was a preview. */
export function consumeStreakPreviewFlag(): boolean {
  const was = streakPreviewActive;
  streakPreviewActive = false;
  return was;
}

/** Preview seal or quest overlay without persisting. */
export function previewEarnCelebration(kind: EarnCelebrationKind): void {
  const now = Date.now();
  if (kind === "seal") {
    emitEarnCelebration({
      id: `preview:seal:${now}`,
      kind: "seal",
      title: "First Scan",
      detail: "Preview — sealed for logging your first food.",
      accent: "#15803d",
      seal: "FS",
    });
    return;
  }
  emitEarnCelebration({
    id: `preview:quest:${now}`,
    kind: "quest",
    title: "Scan 3 times",
    detail: "Preview — quest cleared · +2 Sprout chats",
    accent: "#0f766e",
  });
}

/** Closest open quest → short next-action line for Insights. */
export function nextQuestAction(challenges: ChallengeProgress[]): string {
  const open = challenges.filter((c) => !c.done);
  if (open.length === 0) return "Week cleared";

  open.sort((a, b) => {
    const pa = a.target > 0 ? a.current / a.target : 0;
    const pb = b.target > 0 ? b.current / b.target : 0;
    return pb - pa;
  });
  const next = open[0];
  if (next.metric === "avg_score") {
    return next.current >= next.target
      ? "Hold your average"
      : `Avg ${next.current} → ${next.target}`;
  }
  if (next.metric === "best_score") {
    return next.current >= next.target
      ? "Best hit"
      : `Find a ${next.target}+`;
  }
  const left = Math.max(0, next.target - next.current);
  if (left <= 0) return "Almost cleared";
  switch (next.metric) {
    case "scan_count":
    case "unique_products":
    case "score_count":
    case "morning_count":
    case "evening_count":
    case "weekend_count":
    case "weekday_count":
      return left === 1 ? "1 scan to clear" : `${left} scans to clear`;
    case "active_days":
    case "multi_scan_days":
      return left === 1 ? "1 more day" : `${left} more days`;
    default:
      return `${next.current}/${next.target} to go`;
  }
}

/** Next locked seal title for Insights. */
export function nextSealAction(
  badges: GamificationSnapshot["badges"],
): string {
  const next = badges.find((b) => !b.unlocked);
  if (!next) return "All earned";
  return `Next: ${next.title}`;
}

const BADGES: BadgeDef[] = [
  {
    id: "first_scan",
    title: "Kitchen Doorway",
    description: "You opened the door — first food logged.",
    icon: "sprout",
    accent: "#15803d",
    seal: "KD",
  },
  {
    id: "scans_10",
    title: "Pantry Cartographer",
    description: "Mapped 10 labels across your week.",
    icon: "compass",
    accent: "#0f766e",
    seal: "PC",
  },
  {
    id: "scans_50",
    title: "Ingredient Archaeologist",
    description: "50 digs into what’s really in your food.",
    icon: "search",
    accent: "#166534",
    seal: "IA",
  },
  {
    id: "streak_3",
    title: "Three-Day Simmer",
    description: "Kept the pot warm three days running.",
    icon: "flame",
    accent: "#b45309",
    seal: "3D",
  },
  {
    id: "streak_7",
    title: "Sunday-to-Sunday",
    description: "A full week of showing up for your plate.",
    icon: "flame",
    accent: "#c2410c",
    seal: "7D",
  },
  {
    id: "streak_14",
    title: "Fortnight Flame",
    description: "Fourteen days. The habit is cooking.",
    icon: "zap",
    accent: "#9a3412",
    seal: "14",
  },
  {
    id: "high_score",
    title: "Garden Plate",
    description: "Logged a food scoring 80 or higher.",
    icon: "leaf",
    accent: "#16a34a",
    seal: "GP",
  },
  {
    id: "score_90",
    title: "Emerald Fork",
    description: "Found a standout 90+ score.",
    icon: "gem",
    accent: "#047857",
    seal: "EF",
  },
  {
    id: "morning_scout",
    title: "Sunrise Scout",
    description: "Scanned before 11am — fuel the day early.",
    icon: "sun",
    accent: "#ca8a04",
    seal: "SS",
  },
  {
    id: "twilight_taster",
    title: "Twilight Taster",
    description: "Scanned after 7pm — curious to the last bite.",
    icon: "moon",
    accent: "#1e3a5f",
    seal: "TT",
  },
  {
    id: "double_helping",
    title: "Second Helping",
    description: "Logged two foods on the same day.",
    icon: "layers",
    accent: "#15803d",
    seal: "2H",
  },
  {
    id: "week_warrior",
    title: "Quest Cleared",
    description: "Finished a weekly FoodScan challenge.",
    icon: "trophy",
    accent: "#a16207",
    seal: "QC",
  },
];

function toDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fromDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map((x) => Number(x));
  return new Date(y, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0);
}

function addDays(dateKey: string, days: number): string {
  const dt = fromDateKey(dateKey);
  dt.setDate(dt.getDate() + days);
  return toDateKey(dt.getTime());
}

function getTodayKey(): string {
  return toDateKey(Date.now());
}

/** Monday-start week key (YYYY-MM-DD of that Monday). */
export function getWeekStartKey(dateKey: string = getTodayKey()): string {
  const dt = fromDateKey(dateKey);
  const day = dt.getDay(); // 0 Sun … 6 Sat
  const offset = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + offset);
  return toDateKey(dt.getTime());
}

function challengeCompletionKey(weekStart: string, id: ChallengeId): string {
  return `${weekStart}:${id}`;
}

async function loadHistory(): Promise<ScanResult[]> {
  const raw = await AsyncStorage.getItem(SCAN_HISTORY_KEY);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as ScanResult[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function normalizeEarnCelebrations(raw: unknown): EarnCelebration[] {
  if (!Array.isArray(raw)) return [];
  const out: EarnCelebration[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const e = item as Partial<EarnCelebration>;
    if (
      (e.kind !== "seal" && e.kind !== "quest") ||
      typeof e.id !== "string" ||
      typeof e.title !== "string" ||
      typeof e.detail !== "string" ||
      typeof e.accent !== "string"
    ) {
      continue;
    }
    out.push({
      id: e.id,
      kind: e.kind,
      title: e.title,
      detail: e.detail,
      accent: e.accent,
      ...(typeof e.seal === "string" ? { seal: e.seal } : {}),
    });
  }
  return out;
}

async function loadState(): Promise<PersistedGamification> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return { unlockedBadges: {}, longestStreak: 0, completedChallengeKeys: [] };
  }
  try {
    const parsed = JSON.parse(raw) as PersistedGamification;
    return {
      unlockedBadges: parsed.unlockedBadges ?? {},
      longestStreak: Number(parsed.longestStreak) || 0,
      completedChallengeKeys: Array.isArray(parsed.completedChallengeKeys)
        ? parsed.completedChallengeKeys
        : [],
      lastCelebratedStreakDateKey: parsed.lastCelebratedStreakDateKey,
      pendingStreakCelebration:
        typeof parsed.pendingStreakCelebration === "number"
          ? parsed.pendingStreakCelebration
          : null,
      pendingEarnCelebrations: normalizeEarnCelebrations(
        parsed.pendingEarnCelebrations,
      ),
    };
  } catch {
    return { unlockedBadges: {}, longestStreak: 0, completedChallengeKeys: [] };
  }
}

async function saveState(state: PersistedGamification): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** Consecutive days with ≥1 scan. Alive if today or yesterday is in the streak. */
export function computeStreak(history: ScanResult[]): {
  current: number;
  alive: boolean;
} {
  const days = new Set(history.map((s) => toDateKey(s.timestamp)));
  const today = getTodayKey();
  const yesterday = addDays(today, -1);

  let start = today;
  if (!days.has(today)) {
    if (!days.has(yesterday)) return { current: 0, alive: false };
    start = yesterday;
  }

  let count = 0;
  let cursor = start;
  while (days.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return { current: count, alive: true };
}

function scansInWeek(
  history: ScanResult[],
  weekStart: string,
): ScanResult[] {
  const weekEnd = addDays(weekStart, 6);
  return history.filter((s) => {
    const k = toDateKey(s.timestamp);
    return k >= weekStart && k <= weekEnd;
  });
}

function productLabel(scan: ScanResult): string {
  const name =
    scan.mealDishSummary?.trim() ||
    scan.product?.product_name?.trim() ||
    scan.product?.generic_name?.trim() ||
    "";
  return name.toLowerCase();
}

function isWeekend(ts: number): boolean {
  const d = new Date(ts).getDay();
  return d === 0 || d === 6;
}

function evaluateQuest(
  quest: QuestDef,
  weekScans: ScanResult[],
): { current: number; done: boolean } {
  const scores = weekScans
    .map((s) => s.analysis?.overallScore)
    .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  const avg =
    scores.length === 0
      ? 0
      : scores.reduce((a, b) => a + b, 0) / scores.length;
  const activeDays = new Set(weekScans.map((s) => toDateKey(s.timestamp))).size;
  const byDay = new Map<string, number>();
  for (const s of weekScans) {
    const k = toDateKey(s.timestamp);
    byDay.set(k, (byDay.get(k) ?? 0) + 1);
  }
  const multiDays = [...byDay.values()].filter((n) => n >= 2).length;
  const unique = new Set(
    weekScans.map(productLabel).filter((n) => n.length > 0),
  ).size;
  const morning = weekScans.filter((s) => hourOf(s.timestamp) < 11).length;
  const evening = weekScans.filter((s) => hourOf(s.timestamp) >= 19).length;
  const weekend = weekScans.filter((s) => isWeekend(s.timestamp)).length;
  const weekday = weekScans.filter((s) => !isWeekend(s.timestamp)).length;
  const best = scores.length === 0 ? 0 : Math.max(...scores);
  const floor = quest.scoreFloor ?? 75;
  const scoreHits = weekScans.filter(
    (s) =>
      typeof s.analysis?.overallScore === "number" &&
      s.analysis.overallScore >= floor,
  ).length;

  const metric: QuestMetric = quest.metric;
  switch (metric) {
    case "scan_count": {
      const current = Math.min(weekScans.length, quest.target);
      return { current, done: weekScans.length >= quest.target };
    }
    case "active_days": {
      const current = Math.min(activeDays, quest.target);
      return { current, done: activeDays >= quest.target };
    }
    case "avg_score": {
      const minScans = quest.minScans ?? 2;
      const current = scores.length === 0 ? 0 : Math.round(avg);
      const done = scores.length >= minScans && avg >= quest.target;
      return { current, done };
    }
    case "score_count": {
      const current = Math.min(scoreHits, quest.target);
      return { current, done: scoreHits >= quest.target };
    }
    case "morning_count": {
      const current = Math.min(morning, quest.target);
      return { current, done: morning >= quest.target };
    }
    case "evening_count": {
      const current = Math.min(evening, quest.target);
      return { current, done: evening >= quest.target };
    }
    case "multi_scan_days": {
      const current = Math.min(multiDays, quest.target);
      return { current, done: multiDays >= quest.target };
    }
    case "unique_products": {
      const current = Math.min(unique, quest.target);
      return { current, done: unique >= quest.target };
    }
    case "best_score": {
      const current = Math.round(best);
      return { current, done: best >= quest.target };
    }
    case "weekend_count": {
      const current = Math.min(weekend, quest.target);
      return { current, done: weekend >= quest.target };
    }
    case "weekday_count": {
      const current = Math.min(weekday, quest.target);
      return { current, done: weekday >= quest.target };
    }
    default: {
      const current = Math.min(weekScans.length, quest.target);
      return { current, done: weekScans.length >= quest.target };
    }
  }
}

function challengeProgress(
  history: ScanResult[],
  weekStart: string,
): ChallengeProgress[] {
  const weekScans = scansInWeek(history, weekStart);
  const weekly = pickWeeklyQuests(weekStart);
  return weekly.map((q) => {
    const { current, done } = evaluateQuest(q, weekScans);
    return {
      id: q.id,
      title: q.title,
      description: q.description,
      target: q.target,
      current,
      done,
      icon: q.icon,
      accent: q.accent,
      hook: q.hook,
      metric: q.metric,
    };
  });
}

function hourOf(ts: number): number {
  return new Date(ts).getHours();
}

function earnedBadgeIds(
  history: ScanResult[],
  streak: number,
  anyChallengeDone: boolean,
): BadgeId[] {
  const earned: BadgeId[] = [];
  const total = history.length;
  if (total >= 1) earned.push("first_scan");
  if (total >= 10) earned.push("scans_10");
  if (total >= 50) earned.push("scans_50");
  if (streak >= 3) earned.push("streak_3");
  if (streak >= 7) earned.push("streak_7");
  if (streak >= 14) earned.push("streak_14");
  if (
    history.some(
      (s) =>
        typeof s.analysis?.overallScore === "number" &&
        s.analysis.overallScore >= 80,
    )
  ) {
    earned.push("high_score");
  }
  if (
    history.some(
      (s) =>
        typeof s.analysis?.overallScore === "number" &&
        s.analysis.overallScore >= 90,
    )
  ) {
    earned.push("score_90");
  }
  if (history.some((s) => hourOf(s.timestamp) < 11)) {
    earned.push("morning_scout");
  }
  if (history.some((s) => hourOf(s.timestamp) >= 19)) {
    earned.push("twilight_taster");
  }
  const byDay = new Map<string, number>();
  for (const s of history) {
    const k = toDateKey(s.timestamp);
    byDay.set(k, (byDay.get(k) ?? 0) + 1);
  }
  if ([...byDay.values()].some((n) => n >= 2)) {
    earned.push("double_helping");
  }
  if (anyChallengeDone) earned.push("week_warrior");
  return earned;
}

/**
 * Recompute streaks/challenges from history, unlock new badges, persist.
 * Call after a scan is saved.
 */
export async function refreshGamification(): Promise<GamificationSnapshot> {
  const [history, state] = await Promise.all([loadHistory(), loadState()]);
  const { current, alive } = computeStreak(history);
  const longestStreak = Math.max(state.longestStreak, current);
  const weekStart = getWeekStartKey();
  const challenges = challengeProgress(history, weekStart);
  const anyChallengeDone = challenges.some((c) => c.done);

  const completedChallengeKeys = [...state.completedChallengeKeys];
  const newlyClearedQuests: ChallengeProgress[] = [];
  for (const c of challenges) {
    if (!c.done) continue;
    const key = challengeCompletionKey(weekStart, c.id);
    if (!completedChallengeKeys.includes(key)) {
      completedChallengeKeys.push(key);
      newlyClearedQuests.push(c);
    }
  }

  const unlockedBadges = { ...state.unlockedBadges };
  const newlyUnlocked: BadgeId[] = [];
  const now = Date.now();
  for (const id of earnedBadgeIds(history, current, anyChallengeDone)) {
    if (unlockedBadges[id] == null) {
      unlockedBadges[id] = now;
      newlyUnlocked.push(id);
    }
  }

  const today = getTodayKey();
  const scannedToday = history.some((s) => toDateKey(s.timestamp) === today);
  let pendingStreakCelebration = state.pendingStreakCelebration ?? null;
  let lastCelebratedStreakDateKey = state.lastCelebratedStreakDateKey;
  let justQueuedCelebration = false;

  if (
    scannedToday &&
    current > 0 &&
    lastCelebratedStreakDateKey !== today
  ) {
    pendingStreakCelebration = current;
    lastCelebratedStreakDateKey = today;
    justQueuedCelebration = true;
  }

  const freshEarn: EarnCelebration[] = [];
  let chatsGranted = 0;
  for (const id of newlyUnlocked) {
    const badge = BADGES.find((b) => b.id === id);
    if (!badge) continue;
    const prize = prizeLabelForEarnKind("seal");
    chatsGranted += chatsForEarnKind("seal");
    freshEarn.push({
      id: `seal:${id}:${now}`,
      kind: "seal",
      title: badge.title,
      detail: `${badge.description} ${prize}.`,
      accent: badge.accent,
      seal: badge.seal,
    });
  }
  for (const c of newlyClearedQuests) {
    const prize = prizeLabelForEarnKind("quest");
    chatsGranted += chatsForEarnKind("quest");
    freshEarn.push({
      id: `quest:${weekStart}:${c.id}`,
      kind: "quest",
      title: c.title,
      detail: `Quest cleared · ${prize}`,
      accent: c.accent,
    });
  }
  if (chatsGranted > 0) {
    await grantBonusAssistantChats(chatsGranted);
  }

  const pendingEarnCelebrations = [
    ...(state.pendingEarnCelebrations ?? []),
    ...freshEarn,
  ].slice(-8);

  const next: PersistedGamification = {
    unlockedBadges,
    longestStreak,
    completedChallengeKeys: completedChallengeKeys.slice(-120),
    lastCelebratedStreakDateKey,
    pendingStreakCelebration,
    pendingEarnCelebrations,
  };
  await saveState(next);

  if (justQueuedCelebration && pendingStreakCelebration != null) {
    emitStreakCelebration(pendingStreakCelebration);
  }
  for (const item of freshEarn) {
    emitEarnCelebration(item);
  }

  const weekEnd = addDays(weekStart, 6);
  const weekLabel = `${fromDateKey(weekStart).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })} – ${fromDateKey(weekEnd).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })}`;

  return {
    currentStreak: current,
    longestStreak,
    streakAlive: alive,
    badges: BADGES.map((b) => ({
      ...b,
      unlocked: unlockedBadges[b.id] != null,
      unlockedAt: unlockedBadges[b.id],
    })),
    challenges,
    weekLabel,
    newlyUnlocked,
    pendingStreakCelebration,
    pendingEarnCelebrations,
  };
}

export async function getGamificationSnapshot(): Promise<GamificationSnapshot> {
  return refreshGamification();
}

/** Clear a one-shot streak celebration after the overlay finishes. */
export async function consumeStreakCelebration(): Promise<void> {
  const state = await loadState();
  if (state.pendingStreakCelebration == null) return;
  await saveState({ ...state, pendingStreakCelebration: null });
}

/** Peek without recomputing unlocks — used by the overlay host on mount. */
export async function peekPendingStreakCelebration(): Promise<number | null> {
  const state = await loadState();
  return state.pendingStreakCelebration ?? null;
}

/** Remove one earn celebration after the overlay finishes. */
export async function consumeEarnCelebration(id: string): Promise<void> {
  const state = await loadState();
  const pending = state.pendingEarnCelebrations ?? [];
  if (!pending.some((e) => e.id === id)) return;
  await saveState({
    ...state,
    pendingEarnCelebrations: pending.filter((e) => e.id !== id),
  });
}

/** Peek queued seal/quest moments — used by the overlay host on mount. */
export async function peekPendingEarnCelebrations(): Promise<EarnCelebration[]> {
  const state = await loadState();
  return state.pendingEarnCelebrations ?? [];
}

export async function clearGamification(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}

export { BADGES, QUEST_BANK as CHALLENGES };
export { pickWeeklyQuests, QUEST_BANK, WEEKLY_QUEST_COUNT } from "@/lib/quest-bank";
