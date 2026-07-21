import * as React from "react";
import { LayoutChangeEvent, Text as RNText, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { FoodBuddyMascot } from "@/components/food-buddy-mascot";
import { THEME } from "@/lib/theme";

type SproutHeroLoaderProps = {
  /** Optional status line inside the hero */
  label?: string;
  /** Track / hero height */
  height?: number;
  /** Sprout size (chat uses 50–64) */
  size?: number;
  /** Green hero strip background */
  onGreen?: boolean;
};

/**
 * Branded loader: Sprout (same `FoodBuddyMascot` as the chat assistant)
 * bounces across a green hero strip.
 */
export function SproutHeroLoader({
  label,
  height = 132,
  size = 64,
  onGreen = true,
}: SproutHeroLoaderProps) {
  const [trackW, setTrackW] = React.useState(0);
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  const onLayout = (e: LayoutChangeEvent) => {
    setTrackW(e.nativeEvent.layout.width);
  };

  const pad = 10;
  const disc = size + 14;

  React.useEffect(() => {
    if (trackW <= 0) return;
    const travel = Math.max(0, trackW - disc - pad * 2);
    x.value = 0;
    y.value = 0;
    x.value = withRepeat(
      withSequence(
        withTiming(travel, {
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
        }),
        withTiming(0, {
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
        }),
      ),
      -1,
      false,
    );
    y.value = withRepeat(
      withSequence(
        withTiming(-18, {
          duration: 340,
          easing: Easing.out(Easing.quad),
        }),
        withTiming(0, {
          duration: 340,
          easing: Easing.in(Easing.quad),
        }),
      ),
      -1,
      false,
    );
  }, [trackW, disc, pad, x, y]);

  const sproutStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));

  const sproutTop = label ? Math.max(8, height * 0.12) : (height - disc) / 2;

  return (
    <View style={{ width: "100%" }}>
      <View
        onLayout={onLayout}
        style={{
          height,
          borderRadius: 24,
          backgroundColor: onGreen ? THEME.primary : "transparent",
          overflow: "hidden",
          justifyContent: label ? "flex-end" : "center",
          paddingHorizontal: pad,
          paddingBottom: label ? 14 : 0,
        }}
      >
        {onGreen ? (
          <>
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                right: -40,
                top: -40,
                width: 140,
                height: 140,
                borderRadius: 70,
                backgroundColor: "rgba(255,255,255,0.08)",
              }}
            />
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                left: -20,
                bottom: -50,
                width: 110,
                height: 110,
                borderRadius: 55,
                backgroundColor: "rgba(255,255,255,0.06)",
              }}
            />
          </>
        ) : null}

        {/* Light disc so Sprout reads like in chat (not mint-on-green) */}
        <Animated.View
          style={[
            {
              position: "absolute",
              left: pad,
              top: sproutTop,
              width: disc,
              height: disc,
              borderRadius: disc / 2,
              backgroundColor: onGreen
                ? "rgba(255,255,255,0.95)"
                : "rgba(255,255,255,0.9)",
              alignItems: "center",
              justifyContent: "center",
            },
            sproutStyle,
          ]}
        >
          <FoodBuddyMascot size={size} animate={false} />
        </Animated.View>

        {label ? (
          <RNText
            style={{
              textAlign: "center",
              color: onGreen ? THEME.white : THEME.primary,
              fontSize: 14,
              fontWeight: "700",
            }}
          >
            {label}
          </RNText>
        ) : null}
      </View>
    </View>
  );
}
