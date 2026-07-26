import type { LucideIcon } from "lucide-react-native";
import { Check, Sparkles, X } from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Pressable,
  Text as RNText,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { THEME } from "@/lib/theme";
import { FONT } from "@/lib/typography";

const CTA_GREEN = "#15803d";
const CTA_TEXT = "#ffffff";

export interface ProFeaturePaywallProps {
  title: string;
  subtitle: string;
  /** @deprecated Kept for call-site compat — unused in the new layout. */
  featureName?: string;
  /** @deprecated Prefer `benefits`. */
  description?: string;
  benefits?: string[];
  icon?: LucideIcon;
  onClose: () => void;
  onUnlock: () => Promise<void>;
  onRestore?: () => Promise<void>;
}

export function ProFeaturePaywall({
  title,
  subtitle,
  description,
  benefits,
  icon: Icon = Sparkles,
  onClose,
  onUnlock,
  onRestore,
}: ProFeaturePaywallProps) {
  const isDark = useColorScheme() === "dark";
  const insets = useSafeAreaInsets();
  const [unlocking, setUnlocking] = React.useState(false);
  const [restoring, setRestoring] = React.useState(false);

  const pageBg = isDark ? THEME.darkBg : THEME.bgLightTop;
  const surface = isDark ? THEME.darkCard : THEME.white;
  const titleColor = isDark ? "#f5f5f7" : THEME.darkGrey;
  const muted = isDark ? "#8e8e93" : THEME.mutedGrey;
  const hairline = isDark ? THEME.borderDark : "#ebebeb";

  const lines =
    benefits && benefits.length > 0
      ? benefits
      : description
        ? [description]
        : [
            "Personalized scores for your profile",
            "Allergy and condition alerts",
            "Smarter swaps and deeper insights",
          ];

  const handleUnlock = React.useCallback(async () => {
    setUnlocking(true);
    try {
      await onUnlock();
    } finally {
      setUnlocking(false);
    }
  }, [onUnlock]);

  const handleRestore = React.useCallback(async () => {
    if (!onRestore) return;
    setRestoring(true);
    try {
      await onRestore();
    } finally {
      setRestoring(false);
    }
  }, [onRestore]);

  const busy = unlocking || restoring;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: pageBg,
        paddingTop: insets.top,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "flex-end",
          paddingHorizontal: 16,
          paddingVertical: 8,
        }}
      >
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: isDark ? "#2c2c2e" : "#ebebeb",
          }}
        >
          <X size={18} color={muted} strokeWidth={2.4} />
        </Pressable>
      </View>

      <View
        style={{
          flex: 1,
          paddingHorizontal: 24,
          justifyContent: "center",
          paddingBottom: 12,
        }}
      >
        <View
          style={{
            alignSelf: "center",
            width: 72,
            height: 72,
            borderRadius: 22,
            backgroundColor: isDark
              ? "rgba(34,197,94,0.18)"
              : THEME.primaryLight,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 22,
          }}
        >
          <Icon size={34} color={CTA_GREEN} strokeWidth={2.2} />
        </View>

        <RNText
          style={{
            textAlign: "center",
            color: titleColor,
            fontSize: 26,
            fontWeight: "800",
            fontFamily: FONT.bold,
            letterSpacing: -0.4,
          }}
        >
          {title}
        </RNText>
        <RNText
          style={{
            textAlign: "center",
            color: muted,
            fontSize: 15,
            lineHeight: 22,
            marginTop: 8,
            fontFamily: FONT.regular,
            paddingHorizontal: 8,
          }}
        >
          {subtitle}
        </RNText>

        <View
          style={{
            marginTop: 28,
            borderRadius: 22,
            backgroundColor: surface,
            paddingVertical: 8,
            paddingHorizontal: 4,
            ...(isDark
              ? { borderWidth: 1, borderColor: hairline }
              : THEME.shadowCard),
          }}
        >
          {lines.map((line, i) => (
            <View
              key={`${i}-${line.slice(0, 24)}`}
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: 12,
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: hairline,
              }}
            >
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 10,
                  backgroundColor: isDark
                    ? "rgba(34,197,94,0.18)"
                    : THEME.primaryLight,
                  alignItems: "center",
                  justifyContent: "center",
                  marginTop: 1,
                }}
              >
                <Check size={16} color={CTA_GREEN} strokeWidth={2.8} />
              </View>
              <RNText
                style={{
                  flex: 1,
                  color: titleColor,
                  fontSize: 15,
                  lineHeight: 21,
                  fontFamily: FONT.medium,
                  fontWeight: "500",
                }}
              >
                {line}
              </RNText>
            </View>
          ))}
        </View>
      </View>

      <View
        style={{
          paddingHorizontal: 24,
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 16),
          backgroundColor: pageBg,
        }}
      >
        {/*
          Layout lives on View, not Pressable — NativeWind cssInterop can
          strip Pressable style (padding/align), which clipped the CTA label.
        */}
        <Pressable
          onPress={handleUnlock}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Unlock with FoodScan Pro"
        >
          {({ pressed }) => (
            <View
              style={{
                minHeight: 54,
                borderRadius: 16,
                paddingVertical: 16,
                paddingHorizontal: 20,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: pressed ? THEME.primaryDark : CTA_GREEN,
                opacity: busy ? 0.7 : 1,
              }}
            >
              {unlocking ? (
                <ActivityIndicator color={CTA_TEXT} />
              ) : (
                <RNText
                  style={{
                    color: CTA_TEXT,
                    fontSize: 17,
                    fontFamily: FONT.bold,
                    textAlign: "center",
                    width: "100%",
                  }}
                >
                  Unlock with FoodScan Pro
                </RNText>
              )}
            </View>
          )}
        </Pressable>

        {onRestore ? (
          <View style={{ marginTop: 10 }}>
            <Pressable
              onPress={handleRestore}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Restore purchases"
            >
              {({ pressed }) => (
                <View
                  style={{
                    minHeight: 48,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: hairline,
                    backgroundColor: surface,
                    alignItems: "center",
                    justifyContent: "center",
                    paddingVertical: 12,
                    paddingHorizontal: 16,
                    opacity: busy ? 0.65 : pressed ? 0.88 : 1,
                  }}
                >
                  {restoring ? (
                    <ActivityIndicator color={CTA_GREEN} />
                  ) : (
                    <RNText
                      style={{
                        color: titleColor,
                        fontSize: 15,
                        fontFamily: FONT.bold,
                        textAlign: "center",
                        width: "100%",
                      }}
                    >
                      Restore purchases
                    </RNText>
                  )}
                </View>
              )}
            </Pressable>
          </View>
        ) : null}

        <View style={{ marginTop: 10, paddingVertical: 8 }}>
          <Pressable onPress={onClose} accessibilityRole="button">
            <RNText
              style={{
                textAlign: "center",
                color: muted,
                fontSize: 14,
                fontFamily: FONT.regular,
                width: "100%",
              }}
            >
              Not now
            </RNText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
