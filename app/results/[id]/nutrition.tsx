import { useLocalSearchParams, useRouter } from "expo-router";
import {
  Beef,
  Candy,
  Droplets,
  Flame,
  FlaskConical,
  Scale,
  Wheat,
} from "lucide-react-native";
import * as React from "react";
import { Text as RNText, useColorScheme, View } from "react-native";
import { FoodAssistantChat } from "@/components/food-assistant-chat";
import { ResultHeader } from "@/components/result-header";
import { ResultIntro, ResultPage } from "@/components/result-screen";
import { IconBadge, SurfaceCard, useSurface } from "@/components/ui-surface";
import { getHealthProfile } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { useScanResult } from "@/lib/use-scan-result";
import { useUnits } from "@/lib/use-settings";

function NutrientRow({
  label,
  value,
  unit,
  isDark,
  icon: Icon,
}: {
  label: string;
  value: number;
  unit: string;
  isDark: boolean;
  icon?: React.ElementType;
}) {
  const { textPrimary, border, inputBg } = useSurface(isDark);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: inputBg,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: border,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {Icon ? (
          <Icon size={20} color={THEME.primaryBright} strokeWidth={2} />
        ) : null}
        <RNText style={{ color: textPrimary, fontSize: 15, fontWeight: "600" }}>
          {label}
        </RNText>
      </View>
      <RNText
        style={{
          color: isDark ? textPrimary : THEME.primary,
          fontSize: 15,
          fontWeight: "700",
        }}
      >
        {value} {unit}
      </RNText>
    </View>
  );
}

export default function NutritionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const isDark = useColorScheme() === "dark";
  const { textPrimary, textMuted } = useSurface(isDark);
  const { result, loading } = useScanResult(id);
  const [profile, setProfile] = React.useState<Awaited<
    ReturnType<typeof getHealthProfile>
  > | null>(null);
  const [chatOpen, setChatOpen] = React.useState(false);

  React.useEffect(() => {
    getHealthProfile().then(setProfile);
  }, []);
  const { units } = useUnits();

  if (loading) {
    return <ResultPage loading header={null} />;
  }
  if (!result) {
    return <ResultPage notFound onBack={() => router.back()} header={null} />;
  }

  const nut = result.product.nutriments;
  const hasNutriments =
    nut &&
    (nut["energy-kcal_100g"] != null ||
      nut.proteins != null ||
      nut.carbohydrates != null ||
      nut.fat != null);
  const calUnit = units === "imperial" ? "Cal" : "kcal";

  return (
    <>
      <ResultPage
        header={
          <ResultHeader
            display={result}
            title="Nutrition"
            onChatOpen={() => setChatOpen(true)}
          />
        }
      >
        <ResultIntro
          title="Nutrition"
          subtitle="Calories, macros, and key values from product data."
        />

        {hasNutriments ? (
          <SurfaceCard isDark={isDark}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                marginBottom: 4,
              }}
            >
              <IconBadge icon={Flame} isDark={isDark} />
              <View style={{ flex: 1 }}>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  Nutrition ({units === "imperial" ? "per 3.5 oz" : "per 100g"})
                </RNText>
                <RNText
                  style={{ color: textMuted, fontSize: 13, marginTop: 2 }}
                >
                  Macronutrients and key values
                </RNText>
              </View>
            </View>
            <View style={{ marginTop: 14 }}>
              {nut?.["energy-kcal_100g"] != null ? (
                <NutrientRow
                  label="Calories"
                  value={Math.round(nut["energy-kcal_100g"])}
                  unit={calUnit}
                  isDark={isDark}
                  icon={Flame}
                />
              ) : null}
              {nut?.proteins != null ? (
                <NutrientRow
                  label="Protein"
                  value={nut.proteins}
                  unit="g"
                  isDark={isDark}
                  icon={Beef}
                />
              ) : null}
              {nut?.carbohydrates != null ? (
                <NutrientRow
                  label="Carbs"
                  value={nut.carbohydrates}
                  unit="g"
                  isDark={isDark}
                  icon={Wheat}
                />
              ) : null}
              {nut?.fat != null ? (
                <NutrientRow
                  label="Fat"
                  value={nut.fat}
                  unit="g"
                  isDark={isDark}
                  icon={Droplets}
                />
              ) : null}
              {nut?.sodium_100g != null ? (
                <NutrientRow
                  label="Sodium"
                  value={Math.round(nut.sodium_100g)}
                  unit="mg"
                  isDark={isDark}
                  icon={FlaskConical}
                />
              ) : null}
              {nut?.sugars_100g != null ? (
                <NutrientRow
                  label="Sugar"
                  value={nut.sugars_100g}
                  unit="g"
                  isDark={isDark}
                  icon={Candy}
                />
              ) : null}
              {result.product.serving_size ? (
                <View
                  style={{
                    marginTop: 8,
                    padding: 12,
                    borderRadius: 14,
                    backgroundColor: isDark
                      ? "rgba(34,197,94,0.08)"
                      : "rgba(34,197,94,0.06)",
                    borderWidth: 1,
                    borderColor: isDark
                      ? "rgba(34,197,94,0.2)"
                      : "rgba(34,197,94,0.15)",
                  }}
                >
                  <RNText
                    style={{
                      color: isDark ? "#86efac" : THEME.primary,
                      fontSize: 13,
                      fontWeight: "600",
                    }}
                  >
                    Serving size
                  </RNText>
                  <RNText
                    style={{
                      color: textPrimary,
                      fontSize: 15,
                      marginTop: 2,
                    }}
                  >
                    {result.product.serving_size}
                  </RNText>
                </View>
              ) : null}
            </View>
          </SurfaceCard>
        ) : (
          <SurfaceCard
            isDark={isDark}
            style={{ paddingVertical: 28, alignItems: "center" }}
          >
            <Scale
              size={44}
              color={isDark ? "#525252" : "#94a3b8"}
              strokeWidth={1.5}
            />
            <RNText
              style={{
                color: textMuted,
                fontSize: 14,
                textAlign: "center",
                marginTop: 14,
              }}
            >
              No nutrition data available for this product.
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
