import { useLocalSearchParams, useRouter } from "expo-router";
import { TrendingDown, TrendingUp } from "lucide-react-native";
import * as React from "react";
import { Text as RNText, useColorScheme, View } from "react-native";
import { FoodAssistantChat } from "@/components/food-assistant-chat";
import { ResultHeader } from "@/components/result-header";
import { ResultIntro, ResultPage } from "@/components/result-screen";
import { SurfaceCard, useSurface } from "@/components/ui-surface";
import { getHealthProfile } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { useScanResult } from "@/lib/use-scan-result";

export default function DriversScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const isDark = useColorScheme() === "dark";
  const { textPrimary, textMuted } = useSurface(isDark);
  const { result, loading } = useScanResult(id);
  const [profile, setProfile] =
    React.useState<Awaited<ReturnType<typeof getHealthProfile>>>(null);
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

  const drivers = result.analysis?.drivers ?? [];

  return (
    <>
      <ResultPage
        header={
          <ResultHeader
            display={result}
            title="Top drivers"
            onChatOpen={() => setChatOpen(true)}
          />
        }
      >
        <ResultIntro
          title="Top drivers"
          subtitle="Factors that most influence this FoodScan comparison score."
        />

        {drivers.length > 0 ? (
          <View style={{ gap: 10 }}>
            {drivers.map((d, i) => {
              const isPositive = d.impact > 0;
              const impactColor = isPositive
                ? isDark
                  ? "#4ade80"
                  : THEME.primary
                : isDark
                  ? "#f87171"
                  : "#dc2626";
              return (
                <SurfaceCard key={`${d.label}-${i}`} isDark={isDark}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                        flex: 1,
                        paddingRight: 12,
                      }}
                    >
                      {isPositive ? (
                        <TrendingUp
                          size={20}
                          color={impactColor}
                          strokeWidth={2.5}
                        />
                      ) : (
                        <TrendingDown
                          size={20}
                          color={impactColor}
                          strokeWidth={2.5}
                        />
                      )}
                      <RNText
                        style={{
                          color: textPrimary,
                          fontSize: 16,
                          fontWeight: "700",
                          flexShrink: 1,
                        }}
                      >
                        {d.label}
                      </RNText>
                    </View>
                    <View
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 8,
                        backgroundColor: isPositive
                          ? isDark
                            ? "rgba(74,222,128,0.15)"
                            : "rgba(34,197,94,0.12)"
                          : isDark
                            ? "rgba(248,113,113,0.15)"
                            : "rgba(220,38,38,0.1)",
                      }}
                    >
                      <RNText
                        style={{
                          color: impactColor,
                          fontSize: 14,
                          fontWeight: "700",
                        }}
                      >
                        {d.impact > 0 ? `+${d.impact}` : d.impact}
                      </RNText>
                    </View>
                  </View>
                  <RNText
                    style={{
                      color: textMuted,
                      fontSize: 14,
                      marginTop: 12,
                      lineHeight: 20,
                    }}
                  >
                    {d.detail}
                  </RNText>
                </SurfaceCard>
              );
            })}
          </View>
        ) : (
          <SurfaceCard isDark={isDark} style={{ paddingVertical: 28 }}>
            <RNText
              style={{
                color: textMuted,
                fontSize: 14,
                textAlign: "center",
              }}
            >
              No driver data available for this product.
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
