import * as React from "react";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { CheckCircle2, Circle, ChevronRight } from "lucide-react-native";
import { Card, CardContent } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { getHealthProfile, getScanHistory, hasMinimumProfile } from "@/lib/storage";
import { THEME } from "@/lib/theme";

type Props = {
  onDismiss: () => void;
  isDark: boolean;
};

export function OnboardingChecklist({ onDismiss, isDark }: Props) {
  const router = useRouter();
  const [profileDone, setProfileDone] = React.useState(false);
  const [scanDone, setScanDone] = React.useState(false);

  React.useEffect(() => {
    let mounted = true;
    Promise.all([getHealthProfile(), getScanHistory()]).then(([profile, history]) => {
      if (!mounted) return;
      const pDone = hasMinimumProfile(profile);
      const sDone = (history?.length ?? 0) > 0;
      setProfileDone(pDone);
      setScanDone(sDone);
      if (pDone && sDone) onDismiss();
    });
    return () => {
      mounted = false;
    };
  }, [onDismiss]);

  const doneCount = (profileDone ? 1 : 0) + (scanDone ? 1 : 0);
  const textWhite = isDark ? { color: "#ffffff" as const } : undefined;
  const textMuted = isDark ? { color: "#a1a1aa" as const } : undefined;
  const iconColor = isDark ? "#a1a1aa" : "#71717a";

  return (
    <Card
      className="mb-3 overflow-hidden"
      style={isDark ? { backgroundColor: "#1a1a1a", borderColor: "#333" } : undefined}
    >
      <CardContent className="pt-4 pb-3">
        <View className="mb-2 flex-row items-center justify-between">
          <Text className="text-sm font-semibold text-foreground" style={textWhite}>
            Get started
          </Text>
          <Text className="text-xs text-muted-foreground" style={textMuted}>
            {doneCount} of 2 done
          </Text>
        </View>
        <Text className="mb-3 text-xs text-muted-foreground" style={textMuted}>
          Two quick steps for better, personal results.
        </Text>
        <View className="gap-1">
          <Pressable
            onPress={() => router.push("/(tabs)/profile")}
            accessibilityRole="button"
            accessibilityLabel="Personalize your profile"
            className="flex-row items-center justify-between py-2"
            style={{ minHeight: 44 }}
          >
            <View className="flex-row items-center gap-2 flex-1 pr-2">
              {profileDone ? (
                <CheckCircle2 size={20} color="#22c55e" />
              ) : (
                <Circle size={20} color={iconColor} />
              )}
              <View className="flex-1">
                <Text className="text-sm font-medium text-foreground" style={textWhite}>
                  Personalize your profile
                </Text>
                <Text className="text-xs text-muted-foreground" style={textMuted}>
                  Allergies, conditions, or goals
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color={iconColor} />
          </Pressable>
          <Pressable
            onPress={() => router.push("/(tabs)")}
            accessibilityRole="button"
            accessibilityLabel="Scan your first food"
            className="flex-row items-center justify-between py-2"
            style={{ minHeight: 44 }}
          >
            <View className="flex-row items-center gap-2 flex-1 pr-2">
              {scanDone ? (
                <CheckCircle2 size={20} color="#22c55e" />
              ) : (
                <Circle size={20} color={iconColor} />
              )}
              <View className="flex-1">
                <Text className="text-sm font-medium text-foreground" style={textWhite}>
                  Scan your first food
                </Text>
                <Text className="text-xs text-muted-foreground" style={textMuted}>
                  Barcode, photo, search, or describe
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color={iconColor} />
          </Pressable>
        </View>
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss get started guide"
          className="mt-3 items-center justify-center rounded-md border border-border py-2"
          style={isDark ? { borderColor: "#525252" } : { borderColor: THEME.borderLight }}
        >
          <Text className="text-sm font-medium text-muted-foreground" style={textMuted}>
            Skip for now
          </Text>
        </Pressable>
      </CardContent>
    </Card>
  );
}
