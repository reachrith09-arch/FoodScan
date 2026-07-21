import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import {
  Activity,
  ChevronDown,
  Droplets,
  Flame,
  Footprints,
  ScanBarcode,
  Sparkles,
  Sun,
} from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Pressable,
  Text as RNText,
  ScrollView,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader } from "@/components/app-header";
import { Sparkline } from "@/components/graphics/sparkline";
import {
  ActionTile,
  GreenHero,
  PageIntro,
  SectionHeader,
  SurfaceCard,
  useSurface,
} from "@/components/ui-surface";
import {
  countScansLastNDays,
  countScansOnDay,
  getDailySummary,
  getLastNDaysSummaries,
  getTodayKey,
  getWeeklyReportCard,
} from "@/lib/analytics";
import { getTodaySteps } from "@/lib/health-sync";
import { getPendingBarcodes } from "@/lib/offline";
import { syncPendingLookups } from "@/lib/offline-sync";
import { getPatternHints } from "@/lib/reactions";
import { getHealthProfile, getScanHistory } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { refreshHomeWidget } from "@/lib/widget-data";

export default function TodayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { pageBg, textPrimary, textMuted, divider } = useSurface(isDark);

  const [todayKey, setTodayKey] = React.useState(getTodayKey());
  const [loading, setLoading] = React.useState(true);
  const [today, setToday] = React.useState<Awaited<
    ReturnType<typeof getDailySummary>
  > | null>(null);
  const [last7, setLast7] = React.useState<
    Awaited<ReturnType<typeof getLastNDaysSummaries>>
  >([]);
  const [weekly, setWeekly] = React.useState<Awaited<
    ReturnType<typeof getWeeklyReportCard>
  > | null>(null);
  const [hints, setHints] = React.useState<
    Awaited<ReturnType<typeof getPatternHints>>
  >([]);
  const [pendingCount, setPendingCount] = React.useState(0);
  const [syncing, setSyncing] = React.useState(false);
  const [profile, setProfile] = React.useState<Awaited<
    ReturnType<typeof getHealthProfile>
  > | null>(null);
  const [recentScanId, setRecentScanId] = React.useState<string | null>(null);
  const [additivesOpen, setAdditivesOpen] = React.useState(false);
  const [todayScanCount, setTodayScanCount] = React.useState(0);
  const [weekScanCount, setWeekScanCount] = React.useState(0);
  const [todaySteps, setTodaySteps] = React.useState<number | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    const key = getTodayKey();
    setTodayKey(key);
    const [t, s7, w, p, history, steps] = await Promise.all([
      getDailySummary(key),
      getLastNDaysSummaries(7),
      getWeeklyReportCard(),
      getHealthProfile(),
      getScanHistory(),
      getTodaySteps(),
    ]);
    setToday(t);
    setLast7(s7);
    setWeekly(w);
    setProfile(p);
    setRecentScanId(history[0]?.id ?? null);
    setTodayScanCount(countScansOnDay(history, key));
    setWeekScanCount(countScansLastNDays(history, 7));
    setTodaySteps(steps);
    const h = await getPatternHints();
    setHints(h);
    const pending = await getPendingBarcodes();
    setPendingCount(pending.length);
    void refreshHomeWidget();
    setLoading(false);
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load]),
  );

  const upfTrend = last7.map((d) => Math.round(d.ultraProcessedScoreAvg));
  const todayLabel = React.useMemo(() => {
    // Recompute when the calendar day key changes.
    void todayKey;
    return new Date().toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }, [todayKey]);

  const insightCopy =
    last7.length >= 2 &&
    last7[0]?.ultraProcessedScoreAvg < (last7[1]?.ultraProcessedScoreAvg ?? 0)
      ? "UPF intensity is trending down this week — nice."
      : todayScanCount > 0
        ? `${todayScanCount} scan${todayScanCount === 1 ? "" : "s"} today. Open a result to see healthier swaps.`
        : hints.length > 0
          ? "Reaction patterns can hint at ingredients to watch."
          : "Scan more to see trends.";

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      <AppHeader title="Insights" showBrandMark={false} />

      <ScrollView
        style={{ flex: 1, backgroundColor: pageBg }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 12) + 20,
        }}
      >
        <PageIntro
          title="How are you eating?"
          subtitle="Today’s totals and weekly trends"
          isDark={isDark}
        />

        <GreenHero isDark={isDark} icon={Sun} style={{ marginBottom: 12 }}>
          <View>
            <RNText
              style={{
                color: "rgba(255,255,255,0.85)",
                fontSize: 13,
                fontWeight: "600",
              }}
            >
              Today · {todayLabel}
            </RNText>
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-end",
                justifyContent: "space-between",
                marginTop: 8,
              }}
            >
              <View>
                <RNText
                  style={{
                    color: THEME.white,
                    fontSize: 22,
                    fontWeight: "800",
                    letterSpacing: -0.4,
                  }}
                >
                  Scans today
                </RNText>
                <RNText
                  style={{
                    color: THEME.white,
                    fontSize: 48,
                    fontWeight: "800",
                    letterSpacing: -1.5,
                    lineHeight: 52,
                    marginTop: 2,
                  }}
                >
                  {loading ? "…" : todayScanCount}
                </RNText>
                <RNText
                  style={{
                    color: "rgba(255,255,255,0.85)",
                    fontSize: 13,
                    fontWeight: "600",
                    marginTop: 2,
                  }}
                >
                  {weekScanCount} this week
                </RNText>
              </View>
              <View
                style={{ alignItems: "flex-end", gap: 8, paddingBottom: 4 }}
              >
                <View style={{ alignItems: "flex-end" }}>
                  <RNText
                    style={{ color: "rgba(255,255,255,0.8)", fontSize: 12 }}
                  >
                    Est. kcal
                  </RNText>
                  <RNText
                    style={{
                      color: THEME.white,
                      fontSize: 22,
                      fontWeight: "800",
                      marginTop: 2,
                    }}
                  >
                    {today ? Math.round(today.caloriesKcalTotal) : "–"}
                  </RNText>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <RNText
                    style={{ color: "rgba(255,255,255,0.8)", fontSize: 12 }}
                  >
                    Est. sodium
                  </RNText>
                  <RNText
                    style={{
                      color: THEME.white,
                      fontSize: 18,
                      fontWeight: "700",
                      marginTop: 2,
                    }}
                  >
                    {today ? Math.round(today.sodiumMgTotal) : "–"}
                  </RNText>
                </View>
              </View>
            </View>
          </View>
        </GreenHero>

        <SectionHeader title="Today" isDark={isDark} />
        <RNText
          style={{
            color: textMuted,
            fontSize: 12,
            marginTop: -4,
            marginBottom: 10,
            lineHeight: 16,
          }}
        >
          Totals use each product’s serving when known; otherwise ~per 100g per
          scan — not a full food diary.
        </RNText>

        {loading && !today ? (
          <SurfaceCard isDark={isDark} style={{ marginBottom: 16 }}>
            <ActivityIndicator color={THEME.primaryBright} />
          </SurfaceCard>
        ) : today ? (
          <View style={{ gap: 12, marginBottom: 16 }}>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <ActionTile
                label={String(todayScanCount)}
                sub="Today"
                icon={ScanBarcode}
                isDark={isDark}
              />
              <ActionTile
                label={`${Math.round(today.caloriesKcalTotal)}`}
                sub="Est. kcal"
                icon={Flame}
                isDark={isDark}
              />
              <ActionTile
                label={`${Math.round(today.sodiumMgTotal)}`}
                sub="Est. sodium"
                icon={Activity}
                isDark={isDark}
              />
            </View>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <ActionTile
                label={`${Math.round(Number(today.sugarGTotal) || 0)} g`}
                sub="Est. sugar"
                icon={Droplets}
                isDark={isDark}
                style={{ flex: 1 }}
              />
              {todaySteps != null ? (
                <ActionTile
                  label={todaySteps.toLocaleString()}
                  sub="Steps today"
                  icon={Footprints}
                  isDark={isDark}
                  style={{ flex: 1 }}
                />
              ) : recentScanId ? (
                <Pressable
                  onPress={() => router.push(`/results/${recentScanId}`)}
                  style={{
                    flex: 1,
                    borderRadius: 20,
                    backgroundColor: THEME.primary,
                    padding: 14,
                    minHeight: 112,
                    justifyContent: "space-between",
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 13,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: "rgba(255,255,255,0.18)",
                    }}
                  >
                    <Sparkles size={20} color={THEME.white} strokeWidth={2.2} />
                  </View>
                  <View>
                    <RNText
                      style={{
                        color: THEME.white,
                        fontSize: 15,
                        fontWeight: "700",
                      }}
                    >
                      Last scan
                    </RNText>
                    <RNText
                      style={{
                        color: "rgba(255,255,255,0.85)",
                        fontSize: 11.5,
                        marginTop: 2,
                      }}
                    >
                      Open result
                    </RNText>
                  </View>
                </Pressable>
              ) : (
                <ActionTile
                  label="–"
                  sub="No scans yet"
                  icon={Sparkles}
                  isDark={isDark}
                />
              )}
            </View>
          </View>
        ) : (
          <SurfaceCard isDark={isDark} style={{ marginBottom: 16 }}>
            <RNText style={{ color: textMuted, fontSize: 14 }}>
              No scans yet today. Scan something to fill this in.
            </RNText>
          </SurfaceCard>
        )}

        {today &&
        profile?.nutrientGoals &&
        (profile.nutrientGoals.sodiumMgMax != null ||
          profile.nutrientGoals.sugarGMax != null ||
          profile.nutrientGoals.caloriesKcalMax != null) ? (
          <SurfaceCard isDark={isDark} style={{ marginBottom: 14, gap: 8 }}>
            <RNText
              style={{ color: textPrimary, fontSize: 15, fontWeight: "700" }}
            >
              Daily goals
            </RNText>
            {profile.nutrientGoals.sodiumMgMax != null ? (
              <GoalBar
                label="Sodium"
                current={Math.round(today.sodiumMgTotal)}
                max={profile.nutrientGoals.sodiumMgMax}
                unit="mg"
                isDark={isDark}
                textMuted={textMuted}
                textPrimary={textPrimary}
              />
            ) : null}
            {profile.nutrientGoals.sugarGMax != null ? (
              <GoalBar
                label="Sugar"
                current={Math.round(Number(today.sugarGTotal) || 0)}
                max={profile.nutrientGoals.sugarGMax}
                unit="g"
                isDark={isDark}
                textMuted={textMuted}
                textPrimary={textPrimary}
              />
            ) : null}
            {profile.nutrientGoals.caloriesKcalMax != null ? (
              <GoalBar
                label="Calories"
                current={Math.round(today.caloriesKcalTotal)}
                max={profile.nutrientGoals.caloriesKcalMax}
                unit="kcal"
                isDark={isDark}
                textMuted={textMuted}
                textPrimary={textPrimary}
              />
            ) : null}
          </SurfaceCard>
        ) : null}

        {today &&
        (today.criticalAlertsCount > 0 || today.warningAlertsCount > 0) ? (
          <View
            style={{
              borderRadius: 20,
              borderWidth: 1,
              borderColor: isDark ? "#5c3a10" : "#fde68a",
              backgroundColor: isDark ? "#1c1508" : "#fffbeb",
              padding: 14,
              marginBottom: 14,
            }}
          >
            <RNText
              style={{ color: textPrimary, fontSize: 14, fontWeight: "700" }}
            >
              Alerts today
            </RNText>
            <RNText style={{ color: textMuted, fontSize: 13, marginTop: 2 }}>
              Critical: {today.criticalAlertsCount} · Warnings:{" "}
              {today.warningAlertsCount}
            </RNText>
          </View>
        ) : null}

        {pendingCount > 0 ? (
          <SurfaceCard isDark={isDark} style={{ marginBottom: 14, gap: 10 }}>
            <RNText
              style={{ color: textPrimary, fontSize: 15, fontWeight: "700" }}
            >
              Offline pending
            </RNText>
            <RNText style={{ color: textMuted, fontSize: 13 }}>
              {pendingCount} barcode{pendingCount === 1 ? "" : "s"} waiting to
              sync.
            </RNText>
            <Pressable
              onPress={async () => {
                setSyncing(true);
                await syncPendingLookups();
                const pending = await getPendingBarcodes();
                setPendingCount(pending.length);
                setSyncing(false);
              }}
              disabled={syncing}
              style={{
                alignSelf: "flex-start",
                backgroundColor: THEME.primary,
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 10,
                opacity: syncing ? 0.7 : 1,
              }}
            >
              <RNText
                style={{ color: THEME.white, fontSize: 14, fontWeight: "700" }}
              >
                {syncing ? "Syncing…" : "Sync now"}
              </RNText>
            </Pressable>
          </SurfaceCard>
        ) : null}

        {(last7.length >= 2 || hints.length > 0 || todayScanCount > 0) && (
          <SurfaceCard isDark={isDark} style={{ marginBottom: 14, gap: 8 }}>
            <RNText
              style={{ color: textPrimary, fontSize: 15, fontWeight: "700" }}
            >
              Insight
            </RNText>
            <RNText style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}>
              {insightCopy}
            </RNText>
          </SurfaceCard>
        )}

        <SectionHeader title="7-day trend" isDark={isDark} />
        <SurfaceCard isDark={isDark} style={{ marginBottom: 14 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <View style={{ flex: 1 }}>
              <RNText style={{ color: textMuted, fontSize: 12 }}>
                Ultra-processed intensity
              </RNText>
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 15,
                  fontWeight: "700",
                  marginTop: 6,
                }}
              >
                Avg UPF {weekly ? weekly.avgUltraProcessed : 0}
              </RNText>
              <RNText style={{ color: textMuted, fontSize: 12, marginTop: 2 }}>
                {weekScanCount} scans this week ·{" "}
                {weekly ? weekly.totalCriticalAlerts : 0} critical
              </RNText>
            </View>
            <Sparkline values={upfTrend.length ? upfTrend : [0, 0]} />
          </View>
        </SurfaceCard>

        {weekly && weekly.topAdditives.length > 0 ? (
          <SurfaceCard
            isDark={isDark}
            padded={false}
            style={{ marginBottom: 14 }}
          >
            <Pressable
              onPress={() => setAdditivesOpen((v) => !v)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 16,
                paddingVertical: 14,
              }}
            >
              <RNText
                style={{ color: textPrimary, fontSize: 15, fontWeight: "700" }}
              >
                Top additives this week
              </RNText>
              <ChevronDown
                size={18}
                color={textMuted}
                style={{
                  transform: [{ rotate: additivesOpen ? "180deg" : "0deg" }],
                }}
              />
            </Pressable>
            {additivesOpen
              ? weekly.topAdditives.map((a) => (
                  <View
                    key={a.key}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingHorizontal: 16,
                      paddingVertical: 12,
                      borderTopWidth: 1,
                      borderTopColor: divider,
                    }}
                  >
                    <RNText
                      style={{
                        color: textPrimary,
                        fontSize: 14,
                        fontWeight: "500",
                        flex: 1,
                      }}
                      numberOfLines={1}
                    >
                      {a.key}
                    </RNText>
                    <RNText
                      style={{
                        color: THEME.primaryBright,
                        fontSize: 14,
                        fontWeight: "700",
                      }}
                    >
                      {a.count}
                    </RNText>
                  </View>
                ))
              : null}
          </SurfaceCard>
        ) : null}

        {hints.length > 0 ? (
          <ActionTile
            label="Pattern hints"
            sub={`${hints.length} pattern${hints.length !== 1 ? "s" : ""} found`}
            icon={Sparkles}
            isDark={isDark}
            onPress={() => router.push("/pattern-hints")}
            style={{ flex: undefined, width: "100%" }}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

function GoalBar({
  label,
  current,
  max,
  unit,
  isDark,
  textMuted,
  textPrimary,
}: {
  label: string;
  current: number;
  max: number;
  unit: string;
  isDark: boolean;
  textMuted: string;
  textPrimary: string;
}) {
  const pct = Math.min(100, Math.round((current / Math.max(max, 1)) * 100));
  return (
    <View style={{ gap: 4 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <RNText style={{ color: textMuted, fontSize: 12 }}>{label}</RNText>
        <RNText style={{ color: textPrimary, fontSize: 12, fontWeight: "600" }}>
          {current} / {max} {unit}
        </RNText>
      </View>
      <View
        style={{
          height: 8,
          borderRadius: 999,
          backgroundColor: isDark ? "#1e2a22" : "#eef5f0",
          overflow: "hidden",
        }}
      >
        <View
          style={{
            width: `${pct}%`,
            height: "100%",
            borderRadius: 999,
            backgroundColor:
              pct >= 100 ? "#ef4444" : pct >= 80 ? "#f59e0b" : THEME.primary,
          }}
        />
      </View>
    </View>
  );
}
