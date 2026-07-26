import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { ArrowLeft, Award } from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text as RNText,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SealsPanel } from "@/components/gamification-card";
import { useSurface } from "@/components/ui-surface";
import {
  getGamificationSnapshot,
  type GamificationSnapshot,
} from "@/lib/gamification";
import { THEME } from "@/lib/theme";

export default function SealsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { pageBg, textPrimary, textMuted, border, cardBg } = useSurface(isDark);
  const [snapshot, setSnapshot] = React.useState<GamificationSnapshot | null>(
    null,
  );
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      setSnapshot(await getGamificationSnapshot());
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      <View
        style={{
          paddingTop: 8,
          paddingHorizontal: 12,
          paddingBottom: 10,
          borderBottomWidth: 1,
          borderBottomColor: border,
          backgroundColor: cardBg,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{
            width: 40,
            height: 40,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ArrowLeft size={22} color={textPrimary} strokeWidth={2} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <RNText
            style={{ color: textPrimary, fontSize: 18, fontWeight: "800" }}
          >
            Seal collection
          </RNText>
          <RNText style={{ color: textMuted, fontSize: 12, marginTop: 1 }}>
            Badges earned from scanning
          </RNText>
        </View>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 12,
            backgroundColor: isDark
              ? "rgba(21,128,61,0.25)"
              : "rgba(21,128,61,0.12)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Award size={18} color={THEME.primary} />
        </View>
      </View>

      {loading && !snapshot ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={THEME.primary} />
        </View>
      ) : snapshot ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: Math.max(insets.bottom, 16) + 24,
          }}
        >
          <SealsPanel snapshot={snapshot} isDark={isDark} />
        </ScrollView>
      ) : (
        <View style={{ padding: 24 }}>
          <RNText style={{ color: textMuted, textAlign: "center" }}>
            Couldn’t load seals. Try again.
          </RNText>
        </View>
      )}
    </View>
  );
}
