import AsyncStorage from "@react-native-async-storage/async-storage";
import { parsePortionToGrams } from "@/lib/meal-score";
import type { DailySummary, WeeklyReportCard } from "@/types/analytics";
import { getAlertCountsFromScan } from "@/types/analytics";
import type { ScanResult } from "@/types/food";

const KEYS = {
  DAILY_SUMMARIES: "DAILY_SUMMARIES",
  /** Same key as `lib/storage` — read-only here to avoid a circular import. */
  SCAN_HISTORY: "SCAN_HISTORY",
} as const;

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

export function getTodayKey(): string {
  return toDateKey(Date.now());
}

/** Count scans on a calendar day from history (source of truth). */
export function countScansOnDay(
  history: ScanResult[],
  dateKey: string = getTodayKey(),
): number {
  return history.filter((s) => toDateKey(s.timestamp) === dateKey).length;
}

/** Count scans in the rolling last N calendar days (including today). */
export function countScansLastNDays(history: ScanResult[], n: number): number {
  if (n <= 0) return 0;
  const today = getTodayKey();
  const start = addDays(today, -(n - 1));
  return history.filter((s) => {
    const key = toDateKey(s.timestamp);
    return key >= start && key <= today;
  }).length;
}

async function loadScanHistory(): Promise<ScanResult[]> {
  const raw = await AsyncStorage.getItem(KEYS.SCAN_HISTORY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as ScanResult[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function loadSummariesMap(): Promise<Record<string, DailySummary>> {
  const raw = await AsyncStorage.getItem(KEYS.DAILY_SUMMARIES);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, DailySummary>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function saveSummariesMap(
  map: Record<string, DailySummary>,
): Promise<void> {
  await AsyncStorage.setItem(KEYS.DAILY_SUMMARIES, JSON.stringify(map));
}

function sanitizeSummary(s: DailySummary): DailySummary {
  const n = (x: number) => (Number.isFinite(x) ? x : 0);
  return {
    ...s,
    sodiumMgTotal: n(s.sodiumMgTotal),
    sugarGTotal: n(s.sugarGTotal),
    caloriesKcalTotal: n(s.caloriesKcalTotal),
    ultraProcessedScoreAvg: n(s.ultraProcessedScoreAvg),
    overallScoreAvg:
      s.overallScoreAvg != null ? n(s.overallScoreAvg) : undefined,
  };
}

export async function getDailySummary(dateKey: string): Promise<DailySummary> {
  const map = await loadSummariesMap();
  const existing = map[dateKey];
  if (existing) return sanitizeSummary(existing);
  return {
    dateKey,
    scansCount: 0,
    sodiumMgTotal: 0,
    sugarGTotal: 0,
    caloriesKcalTotal: 0,
    ultraProcessedScoreAvg: 0,
    overallScoreAvg: 0,
    criticalAlertsCount: 0,
    warningAlertsCount: 0,
    additiveExposure: [],
    lastUpdatedAt: Date.now(),
  };
}

export async function updateDailySummaryFromScan(
  scan: ScanResult,
): Promise<void> {
  const dateKey = toDateKey(scan.timestamp);
  const map = await loadSummariesMap();
  const current = map[dateKey] ?? (await getDailySummary(dateKey));

  const sodium100 =
    Number(
      scan.product.nutriments?.sodium_100g ??
        scan.product.nutriments?.sodium ??
        0,
    ) || 0;
  const sugar100 =
    Number(
      scan.product.nutriments?.sugars_100g ??
        scan.product.nutriments?.sugars ??
        0,
    ) || 0;
  const kcal100 =
    Number(
      scan.product.nutriments?.["energy-kcal_100g"] ??
        scan.product.nutriments?.energy ??
        0,
    ) || 0;

  // Prefer a real serving when we can parse it; otherwise treat as one 100g unit.
  const portionG =
    parsePortionToGrams(scan.product.serving_size ?? "") ??
    (scan.mealIngredients?.some((l) => l.portion)
      ? scan.mealIngredients
          .map((l) => parsePortionToGrams(l.portion ?? "") ?? 0)
          .reduce((a, b) => a + b, 0) || null
      : null);
  const scale = portionG != null && portionG > 0 ? portionG / 100 : 1;
  const sodiumMg = sodium100 * scale;
  const sugarG = sugar100 * scale;
  const kcal = kcal100 * scale;

  const { critical, warning } = getAlertCountsFromScan(scan);
  const upf = scan.analysis?.ultraProcessed.score ?? 0;
  const overall = scan.analysis?.overallScore;

  const exposureMap = new Map<string, number>(
    current.additiveExposure.map((e) => [e.key, e.count]),
  );
  for (const k of scan.product.additives_tags ?? []) {
    const key = k.toLowerCase().replace(/^en:/, "");
    exposureMap.set(key, (exposureMap.get(key) ?? 0) + 1);
  }

  const scansCount = current.scansCount + 1;
  const ultraProcessedScoreAvg =
    scansCount === 1
      ? upf
      : (current.ultraProcessedScoreAvg * current.scansCount + upf) /
        scansCount;

  let overallScoreAvg = current.overallScoreAvg;
  if (overall != null && Number.isFinite(overall)) {
    const prevAvg = current.overallScoreAvg;
    const prevCount =
      prevAvg != null && Number.isFinite(prevAvg) ? current.scansCount : 0;
    overallScoreAvg =
      prevCount === 0 || prevAvg == null
        ? overall
        : (prevAvg * prevCount + overall) / (prevCount + 1);
  }

  const safe = (n: number) => (Number.isFinite(n) ? n : 0);
  const next: DailySummary = {
    ...current,
    scansCount,
    sodiumMgTotal: safe(current.sodiumMgTotal) + sodiumMg,
    sugarGTotal: safe(current.sugarGTotal) + sugarG,
    caloriesKcalTotal: safe(current.caloriesKcalTotal) + kcal,
    ultraProcessedScoreAvg,
    overallScoreAvg,
    criticalAlertsCount: current.criticalAlertsCount + critical,
    warningAlertsCount: current.warningAlertsCount + warning,
    additiveExposure: Array.from(exposureMap.entries())
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 50),
    lastUpdatedAt: Date.now(),
  };

  map[dateKey] = next;
  await saveSummariesMap(map);
}

export async function getLastNDaysSummaries(
  n: number,
): Promise<DailySummary[]> {
  const map = await loadSummariesMap();
  const today = getTodayKey();
  const keys: string[] = [];
  for (let i = 0; i < n; i++) keys.push(addDays(today, -i));
  return keys
    .map((k) => map[k])
    .filter(Boolean)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

async function avgOverallFromScanHistory(days: number): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.SCAN_HISTORY);
    if (!raw) return null;
    const list = JSON.parse(raw) as ScanResult[];
    if (!Array.isArray(list) || list.length === 0) return null;

    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    const scores = list
      .filter((s) => s.timestamp >= cutoff)
      .map((s) => s.analysis?.overallScore)
      .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
    if (scores.length === 0) return null;
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  } catch {
    return null;
  }
}

export async function getWeeklyReportCard(): Promise<WeeklyReportCard> {
  const summaries = await getLastNDaysSummaries(7);
  // History is the source of truth for scan counts (daily summaries can drift).
  const history = await loadScanHistory();
  const totalScans = countScansLastNDays(history, 7);
  const avgUltraProcessed =
    summaries.length === 0
      ? 0
      : summaries.reduce((acc, s) => acc + s.ultraProcessedScoreAvg, 0) /
        summaries.length;
  const totalCriticalAlerts = summaries.reduce(
    (acc, s) => acc + s.criticalAlertsCount,
    0,
  );
  const totalWarnings = summaries.reduce(
    (acc, s) => acc + s.warningAlertsCount,
    0,
  );

  // Prefer real health scores from scan history (fixes the old 100−UPF bug).
  const fromHistory = await avgOverallFromScanHistory(7);
  let avgOverallScore: number;
  if (fromHistory != null) {
    avgOverallScore = clamp100(fromHistory);
  } else {
    // Weighted daily overall averages when history isn't available.
    let weighted = 0;
    let weight = 0;
    for (const s of summaries) {
      if (s.overallScoreAvg != null && s.scansCount > 0) {
        weighted += s.overallScoreAvg * s.scansCount;
        weight += s.scansCount;
      }
    }
    avgOverallScore =
      weight > 0
        ? clamp100(weighted / weight)
        : totalScans === 0
          ? 0
          : clamp100(100 - avgUltraProcessed);
  }

  const additiveMap = new Map<string, number>();
  for (const s of summaries) {
    for (const a of s.additiveExposure) {
      additiveMap.set(a.key, (additiveMap.get(a.key) ?? 0) + a.count);
    }
  }
  const topAdditives = Array.from(additiveMap.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const weekStartDateKey = summaries[0]?.dateKey ?? getTodayKey();
  const weekEndDateKey =
    summaries[summaries.length - 1]?.dateKey ?? getTodayKey();

  return {
    weekStartDateKey,
    weekEndDateKey,
    totalScans,
    avgOverallScore,
    avgUltraProcessed: Math.round(avgUltraProcessed),
    totalCriticalAlerts,
    totalWarnings,
    topAdditives,
  };
}

function clamp100(n: number): number {
  return Math.round(Math.min(100, Math.max(0, n)));
}
