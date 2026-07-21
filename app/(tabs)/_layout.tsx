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
import { HapticTab } from "@/components/haptic-tab";
import { THEME } from "@/lib/theme";

const ICON_SIZE = 20;
const ACTIVE_CIRCLE_SIZE = 30;

function TabIconWrapper({
  focused,
  children,
}: {
  focused: boolean;
  children: React.ReactNode;
}) {
  if (!focused) return <>{children}</>;
  return (
    <View
      style={{
        width: ACTIVE_CIRCLE_SIZE,
        height: ACTIVE_CIRCLE_SIZE,
        borderRadius: ACTIVE_CIRCLE_SIZE / 2,
        backgroundColor: THEME.primary,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {children}
    </View>
  );
}

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const iconInactive = isDark ? "#a1a1aa" : THEME.mutedGrey;
  /** Active label uses brand green; focused icons use white inside the green circle. */
  const labelActive = THEME.primaryBright;

  const screenOptions = React.useMemo(
    () => ({
      headerShown: false,
      tabBarBackground: () => (
        <View
          className="flex-1 border-t"
          style={{
            backgroundColor: isDark ? THEME.darkBg : THEME.cardLight,
            borderTopColor: isDark ? THEME.borderDark : THEME.borderLight,
          }}
        />
      ),
      tabBarButton: HapticTab,
      tabBarShowLabel: true,
      tabBarLabelStyle: { fontSize: 11 },
      tabBarActiveTintColor: labelActive,
      tabBarInactiveTintColor: iconInactive,
      tabBarStyle: {
        paddingTop: 6,
        minHeight: 58,
        elevation: 0,
        shadowOpacity: 0,
        borderTopWidth: 1,
        borderTopColor: isDark ? THEME.borderDark : THEME.borderLight,
        backgroundColor: isDark ? THEME.darkBg : THEME.cardLight,
      },
    }),
    [isDark, labelActive, iconInactive],
  );

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="index"
        options={{
          title: "Scan",
          tabBarIcon: ({ focused }) => (
            <TabIconWrapper focused={focused}>
              <ScanBarcode
                size={ICON_SIZE}
                color={focused ? THEME.white : iconInactive}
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
