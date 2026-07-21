import { useFocusEffect } from "@react-navigation/native";
import {
  Crown,
  Download,
  Footprints,
  Info,
  LayoutGrid,
  Moon,
  Ruler,
  Shield,
  Sparkles,
  Type,
  Watch,
} from "lucide-react-native";
import { useColorScheme as useNativeWindScheme } from "nativewind";
import * as React from "react";
import {
  Alert,
  Platform,
  Pressable,
  Text as RNText,
  ScrollView,
  Share,
  Switch,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader } from "@/components/app-header";
import { ExpandableSection } from "@/components/expandable-section";
import { HealthInformationSources } from "@/components/health-information-sources";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  GreenHero,
  IconBadge,
  PageIntro,
  SectionHeader,
  SurfaceCard,
  useSurface,
} from "@/components/ui-surface";
import {
  clearAiThirdPartySharingConsent,
  getAiThirdPartySharingConsent,
  isCloudFoodAssistantAvailable,
  setAiThirdPartySharingConsent,
} from "@/lib/ai-third-party-consent";
import {
  disableHealthSync,
  enableHealthSync,
  getHealthSyncStatus,
  type HealthSyncStatus,
  openHealthHubSettings,
} from "@/lib/health-sync";
import { isFoodRecognitionAvailable } from "@/lib/recognize-food";
import { useSubscription } from "@/lib/revenuecat";
import { exportUserData, getSettings, setSettings } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { applyColorSchemePreference } from "@/lib/theme-preference";
import {
  BODY_SIZES,
  TITLE_SIZES,
  useFontSize,
  useUnits,
} from "@/lib/use-settings";
import { refreshHomeWidget } from "@/lib/widget-data";

