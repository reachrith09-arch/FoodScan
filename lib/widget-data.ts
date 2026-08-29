import { Platform } from "react-native";
import {
  countScansLastNDays,
  countScansOnDay,
  getDailySummary,
  getTodayKey,
} from "@/lib/analytics";
import { parsePortionToGrams } from "@/lib/meal-score";
import { getDisplayProductName } from "@/lib/product-display";
import { getScanHistory } from "@/lib/storage";
import type { ScanResult } from "@/types/food";

/** App Group shared with the iOS widget extension. */
export const APP_GROUP = "group.com.atlosmedia.foodscan";

/** Single home-screen widget; feature changes with size (small/medium/large). */
export const WIDGET_KIND = "FoodScanWidget";

/** Reload current + any older kind names from prior builds. */
export const WIDGET_KINDS = [
  "FoodScanWidget",
  "FoodScanScoreWidget",
  "FoodScanGoalsWidget",
  "FoodScanCoachWidget",
] as const;

/** Default daily targets for the Daily Goals widget. */
export const WIDGET_GOALS = {
  proteinG: 50,
  fiberG: 28,
  vegServings: 5,
  waterGlasses: 8,
} as const;

export interface WidgetSnapshot {
  scansToday: number;
  scansWeek: number;
  estKcalToday: number;
  /** Today's running average overall score (0–100), or null */
  nutritionScore: number | null;
  avgScore: number | null;
  proteinG: number;
  fiberG: number;
  vegServings: number;
  /** Soft estimate from scans today (1 glass ≈ per scan), capped */
  waterGlasses: number;
  proteinGoalG: number;
  fiberGoalG: number;
  vegGoal: number;
  waterGoal: number;
  proteinPct: number;
  fiberPct: number;
  vegPct: number;
  waterPct: number;
  updatedAt: number;
  label: string;
  /** Time-of-day meal nudge */
  reminder: string;
  /** Short heuristic tip (reads like an AI nudge) */
  suggestion: string;
  /** Most recent scan display name */
  lastScanName: string;
}

const VEG_RE =
  /\b(spinach|kale|broccoli|lettuce|salad|carrot|tomato|cucumber|pepper|zucchini|courgette|onion|garlic|celery|cabbage|cauliflower|asparagus|green bean|peas|corn|mushroom|avocado|beet|radish|vegetable|veggie|greens|arugula|rocket|brussels|squash|eggplant|aubergine|bok choy|chard)\b/i;

function toDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function scanScale(scan: ScanResult): number {
  const portionG =
    parsePortionToGrams(scan.product.serving_size ?? "") ??
    (scan.mealIngredients?.some((l) => l.portion)
      ? scan.mealIngredients
          .map((l) => parsePortionToGrams(l.portion ?? "") ?? 0)
          .reduce((a, b) => a + b, 0) || null
      : null);
  return portionG != null && portionG > 0 ? portionG / 100 : 1;
}

function nutrientsFromToday(scans: ScanResult[]): {
  proteinG: number;
  fiberG: number;
  vegServings: number;
  scoreAvg: number | null;
} {
  let proteinG = 0;
  let fiberG = 0;
  let vegServings = 0;
  const scores: number[] = [];

  for (const scan of scans) {
    const scale = scanScale(scan);
    const n = scan.product.nutriments;
    proteinG +=
      (Number(n?.proteins_100g ?? n?.proteins ?? 0) || 0) * scale;
    fiberG += (Number(n?.fiber_100g ?? n?.fiber ?? 0) || 0) * scale;

    if (scan.analysis?.overallScore != null) {
      scores.push(scan.analysis.overallScore);
    }

    const blobs: string[] = [];
    if (scan.product.product_name) blobs.push(scan.product.product_name);
    if (scan.product.ingredients_text) blobs.push(scan.product.ingredients_text);
    if (scan.mealSummary) blobs.push(scan.mealSummary);
    for (const line of scan.mealIngredients ?? []) {
      if (line.name) blobs.push(line.name);
    }
    const text = blobs.join(" ");
    const matches = text.match(
      new RegExp(VEG_RE.source, "gi"),
    );
    if (matches?.length) {
      vegServings += Math.min(3, matches.length);
    } else if (VEG_RE.test(text)) {
      vegServings += 1;
    }
  }

  return {
    proteinG: Math.round(proteinG * 10) / 10,
    fiberG: Math.round(fiberG * 10) / 10,
    vegServings: Math.min(12, vegServings),
    scoreAvg:
      scores.length > 0
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null,
  };
}

function mealReminder(now = new Date()): string {
  const h = now.getHours();
  if (h < 10) return "Breakfast time — scan your morning meal";
  if (h < 14) return "Lunch check-in — scan what's on your plate";
  if (h < 17) return "Afternoon — snap a snack if you had one";
  if (h < 21) return "Dinner reminder — scan tonight's meal";
  return "Evening wrap-up — any last scans for today?";
}

