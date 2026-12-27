import * as Haptics from "expo-haptics";
import React from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type ScalePressableProps = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  haptic?: "light" | "medium" | "none";
};

/**
 * Tactile micro-interaction button wrapper: spring scale + optional haptic impact.
 */
export default function ScalePressable({
  style,
  scaleTo = 0.96,
  haptic = "light",
  disabled,
  onPressIn,
  onPressOut,
  onPress,
  children,
  ...rest
}: ScalePressableProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!disabled) {
          scale.set(withSpring(scaleTo, { damping: 16, stiffness: 300 }));
        }
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, { damping: 14, stiffness: 240 }));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (!disabled && haptic !== "none") {
          const feedback =
            haptic === "medium"
              ? Haptics.ImpactFeedbackStyle.Medium
              : Haptics.ImpactFeedbackStyle.Light;
          void Haptics.impactAsync(feedback).catch(() => undefined);
        }
        onPress?.(e);
      }}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
