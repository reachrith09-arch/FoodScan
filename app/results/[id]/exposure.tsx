import { useLocalSearchParams, useRouter } from "expo-router";
import { AlertTriangle, BarChart3 } from "lucide-react-native";
import * as React from "react";
import { Text as RNText, useColorScheme, View } from "react-native";
import { FoodAssistantChat } from "@/components/food-assistant-chat";
import { ResultHeader } from "@/components/result-header";
import { ResultIntro, ResultPage } from "@/components/result-screen";
import { IconBadge, SurfaceCard, useSurface } from "@/components/ui-surface";
import { getLongTermExposureSummary } from "@/lib/long-term-exposure";
import { getHealthProfile } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { useScanResult } from "@/lib/use-scan-result";

export default function ExposureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const isDark = useColorScheme() === "dark";
  const { textPrimary, textMuted, border, inputBg } = useSurface(isDark);
  const { result, loading } = useScanResult(id);
  const [profile, setProfile] = React.useState<Awaited<
    ReturnType<typeof getHealthProfile>
  > | null>(null);
  const [chatOpen, setChatOpen] = React.useState(false);
  const [longTerm, setLongTerm] = React.useState<Awaited<
    ReturnType<typeof getLongTermExposureSummary>
  > | null>(null);

  React.useEffect(() => {
    getHealthProfile().then(setProfile);
  }, []);
  React.useEffect(() => {
    if (!result) return;
    getLongTermExposureSummary(result.product).then(setLongTerm);
  }, [result]);

  if (loading) {
    return <ResultPage loading header={null} />;
  }
  if (!result) {
    return <ResultPage notFound onBack={() => router.back()} header={null} />;
  }

  const product = result.product;

  return (
    <>
      <ResultPage
        header={
          <ResultHeader
            display={result}
            title="Long-term exposure"
            onChatOpen={() => setChatOpen(true)}
          />
        }
      >
        <ResultIntro
          title="Exposure"
          subtitle="Additives and long-term patterns from your recent scans."
        />

        <SurfaceCard isDark={isDark}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              marginBottom: 4,
            }}
          >
            <IconBadge icon={BarChart3} isDark={isDark} />
            <View style={{ flex: 1 }}>
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 16,
                  fontWeight: "700",
                }}
              >
                Additives & trends
              </RNText>
              <RNText style={{ color: textMuted, fontSize: 13, marginTop: 2 }}>
                Additives and trends from your recent scans
              </RNText>
            </View>
          </View>

          <View style={{ marginTop: 14, gap: 12 }}>
            {longTerm ? (
              <>
                {longTerm.topAdditivesThisWeek.length > 0 ? (
                  <View
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: border,
                      backgroundColor: inputBg,
                    }}
                  >
                    <RNText
                      style={{
                        color: textPrimary,
                        fontSize: 14,
                        fontWeight: "700",
                      }}
                    >
                      Top additives this week
                    </RNText>
                    <View style={{ marginTop: 12, gap: 8 }}>
                      {longTerm.topAdditivesThisWeek.map((a) => (
                        <View
                          key={a.key}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            paddingVertical: 10,
                            paddingHorizontal: 12,
                            borderRadius: 12,
                            backgroundColor: inputBg,
                            borderWidth: 1,
                            borderColor: border,
                          }}
                        >
                          <RNText
                            style={{
                              color: textPrimary,
                              fontSize: 14,
                              fontWeight: "600",
                            }}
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
                            {a.count}×
                          </RNText>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                {longTerm.flaggedAdditives.length > 0 ? (
                  <View
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: isDark ? border : "#f59e0b",
                      backgroundColor: isDark
                        ? "rgba(245,158,11,0.12)"
                        : "rgba(245,158,11,0.08)",
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <AlertTriangle
                        size={18}
                        color="#f59e0b"
                        strokeWidth={2}
                      />
                      <RNText
                        style={{
                          color: textPrimary,
                          fontSize: 14,
                          fontWeight: "700",
                          flex: 1,
                        }}
                      >
                        Watch — linked to your reaction logs
                      </RNText>
                    </View>
                    <View style={{ marginTop: 12, gap: 6 }}>
                      {longTerm.flaggedAdditives.map((key) => (
                        <RNText
                          key={key}
                          style={{ color: textPrimary, fontSize: 14 }}
                        >
                          • {key}
                        </RNText>
                      ))}
                    </View>
                  </View>
                ) : null}

                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: THEME.primaryBright,
                    }}
                  />
                  <RNText style={{ color: textMuted, fontSize: 12 }}>
                    {longTerm.daysWithScans} days with scans in the last 7 days
                  </RNText>
                </View>
              </>
            ) : null}

            {!longTerm &&
            product.additives_tags &&
            product.additives_tags.length > 0 ? (
              <RNText
                style={{ color: textMuted, fontSize: 14, lineHeight: 20 }}
              >
                This product contains:{" "}
                {product.additives_tags
                  .map((a) => a.replace(/^en:/, ""))
                  .join(", ")}
                .
              </RNText>
            ) : null}

            {!longTerm &&
            (!product.additives_tags || product.additives_tags.length === 0) ? (
              <View style={{ paddingVertical: 20, alignItems: "center" }}>
                <BarChart3
                  size={40}
                  color={isDark ? "#525252" : "#94a3b8"}
                  strokeWidth={1.5}
                />
                <RNText
                  style={{
                    color: textMuted,
                    fontSize: 13,
                    textAlign: "center",
                    marginTop: 12,
                    lineHeight: 18,
                  }}
                >
                  No additive data for this product. Scan more products to see
                  exposure trends.
                </RNText>
              </View>
            ) : null}
          </View>
        </SurfaceCard>
      </ResultPage>
      <FoodAssistantChat
        visible={chatOpen}
        onClose={() => setChatOpen(false)}
        product={product}
        analysis={result.analysis ?? undefined}
        profile={profile}
      />
    </>
  );
}
