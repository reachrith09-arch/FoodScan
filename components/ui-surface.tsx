import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, Text as RNText, View, type ViewStyle } from "react-native";
import { THEME } from "@/lib/theme";

/** Shared surface tokens so Insights / History / Profile match Scan & Search. */
export function useSurface(isDark: boolean) {
  return {
    pageBg: isDark ? THEME.darkBg : THEME.bgLight,
    cardBg: isDark ? "#121a14" : THEME.white,
    border: isDark ? "#243328" : THEME.borderLight,
    textPrimary: isDark ? "#f4f4f5" : THEME.darkGrey,
    textMuted: isDark ? "#a1a1aa" : THEME.mutedGrey,
    divider: isDark ? "#1e2a22" : "#eef5f0",
    inputBg: isDark ? "#0a0a0a" : "#f7fcf9",
  };
}

/** Home-style page headline under the app header. */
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
    <View style={{ marginBottom: 16 }}>
      <RNText
        style={{
          color: textPrimary,
          fontSize: 28,
          fontWeight: "800",
          letterSpacing: -0.5,
        }}
      >
        {title}
      </RNText>
      <RNText style={{ color: textMuted, fontSize: 15, marginTop: 4 }}>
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
  const { cardBg, border } = useSurface(isDark);
  return (
    <View
      style={[
        {
          borderRadius: 20,
          borderWidth: 1,
          borderColor: border,
          backgroundColor: cardBg,
          overflow: "hidden",
          padding: padded ? 16 : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Soft green icon square — same as home action tiles. */
export function IconBadge({
  icon: Icon,
  isDark,
  size = 40,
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
        borderRadius: size > 44 ? 16 : 13,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: isDark
          ? "rgba(34, 197, 94, 0.16)"
          : "rgba(21, 128, 61, 0.1)",
      }}
    >
      <Icon size={iconSize} color={THEME.primaryBright} strokeWidth={2.2} />
    </View>
  );
}

/**
 * Green hero — matches home “Scan barcode” card (tall, icon badge, orbs).
 */
export function GreenHero({
  children,
  isDark,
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
          borderRadius: 24,
          backgroundColor: THEME.primary,
          padding: 20,
          minHeight,
          justifyContent: "space-between",
          overflow: "hidden",
          shadowColor: THEME.primary,
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: isDark ? 0.4 : 0.3,
          shadowRadius: 16,
          elevation: 8,
        },
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          right: -40,
          top: -40,
          width: 160,
          height: 160,
          borderRadius: 80,
          backgroundColor: "rgba(255,255,255,0.08)",
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          right: 30,
          bottom: -60,
          width: 120,
          height: 120,
          borderRadius: 60,
          backgroundColor: "rgba(255,255,255,0.06)",
        }}
      />
      {Icon ? (
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "rgba(255,255,255,0.18)",
            marginBottom: 14,
          }}
        >
          <Icon size={28} color={THEME.white} strokeWidth={2.3} />
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Secondary tile — Photo / Search / Describe style on home. */
export function ActionTile({
  label,
  sub,
  icon,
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
  const { cardBg, border, textPrimary, textMuted } = useSurface(isDark);
  const body = (
    <>
      <IconBadge icon={icon} isDark={isDark} />
      <View>
        <RNText
          style={{
            color: textPrimary,
            fontSize: 15,
            fontWeight: "700",
          }}
          numberOfLines={1}
        >
          {label}
        </RNText>
        <RNText
          style={{ color: textMuted, fontSize: 11.5, marginTop: 2 }}
          numberOfLines={1}
        >
          {sub}
        </RNText>
      </View>
    </>
  );

  const baseStyle: ViewStyle = {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: border,
    backgroundColor: cardBg,
    padding: 14,
    minHeight: 112,
    justifyContent: "space-between",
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
        {title}
      </RNText>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <RNText
            style={{
              color: THEME.primaryBright,
              fontSize: 14,
              fontWeight: "600",
            }}
          >
            {actionLabel}
          </RNText>
        </Pressable>
      ) : null}
    </View>
  );
}
