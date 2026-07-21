import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text as RNText,
  ScrollView,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSurface } from "@/components/ui-surface";
import { THEME } from "@/lib/theme";

/** Shared page shell for result detail screens (swaps, diet, etc.). */
export function ResultPage({
  children,
  header,
  loading,
  notFound,
  onBack,
}: {
  children?: ReactNode;
  header: ReactNode;
  loading?: boolean;
  notFound?: boolean;
  onBack?: () => void;
}) {
  const isDark = useColorScheme() === "dark";
  const { pageBg, textMuted } = useSurface(isDark);
  const insets = useSafeAreaInsets();

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pageBg,
        }}
      >
        <ActivityIndicator size="large" color={THEME.primaryBright} />
      </View>
    );
  }

  if (notFound) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          backgroundColor: pageBg,
        }}
      >
        <RNText style={{ color: textMuted, fontSize: 15 }}>
          Result not found.
        </RNText>
        {onBack ? (
          <Pressable
            onPress={onBack}
            style={{
              marginTop: 16,
              backgroundColor: THEME.primary,
              borderRadius: 14,
              paddingHorizontal: 18,
              paddingVertical: 12,
            }}
          >
            <RNText style={{ color: "#fff", fontWeight: "700" }}>Back</RNText>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      {header}
      <ScrollView
        style={{ flex: 1, backgroundColor: pageBg }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 14,
          paddingBottom: Math.max(insets.bottom, 12) + 24,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function ResultIntro({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  const isDark = useColorScheme() === "dark";
  const { textPrimary, textMuted } = useSurface(isDark);
  return (
    <View style={{ marginBottom: 2 }}>
      <RNText
        style={{
          color: textPrimary,
          fontSize: 24,
          fontWeight: "800",
          letterSpacing: -0.4,
        }}
      >
        {title}
      </RNText>
      <RNText
        style={{ color: textMuted, fontSize: 14, marginTop: 4, lineHeight: 20 }}
      >
        {subtitle}
      </RNText>
    </View>
  );
}
