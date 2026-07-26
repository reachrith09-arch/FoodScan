import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, Text as RNText, View, type ViewStyle } from "react-native";
import { THEME } from "@/lib/theme";
import { FONT } from "@/lib/typography";

/** Shared surface tokens — soft white cards on quiet gray. */
export function useSurface(isDark: boolean) {
  return {
    pageBg: isDark ? THEME.darkBg : THEME.bgLight,
    cardBg: isDark ? THEME.darkCard : THEME.white,
    border: isDark ? THEME.borderDark : "transparent",
    textPrimary: isDark ? "#f5f5f7" : THEME.darkGrey,
    textMuted: isDark ? "#8e8e93" : THEME.mutedGrey,
    divider: isDark ? "#2c2c2e" : "#e8e8e8",
    inputBg: isDark ? "#2c2c2e" : "#f2f2f2",
  };
}

/** Airy page headline — big, calm, low drama. */
export function PageIntro({
  title,
  subtitle,
  isDark,
}: {
  title: string;
  subtitle: string;
  isDark: boolean;
}) {
  const { textPrimary, textMuted } = useSurface(isDark);
  return (
    <View style={{ marginBottom: 20 }}>
      <RNText
        style={{
          color: textPrimary,
          fontSize: 28,
          fontWeight: "700",
          fontFamily: FONT.bold,
          letterSpacing: -0.6,
        }}
      >
        {title}
      </RNText>
      <RNText
        style={{
          color: textMuted,
          fontSize: 15,
          marginTop: 6,
          fontFamily: FONT.regular,
          lineHeight: 22,
        }}
      >
        {subtitle}
      </RNText>
    </View>
  );
}

export function SurfaceCard({
  children,
  isDark,
  style,
  padded = true,
}: {
  children: ReactNode;
  isDark: boolean;
  style?: ViewStyle;
  padded?: boolean;
}) {
  const { cardBg } = useSurface(isDark);
  return (
    <View
      style={[
        {
          borderRadius: 24,
          backgroundColor: cardBg,
          overflow: "hidden",
          padding: padded ? 18 : 0,
          ...(isDark
            ? { borderWidth: 1, borderColor: THEME.borderDark }
            : THEME.shadowCard),
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Soft circular icon mark. */
export function IconBadge({
  icon: Icon,
  isDark,
  size = 44,
  iconSize = 20,
}: {
  icon: LucideIcon;
  isDark: boolean;
  size?: number;
  iconSize?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "#f2f2f2",
      }}
    >
      <Icon size={iconSize} color={THEME.primary} strokeWidth={2} />
    </View>
  );
}

/**
 * Soft primary hero — large radius, no orbs / glow chrome.
 */
export function GreenHero({
  children,
  isDark: _isDark,
  style,
  icon: Icon,
  minHeight = 148,
}: {
  children: ReactNode;
  isDark: boolean;
  style?: ViewStyle;
  icon?: LucideIcon;
  minHeight?: number;
}) {
  return (
    <View
      style={[
        {
          borderRadius: 28,
          backgroundColor: THEME.primary,
          padding: 22,
          minHeight,
          justifyContent: "space-between",
          overflow: "hidden",
          ...THEME.shadowCard,
        },
        style,
      ]}
    >
      {Icon ? (
        <View style={{ marginBottom: 14 }}>
          <Icon size={24} color={THEME.white} strokeWidth={2} />
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Soft white action tile. */
export function ActionTile({
  label,
  sub,
  icon: Icon,
  isDark,
  onPress,
  style,
}: {
  label: string;
  sub: string;
  icon: LucideIcon;
  isDark: boolean;
  onPress?: () => void;
  style?: ViewStyle;
}) {
  const { cardBg, textPrimary, textMuted } = useSurface(isDark);
  const body = (
    <>
      <IconBadge icon={Icon} isDark={isDark} size={40} iconSize={18} />
      <View style={{ marginTop: 14 }}>
        <RNText
          style={{
            color: textPrimary,
            fontSize: 16,
            fontWeight: "700",
            fontFamily: FONT.bold,
            letterSpacing: -0.2,
          }}
          numberOfLines={1}
        >
          {label}
        </RNText>
        <RNText
          style={{
            color: textMuted,
            fontSize: 13,
            marginTop: 4,
            fontFamily: FONT.regular,
            lineHeight: 18,
          }}
          numberOfLines={2}
        >
          {sub}
        </RNText>
      </View>
    </>
  );

  const baseStyle: ViewStyle = {
    flex: 1,
    borderRadius: 24,
    backgroundColor: cardBg,
    padding: 16,
    minHeight: 120,
    justifyContent: "flex-start",
    ...(isDark
      ? { borderWidth: 1, borderColor: THEME.borderDark }
      : THEME.shadowCard),
  };

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${sub}`}
        style={[baseStyle, style]}
      >
        {body}
      </Pressable>
    );
  }

  return <View style={[baseStyle, style]}>{body}</View>;
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
  isDark,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  isDark: boolean;
}) {
  const { textPrimary } = useSurface(isDark);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 12,
        marginTop: 4,
      }}
    >
      <RNText
        style={{
          color: textPrimary,
          fontSize: 18,
          fontWeight: "700",
          fontFamily: FONT.bold,
          letterSpacing: -0.3,
        }}
      >
        {title}
      </RNText>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <RNText
            style={{
              color: THEME.primary,
              fontSize: 14,
              fontWeight: "600",
              fontFamily: FONT.semibold,
            }}
          >
            {actionLabel}
          </RNText>
        </Pressable>
      ) : null}
    </View>
  );
}
