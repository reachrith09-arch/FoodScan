import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { ChevronRight, Crown, ShoppingBasket } from "lucide-react-native";
import { useColorScheme as useNativeWindScheme } from "nativewind";
import * as React from "react";
import {
  Alert,
  Pressable,
  Text as RNText,
  ScrollView,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AddFoodActions,
  type AddFoodHref,
} from "@/components/add-food-actions";
import { AppHeader } from "@/components/app-header";
import { ScoreBadge } from "@/components/graphics/score-badge";
import { OnboardingChecklist } from "@/components/onboarding-checklist";
import { SproutHeroLoader } from "@/components/sprout-hero-loader";
import { Button } from "@/components/ui/button.native";
import { Text } from "@/components/ui/text";
import { useSurface } from "@/components/ui-surface";
import { lookupProductOnline } from "@/lib/lookup-product-online";
import { getProductByBarcode } from "@/lib/open-food-facts";
import { FREE_DAILY_SCANS, useSubscription } from "@/lib/revenuecat";
import { getScanResultSubtitle, getScanResultTitle } from "@/lib/scan-display";
import { analyzeProduct } from "@/lib/scoring";
import { getShoppingList, subscribeToShoppingList } from "@/lib/shopping-list";
import {
  addToScanHistory,
  getHealthProfile,
  getScanHistory,
  getSettings,
} from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { applyColorSchemePreference } from "@/lib/theme-preference";
import { FONT } from "@/lib/typography";
import { useOnboarding } from "@/lib/use-settings";
import type { ScanResult } from "@/types/food";

const EXAMPLES: { code: string; label: string }[] = [
  { code: "3017620422003", label: "Nutella" },
  { code: "5449000000996", label: "Coca Cola" },
  { code: "7622300336738", label: "Oreo" },
  { code: "6294003539054", label: "KitKat" },
  { code: "5053990156009", label: "Pringles" },
  { code: "9002490100070", label: "Red Bull" },
];

