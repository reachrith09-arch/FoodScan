import { Award, Target } from "lucide-react-native";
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
  consumeEarnCelebration,
  peekPendingEarnCelebrations,
  peekPendingStreakCelebration,
  subscribeEarnCelebration,
  type EarnCelebration,
} from "@/lib/gamification";
import { THEME } from "@/lib/theme";

/**
 * Lightweight seal/quest moment after a scan. Waits for streak overlay if needed.
 */
export function EarnCelebrationHost() {
  const queueRef = React.useRef<EarnCelebration[]>([]);
  const playingRef = React.useRef(false);
  const currentRef = React.useRef<EarnCelebration | null>(null);
  const [current, setCurrent] = React.useState<EarnCelebration | null>(null);
  const visible = current != null;

  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.85);

  const drainRef = React.useRef<() => void>(() => {});

  const finish = React.useCallback(() => {
    const id = currentRef.current?.id;
    currentRef.current = null;
    setCurrent(null);
    playingRef.current = false;
    if (id) void consumeEarnCelebration(id);
    setTimeout(() => drainRef.current(), 220);
  }, []);

  const play = React.useCallback(
    (item: EarnCelebration) => {
      playingRef.current = true;
      currentRef.current = item;
      setCurrent(item);
      opacity.value = 0;
      scale.value = 0.85;

      opacity.value = withSequence(
        withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }),
        withDelay(1700, withTiming(0, { duration: 320 })),
      );
      scale.value = withSequence(
        withTiming(1.04, { duration: 280, easing: Easing.out(Easing.cubic) }),
        withTiming(1, { duration: 160 }),
        withDelay(
          1500,
          withTiming(
            0.94,
            { duration: 300, easing: Easing.in(Easing.quad) },
            (finished) => {
              if (finished) runOnJS(finish)();
            },
          ),
        ),
      );
    },
    [finish, opacity, scale],
  );

  const drain = React.useCallback(async () => {
    if (playingRef.current) return;
    const streakPending = await peekPendingStreakCelebration();
    if (streakPending != null && streakPending > 0) {
      setTimeout(() => drainRef.current(), 2800);
      return;
    }
    const next = queueRef.current.shift();
    if (!next) return;
    play(next);
  }, [play]);

  drainRef.current = () => {
    void drain();
  };

  const enqueue = React.useCallback(
    (item: EarnCelebration) => {
      if (currentRef.current?.id === item.id) return;
      if (queueRef.current.some((e) => e.id === item.id)) return;
      queueRef.current.push(item);
      void drain();
    },
    [drain],
  );

  React.useEffect(() => {
    const unsub = subscribeEarnCelebration((item) => enqueue(item));
    void peekPendingEarnCelebrations().then((pending) => {
      for (const item of pending) enqueue(item);
    });
    return unsub;
  }, [enqueue]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value * 0.45,
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!visible || !current) return null;

  const isSeal = current.kind === "seal";
  const Icon = isSeal ? Award : Target;
  const eyebrow = isSeal ? "Seal earned" : "Quest cleared";

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent
      onRequestClose={finish}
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
          onPress={finish}
          accessibilityRole="button"
          accessibilityLabel="Dismiss celebration"
        />
        <Animated.View
          style={[
            {
              minWidth: 220,
              maxWidth: 300,
              borderRadius: 28,
              backgroundColor: current.accent || THEME.primary,
              paddingVertical: 26,
              paddingHorizontal: 26,
              alignItems: "center",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 12 },
              shadowOpacity: 0.28,
              shadowRadius: 22,
              elevation: 12,
            },
            cardStyle,
          ]}
        >
          <View
            style={{
              width: 68,
              height: 68,
              borderRadius: 34,
              backgroundColor: "rgba(255,255,255,0.18)",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 12,
            }}
          >
            <Icon size={34} color={THEME.white} strokeWidth={2.2} />
          </View>
          <RNText
            style={{
              color: THEME.white,
              fontSize: 13,
              fontWeight: "700",
              letterSpacing: 0.5,
              textTransform: "uppercase",
              opacity: 0.9,
            }}
          >
            {eyebrow}
          </RNText>
          <RNText
            style={{
              color: THEME.white,
              fontSize: 22,
              fontWeight: "800",
              letterSpacing: -0.4,
              marginTop: 6,
              textAlign: "center",
            }}
          >
            {current.title}
          </RNText>
          {isSeal && current.seal ? (
            <RNText
              style={{
                color: "rgba(255,255,255,0.85)",
                fontSize: 13,
                fontWeight: "800",
                letterSpacing: 1.2,
                marginTop: 6,
              }}
            >
              {current.seal}
            </RNText>
          ) : null}
          <RNText
            style={{
              color: "rgba(255,255,255,0.88)",
              fontSize: 13,
              fontWeight: "600",
              textAlign: "center",
              marginTop: 8,
              lineHeight: 18,
            }}
            numberOfLines={2}
          >
            {current.detail}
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
