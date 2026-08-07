import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { Stack, useRouter, useSegments } from "expo-router";
import * as React from "react";
import {
  LogBox,
  StatusBar as RNStatusBar,
  Text as RNText,
  TextInput as RNTextInput,
  useColorScheme,
  View,
} from "react-native";
import "react-native-reanimated";

// RevenueCat: expected test noise + offerings 404 when the public SDK key or dashboard setup is wrong (fix keys; don’t treat as app crash).
if (__DEV__) {
  LogBox.ignoreLogs([
    "[RevenueCat] [Test Store] Purchase failure simulated successfully",
    "Purchase failure simulated successfully in Test Store",
    /Error fetching offerings/i,
    /OfferingsManager\.Error/i,
    /None of the products registered in the RevenueCat dashboard/i,
    /why-are-offerings-empty/i,
    /CONFIGURATION_ERROR/i,
    /There is an issue with your configuration/i,
  ]);
}
import "@/global.css";
import { SafeAreaView } from "react-native-safe-area-context";
import { EarnCelebrationHost } from "@/components/earn-celebration";
import { StreakCelebrationHost } from "@/components/streak-celebration";
import { SubscriptionProvider } from "@/lib/revenuecat";
import { THEME } from "@/lib/theme";
import { reassertStoredColorScheme } from "@/lib/theme-preference";
import { FONT, fontMap } from "@/lib/typography";
import {
  FontSizeProvider,
  OnboardingProvider,
  UnitsProvider,
  useOnboarding,
} from "@/lib/use-settings";
import { refreshHomeWidget } from "@/lib/widget-data";

void SplashScreen.preventAutoHideAsync().catch(() => {});

export const unstable_settings = {
  anchor: "(tabs)",
};

function RootNavigator({ backgroundColor }: { backgroundColor: string }) {
  const router = useRouter();
  const segments = useSegments();
  const { ready, onboardingDone } = useOnboarding();

  React.useEffect(() => {
    if (!ready) return;
    const onOnboarding = segments[0] === "onboarding";
    if (!onboardingDone && !onOnboarding) {
      router.replace("/onboarding");
      return;
    }
    if (onboardingDone && onOnboarding) {
      router.replace("/(tabs)");
    }
  }, [ready, onboardingDone, router, segments]);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor }} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen
        name="onboarding"
        options={{
          presentation: "fullScreenModal",
          animation: "fade",
          gestureEnabled: false,
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const barStyle = isDark ? "light-content" : "dark-content";
  const backgroundColor = isDark ? THEME.darkBg : THEME.bgLight;
  const [fontsLoaded] = useFonts(fontMap);

  React.useEffect(() => {
    if (!fontsLoaded) return;
    const textDefaults = { fontFamily: FONT.regular } as const;
    // Apply utilitarian type app-wide for RN Text / TextInput defaults.
    const TextBase = RNText as typeof RNText & {
      defaultProps?: { style?: object };
    };
    const InputBase = RNTextInput as typeof RNTextInput & {
      defaultProps?: { style?: object };
    };
    TextBase.defaultProps = {
      ...TextBase.defaultProps,
      style: [TextBase.defaultProps?.style, textDefaults],
    };
    InputBase.defaultProps = {
      ...InputBase.defaultProps,
      style: [InputBase.defaultProps?.style, textDefaults],
    };
    void SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  React.useEffect(() => {
    RNStatusBar.setBarStyle(barStyle, true);
  }, [barStyle]);
  React.useEffect(() => {
    void reassertStoredColorScheme();
  }, []);
  React.useEffect(() => {
    void refreshHomeWidget();
  }, []);

  if (!fontsLoaded) {
    return <View style={{ flex: 1, backgroundColor }} />;
  }

  return (
    <SubscriptionProvider>
      <FontSizeProvider>
        <UnitsProvider>
          <OnboardingProvider>
            <View style={{ flex: 1, backgroundColor }}>
              <RNStatusBar
                barStyle={barStyle}
                backgroundColor={backgroundColor}
              />
              <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
                <RootNavigator backgroundColor={backgroundColor} />
              </SafeAreaView>
              <StreakCelebrationHost />
              <EarnCelebrationHost />
            </View>
          </OnboardingProvider>
        </UnitsProvider>
      </FontSizeProvider>
    </SubscriptionProvider>
  );
}