export default function HomeScreen() {
  const router = useRouter();
  const { setColorScheme: setNativeWindScheme } = useNativeWindScheme();
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const padLeft = Math.max(insets.left, 20);
  const padRight = Math.max(insets.right, 20);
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
  const [hasScannedBefore, setHasScannedBefore] = React.useState<
    boolean | null
  >(null);
  const [busy, setBusy] = React.useState(false);
  const [busyLabel, setBusyLabel] = React.useState<string>("Analyzing…");
  const [recentScans, setRecentScans] = React.useState<ScanResult[]>([]);
  const [shoppingListCount, setShoppingListCount] = React.useState(0);

  const load = React.useCallback(async () => {
    const [h, history, shoppingList] = await Promise.all([
      getHealthProfile(),
      getScanHistory(),
      getShoppingList(),
    ]);
    setProfileExists(!!h);
    setHasScannedBefore(history.length > 0);
    setRecentScans(history.slice(0, 3));
    setShoppingListCount(shoppingList.filter((item) => !item.completed).length);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);
  React.useEffect(
    () =>
      subscribeToShoppingList((items) =>
        setShoppingListCount(items.filter((item) => !item.completed).length),
      ),
    [],
  );
  useFocusEffect(
    React.useCallback(() => {
      load();
      refreshOnboarding();
      refreshSub();
    }, [load, refreshOnboarding, refreshSub]),
  );

  const onSearchOption = async (href: AddFoodHref) => {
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
          `Barcode ${barcode}. Search by product name, or describe the label.`,
          [
            { text: "Search", onPress: () => router.push("/search") },
            { text: "Describe", onPress: () => router.push("/label") },
            { text: "OK", style: "cancel" },
          ],
        );
        return;
      }
      const analysisProfile = await getHealthProfile();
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
  const { cardBg, textPrimary, textMuted } = useSurface(isDark);
  const pageBg = isDark ? THEME.darkBg : THEME.bgLightTop;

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
                  fontFamily: FONT.bold,
                  color: freeScansRemaining <= 1 ? "#ef4444" : THEME.primary,
                }}
              >
                {freeScansRemaining}/{FREE_DAILY_SCANS}
              </RNText>
            </Pressable>
          ) : null
        }
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: padLeft,
          paddingRight: padRight,
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 12) + 24,
          gap: 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        {!onboardingDone && (
          <OnboardingChecklist onDismiss={dismissOnboarding} isDark={isDark} />
        )}

        <View>
          <RNText
            style={{
              color: textPrimary,
              fontSize: 28,
              fontWeight: "800",
              fontFamily: FONT.bold,
              letterSpacing: -0.5,
            }}
          >
            What are you eating?
          </RNText>
          <RNText
            style={{
              color: textMuted,
              fontSize: 15,
              marginTop: 6,
              fontFamily: FONT.regular,
              lineHeight: 21,
            }}
          >
            Scan it to see how it compares for your preferences
          </RNText>
        </View>

        <AddFoodActions
          onPick={(href) => void onSearchOption(href)}
          isDark={isDark}
          width={contentWidth}
        />

        <Pressable
          onPress={() => router.push("/shopping-list")}
          accessibilityRole="button"
          accessibilityLabel={`Open shopping list. ${shoppingListCount} items remaining`}
          style={{
            width: contentWidth,
            alignSelf: "stretch",
            minHeight: 74,
            flexDirection: "row",
            alignItems: "center",
            gap: 13,
            borderRadius: 20,
            borderWidth: isDark ? 1 : 0,
            borderColor: THEME.borderDark,
            backgroundColor: isDark ? THEME.darkCard : THEME.white,
            paddingHorizontal: 14,
            paddingVertical: 12,
            ...(isDark ? null : THEME.shadowCard),
          }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 15,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: isDark
                ? "rgba(34,197,94,0.17)"
                : THEME.primaryLight,
            }}
          >
            <ShoppingBasket size={21} color={THEME.primaryBright} />
          </View>
          <View style={{ flex: 1 }}>
            <RNText
              style={{
                color: textPrimary,
                fontSize: 15,
                fontWeight: "800",
                fontFamily: FONT.bold,
              }}
            >
              Shopping list
            </RNText>
            <RNText
              style={{
                color: textMuted,
                fontSize: 12,
                marginTop: 3,
              }}
              numberOfLines={1}
            >
              {shoppingListCount > 0
                ? `${shoppingListCount} item${shoppingListCount === 1 ? "" : "s"} left`
                : "Save products and recipe ingredients"}
            </RNText>
          </View>
          <View
            style={{
              minWidth: 64,
              height: 34,
              paddingHorizontal: 10,
              borderRadius: 12,
              flexDirection: "row",
              gap: 3,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: isDark
                ? "rgba(34,197,94,0.14)"
                : THEME.primaryLight,
            }}
          >
            <RNText
              style={{
                color: THEME.primaryBright,
                fontSize: 12,
                fontWeight: "800",
                fontFamily: FONT.bold,
              }}
            >
              View
            </RNText>
            <ChevronRight
              size={15}
              color={THEME.primaryBright}
              strokeWidth={2.5}
            />
          </View>
        </Pressable>

        {recentScans.length > 0 ? (
          <View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 20,
                  fontWeight: "800",
                  fontFamily: FONT.bold,
                  letterSpacing: -0.3,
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
                    fontWeight: "700",
                    fontFamily: FONT.bold,
                  }}
                >
                  See all
                </RNText>
              </Pressable>
            </View>

            <View
              style={{
                borderRadius: 24,
                backgroundColor: cardBg,
                overflow: "hidden",
                ...(isDark
                  ? { borderWidth: 1, borderColor: THEME.borderDark }
                  : THEME.shadowCard),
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
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      borderTopWidth: i === 0 ? 0 : 1,
                      borderTopColor: isDark ? "#2c2c2e" : "#f0f0f0",
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <RNText
                        style={{
                          color: textPrimary,
                          fontSize: 15,
                          fontWeight: "700",
                          fontFamily: FONT.bold,
                        }}
                        numberOfLines={1}
                      >
                        {getScanResultTitle(scan)}
                      </RNText>
                      <RNText
                        style={{
                          color: textMuted,
                          fontSize: 13,
                          marginTop: 2,
                          fontFamily: FONT.regular,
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
          <View>
            <RNText
              style={{
                color: textMuted,
                fontSize: 14,
                marginBottom: 10,
                fontFamily: FONT.regular,
              }}
            >
              Try an example
            </RNText>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              {EXAMPLES.map((e) => (
                <Button
                  key={e.code}
                  variant="outline"
                  onPress={() => analyzeBarcode(e.code)}
                  accessibilityLabel={`Try example ${e.label}`}
                  className="rounded-2xl px-4 py-2.5"
                  style={{
                    backgroundColor: cardBg,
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
      </ScrollView>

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