function buildSuggestion(args: {
  scansToday: number;
  nutritionScore: number | null;
  proteinPct: number;
  fiberPct: number;
  vegPct: number;
  waterPct: number;
}): string {
  const {
    scansToday,
    nutritionScore,
    proteinPct,
    fiberPct,
    vegPct,
    waterPct,
  } = args;
  if (scansToday === 0) {
    return "Scan your first meal to unlock today's nutrition score.";
  }
  if (proteinPct < 50) {
    return "AI tip: add Greek yogurt, eggs, beans, or lean meat for protein.";
  }
  if (fiberPct < 50 || vegPct < 40) {
    return "AI tip: add a veggie side or fruit — fiber and plants are low today.";
  }
  if (waterPct < 50) {
    return "AI tip: pair your next meal with a glass of water.";
  }
  if (nutritionScore != null && nutritionScore >= 75) {
    return "Great pace today — keep choosing whole foods.";
  }
  if (nutritionScore != null && nutritionScore < 55) {
    return "AI tip: next meal, aim for protein + plants over ultra-processed snacks.";
  }
  return "You're on track — scan your next meal to stay consistent.";
}

function pct(value: number, goal: number): number {
  if (goal <= 0) return 0;
  return Math.min(100, Math.round((value / goal) * 100));
}

export async function buildWidgetSnapshot(): Promise<WidgetSnapshot> {
  const history = await getScanHistory();
  const todayKey = getTodayKey();
  const today = await getDailySummary(todayKey);
  const todayScans = history.filter((s) => toDateKey(s.timestamp) === todayKey);
  const scansToday = countScansOnDay(history, todayKey);
  const scansWeek = countScansLastNDays(history, 7);
  const nut = nutrientsFromToday(todayScans);

  const nutritionScore =
    today.overallScoreAvg != null && Number.isFinite(today.overallScoreAvg)
      ? Math.round(today.overallScoreAvg)
      : nut.scoreAvg;

  const scoredRecent = history
    .filter((s) => s.analysis?.overallScore != null)
    .slice(0, 10);
  const avgScore =
    scoredRecent.length > 0
      ? Math.round(
          scoredRecent.reduce(
            (a, s) => a + (s.analysis?.overallScore ?? 0),
            0,
          ) / scoredRecent.length,
        )
      : nutritionScore;

  const proteinGoalG = WIDGET_GOALS.proteinG;
  const fiberGoalG = WIDGET_GOALS.fiberG;
  const vegGoal = WIDGET_GOALS.vegServings;
  const waterGoal = WIDGET_GOALS.waterGlasses;
  // Soft hydrate proxy: ~1 glass acknowledged per scan (not a water log).
  const waterGlasses = Math.min(waterGoal, scansToday);

  const proteinPct = pct(nut.proteinG, proteinGoalG);
  const fiberPct = pct(nut.fiberG, fiberGoalG);
  const vegPct = pct(nut.vegServings, vegGoal);
  const waterPct = pct(waterGlasses, waterGoal);

  const reminder = mealReminder();
  const suggestion = buildSuggestion({
    scansToday,
    nutritionScore,
    proteinPct,
    fiberPct,
    vegPct,
    waterPct,
  });

  const last = history[0];
  const lastScanName = last
    ? getDisplayProductName(last.product).slice(0, 40)
    : "";

  return {
    scansToday,
    scansWeek,
    estKcalToday: Math.round(today.caloriesKcalTotal || 0),
    nutritionScore,
    avgScore,
    proteinG: nut.proteinG,
    fiberG: nut.fiberG,
    vegServings: nut.vegServings,
    waterGlasses,
    proteinGoalG,
    fiberGoalG,
    vegGoal,
    waterGoal,
    proteinPct,
    fiberPct,
    vegPct,
    waterPct,
    updatedAt: Date.now(),
    label:
      scansToday > 0
        ? `${scansToday} scan${scansToday === 1 ? "" : "s"} today`
        : "No scans yet today",
    reminder,
    suggestion,
    lastScanName,
  };
}

/** Push snapshot to all iOS widget sizes (no-op if native missing). */
export async function refreshHomeWidget(): Promise<void> {
  if (Platform.OS !== "ios") return;
  try {
    const snap = await buildWidgetSnapshot();
    const { ExtensionStorage } = await import("@bacons/apple-targets");
    const storage = new ExtensionStorage(APP_GROUP);
    const set = (k: string, v: string) => storage.set(k, v);

    set("widget.scansToday", String(snap.scansToday));
    set("widget.scansWeek", String(snap.scansWeek));
    set("widget.estKcalToday", String(snap.estKcalToday));
    set(
      "widget.nutritionScore",
      snap.nutritionScore != null ? String(snap.nutritionScore) : "–",
    );
    set(
      "widget.avgScore",
      snap.avgScore != null ? String(snap.avgScore) : "–",
    );
    set("widget.proteinG", String(snap.proteinG));
    set("widget.fiberG", String(snap.fiberG));
    set("widget.vegServings", String(snap.vegServings));
    set("widget.waterGlasses", String(snap.waterGlasses));
    set("widget.proteinGoalG", String(snap.proteinGoalG));
    set("widget.fiberGoalG", String(snap.fiberGoalG));
    set("widget.vegGoal", String(snap.vegGoal));
    set("widget.waterGoal", String(snap.waterGoal));
    set("widget.proteinPct", String(snap.proteinPct));
    set("widget.fiberPct", String(snap.fiberPct));
    set("widget.vegPct", String(snap.vegPct));
    set("widget.waterPct", String(snap.waterPct));
    set("widget.label", snap.label);
    set("widget.reminder", snap.reminder);
    set("widget.suggestion", snap.suggestion);
    set("widget.lastScanName", snap.lastScanName);
    set("widget.updatedAt", String(snap.updatedAt));

    for (const kind of WIDGET_KINDS) {
      ExtensionStorage.reloadWidget(kind);
    }
  } catch {
    // Widget extension not linked yet — fine until next native rebuild.
  }
}
