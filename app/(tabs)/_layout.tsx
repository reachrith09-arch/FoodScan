import {
  Activity,
  History,
  ScanBarcode,
  Settings,
  User,
} from "lucide-react-native";
import * as React from "react";
import { Tabs } from "expo-router";
import { useColorScheme, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { HapticTab } from "@/components/haptic-tab";
import { SoftLiftSpec, forSoftLift } from "@/lib/tab-transition";
import { THEME } from "@/lib/theme";

const ICON_SIZE = 22;
const ACTIVE_PILL = 36;

function TabIconWrapper({
  focused,
  children,
}: {
  focused: boolean;
  children: React.ReactNode;
}) {
  const progress = useSharedValue(focused ? 1 : 0);

  React.useEffect(() => {
    progress.value = withSpring(focused ? 1 : 0, {
      damping: 16,
      stiffness: 220,
      mass: 0.7,
    });
  }, [focused, progress]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { scale: 0.72 + progress.value * 0.28 },
      { translateY: (1 - progress.value) * 4 },
    ],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.92 + progress.value * 0.08 }],
  }));

  return (
    <View
      style={{
        width: ACTIVE_PILL,
        height: ACTIVE_PILL,
        marginBottom: 4,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            width: ACTIVE_PILL,
            height: ACTIVE_PILL,
            borderRadius: ACTIVE_PILL / 2,
            backgroundColor: THEME.primary,
          },
          pillStyle,
        ]}
      />
      <Animated.View style={iconStyle}>{children}</Animated.View>
    </View>
  );
}

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const iconInactive = isDark ? "#a1a1aa" : THEME.mutedGrey;
  /** Active label uses brand green; focused icons use white inside the green mark. */
  const labelActive = THEME.primary;
  const sceneBg = isDark ? THEME.darkBg : THEME.bgLight;

  const screenOptions = React.useMemo(
    () => ({
      headerShown: false,
      // Enables tab scene transitions; custom interpolator overrides stock fade.
      animation: "fade" as const,
      sceneStyleInterpolator: forSoftLift,
      transitionSpec: SoftLiftSpec,
      sceneStyle: { backgroundColor: sceneBg, flex: 1 },
      tabBarBackground: () => (
        <View
          className="flex-1"
          style={{
            backgroundColor: isDark ? THEME.darkCard : THEME.white,
          }}
        />
      ),
      tabBarButton: HapticTab,
      tabBarShowLabel: true,
      tabBarLabelStyle: {
        fontSize: 11,
        fontWeight: "600" as const,
        marginTop: 2,
      },
      tabBarIconStyle: {
        marginTop: 2,
      },
      tabBarItemStyle: {
        paddingTop: 4,
        paddingBottom: 2,
      },
      tabBarActiveTintColor: labelActive,
      tabBarInactiveTintColor: iconInactive,
      tabBarStyle: {
        paddingTop: 8,
        minHeight: 70,
        elevation: 0,
        shadowOpacity: 0,
        borderTopWidth: 0,
        backgroundColor: isDark ? THEME.darkCard : THEME.white,
      },
    }),
    [isDark, labelActive, iconInactive, sceneBg],
  );

  return (
    <Tabs
      // Avoid intermittent blank scenes with animated tabs on SDK 54.
      detachInactiveScreens={false}
      screenOptions={screenOptions}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Scan",
          tabBarIcon: ({ focused }) => (
            <TabIconWrapper focused={focused}>
              <ScanBarcode
                size={ICON_SIZE}
                color={focused ? THEME.white : iconInactive}
                strokeWidth={2.2}
              />
            </TabIconWrapper>
          ),
        }}
      />
      <Tabs.Screen
        name="today"
        options={{
          title: "Insights",
          tabBarIcon: ({ focused }) => (
            <TabIconWrapper focused={focused}>
              <Activity
                size={ICON_SIZE}
                color={focused ? THEME.white : iconInactive}
              />
            </TabIconWrapper>
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: "History",
          tabBarIcon: ({ focused }) => (
            <TabIconWrapper focused={focused}>
              <History
                size={ICON_SIZE}
                color={focused ? THEME.white : iconInactive}
              />
            </TabIconWrapper>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ focused }) => (
            <TabIconWrapper focused={focused}>
              <User
                size={ICON_SIZE}
                color={focused ? THEME.white : iconInactive}
              />
            </TabIconWrapper>
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ focused }) => (
            <TabIconWrapper focused={focused}>
              <Settings
                size={ICON_SIZE}
                color={focused ? THEME.white : iconInactive}
              />
            </TabIconWrapper>
          ),
        }}
      />
    </Tabs>
  );
}
