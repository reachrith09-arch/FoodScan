import * as Haptics from "expo-haptics";
import { Check } from "lucide-react-native";
import * as React from "react";
import { Modal, Pressable, Text as RNText, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import {
  consumeEarnCelebration,
  isPreviewCelebrationId,
  peekPendingEarnCelebrations,
  peekPendingStreakCelebration,
  subscribeEarnCelebration,
  type EarnCelebration,
} from "@/lib/gamification";
import { THEME } from "@/lib/theme";
import { FONT } from "@/lib/typography";

/**
 * Seal = centered wax coin slam.
 * Quest = top toast with fill bar + check.
 */
export function EarnCelebrationHost() {
  const queueRef = React.useRef<EarnCelebration[]>([]);
  const playingRef = React.useRef(false);
  const currentRef = React.useRef<EarnCelebration | null>(null);
  const [current, setCurrent] = React.useState<EarnCelebration | null>(null);
  const visible = current != null;

  // Shared
  const opacity = useSharedValue(0);

  // Seal motion
  const coinScale = useSharedValue(0.2);
  const coinRotate = useSharedValue(-28);
  const coinY = useSharedValue(-40);
  const ring = useSharedValue(0);
  const sealText = useSharedValue(0);

  // Quest motion
  const toastX = useSharedValue(40);
  const bar = useSharedValue(0);
  const check = useSharedValue(0);

  const drainRef = React.useRef<() => void>(() => {});

  const finish = React.useCallback(() => {
    const id = currentRef.current?.id;
    currentRef.current = null;
    setCurrent(null);
    playingRef.current = false;
    if (id && !isPreviewCelebrationId(id)) void consumeEarnCelebration(id);
    setTimeout(() => drainRef.current(), 220);
  }, []);

  const bumpHaptic = React.useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, []);

  const playSeal = React.useCallback(
    (item: EarnCelebration) => {
      opacity.value = 0;
      coinScale.value = 0.15;
      coinRotate.value = -32;
      coinY.value = -48;
      ring.value = 0;
      sealText.value = 0;

      opacity.value = withSequence(
        withTiming(1, { duration: 160 }),
        withDelay(
          2300,
          withTiming(0, { duration: 260 }, (finished) => {
            if (finished) runOnJS(finish)();
          }),
        ),
      );

      coinY.value = withSpring(0, { damping: 12, stiffness: 220, mass: 0.7 });
      coinRotate.value = withSequence(
        withTiming(8, { duration: 220, easing: Easing.out(Easing.cubic) }),
        withTiming(-3, { duration: 100 }),
        withTiming(0, { duration: 90 }),
      );
      coinScale.value = withSequence(
        withTiming(1.18, { duration: 200, easing: Easing.out(Easing.cubic) }),
        withTiming(0.92, { duration: 90 }),
        withTiming(
          1,
          { duration: 110 },
          (finished) => {
            if (finished) runOnJS(bumpHaptic)();
          },
        ),
      );
      ring.value = withDelay(
        180,
        withTiming(1, { duration: 720, easing: Easing.out(Easing.cubic) }),
      );
      sealText.value = withDelay(
        280,
        withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }),
      );
    },
    [
      bumpHaptic,
      coinRotate,
      coinScale,
      coinY,
      finish,
      opacity,
      ring,
      sealText,
    ],
  );

  const playQuest = React.useCallback(
    (item: EarnCelebration) => {
      opacity.value = 0;
      toastX.value = 56;
      bar.value = 0;
      check.value = 0;

      opacity.value = withSequence(
        withTiming(1, { duration: 140 }),
        withDelay(
          2200,
          withTiming(0, { duration: 240 }, (finished) => {
            if (finished) runOnJS(finish)();
          }),
        ),
      );

      toastX.value = withSpring(0, { damping: 18, stiffness: 200, mass: 0.75 });
      bar.value = withDelay(
        120,
        withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }),
      );
      check.value = withDelay(
        720,
        withSequence(
          withTiming(1.2, { duration: 140, easing: Easing.out(Easing.cubic) }),
          withTiming(
            1,
            { duration: 100 },
            (finished) => {
              if (finished) runOnJS(bumpHaptic)();
            },
          ),
        ),
      );
    },
    [bar, bumpHaptic, check, finish, opacity, toastX],
  );

  const play = React.useCallback(
    (item: EarnCelebration) => {
      playingRef.current = true;
      currentRef.current = item;
      setCurrent(item);
      if (item.kind === "seal") playSeal(item);
      else playQuest(item);
    },
    [playQuest, playSeal],
  );

  const drain = React.useCallback(async () => {
    if (playingRef.current) return;
    const nextPreview = queueRef.current.find((e) =>
      isPreviewCelebrationId(e.id),
    );
    if (nextPreview) {
      queueRef.current = queueRef.current.filter((e) => e.id !== nextPreview.id);
      play(nextPreview);
      return;
    }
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
      if (isPreviewCelebrationId(item.id)) {
        queueRef.current.unshift(item);
      } else {
        queueRef.current.push(item);
      }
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
    opacity: opacity.value * (current?.kind === "seal" ? 0.5 : 0.28),
  }));

  const coinStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: coinY.value },
      { scale: coinScale.value },
      { rotate: `${coinRotate.value}deg` },
    ],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ring.value, [0, 0.2, 1], [0, 0.6, 0]),
    transform: [{ scale: interpolate(ring.value, [0, 1], [0.7, 1.7]) }],
  }));

  const sealCopyStyle = useAnimatedStyle(() => ({
    opacity: sealText.value,
    transform: [
      { translateY: interpolate(sealText.value, [0, 1], [10, 0]) },
    ],
  }));

  const toastStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: toastX.value }],
  }));

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.max(0.001, bar.value) }],
  }));

  const checkStyle = useAnimatedStyle(() => ({
    opacity: check.value === 0 ? 0 : 1,
    transform: [{ scale: check.value === 0 ? 0.4 : check.value }],
  }));

  if (!visible || !current) return null;

  const isSeal = current.kind === "seal";
  const accent = current.accent || THEME.primary;
  const mark = current.seal ?? "FS";

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent
      onRequestClose={finish}
    >
      <View style={{ flex: 1 }} pointerEvents="box-none">
        <Animated.View
          style={[
            {
              ...absoluteFill,
              backgroundColor: isSeal ? "#0a120e" : "#0c1210",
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

        {isSeal ? (
          <View
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: 28,
            }}
            pointerEvents="box-none"
          >
            <View
              style={{
                width: 140,
                height: 140,
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 20,
              }}
            >
              <Animated.View
                style={[
                  {
                    position: "absolute",
                    width: 120,
                    height: 120,
                    borderRadius: 60,
                    borderWidth: 2,
                    borderColor: accent,
                  },
                  ringStyle,
                ]}
              />
              <Animated.View
                style={[
                  {
                    width: 112,
                    height: 112,
                    borderRadius: 56,
                    backgroundColor: accent,
                    alignItems: "center",
                    justifyContent: "center",
                    borderWidth: 5,
                    borderColor: "rgba(255,255,255,0.22)",
                    shadowColor: accent,
                    shadowOffset: { width: 0, height: 10 },
                    shadowOpacity: 0.35,
                    shadowRadius: 16,
                    elevation: 10,
                  },
                  coinStyle,
                ]}
              >
                <RNText
                  style={{
                    color: THEME.white,
                    fontSize: 34,
                    fontFamily: FONT.bold,
                    letterSpacing: 2,
                  }}
                >
                  {mark}
                </RNText>
              </Animated.View>
            </View>
            <Animated.View style={[{ alignItems: "center" }, sealCopyStyle]}>
              <RNText
                style={{
                  color: "rgba(255,255,255,0.7)",
                  fontSize: 13,
                  fontFamily: FONT.medium,
                }}
              >
                New seal
              </RNText>
              <RNText
                style={{
                  color: THEME.white,
                  fontSize: 26,
                  fontFamily: FONT.bold,
                  letterSpacing: -0.5,
                  marginTop: 6,
                  textAlign: "center",
                }}
              >
                {current.title}
              </RNText>
              <RNText
                style={{
                  color: "rgba(255,255,255,0.75)",
                  fontSize: 14,
                  fontFamily: FONT.regular,
                  textAlign: "center",
                  marginTop: 8,
                  lineHeight: 20,
                  maxWidth: 280,
                }}
                numberOfLines={2}
              >
                {current.detail}
              </RNText>
            </Animated.View>
          </View>
        ) : (
          <View
            style={{
              flex: 1,
              justifyContent: "flex-start",
              paddingTop: 64,
              paddingHorizontal: 16,
            }}
            pointerEvents="box-none"
          >
            <Animated.View
              style={[
                {
                  borderRadius: 16,
                  backgroundColor: THEME.white,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  borderWidth: 1,
                  borderColor: "#e5e5e5",
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 8 },
                  shadowOpacity: 0.12,
                  shadowRadius: 16,
                  elevation: 6,
                },
                toastStyle,
              ]}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <Animated.View
                  style={[
                    {
                      width: 40,
                      height: 40,
                      borderRadius: 12,
                      backgroundColor: `${accent}18`,
                      alignItems: "center",
                      justifyContent: "center",
                    },
                    checkStyle,
                  ]}
                >
                  <Check size={22} color={accent} strokeWidth={3} />
                </Animated.View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <RNText
                    style={{
                      color: THEME.mutedGrey,
                      fontSize: 12,
                      fontFamily: FONT.medium,
                    }}
                  >
                    Quest done
                  </RNText>
                  <RNText
                    style={{
                      color: THEME.darkGrey,
                      fontSize: 17,
                      fontFamily: FONT.bold,
                      marginTop: 2,
                    }}
                    numberOfLines={1}
                  >
                    {current.title}
                  </RNText>
                </View>
              </View>
              <View
                style={{
                  marginTop: 12,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: "#ececec",
                  overflow: "hidden",
                }}
              >
                <Animated.View
                  style={[
                    {
                      height: "100%",
                      width: "100%",
                      borderRadius: 3,
                      backgroundColor: accent,
                      transformOrigin: "left center",
                    },
                    barStyle,
                  ]}
                />
              </View>
              <RNText
                style={{
                  color: "#5c5c62",
                  fontSize: 13,
                  fontFamily: FONT.regular,
                  marginTop: 8,
                }}
                numberOfLines={2}
              >
                {current.detail}
              </RNText>
            </Animated.View>
          </View>
        )}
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
