import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { ChevronRight, Crown, Salad } from "lucide-react-native";
import { useColorScheme as useNativeWindScheme } from "nativewind";
import * as React from "react";
import {
  Alert,
  Pressable,
  Text as RNText,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AddFoodActions } from "@/components/add-food-actions";
import { AppHeader } from "@/components/app-header";
import { ScoreBadge } from "@/components/graphics/score-badge";
import { OnboardingChecklist } from "@/components/onboarding-checklist";
import { SproutHeroLoader } from "@/components/sprout-hero-loader";
import { Button } from "@/components/ui/button.native";
import { Text } from "@/components/ui/text";
import { IconBadge, useSurface } from "@/components/ui-surface";
import { lookupProductOnline } from "@/lib/lookup-product-online";
import { hasMealPlanGoals } from "@/lib/meal-plan";
import { getProductByBarcode } from "@/lib/open-food-facts";
import { FREE_DAILY_SCANS, useSubscription } from "@/lib/revenuecat";
import { getScanResultSubtitle, getScanResultTitle } from "@/lib/scan-display";
import { analyzeProduct } from "@/lib/scoring";
import {
  addToScanHistory,
  getHealthProfile,
  getScanHistory,
  getSettings,
} from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { applyColorSchemePreference } from "@/lib/theme-preference";
import { useOnboarding } from "@/lib/use-settings";
import type { HealthProfile, ScanResult } from "@/types/food";

const EXAMPLES: Array<{ code: string; label: string }> = [
  { code: "3017620422003", label: "Nutella" },
  { code: "5449000000996", label: "Coca Cola" },
];