export default function SettingsScreen() {
  const { isPro, showPaywall } = useSubscription();
  const { setColorScheme: setNativeWindScheme } = useNativeWindScheme();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { pageBg, textPrimary, textMuted, border, inputBg } =
    useSurface(isDark);

  const { units, setUnits } = useUnits();
  const [colorScheme, setColorScheme] = React.useState<
    "light" | "dark" | "system"
  >("system");
  const { fontSize, setFontSize } = useFontSize();
  const [displaySize, setDisplaySize] = React.useState(fontSize);
  const [displayUnits, setDisplayUnits] = React.useState<"metric" | "imperial">(
    units,
  );
  React.useEffect(() => {
    setDisplaySize(fontSize);
  }, [fontSize]);
  React.useEffect(() => {
    setDisplayUnits(units);
  }, [units]);
  const titleSize = TITLE_SIZES[displaySize];
  const bodySize = BODY_SIZES[displaySize];

  const handleSetFontSize = (size: "small" | "medium" | "large") => {
    setDisplaySize(size);
    setFontSize(size);
  };

  const handleSetUnits = (u: "metric" | "imperial") => {
    setDisplayUnits(u);
    setUnits(u);
  };

  const [aiSharingOn, setAiSharingOn] = React.useState<boolean | null>(null);
  const [healthStatus, setHealthStatus] =
    React.useState<HealthSyncStatus | null>(null);
  const [healthBusy, setHealthBusy] = React.useState(false);

  const refreshAiConsent = React.useCallback(async () => {
    setAiSharingOn(await getAiThirdPartySharingConsent());
  }, []);

  const refreshHealth = React.useCallback(async () => {
    setHealthStatus(await getHealthSyncStatus());
  }, []);

  const connectHealth = React.useCallback(async () => {
    setHealthBusy(true);
    try {
      const res = await enableHealthSync({ write: true, readSteps: true });
      Alert.alert(res.ok ? "Connected" : "Couldn’t connect", res.message);
      await refreshHealth();
      await refreshHomeWidget();
    } finally {
      setHealthBusy(false);
    }
  }, [refreshHealth]);

  const disconnectHealth = React.useCallback(async () => {
    await disableHealthSync();
    await refreshHealth();
  }, [refreshHealth]);

  const setAiSharing = React.useCallback(
    async (on: boolean) => {
      try {
        if (on) {
          await setAiThirdPartySharingConsent(true);
          setAiSharingOn(true);
        } else {
          await clearAiThirdPartySharingConsent();
          setAiSharingOn(false);
        }
      } catch {
        Alert.alert("Couldn’t update", "Try again in a moment.");
        await refreshAiConsent();
      }
    },
    [refreshAiConsent],
  );

  useFocusEffect(
    React.useCallback(() => {
      getSettings().then((s) => {
        setColorScheme(s.colorScheme);
        setDisplayUnits(s.units);
      });
      void refreshAiConsent();
      void refreshHealth();
      void refreshHomeWidget();
    }, [refreshAiConsent, refreshHealth]),
  );

  const setTheme = React.useCallback(
    (t: "light" | "dark" | "system") => {
      setColorScheme(t);
      void setSettings({ colorScheme: t });
      applyColorSchemePreference(t);
      setNativeWindScheme(t);
    },
    [setNativeWindScheme],
  );

  const handleExport = async () => {
    try {
      const message = await exportUserData();
      try {
        await Share.share({
          message,
          title: "FoodScan data export",
        });
      } catch {
        Alert.alert(
          "Export",
          "Share is not available on this device (e.g. simulator). Use a real device to export or share your data.",
        );
      }
    } catch (e) {
      Alert.alert(
        "Export failed",
        e instanceof Error ? e.message : "Could not export data.",
      );
    }
  };

  const aiFeaturesConfigured =
    isCloudFoodAssistantAvailable() || isFoodRecognitionAvailable();

  const segmentUnselected = { color: textPrimary };

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      <AppHeader title="Settings" showBrandMark={false} rightHref={null} />

      <ScrollView
        style={{ flex: 1, backgroundColor: pageBg }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 12) + 24,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <PageIntro
          title="Make it yours"
          subtitle="Display, privacy, and subscription"
          isDark={isDark}
        />

        {!isPro ? (
          <Pressable
            onPress={() => showPaywall()}
            accessibilityRole="button"
            accessibilityLabel="Upgrade to FoodScan Pro"
            style={{ marginBottom: 20 }}
          >
            <GreenHero isDark={isDark} icon={Crown} minHeight={132}>
              <View>
                <RNText
                  style={{
                    color: THEME.white,
                    fontSize: 22,
                    fontWeight: "800",
                    letterSpacing: -0.4,
                  }}
                >
                  Upgrade to Pro
                </RNText>
                <RNText
                  style={{
                    color: "rgba(255,255,255,0.85)",
                    fontSize: 14,
                    marginTop: 4,
                  }}
                >
                  Unlimited scans, AI assistant, full analysis
                </RNText>
              </View>
            </GreenHero>
          </Pressable>
        ) : (
          <SurfaceCard isDark={isDark} style={{ marginBottom: 20 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 14,
              }}
            >
              <IconBadge icon={Crown} isDark={isDark} size={44} iconSize={22} />
              <View style={{ flex: 1 }}>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  FoodScan Pro
                </RNText>
                <RNText
                  style={{ color: textMuted, fontSize: 13, marginTop: 2 }}
                >
                  You have full access to all features
                </RNText>
              </View>
            </View>
          </SurfaceCard>
        )}

        <SectionHeader title="Display" isDark={isDark} />

        <SurfaceCard isDark={isDark} style={{ marginBottom: 12, gap: 12 }}>
          <SettingRow
            icon={Ruler}
            title="Units"
            subtitle="Metric (g, mg, kcal) or imperial"
            isDark={isDark}
            textPrimary={textPrimary}
            textMuted={textMuted}
          />
          <SegmentedControl
            options={[
              { value: "metric", label: "Metric" },
              { value: "imperial", label: "Imperial" },
            ]}
            value={displayUnits}
            onValueChange={handleSetUnits}
            isDark={isDark}
            unselectedTextStyle={segmentUnselected}
          />
        </SurfaceCard>

        <SurfaceCard isDark={isDark} style={{ marginBottom: 12, gap: 12 }}>
          <SettingRow
            icon={Moon}
            title="Appearance"
            subtitle="Light, dark, or match your device"
            isDark={isDark}
            textPrimary={textPrimary}
            textMuted={textMuted}
          />
          <SegmentedControl
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            value={colorScheme}
            onValueChange={(v) => setTheme(v as "light" | "dark" | "system")}
            isDark={isDark}
            unselectedTextStyle={segmentUnselected}
          />
        </SurfaceCard>

        <SurfaceCard isDark={isDark} style={{ marginBottom: 20, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <IconBadge icon={Type} isDark={isDark} />
            <View style={{ flex: 1 }}>
              <RNText
                key={`title-${displaySize}`}
                allowFontScaling={false}
                style={{
                  color: textPrimary,
                  fontSize: titleSize,
                  fontWeight: "700",
                }}
              >
                Text size
              </RNText>
              <RNText
                key={`desc-${displaySize}`}
                allowFontScaling={false}
                style={{
                  color: textMuted,
                  fontSize: bodySize,
                  marginTop: 2,
                }}
              >
                Larger text for readability
              </RNText>
            </View>
          </View>
          <SegmentedControl
            options={[
              { value: "small", label: "Small" },
              { value: "medium", label: "Medium" },
              { value: "large", label: "Large" },
            ]}
            value={displaySize}
            onValueChange={(v) =>
              handleSetFontSize(v as "small" | "medium" | "large")
            }
            isDark={isDark}
            unselectedTextStyle={segmentUnselected}
          />
        </SurfaceCard>

        <SectionHeader title="Wearables & widget" isDark={isDark} />

        <SurfaceCard isDark={isDark} style={{ marginBottom: 12, gap: 14 }}>
          <SettingRow
            icon={Watch}
            title={
              Platform.OS === "ios"
                ? "Apple Health / Apple Watch"
                : "Health Connect / Fitbit"
            }
            subtitle={
              healthStatus?.message ??
              (Platform.OS === "ios"
                ? "Sync scans to Health. Link Fitbit in the Health app."
                : "Sync scans via Health Connect. Link Fitbit or Wear OS there.")
            }
            isDark={isDark}
            textPrimary={textPrimary}
            textMuted={textMuted}
          />

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              minHeight: 48,
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: border,
              backgroundColor: inputBg,
            }}
          >
            <View style={{ flex: 1 }}>
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 15,
                  fontWeight: "600",
                }}
              >
                Sync nutrition
              </RNText>
              <RNText style={{ color: textMuted, fontSize: 12, marginTop: 2 }}>
                {healthStatus?.writeEnabled
                  ? "On — scans write estimated calories"
                  : "Off"}
              </RNText>
            </View>
            <Switch
              accessibilityLabel="Sync nutrition to health apps"
              value={!!healthStatus?.writeEnabled}
              disabled={healthBusy || !healthStatus?.nativeReady}
              onValueChange={(on) => {
                if (on) void connectHealth();
                else void disconnectHealth();
              }}
              trackColor={{
                false: isDark ? "#3f3f46" : "#d4d4d8",
                true: THEME.primary,
              }}
              thumbColor={isDark ? "#fafafa" : "#ffffff"}
              ios_backgroundColor={isDark ? "#3f3f46" : "#d4d4d8"}
            />
          </View>

          <Pressable
            onPress={() => void openHealthHubSettings()}
            accessibilityRole="button"
            accessibilityLabel="Open health hub settings for Fitbit and watch"
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 14,
              paddingVertical: 12,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: border,
              backgroundColor: inputBg,
            }}
          >
            <IconBadge
              icon={Footprints}
              isDark={isDark}
              size={36}
              iconSize={18}
            />
            <View style={{ flex: 1 }}>
              <RNText
                style={{ color: textPrimary, fontSize: 14, fontWeight: "700" }}
              >
                Link Fitbit / watch
              </RNText>
              <RNText style={{ color: textMuted, fontSize: 12, marginTop: 2 }}>
                {Platform.OS === "ios"
                  ? "Open Apple Health → Sharing to connect Fitbit or Watch"
                  : "Open Health Connect to link Fitbit or Wear OS"}
              </RNText>
            </View>
          </Pressable>

          {Platform.OS === "ios" ? (
            <Pressable
              onPress={() => {
                void refreshHomeWidget();
                Alert.alert(
                  "Widget not in the list?",
                  "FoodScan only appears in Search Widgets after a native rebuild that includes the widget extension.\n\n1. Quit Expo Go if you're using it — widgets need a Dev Client / TestFlight / App Store build.\n2. On your Mac run: pnpm ios\n3. Open the newly installed FoodScan once.\n4. Long-press Home Screen → + → search FoodScan → Nutrition at a Glance.\n\nAlso works on Lock Screen customization.",
                );
              }}
              accessibilityRole="button"
              accessibilityLabel="How to add FoodScan home screen widget"
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 14,
                paddingVertical: 12,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: border,
                backgroundColor: inputBg,
              }}
            >
              <IconBadge
                icon={LayoutGrid}
                isDark={isDark}
                size={36}
                iconSize={18}
              />
              <View style={{ flex: 1 }}>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 14,
                    fontWeight: "700",
                  }}
                >
                  Home & Lock Screen widget
                </RNText>
                <RNText
                  style={{ color: textMuted, fontSize: 12, marginTop: 2 }}
                >
                  Needs native rebuild (pnpm ios) — then search FoodScan
                </RNText>
              </View>
            </Pressable>
          ) : (
            <View
              style={{
                paddingHorizontal: 14,
                paddingVertical: 12,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: border,
                backgroundColor: inputBg,
              }}
            >
              <RNText
                style={{ color: textPrimary, fontSize: 14, fontWeight: "700" }}
              >
                Android widget
              </RNText>
              <RNText style={{ color: textMuted, fontSize: 12, marginTop: 4 }}>
                iOS home widget ships with this build. Android widgets need a
                follow-up native module — wearables already sync through Health
                Connect.
              </RNText>
            </View>
          )}

          {!healthStatus?.nativeReady ? (
            <RNText style={{ color: textMuted, fontSize: 12, lineHeight: 17 }}>
              Rebuild the native app (`pnpm ios` / `pnpm android`) once so
              Health and the widget extension are linked.
            </RNText>
          ) : null}
        </SurfaceCard>

        <SectionHeader title="AI & privacy" isDark={isDark} />

        {aiFeaturesConfigured ? (
          <SurfaceCard isDark={isDark} style={{ marginBottom: 12, gap: 14 }}>
            <SettingRow
              icon={Sparkles}
              title="Third-party AI"
              subtitle="Sprout, meal photo, and label OCR may use OpenAI when sharing is on"
              isDark={isDark}
              textPrimary={textPrimary}
              textMuted={textMuted}
            />
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
                minHeight: 48,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: border,
                backgroundColor: inputBg,
              }}
            >
              <RNText
                style={{
                  flex: 1,
                  color: textPrimary,
                  fontSize: 15,
                  fontWeight: "600",
                }}
              >
                AI sharing
              </RNText>
              <Switch
                accessibilityLabel="AI sharing"
                value={aiSharingOn === true}
                disabled={aiSharingOn === null}
                onValueChange={(on) => {
                  void setAiSharing(on);
                }}
                trackColor={{
                  false: isDark ? "#3f3f46" : "#d4d4d8",
                  true: THEME.primary,
                }}
                thumbColor={isDark ? "#fafafa" : "#ffffff"}
                ios_backgroundColor={isDark ? "#3f3f46" : "#d4d4d8"}
              />
            </View>
          </SurfaceCard>
        ) : null}

        <SurfaceCard
          isDark={isDark}
          padded={false}
          style={{ marginBottom: 20 }}
        >
          <View style={{ padding: 16, paddingBottom: 8 }}>
            <SettingRow
              icon={Shield}
              title="Privacy"
              subtitle="How FoodScan handles your data"
              isDark={isDark}
              textPrimary={textPrimary}
              textMuted={textMuted}
            />
          </View>
          <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
            <ExpandableSection
              title="Privacy summary"
              defaultOpen={false}
              isDark={isDark}
            >
              <View style={{ gap: 10 }}>
                <RNText
                  style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}
                >
                  Most data (profile, scans, reactions, settings) stays on your
                  device. Product lookups use Open Food Facts. Pro subscriptions
                  use RevenueCat.
                </RNText>
                {aiFeaturesConfigured ? (
                  <RNText
                    style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}
                  >
                    Optional AI sends data to OpenAI when AI sharing is on.
                  </RNText>
                ) : null}
                <RNText
                  style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}
                >
                  See the App Store privacy policy for the full list of
                  services.
                </RNText>
              </View>
            </ExpandableSection>
          </View>
        </SurfaceCard>

        <SectionHeader title="Data & about" isDark={isDark} />

        <SurfaceCard isDark={isDark} style={{ marginBottom: 12, gap: 14 }}>
          <SettingRow
            icon={Download}
            title="Export"
            subtitle="Share a short summary of your profile and activity"
            isDark={isDark}
            textPrimary={textPrimary}
            textMuted={textMuted}
          />
          <Pressable
            onPress={() => void handleExport()}
            accessibilityRole="button"
            accessibilityLabel="Export my data"
            style={{
              borderRadius: 14,
              borderWidth: 1,
              borderColor: border,
              backgroundColor: inputBg,
              paddingVertical: 14,
              alignItems: "center",
            }}
          >
            <RNText
              style={{
                color: textPrimary,
                fontSize: 15,
                fontWeight: "700",
              }}
            >
              Export my data
            </RNText>
          </Pressable>
        </SurfaceCard>

        <SurfaceCard isDark={isDark} style={{ marginBottom: 8, gap: 12 }}>
          <SettingRow
            icon={Info}
            title="About FoodScan"
            subtitle="Product data from Open Food Facts"
            isDark={isDark}
            textPrimary={textPrimary}
            textMuted={textMuted}
          />
          <RNText style={{ color: textMuted, fontSize: 13, lineHeight: 19 }}>
            Add your health profile for personalized insights. Not medical
            advice — always consult a healthcare provider for health decisions.
          </RNText>
          <ExpandableSection
            title="Health information sources"
            defaultOpen={false}
            isDark={isDark}
          >
            <HealthInformationSources isDark={isDark} />
          </ExpandableSection>
        </SurfaceCard>
      </ScrollView>
    </View>
  );
}

function SettingRow({
  icon,
  title,
  subtitle,
  isDark,
  textPrimary,
  textMuted,
}: {
  icon: React.ComponentProps<typeof IconBadge>["icon"];
  title: string;
  subtitle: string;
  isDark: boolean;
  textPrimary: string;
  textMuted: string;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <IconBadge icon={icon} isDark={isDark} />
      <View style={{ flex: 1 }}>
        <RNText style={{ color: textPrimary, fontSize: 15, fontWeight: "700" }}>
          {title}
        </RNText>
        <RNText style={{ color: textMuted, fontSize: 12.5, marginTop: 2 }}>
          {subtitle}
        </RNText>
      </View>
    </View>
  );
}
