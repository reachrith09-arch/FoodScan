import type { BottomTabBarButtonProps } from "@react-navigation/bottom-tabs";
import { PlatformPressable } from "@react-navigation/elements";
import * as Haptics from "expo-haptics";
import * as React from "react";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

/**
 * Tab bar button with light haptic + a quick press scale.
 */
export function HapticTab(props: BottomTabBarButtonProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[{ flex: 1 }, animatedStyle]}>
      <PlatformPressable
        {...props}
        style={[props.style, { flex: 1 }]}
        onPressIn={(ev) => {
          scale.value = withSpring(0.92, {
            damping: 18,
            stiffness: 320,
            mass: 0.5,
          });
          if (process.env.EXPO_OS === "ios") {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }
          props.onPressIn?.(ev);
        }}
        onPressOut={(ev) => {
          scale.value = withSpring(1, {
            damping: 14,
            stiffness: 260,
            mass: 0.55,
          });
          props.onPressOut?.(ev);
        }}
      />
    </Animated.View>
  );
}
