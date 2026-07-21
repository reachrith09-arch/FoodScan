import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import {
  Activity,
  Archive,
  ChevronRight,
  HeartPulse,
  Lightbulb,
  ScanBarcode,
} from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  Text as RNText,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader } from "@/components/app-header";
import { ScoreBadge } from "@/components/graphics/score-badge";
import {
  ActionTile,
  GreenHero,
  PageIntro,
  SectionHeader,
  SurfaceCard,
  useSurface,
} from "@/components/ui-surface";
import { countScansLastNDays, countScansOnDay } from "@/lib/analytics";
import { getScanResultSubtitle, getScanResultTitle } from "@/lib/scan-display";
import { getScanHistory } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import type { ScanResult } from "@/types/food";

const LAST_SCANS_COUNT = 5;

function scanThumbUri(item: ScanResult): string | null {
  return (
    item.mealPhotoUri ||
    item.product.image_small_url ||
    item.product.image_url ||
    null
  );
}

function formatScanWhen(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export default function HistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { pageBg, textPrimary, textMuted, divider, border, cardBg } =
    useSurface(isDark);

  const [history, setHistory] = React.useState<ScanResult[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [allTimeCount, setAllTimeCount] = React.useState(0);
  const [weekScanCount, setWeekScanCount] = React.useState(0);
  const [todayScanCount, setTodayScanCount] = React.useState(0);
  const [lastScan, setLastScan] = React.useState<ScanResult | null>(null);

  const load = React.useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    const list = await getScanHistory();
    setHistory(list.slice(0, LAST_SCANS_COUNT));
    setAllTimeCount(list.length);
    setWeekScanCount(countScansLastNDays(list, 7));
    setTodayScanCount(countScansOnDay(list));
    setLastScan(list[0] ?? null);
    setLoading(false);
  }, []);

  React.useEffect(() => {
    void load(true);
  }, [load]);

  useFocusEffect(
    React.useCallback(() => {
      void load(false);
    }, [load]),
  );

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pageBg,
        }}
      >
        <ActivityIndicator size="large" color={THEME.primaryBright} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      <AppHeader title="History" showBrandMark={false} />

      <FlatList
        data={history}
        keyExtractor={(item) => item.id}
        style={{ backgroundColor: pageBg }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 12) + 20,
        }}
        ListHeaderComponent={
          <View>
            <PageIntro
              title="Your scan history"
              subtitle="Recent foods and your full archive"
              isDark={isDark}
            />

            <GreenHero
              isDark={isDark}
              icon={Archive}
              style={{ marginBottom: 12 }}
            >
              <View>
                <RNText
                  style={{
                    color: "rgba(255,255,255,0.85)",
                    fontSize: 13,
                    fontWeight: "600",
                  }}
                >
                  All scans
                </RNText>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-end",
                    justifyContent: "space-between",
                    marginTop: 8,
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <RNText
                      style={{
                        color: THEME.white,
                        fontSize: 22,
                        fontWeight: "800",
                        letterSpacing: -0.4,
                      }}
                    >
                      Total saved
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
                      {allTimeCount}
                    </RNText>
                    {lastScan ? (
                      <Pressable
                        onPress={() => router.push(`/results/${lastScan.id}`)}
                        accessibilityRole="button"
                        accessibilityLabel={`Open last scan ${getScanResultTitle(lastScan)}`}
                      >
                        <RNText
                          style={{
                            color: "rgba(255,255,255,0.9)",
                            fontSize: 13,
                            fontWeight: "600",
                            marginTop: 4,
                          }}
                          numberOfLines={1}
                        >
                          Last: {getScanResultTitle(lastScan)} ·{" "}
                          {formatScanWhen(lastScan.timestamp)}
                        </RNText>
                      </Pressable>
                    ) : (
                      <RNText
                        style={{
                          color: "rgba(255,255,255,0.85)",
                          fontSize: 13,
                          fontWeight: "600",
                          marginTop: 4,
                        }}
                      >
                        No scans yet
                      </RNText>
                    )}
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 8 }}>
                    <View style={{ alignItems: "flex-end" }}>
                      <RNText
                        style={{
                          color: "rgba(255,255,255,0.8)",
                          fontSize: 12,
                        }}
                      >
                        This week
                      </RNText>
                      <RNText
                        style={{
                          color: THEME.white,
                          fontSize: 24,
                          fontWeight: "800",
                        }}
                      >
                        {weekScanCount}
                      </RNText>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <RNText
                        style={{
                          color: "rgba(255,255,255,0.8)",
                          fontSize: 12,
                        }}
                      >
                        Today
                      </RNText>
                      <RNText
                        style={{
                          color: THEME.white,
                          fontSize: 18,
                          fontWeight: "700",
                        }}
                      >
                        {todayScanCount}
                      </RNText>
                    </View>
                  </View>
                </View>
              </View>
            </GreenHero>

            <View style={{ flexDirection: "row", gap: 12, marginBottom: 20 }}>
              <ActionTile
                label="Patterns"
                sub="View hints"
                icon={Lightbulb}
                isDark={isDark}
                onPress={() => router.push("/pattern-hints")}
              />
              <ActionTile
                label="Reactions"
                sub="Body signals"
                icon={HeartPulse}
                isDark={isDark}
                onPress={() => router.push("/weekly-reactions")}
              />
              <ActionTile
                label={`${weekScanCount}`}
                sub="This week"
                icon={Activity}
                isDark={isDark}
              />
            </View>

            <SectionHeader title="Recent scans" isDark={isDark} />
            <RNText
              style={{
                color: textMuted,
                fontSize: 13,
                marginTop: -6,
                marginBottom: 10,
              }}
            >
              Last {LAST_SCANS_COUNT}
            </RNText>
          </View>
        }
        renderItem={({ item, index }) => {
          const score = item.analysis?.overallScore;
          const isFirst = index === 0;
          const isLast = index === history.length - 1;
          const thumb = scanThumbUri(item);

          return (
            <Pressable
              onPress={() => router.push(`/results/${item.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`Open ${getScanResultTitle(item)}`}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 14,
                paddingVertical: 12,
                backgroundColor: cardBg,
                borderColor: border,
                borderLeftWidth: 1,
                borderRightWidth: 1,
                borderTopWidth: isFirst ? 1 : 0,
                borderBottomWidth: isLast ? 1 : 0,
                borderTopLeftRadius: isFirst ? 20 : 0,
                borderTopRightRadius: isFirst ? 20 : 0,
                borderBottomLeftRadius: isLast ? 20 : 0,
                borderBottomRightRadius: isLast ? 20 : 0,
                borderTopColor: border,
                borderBottomColor: border,
              }}
            >
              {index > 0 ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    left: 14,
                    right: 14,
                    top: 0,
                    height: 1,
                    backgroundColor: divider,
                  }}
                />
              ) : null}
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  overflow: "hidden",
                  backgroundColor: isDark
                    ? "rgba(34,197,94,0.14)"
                    : "rgba(21,128,61,0.1)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {thumb ? (
                  <Image
                    source={{ uri: thumb }}
                    style={{ width: 48, height: 48 }}
                    resizeMode="cover"
                  />
                ) : (
                  <ScanBarcode
                    size={22}
                    color={THEME.primaryBright}
                    strokeWidth={2.2}
                  />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 15,
                    fontWeight: "600",
                  }}
                  numberOfLines={1}
                >
                  {getScanResultTitle(item)}
                </RNText>
                <RNText
                  style={{ color: textMuted, fontSize: 12, marginTop: 2 }}
                  numberOfLines={1}
                >
                  {getScanResultSubtitle(item)}
                  {" · "}
                  {new Date(item.timestamp).toLocaleDateString()}
                </RNText>
              </View>
              {score != null ? (
                <ScoreBadge score={score} isDark={isDark} size={46} />
              ) : null}
              <ChevronRight size={16} color={textMuted} />
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <SurfaceCard isDark={isDark} style={{ paddingVertical: 28 }}>
            <RNText
              style={{
                color: textMuted,
                fontSize: 14,
                textAlign: "center",
                lineHeight: 20,
              }}
            >
              No scans yet. Scan a barcode or search to get started.
            </RNText>
          </SurfaceCard>
        }
      />
    </View>
  );
}
