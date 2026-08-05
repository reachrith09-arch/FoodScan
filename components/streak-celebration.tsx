import * as Haptics from "expo-haptics";
import { Flame } from "lucide-react-native";
import * as React from "react";
import { Modal, Pressable, Text as RNText, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import {
  consumeStreakCelebration,
  consumeStreakPreviewFlag,
  peekPendingStreakCelebration,
  subscribeStreakCelebration,
} from "@/lib/gamification";
import { THEME } from "@/lib/theme";
import { FONT } from "@/lib/typography";

const EMBER = "#ea580c";
const EMBER_DEEP = "#9a3412";

/**
 * Streak — rising flame from bottom, day count punches in. Not a paper ticket.
 */
export function StreakCelebrationHost() {
  const [days, setDays] = React.useState<number | null>(null);
  const [shownDays, setShownDays] = React.useState(0);
  const visible = days != null && days > 0;

  const opacity = useSharedValue(0);
  const flameY = useSharedValue(80);
  const flameScale = useSharedValue(0.6);
  const flicker = useSharedValue(0);
  const count = useSharedValue(0);
  const copy = useSharedValue(0);

  const dismiss = React.useCallback(() => {
    const wasPreview = consumeStreakPreviewFlag();
    setDays(null);
    setShownDays(0);
    if (!wasPreview) void consumeStreakCelebration();
  }, []);

  const bumpHaptic = React.useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  }, []);

  const syncCount = React.useCallback((n: number) => {
    setShownDays(Math.max(0, Math.round(n)));
  }, []);

  const play = React.useCallback(
    (streakDays: number) => {
      if (streakDays <= 0) return;
      setDays(streakDays);
      setShownDays(0);

      opacity.value = 0;
      flameY.value = 90;
      flameScale.value = 0.55;
      flicker.value = 0;
      count.value = 0;
      copy.value = 0;

      opacity.value = withSequence(
        withTiming(1, { duration: 200 }),
        withDelay(
          2200,
          withTiming(0, { duration: 300 }, (finished) => {
            if (finished) runOnJS(dismiss)();
          }),
        ),
      );

      flameY.value = withTiming(0, {
        duration: 480,
        easing: Easing.out(Easing.cubic),
      });
      flameScale.value = withSequence(
        withTiming(1.15, { duration: 420, easing: Easing.out(Easing.cubic) }),
        withTiming(
          1,
          { duration: 160 },
          (finished) => {
            if (finished) runOnJS(bumpHaptic)();
          },
        ),
      );
      flicker.value = withDelay(
        400,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 280 }),
            withTiming(0, { duration: 280 }),
          ),
          3,
          false,
        ),
      );

      count.value = withDelay(
        280,
        withTiming(streakDays, {
          duration: Math.min(800, 200 + streakDays * 80),
          easing: Easing.out(Easing.cubic),
        }),
      );
      copy.value = withDelay(
        360,
        withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }),
      );
    },
    [bumpHaptic, copy, count, dismiss, flameScale, flameY, flicker, opacity],
  );

  React.useEffect(() => {
    const unsub = subscribeStreakCelebration((d) => play(d));
    void peekPendingStreakCelebration().then((pending) => {
      if (pending != null && pending > 0) play(pending);
    });
    return unsub;
  }, [play]);

  useAnimatedReaction(
    () => count.value,
    (v) => {
      runOnJS(syncCount)(v);
    },
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value * 0.62,
  }));

  const washStyle = useAnimatedStyle(() => ({
    opacity: opacity.value * 0.85,
  }));

  const flameStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateY: flameY.value },
      {
        scale:
          flameScale.value *
          (1 + interpolate(flicker.value, [0, 1], [0, 0.04])),
      },
    ],
  }));

  const copyStyle = useAnimatedStyle(() => ({
    opacity: copy.value * opacity.value,
    transform: [{ translateY: interpolate(copy.value, [0, 1], [16, 0]) }],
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
      <View style={{ flex: 1 }} pointerEvents="box-none">
        <Animated.View
          style={[
            { ...absoluteFill, backgroundColor: "#1a0a04" },
            backdropStyle,
          ]}
        />
        <Animated.View
          style={[
            {
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: "55%",
              backgroundColor: EMBER_DEEP,
              opacity: 0.35,
            },
            washStyle,
          ]}
        />
        <Pressable
          style={absoluteFill}
          onPress={dismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss streak celebration"
        />

        <View
          style={{
            flex: 1,
            justifyContent: "flex-end",
            alignItems: "center",
            paddingBottom: 72,
          }}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              {
                width: 96,
                height: 96,
                borderRadius: 48,
                backgroundColor: "rgba(234,88,12,0.2)",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 18,
              },
              flameStyle,
            ]}
          >
            <Flame size={52} color={EMBER} fill={EMBER} strokeWidth={1.2} />
          </Animated.View>

          <Animated.View style={[{ alignItems: "center" }, copyStyle]}>
            <RNText
              style={{
                color: "rgba(255,220,190,0.85)",
                fontSize: 13,
                fontFamily: FONT.medium,
                letterSpacing: 0.3,
              }}
            >
              Streak
            </RNText>
            <RNText
              style={{
                color: THEME.white,
                fontSize: 48,
                fontFamily: FONT.bold,
                letterSpacing: -1.6,
                marginTop: 4,
              }}
            >
              {shownDays}
              <RNText
                style={{
                  color: "rgba(255,255,255,0.75)",
                  fontSize: 22,
                  fontFamily: FONT.semibold,
                }}
              >
                {" "}
                day{shownDays === 1 ? "" : "s"}
              </RNText>
            </RNText>
            <RNText
              style={{
                color: "rgba(255,230,210,0.8)",
                fontSize: 14,
                fontFamily: FONT.regular,
                textAlign: "center",
                marginTop: 8,
                lineHeight: 20,
                paddingHorizontal: 32,
              }}
            >
              {days === 1
                ? "Logged today. Same time tomorrow keeps it alive."
                : "Keep logging on consecutive days to grow it."}
            </RNText>
          </Animated.View>
        </View>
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
