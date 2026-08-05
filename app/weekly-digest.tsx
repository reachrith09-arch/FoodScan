import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import {
  Activity,
  ArrowLeft,
  Lightbulb,
  Sparkles,
  Trophy,
} from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text as RNText,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProFeaturePaywall } from "@/components/pro-feature-paywall";
import { SurfaceCard, useSurface } from "@/components/ui-surface";
import { useSubscription } from "@/lib/revenuecat";
import { THEME } from "@/lib/theme";
import { FONT } from "@/lib/typography";
import { getWeeklyDigest, type WeeklyDigest } from "@/lib/weekly-digest";

export default function WeeklyDigestScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { pageBg, textPrimary, textMuted, border } = useSurface(isDark);
  const {
    isPro,
    showPaywall,
    restorePurchases,
    refresh: refreshSubscription,
  } = useSubscription();

  const [loading, setLoading] = React.useState(true);
  const [digest, setDigest] = React.useState<WeeklyDigest | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      refreshSubscription();
    }, [refreshSubscription]),
  );

  React.useEffect(() => {
    if (!isPro) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    getWeeklyDigest()
      .then((d) => {
        if (mounted) setDigest(d);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [isPro]);

  if (!isPro) {
    return (
      <ProFeaturePaywall
        title="Weekly digest"
        subtitle="Your personal week from scans and body reactions — patterns, wins, and one clear action."
        icon={Sparkles}
        benefits={[
          "3 patterns from your scans + reactions",
          "Best and worst picks this week",
          "One concrete action for next shop",
        ]}
        onClose={() => router.back()}
        onUnlock={async () => {
          await showPaywall();
          await refreshSubscription();
        }}
        onRestore={async () => {
          await restorePurchases();
          await refreshSubscription();
        }}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: pageBg, paddingTop: insets.top }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderBottomWidth: 1,
          borderBottomColor: border,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{
            width: 40,
            height: 40,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ArrowLeft size={22} color={textPrimary} />
        </Pressable>
        <RNText
          style={{
            flex: 1,
            textAlign: "center",
            color: textPrimary,
            fontSize: 17,
            fontFamily: FONT.bold,
            marginRight: 40,
          }}
        >
          Weekly digest
        </RNText>
      </View>

      {loading || !digest ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ActivityIndicator color={THEME.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            padding: 16,
            paddingBottom: insets.bottom + 28,
            gap: 12,
          }}
        >
          <RNText style={{ color: textMuted, fontSize: 13 }}>
            {digest.weekLabel}
          </RNText>
          <RNText
            style={{
              color: textPrimary,
              fontSize: 22,
              fontFamily: FONT.bold,
              letterSpacing: -0.4,
            }}
          >
            Your week in food
          </RNText>

          <SurfaceCard isDark={isDark} style={{ gap: 8 }}>
            <RNText
              style={{
                color: textPrimary,
                fontSize: 15,
                fontFamily: FONT.bold,
              }}
            >
              Snapshot
            </RNText>
            <RNText style={{ color: textMuted, fontSize: 14, lineHeight: 20 }}>
              {digest.scanCount} scans · avg score{" "}
              {digest.report.avgOverallScore}/100 · UPF{" "}
              {digest.report.avgUltraProcessed}
              {digest.reactionCount > 0
                ? ` · ${digest.reactionCount} reaction${digest.reactionCount === 1 ? "" : "s"}`
                : ""}
              {digest.topSymptom ? ` · top symptom: ${digest.topSymptom}` : ""}
            </RNText>
          </SurfaceCard>

          <SurfaceCard isDark={isDark} style={{ gap: 10 }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Lightbulb size={18} color={THEME.primaryBright} />
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 15,
                  fontFamily: FONT.bold,
                }}
              >
                Do this next
              </RNText>
            </View>
            <RNText
              style={{
                color: textPrimary,
                fontSize: 15,
                lineHeight: 22,
                fontFamily: FONT.medium,
              }}
            >
              {digest.action}
            </RNText>
          </SurfaceCard>

          {digest.patternBullets.length > 0 ? (
            <SurfaceCard isDark={isDark} style={{ gap: 10 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Activity size={18} color={THEME.primaryBright} />
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 15,
                    fontFamily: FONT.bold,
                  }}
                >
                  Patterns
                </RNText>
              </View>
              {digest.patternBullets.map((b, i) => (
                <RNText
                  key={i}
                  style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}
                >
                  {i + 1}. {b}
                </RNText>
              ))}
            </SurfaceCard>
          ) : (
            <SurfaceCard isDark={isDark}>
              <RNText style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}>
                Log a few body reactions after scans to unlock personal
                patterns.
              </RNText>
            </SurfaceCard>
          )}

          {digest.wins.length > 0 ? (
            <SurfaceCard isDark={isDark} style={{ gap: 10 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Trophy size={18} color={THEME.primaryBright} />
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 15,
                    fontFamily: FONT.bold,
                  }}
                >
                  Wins
                </RNText>
              </View>
              {digest.wins.map((w) => (
                <View key={w.label} style={{ gap: 2 }}>
                  <RNText
                    style={{
                      color: textPrimary,
                      fontSize: 14,
                      fontFamily: FONT.semibold,
                    }}
                  >
                    {w.label}
                  </RNText>
                  <RNText
                    style={{ color: textMuted, fontSize: 13, lineHeight: 18 }}
                  >
                    {w.detail}
                  </RNText>
                </View>
              ))}
            </SurfaceCard>
          ) : null}

          {(digest.bestScan || digest.worstScan) && (
            <SurfaceCard isDark={isDark} style={{ gap: 8 }}>
              {digest.bestScan ? (
                <RNText style={{ color: textMuted, fontSize: 13 }}>
                  Best: {digest.bestScan.title} ({digest.bestScan.score})
                </RNText>
              ) : null}
              {digest.worstScan ? (
                <RNText style={{ color: textMuted, fontSize: 13 }}>
                  Needs work: {digest.worstScan.title} (
                  {digest.worstScan.score})
                </RNText>
              ) : null}
            </SurfaceCard>
          )}
        </ScrollView>
      )}
    </View>
  );
}
