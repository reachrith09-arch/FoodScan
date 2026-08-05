/**
 * Pro: weekly personal digest from scans + reactions + pattern hints.
 */
import { getWeeklyReportCard } from "@/lib/analytics";
import { getPatternHints, getReactions, type PatternHint } from "@/lib/reactions";
import { getScanHistory } from "@/lib/storage";
import type { ReactionLogEntry, WeeklyReportCard } from "@/types/analytics";
import type { ScanResult } from "@/types/food";

export interface WeeklyDigestWin {
  label: string;
  detail: string;
}

export interface WeeklyDigest {
  weekLabel: string;
  report: WeeklyReportCard;
  reactionCount: number;
  avgSeverity: number | null;
  topSymptom: string | null;
  patterns: PatternHint[];
  patternBullets: string[];
  action: string;
  wins: WeeklyDigestWin[];
  scanCount: number;
  bestScan: { title: string; score: number } | null;
  worstScan: { title: string; score: number } | null;
}

function startOfWeek(ts: number): number {
  const d = new Date(ts);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function productTitle(scan: ScanResult): string {
  return (
    scan.product.product_name?.trim() ||
    scan.mealDishSummary?.trim() ||
    "Untitled scan"
  );
}

function formatShort(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y!, (m ?? 1) - 1, d ?? 1);
  return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Compose this week's digest. Safe with empty history. */
export async function getWeeklyDigest(): Promise<WeeklyDigest> {
  const [report, reactions, hints, history] = await Promise.all([
    getWeeklyReportCard(),
    getReactions(),
    getPatternHints(),
    getScanHistory(),
  ]);

  const weekStart = startOfWeek(Date.now());
  const weekEnd = weekStart + 7 * 24 * 60 * 60 * 1000;
  const weekReactions = (reactions as ReactionLogEntry[]).filter(
    (r) => r.timestamp >= weekStart && r.timestamp < weekEnd,
  );
  const weekScans = history.filter(
    (s) => s.timestamp >= weekStart && s.timestamp < weekEnd,
  );

  const reactionCount = weekReactions.length;
  const avgSeverity =
    reactionCount === 0
      ? null
      : weekReactions.reduce((a, r) => a + r.severity, 0) / reactionCount;

  const symptomCounts = new Map<string, number>();
  for (const r of weekReactions) {
    for (const s of r.symptoms) {
      symptomCounts.set(s, (symptomCounts.get(s) ?? 0) + 1);
    }
  }
  const topSymptom =
    Array.from(symptomCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    null;

  const patternBullets = hints.slice(0, 3).map((h) => h.details);

  let bestScan: WeeklyDigest["bestScan"] = null;
  let worstScan: WeeklyDigest["worstScan"] = null;
  for (const s of weekScans) {
    const score = s.analysis?.overallScore;
    if (score == null) continue;
    const title = productTitle(s);
    if (!bestScan || score > bestScan.score) bestScan = { title, score };
    if (!worstScan || score < worstScan.score) worstScan = { title, score };
  }

  const wins: WeeklyDigestWin[] = [];
  if (report.avgOverallScore >= 70 && report.totalScans > 0) {
    wins.push({
      label: "Strong week",
      detail: `Average score ${report.avgOverallScore}/100 across ${report.totalScans} scans.`,
    });
  }
  if (reactionCount === 0 && report.totalScans > 0) {
    wins.push({
      label: "Quiet body week",
      detail: "No reactions logged — keep noting how you feel after meals.",
    });
  }
  if (bestScan && bestScan.score >= 75) {
    wins.push({
      label: "Best pick",
      detail: `${bestScan.title} scored ${bestScan.score}.`,
    });
  }

  let action =
    "Scan a few staples you buy weekly — patterns get sharper with repeats.";
  if (hints[0]) {
    action = `This week’s clue: ${hints[0].label}. Try swapping or skipping that next shop.`;
  } else if (worstScan && worstScan.score < 50) {
    action = `Replace or portion down “${worstScan.title}” (${worstScan.score}/100) next time.`;
  } else if (report.avgUltraProcessed >= 60) {
    action =
      "UPF intensity is high — aim for one less packaged snack or sauce this week.";
  } else if (topSymptom) {
    action = `You logged “${topSymptom}” most — note what you ate in the 6 hours before next time.`;
  }

  return {
    weekLabel: `${formatShort(report.weekStartDateKey)} – ${formatShort(report.weekEndDateKey)}`,
    report,
    reactionCount,
    avgSeverity,
    topSymptom,
    patterns: hints.slice(0, 5),
    patternBullets,
    action,
    wins: wins.slice(0, 3),
    scanCount: weekScans.length || report.totalScans,
    bestScan,
    worstScan,
  };
}
