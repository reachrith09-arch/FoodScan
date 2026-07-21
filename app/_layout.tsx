import { Stack } from "expo-router";
import * as React from "react";
import {
  LogBox,
  StatusBar as RNStatusBar,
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
  ]);
}
import "@/global.css";
import { SafeAreaView } from "react-native-safe-area-context";
import { SubscriptionProvider } from "@/lib/revenuecat";
import { THEME } from "@/lib/theme";
import { reassertStoredColorScheme } from "@/lib/theme-preference";
import { FontSizeProvider, UnitsProvider } from "@/lib/use-settings";
import { refreshHomeWidget } from "@/lib/widget-data";

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const barStyle = isDark ? "light-content" : "dark-content";
  const backgroundColor = isDark ? THEME.darkBg : THEME.bgLight;
  React.useEffect(() => {
    RNStatusBar.setBarStyle(barStyle, true);
  }, [barStyle]);
  React.useEffect(() => {
    void reassertStoredColorScheme();
  }, []);
  React.useEffect(() => {
    void refreshHomeWidget();
  }, []);
  return (
    <SubscriptionProvider>
      <FontSizeProvider>
        <UnitsProvider>
          <View style={{ flex: 1, backgroundColor }}>
            <RNStatusBar
              barStyle={barStyle}
              backgroundColor={backgroundColor}
            />
            <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="(tabs)" />
              </Stack>
            </SafeAreaView>
          </View>
        </UnitsProvider>
      </FontSizeProvider>
    </SubscriptionProvider>
  );
}
