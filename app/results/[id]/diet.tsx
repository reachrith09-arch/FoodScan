import { useLocalSearchParams, useRouter } from "expo-router";
import { CheckCircle2, UtensilsCrossed, XCircle } from "lucide-react-native";
import * as React from "react";
import { Text as RNText, useColorScheme, View } from "react-native";
import { FoodAssistantChat } from "@/components/food-assistant-chat";
import { ResultHeader } from "@/components/result-header";
import { ResultIntro, ResultPage } from "@/components/result-screen";
import { IconBadge, SurfaceCard, useSurface } from "@/components/ui-surface";
import { getHealthProfile } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { useScanResult } from "@/lib/use-scan-result";

function dietLabelDisplay(diet: string): string {
  return diet
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join("-");
}

export default function DietScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const isDark = useColorScheme() === "dark";
  const { textPrimary, textMuted, border, inputBg } = useSurface(isDark);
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

  const analysis = result.analysis;

  return (
    <>
      <ResultPage
        header={
          <ResultHeader
            display={result}
            title="Diet & processing"
            onChatOpen={() => setChatOpen(true)}
          />
        }
      >
        <ResultIntro
          title="Diet fit"
          subtitle="How this product matches preferences, processing, and regulations."
        />

        {analysis ? (
          <>
            <SurfaceCard isDark={isDark}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <IconBadge icon={UtensilsCrossed} isDark={isDark} />
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  Ultra-processed intensity
                </RNText>
              </View>
              <View
                style={{
                  padding: 14,
                  borderRadius: 14,
                  backgroundColor: inputBg,
                  borderWidth: 1,
                  borderColor: border,
                }}
              >
                <RNText
                  style={{
                    color: isDark ? textPrimary : THEME.primary,
                    fontSize: 18,
                    fontWeight: "800",
                  }}
                >
                  {analysis.ultraProcessed.label.toUpperCase()}
                </RNText>
                <RNText
                  style={{
                    color: textMuted,
                    fontSize: 13,
                    marginTop: 6,
                    lineHeight: 18,
                  }}
                >
                  Score {analysis.ultraProcessed.score} ·{" "}
                  {analysis.ultraProcessed.rationale}
                </RNText>
              </View>
            </SurfaceCard>

            {analysis.synergyWarnings.length > 0 ? (
              <SurfaceCard isDark={isDark}>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  Potential additive combinations
                </RNText>
                <RNText
                  style={{ color: textMuted, fontSize: 12, marginTop: 4 }}
                >
                  Rules-based synergy detection. Not medical advice.
                </RNText>
                <View style={{ marginTop: 12, gap: 10 }}>
                  {analysis.synergyWarnings.map((w) => (
                    <View
                      key={w.title}
                      style={{
                        padding: 14,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: isDark ? border : "#f59e0b",
                        backgroundColor: isDark
                          ? "rgba(245,158,11,0.1)"
                          : "rgba(245,158,11,0.08)",
                      }}
                    >
                      <RNText
                        style={{
                          color: textPrimary,
                          fontSize: 15,
                          fontWeight: "700",
                        }}
                      >
                        {w.title}
                      </RNText>
                      <RNText
                        style={{
                          color: textMuted,
                          fontSize: 14,
                          marginTop: 6,
                          lineHeight: 20,
                        }}
                      >
                        {w.details}
                      </RNText>
                      <RNText
                        style={{
                          color: textMuted,
                          fontSize: 12,
                          marginTop: 6,
                        }}
                      >
                        Confidence: {w.confidence}
                      </RNText>
                    </View>
                  ))}
                </View>
              </SurfaceCard>
            ) : null}

            {analysis.regulationComparisons.length > 0 ? (
              <SurfaceCard isDark={isDark}>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  Regulation comparison
                </RNText>
                <View style={{ marginTop: 12, gap: 10 }}>
                  {analysis.regulationComparisons.map((r) => (
                    <View
                      key={r.displayName}
                      style={{
                        padding: 14,
                        borderRadius: 14,
                        backgroundColor: inputBg,
                        borderWidth: 1,
                        borderColor: border,
                      }}
                    >
                      <RNText
                        style={{
                          color: textPrimary,
                          fontSize: 15,
                          fontWeight: "600",
                        }}
                      >
                        {r.displayName}
                      </RNText>
                      <RNText
                        style={{
                          color: textMuted,
                          fontSize: 13,
                          marginTop: 6,
                          lineHeight: 18,
                        }}
                      >
                        US: {r.statusByRegion.US} · EU: {r.statusByRegion.EU} ·
                        UK: {r.statusByRegion.UK} · CA: {r.statusByRegion.CA}
                      </RNText>
                      {r.note ? (
                        <RNText
                          style={{
                            color: textMuted,
                            fontSize: 12,
                            marginTop: 6,
                          }}
                        >
                          {r.note}
                        </RNText>
                      ) : null}
                    </View>
                  ))}
                </View>
              </SurfaceCard>
            ) : null}

            <SurfaceCard isDark={isDark}>
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 16,
                  fontWeight: "700",
                }}
              >
                Diet compatibility
              </RNText>
              <View style={{ marginTop: 12, gap: 10 }}>
                {analysis.dietCompatibility.map((d) => (
                  <View
                    key={d.diet}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: 14,
                      borderRadius: 14,
                      backgroundColor: d.compatible
                        ? isDark
                          ? "rgba(34,197,94,0.08)"
                          : "rgba(34,197,94,0.06)"
                        : isDark
                          ? "rgba(220,38,38,0.08)"
                          : "rgba(220,38,38,0.06)",
                      borderWidth: 1,
                      borderColor: d.compatible
                        ? isDark
                          ? "rgba(34,197,94,0.25)"
                          : "rgba(34,197,94,0.2)"
                        : isDark
                          ? "rgba(220,38,38,0.25)"
                          : "rgba(220,38,38,0.2)",
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <RNText
                        style={{
                          color: textPrimary,
                          fontSize: 15,
                          fontWeight: "600",
                        }}
                      >
                        {dietLabelDisplay(d.diet)}
                      </RNText>
                      {d.reason ? (
                        <RNText
                          style={{
                            color: textMuted,
                            fontSize: 12,
                            marginTop: 4,
                          }}
                        >
                          {d.reason}
                        </RNText>
                      ) : null}
                    </View>
                    {d.compatible ? (
                      <CheckCircle2
                        size={22}
                        color={THEME.primaryBright}
                        strokeWidth={2}
                      />
                    ) : (
                      <XCircle size={22} color="#dc2626" strokeWidth={2} />
                    )}
                  </View>
                ))}
              </View>
            </SurfaceCard>
          </>
        ) : null}
      </ResultPage>
      <FoodAssistantChat
        visible={chatOpen}
        onClose={() => setChatOpen(false)}
        product={result.product}
        analysis={analysis ?? undefined}
        profile={profile}
      />
    </>
  );
}
