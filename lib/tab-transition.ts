import type {
  BottomTabSceneInterpolatedStyle,
  BottomTabSceneInterpolationProps,
  TransitionSpec,
} from "@react-navigation/bottom-tabs";
import { Easing } from "react-native";

/**
 * Soft “lift” tab scene: fade + slight rise + scale.
 * Feels like the next screen settling in — not a stock horizontal shift.
 */
export function forSoftLift({
  current,
}: BottomTabSceneInterpolationProps): BottomTabSceneInterpolatedStyle {
  const opacity = current.progress.interpolate({
    inputRange: [-1, -0.35, 0, 0.35, 1],
    outputRange: [0, 0.55, 1, 0.55, 0],
    extrapolate: "clamp",
  });

  const translateY = current.progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [14, 0, -10],
    extrapolate: "clamp",
  });

  const scale = current.progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.965, 1, 0.985],
    extrapolate: "clamp",
  });

  return {
    sceneStyle: {
      opacity,
      transform: [{ translateY }, { scale }],
    },
  };
}

export const SoftLiftSpec: TransitionSpec = {
  animation: "timing",
  config: {
    duration: 280,
    easing: Easing.out(Easing.cubic),
  },
};
