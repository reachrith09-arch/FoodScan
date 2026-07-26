import { Flame } from "lucide-react-native";
import * as React from "react";
import { Modal, Pressable, Text as RNText, View } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import {
  consumeStreakCelebration,
  peekPendingStreakCelebration,
  subscribeStreakCelebration,
} from "@/lib/gamification";
import { THEME } from "@/lib/theme";

/**
 * Global one-shot streak celebration: pops in, holds briefly, then fades out.
 */
export function StreakCelebrationHost() {
  const [days, setDays] = React.useState<number | null>(null);
  const visible = days != null && days > 0;

  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.7);
  const flameY = useSharedValue(12);

  const dismiss = React.useCallback(() => {
    setDays(null);
    void consumeStreakCelebration();
  }, []);

  const play = React.useCallback(
    (streakDays: number) => {
      if (streakDays <= 0) return;
      setDays(streakDays);
      opacity.value = 0;
      scale.value = 0.7;
      flameY.value = 18;

      opacity.value = withSequence(
        withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }),
        withDelay(1600, withTiming(0, { duration: 380 })),
      );
      scale.value = withSequence(
        withTiming(1.08, { duration: 320, easing: Easing.out(Easing.cubic) }),
        withTiming(1, { duration: 180 }),
        withDelay(
          1400,
          withTiming(0.92, {
            duration: 380,
            easing: Easing.in(Easing.quad),
          }),
        ),
      );
      flameY.value = withSequence(
        withTiming(-6, { duration: 340, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 220 }),
        withDelay(
          1500,
          withTiming(
            -10,
            { duration: 360 },
            (finished) => {
              if (finished) runOnJS(dismiss)();
            },
          ),
        ),
      );
    },
    [dismiss, flameY, opacity, scale],
  );

  React.useEffect(() => {
    const unsub = subscribeStreakCelebration((d) => play(d));
    void peekPendingStreakCelebration().then((pending) => {
      if (pending != null && pending > 0) play(pending);
    });
    return unsub;
  }, [play]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value * 0.55,
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }, { translateY: flameY.value }],
  }));

  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent
      onRequestClose={dismiss}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: 28,
        }}
        pointerEvents="box-none"
      >
        <Animated.View
          style={[
            {
              ...absoluteFill,
              backgroundColor: "#0a1a10",
            },
            backdropStyle,
          ]}
        />
        <Pressable
          style={absoluteFill}
          onPress={dismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss streak celebration"
        />
        <Animated.View
          style={[
            {
              minWidth: 220,
              maxWidth: 300,
              borderRadius: 28,
              backgroundColor: THEME.primary,
              paddingVertical: 28,
              paddingHorizontal: 28,
              alignItems: "center",
              shadowColor: THEME.primaryDark,
              shadowOffset: { width: 0, height: 12 },
              shadowOpacity: 0.35,
              shadowRadius: 24,
              elevation: 12,
            },
            cardStyle,
          ]}
        >
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: "rgba(255,255,255,0.18)",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 14,
            }}
          >
            <Flame size={40} color={THEME.white} fill={THEME.white} />
          </View>
          <RNText
            style={{
              color: THEME.white,
              fontSize: 15,
              fontWeight: "700",
              letterSpacing: 0.4,
              textTransform: "uppercase",
              opacity: 0.9,
            }}
          >
            Streak
          </RNText>
          <RNText
            style={{
              color: THEME.white,
              fontSize: 44,
              fontWeight: "800",
              letterSpacing: -1.5,
              marginTop: 4,
            }}
          >
            {days} day{days === 1 ? "" : "s"}
          </RNText>
          <RNText
            style={{
              color: "rgba(255,255,255,0.88)",
              fontSize: 14,
              fontWeight: "600",
              textAlign: "center",
              marginTop: 8,
              lineHeight: 20,
            }}
          >
            {days === 1
              ? "Nice start — come back tomorrow to keep it going."
              : "You’re on a roll. Keep logging to grow it."}
          </RNText>
        </Animated.View>
      </View>
    </Modal>
  );
}

const absoluteFill = {
  position: "absolute" as const,
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};