export default function ScanScreen() {
  const router = useRouter();
  const { setColorScheme: setNativeWindScheme } = useNativeWindScheme();
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const padLeft = Math.max(insets.left, 16);
  const padRight = Math.max(insets.right, 16);
  const contentWidth = Math.max(1, winW - padLeft - padRight);
  const {
    freeScansRemaining,
    isPro,
    recordScan,
    showPaywall,
    refresh: refreshSub,
  } = useSubscription();

  React.useEffect(() => {
    getSettings().then((s) => {
      setNativeWindScheme(s.colorScheme);
      applyColorSchemePreference(s.colorScheme);
    });
  }, [setNativeWindScheme]);

  const {
    onboardingDone,
    dismissOnboarding,
    refresh: refreshOnboarding,
  } = useOnboarding();
  const [profileExists, setProfileExists] = React.useState<boolean | null>(
    null,
  );
  const [profile, setProfile] = React.useState<HealthProfile | null>(null);
  const [hasScannedBefore, setHasScannedBefore] = React.useState<
    boolean | null
  >(null);
  const [busy, setBusy] = React.useState(false);
  const [busyLabel, setBusyLabel] = React.useState<string>("Analyzing…");
  const [recentScans, setRecentScans] = React.useState<ScanResult[]>([]);

  const load = React.useCallback(async () => {
    const [h, history] = await Promise.all([
      getHealthProfile(),
      getScanHistory(),
    ]);
    setProfile(h);
    setProfileExists(!!h);
    setHasScannedBefore(history.length > 0);
    setRecentScans(history.slice(0, 3));
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    React.useCallback(() => {
      load();
      refreshOnboarding();
      refreshSub();
    }, [load, refreshOnboarding, refreshSub]),
  );

  const onSearchOption = async (
    href: "/scanner" | "/photo" | "/label" | "/search",
  ) => {
    if (href === "/search") {
      router.push(href);
      return;
    }
    const allowed = await recordScan();
    if (!allowed) {
      await showPaywall();
      return;
    }
    router.push(href);
  };

  const analyzeBarcode = async (barcode: string) => {
    if (busy) return;
    const allowed = await recordScan();
    if (!allowed) {
      await showPaywall();
      return;
    }
    setBusy(true);
    setBusyLabel("Analyzing product…");
    try {
      let product = await getProductByBarcode(barcode);
      if (!product) {
        setBusyLabel("Searching online…");
        product = await lookupProductOnline(`barcode ${barcode}`, barcode);
      }
      if (!product) {
        Alert.alert(
          "Product not in our database",
          `Barcode ${barcode}. Search by name or describe the label.`,
          [
            {
              text: "Search",
              onPress: () =>
                router.push({ pathname: "/search", params: { q: barcode } }),
            },
            {
              text: "Describe",
              onPress: () => router.push("/label"),
            },
            { text: "OK", style: "cancel" },
          ],
        );
        return;
      }
      const analysisProfile = await getHealthProfile();
      setProfile(analysisProfile);
      setProfileExists(!!analysisProfile);
      const analysis = analyzeProduct(analysisProfile, product);
      const result: ScanResult = {
        id: `${Date.now()}-${product.code}`,
        timestamp: Date.now(),
        source: "barcode",
        barcode,
        product,
        healthRisks: analysis.healthRisks,
        analysis,
      };
      await addToScanHistory(result);
      setHasScannedBefore(true);
      router.push(`/results/${result.id}`);
    } finally {
      setBusy(false);
    }
  };

  const isDark = colorScheme === "dark";
  const { cardBg, border, textPrimary, textMuted } = useSurface(isDark);
  const pageBg = isDark ? THEME.darkBg : THEME.bgLight;

  return (
    <View className="flex-1" style={{ backgroundColor: pageBg }}>
      <AppHeader
        title="FoodScan"
        showBrandMark
        rightAccessory={
          !isPro ? (
            <Pressable
              onPress={() => showPaywall()}
              accessibilityRole="button"
              accessibilityLabel={`${freeScansRemaining} of ${FREE_DAILY_SCANS} free scans left today`}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                backgroundColor:
                  freeScansRemaining <= 1
                    ? "rgba(239,68,68,0.12)"
                    : "rgba(34,197,94,0.12)",
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 16,
                marginRight: 4,
              }}
            >
              <Crown
                size={13}
                color={freeScansRemaining <= 1 ? "#ef4444" : THEME.primary}
              />
              <RNText
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: freeScansRemaining <= 1 ? "#ef4444" : THEME.primary,
                }}
              >
                {freeScansRemaining}/{FREE_DAILY_SCANS}
              </RNText>
            </Pressable>
          ) : null
        }
      />

      <View
        style={{
          flex: 1,
          backgroundColor: pageBg,
          paddingLeft: padLeft,
          paddingRight: padRight,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 12) + 12,
        }}
      >
        {!onboardingDone && (
          <View className="mb-4">
            <OnboardingChecklist
              onDismiss={dismissOnboarding}
              isDark={isDark}
            />
          </View>
        )}

        <View style={{ marginBottom: 16 }}>
          <RNText
            style={{
              color: textPrimary,
              fontSize: 28,
              fontWeight: "800",
              letterSpacing: -0.5,
            }}
          >
            What are you eating?
          </RNText>
          <RNText style={{ color: textMuted, fontSize: 15, marginTop: 4 }}>
            Scan it to see how healthy it is for you
          </RNText>
        </View>

        <AddFoodActions
          onPick={(href) => void onSearchOption(href)}
          isDark={isDark}
          width={contentWidth}
        />

        {hasMealPlanGoals(profile) ? (
          <Pressable
            onPress={() => router.push("/meal-plan")}
            accessibilityRole="button"
            accessibilityLabel={`Your eat plan. Ideas for ${(profile?.goals ?? []).join(", ")}`}
            style={{
              marginTop: 14,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingVertical: 12,
              paddingHorizontal: 14,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: border,
              backgroundColor: cardBg,
            }}
          >
            <IconBadge icon={Salad} isDark={isDark} size={36} iconSize={18} />
            <View style={{ flex: 1 }}>
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 15,
                  fontWeight: "700",
                }}
                numberOfLines={1}
              >
                Your eat plan
              </RNText>
              <RNText
                style={{ color: textMuted, fontSize: 12, marginTop: 1 }}
                numberOfLines={1}
              >
                Ideas for {(profile?.goals ?? []).slice(0, 2).join(", ")}
                {(profile?.goals?.length ?? 0) > 2 ? "…" : ""}
              </RNText>
            </View>
            <ChevronRight size={18} color={textMuted} />
          </Pressable>
        ) : null}

        {recentScans.length > 0 ? (
          <View style={{ flex: 1, marginTop: 20 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 10,
              }}
            >
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 17,
                  fontWeight: "700",
                }}
              >
                Recent scans
              </RNText>
              <Pressable
                onPress={() => router.push("/(tabs)/history")}
                accessibilityRole="button"
                accessibilityLabel="See all scan history"
                hitSlop={8}
              >
                <RNText
                  style={{
                    color: THEME.primaryBright,
                    fontSize: 14,
                    fontWeight: "600",
                  }}
                >
                  See all
                </RNText>
              </Pressable>
            </View>
            <View
              style={{
                borderRadius: 20,
                borderWidth: 1,
                borderColor: isDark ? "#243328" : THEME.borderLight,
                backgroundColor: isDark ? "#121a14" : THEME.white,
                overflow: "hidden",
              }}
            >
              {recentScans.map((scan, i) => {
                const score = scan.analysis?.overallScore;
                return (
                  <Pressable
                    key={scan.id}
                    onPress={() => router.push(`/results/${scan.id}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open result for ${getScanResultTitle(scan)}`}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 13,
                      borderTopWidth: i === 0 ? 0 : 1,
                      borderTopColor: isDark ? "#1e2a22" : "#eef5f0",
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <RNText
                        style={{
                          color: textPrimary,
                          fontSize: 15,
                          fontWeight: "600",
                        }}
                        numberOfLines={1}
                      >
                        {getScanResultTitle(scan)}
                      </RNText>
                      <RNText
                        style={{
                          color: textMuted,
                          fontSize: 12,
                          marginTop: 2,
                        }}
                        numberOfLines={1}
                      >
                        {getScanResultSubtitle(scan)}
                      </RNText>
                    </View>
                    {score != null ? (
                      <ScoreBadge score={score} isDark={isDark} size={44} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : hasScannedBefore === false ? (
          <View className="mt-5 items-center">
            <Text className="mb-2 text-sm" style={{ color: textMuted }}>
              Try an example
            </Text>
            <View className="flex-row flex-wrap justify-center gap-2">
              {EXAMPLES.map((e) => (
                <Button
                  key={e.code}
                  variant="outline"
                  onPress={() => analyzeBarcode(e.code)}
                  accessibilityLabel={`Try example ${e.label}`}
                  className="rounded-2xl px-4 py-2.5"
                  style={{
                    backgroundColor: isDark ? THEME.darkCard : THEME.white,
                    borderColor: isDark ? THEME.borderDark : THEME.borderLight,
                  }}
                >
                  <Text
                    className="text-center font-semibold"
                    style={{ color: textPrimary }}
                  >
                    {e.label}
                  </Text>
                </Button>
              ))}
            </View>
          </View>
        ) : null}
      </View>

      {busy && (
        <View className="absolute inset-0 z-30 items-center justify-center bg-black/40">
          <View style={{ width: "86%", maxWidth: 340 }}>
            <SproutHeroLoader height={140} size={64} label={busyLabel} />
            {profileExists === false && (
              <Text
                className="mt-2 text-center text-xs"
                style={{ color: THEME.white }}
              >
                Generic advice shown until you create a profile.
              </Text>
            )}
          </View>
        </View>
      )}
    </View>
  );
}
