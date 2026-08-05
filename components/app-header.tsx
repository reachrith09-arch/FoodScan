import { router } from "expo-router";
import { ArrowLeft, Settings, User } from "lucide-react-native";
import * as React from "react";
import {
  Image,
  Pressable,
  Text as RNText,
  useColorScheme,
  View,
} from "react-native";
import { Text } from "@/components/ui/text";
import { THEME } from "@/lib/theme";
import { FONT } from "@/lib/typography";

/** Relative require — Metro often fails on `@/` aliases for image assets. */
const appLogo = require("../assets/images/icon.png");

type AppHeaderProps = {
  /** Screen title shown in the header (defaults to FoodScan). */
  title?: string;
  subtitle?: string;
  /** Show brand mark; set false on secondary screens for a cleaner title. */
  showBrandMark?: boolean;
  /** When set, shows a back button that calls this (or router.back if true). */
  showBack?: boolean | (() => void);
  /**
   * Defaults to "/(tabs)/profile". Pass null to hide the right action.
   */
  rightHref?: string | null;
  /**
   * Defaults to a User icon. Use "settings" for the gear icon shortcut.
   */
  rightIcon?: React.ReactNode | "settings" | "profile";
  /**
   * For accessibility (icon button label).
   */
  rightLabel?: string;
  /** Optional content shown immediately before the right action (e.g. free-scan badge). */
  rightAccessory?: React.ReactNode;
};

export function AppHeader({
  title = "FoodScan",
  subtitle,
  showBrandMark = true,
  showBack = false,
  rightHref = "/(tabs)/profile",
  rightIcon,
  rightLabel = "Open profile",
  rightAccessory,
}: AppHeaderProps) {
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const iconColor = isDark ? THEME.white : THEME.darkGrey;
  const subtitleColor = isDark ? "#8e8e93" : THEME.mutedGrey;
  const headerBg = isDark ? THEME.darkBg : THEME.bgLight;
  const titleColor = isDark ? THEME.white : THEME.darkGrey;

  const resolvedRightIcon = React.useMemo(() => {
    if (rightIcon === "settings") {
      return <Settings size={22} color={iconColor} strokeWidth={2} />;
    }
    if (rightIcon === "profile" || rightIcon == null) {
      return <User size={22} color={iconColor} strokeWidth={2} />;
    }
    return rightIcon;
  }, [rightIcon, iconColor]);

  const onBack = () => {
    if (typeof showBack === "function") showBack();
    else router.back();
  };

  return (
    <View
      style={{
        paddingTop: 4,
        backgroundColor: headerBg,
      }}
    >
      <View className="flex-row items-center px-4 pt-2 pb-3">
        {showBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="mr-2 h-10 w-10 items-center justify-center"
            style={({ pressed }) => ({
              opacity: pressed ? 0.7 : 1,
              borderRadius: 20,
              backgroundColor: isDark ? THEME.darkCard : THEME.white,
              ...(!isDark ? THEME.shadowCard : null),
            })}
          >
            <ArrowLeft size={20} color={iconColor} strokeWidth={2} />
          </Pressable>
        ) : showBrandMark ? (
          <Image
            source={appLogo}
            accessibilityLabel="FoodScan"
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              overflow: "hidden",
            }}
            resizeMode="cover"
          />
        ) : null}
        <View className={showBack || showBrandMark ? "ml-3 flex-1" : "flex-1"}>
          <RNText
            style={{
              fontSize: 20,
              fontWeight: "700",
              fontFamily: FONT.bold,
              color: titleColor,
              letterSpacing: -0.4,
            }}
            numberOfLines={1}
          >
            {title}
          </RNText>
          {subtitle ? (
            <Text
              className="text-xs leading-4"
              style={{ color: subtitleColor, marginTop: 2 }}
              numberOfLines={1}
            >
              {subtitle.endsWith(".") ? subtitle.slice(0, -1) : subtitle}
            </Text>
          ) : null}
        </View>
        {rightAccessory}
        {rightHref != null ? (
          <Pressable
            onPress={() =>
              router.push(rightHref as "/(tabs)/profile" | "/(tabs)/settings")
            }
            accessibilityRole="button"
            accessibilityLabel={rightLabel}
            className="h-10 w-10 items-center justify-center"
            style={({ pressed }) => ({
              opacity: pressed ? 0.7 : 1,
              borderRadius: 20,
              backgroundColor: isDark ? THEME.darkCard : THEME.white,
              ...(!isDark ? THEME.shadowCard : null),
            })}
          >
            {resolvedRightIcon}
          </Pressable>
        ) : (
          <View className="h-10 w-10" />
        )}
      </View>
    </View>
  );
}
