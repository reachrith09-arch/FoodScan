import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  AlertTriangle,
  Info,
  ShieldAlert,
  Sparkles,
} from "lucide-react-native";
import * as React from "react";
import { Pressable, Text as RNText, useColorScheme, View } from "react-native";
import { FoodAssistantChat } from "@/components/food-assistant-chat";
import { ProFeaturePaywall } from "@/components/pro-feature-paywall";
import { ResultHeader } from "@/components/result-header";
import { ResultIntro, ResultPage } from "@/components/result-screen";
import { SurfaceCard, useSurface } from "@/components/ui-surface";
import { useSubscription } from "@/lib/revenuecat";
import { getHealthProfile } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { useScanResult } from "@/lib/use-scan-result";

const severityConfig: Record<
  string,
  { border: string; bg: string; icon: typeof ShieldAlert }
> = {
  critical: { border: "#dc2626", bg: "rgba(220,38,38,0.1)", icon: ShieldAlert },
  warning: {
    border: "#f59e0b",
    bg: "rgba(245,158,11,0.1)",
    icon: AlertTriangle,
  },
  info: { border: "#64748b", bg: "rgba(100,116,139,0.1)", icon: Info },
  good: { border: "#22c55e", bg: "rgba(34,197,94,0.1)", icon: Info },
};

export default function HealthScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const isDark = useColorScheme() === "dark";
  const { textPrimary, textMuted, border, inputBg } = useSurface(isDark);
  const {
    isPro,
    showPaywall,
    restorePurchases,
    refresh: refreshSubscription,
  } = useSubscription();
  const { result, loading } = useScanResult(id);

  useFocusEffect(
    React.useCallback(() => {
      refreshSubscription();
    }, [refreshSubscription]),
  );
  const [profile, setProfile] = React.useState<Awaited<
    ReturnType<typeof getHealthProfile>
  > | null>(null);
  const [chatOpen, setChatOpen] = React.useState(false);

  React.useEffect(() => {
    getHealthProfile().then(setProfile);
  }, []);

  if (loading) {
    return <ResultPage loading header={null} />;
  }
  if (!result) {
    return <ResultPage notFound onBack={() => router.back()} header={null} />;
  }

  if (!isPro) {
    return (
      <ProFeaturePaywall
        title="Profile notes"
        subtitle="Educational notes on how this product may relate to your allergies, conditions, and goals—not medical advice."
        icon={Sparkles}
        benefits={[
          "Educational notes for your saved profile",
          "Allergy and preference alerts",
          "Clear explanations tied to your goals",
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

  const healthRisks = result.healthRisks ?? result.analysis?.healthRisks ?? [];

  return (
    <>
      <ResultPage
        header={
          <ResultHeader
            display={result}
            title="Profile notes"
            onChatOpen={() => setChatOpen(true)}
          />
        }
      >
        <ResultIntro
          title="Profile notes"
          subtitle="Educational relevance for your profile—not medical advice or a treatment plan."
        />

        <Pressable
          onPress={() => router.push("/(tabs)/settings")}
          accessibilityRole="button"
          accessibilityLabel="Open health information sources in Settings"
          style={{
            marginBottom: 2,
            paddingVertical: 12,
            paddingHorizontal: 14,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: border,
            backgroundColor: inputBg,
          }}
        >
          <RNText style={{ color: textMuted, fontSize: 14, lineHeight: 20 }}>
            Citations and how we calculate scores are in{" "}
            <RNText style={{ color: THEME.primaryBright, fontWeight: "600" }}>
              Settings → Health information sources
            </RNText>
            — expand “Show score calculation & sources”.
          </RNText>
        </Pressable>

        {healthRisks.length > 0 ? (
          <SurfaceCard isDark={isDark}>
            <RNText
              style={{
                color: textPrimary,
                fontSize: 16,
                fontWeight: "700",
              }}
            >
              Personalized health insights
            </RNText>
            <RNText style={{ color: textMuted, fontSize: 13, marginTop: 4 }}>
              Based on your profile (allergies, conditions, goals)
            </RNText>
            <View style={{ marginTop: 14, gap: 10 }}>
              {healthRisks.map((r, i) => {
                const cfg = severityConfig[r.severity] ?? severityConfig.info;
                const Icon = cfg.icon;
                return (
                  <View
                    key={`${r.category}-${i}`}
                    style={{
                      flexDirection: "row",
                      alignItems: "flex-start",
                      gap: 12,
                      padding: 14,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: isDark ? border : cfg.border,
                      backgroundColor: isDark
                        ? cfg.bg.replace("0.1", "0.12")
                        : cfg.bg,
                    }}
                  >
                    <Icon size={22} color={cfg.border} strokeWidth={2} />
                    <View style={{ flex: 1 }}>
                      <RNText
                        style={{
                          color: textPrimary,
                          fontSize: 15,
                          fontWeight: "700",
                        }}
                      >
                        {r.category}
                      </RNText>
                      <RNText
                        style={{
                          color: textPrimary,
                          fontSize: 14,
                          marginTop: 4,
                          lineHeight: 20,
                        }}
                      >
                        {r.message}
                      </RNText>
                    </View>
                  </View>
                );
              })}
            </View>
          </SurfaceCard>
        ) : (
          <SurfaceCard
            isDark={isDark}
            style={{
              borderColor: isDark
                ? "rgba(34,197,94,0.25)"
                : "rgba(34,197,94,0.2)",
              backgroundColor: isDark
                ? "rgba(34,197,94,0.08)"
                : "rgba(34,197,94,0.06)",
              gap: 12,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
              }}
            >
              <Info size={22} color={THEME.primaryBright} strokeWidth={2} />
              <RNText
                style={{
                  color: isDark ? "#86efac" : THEME.primary,
                  fontSize: 16,
                  fontWeight: "700",
                }}
              >
                No concerns from your profile
              </RNText>
            </View>
            <RNText style={{ color: textMuted, fontSize: 14, lineHeight: 20 }}>
              This product has no known allergens, conditions, or diet conflicts
              based on your Health Profile. Add allergies, conditions, or goals
              in Profile to get personalized insights.
            </RNText>
          </SurfaceCard>
        )}
      </ResultPage>
      <FoodAssistantChat
        visible={chatOpen}
        onClose={() => setChatOpen(false)}
        product={result.product}
        analysis={result.analysis ?? undefined}
        profile={profile}
      />
    </>
  );
}
