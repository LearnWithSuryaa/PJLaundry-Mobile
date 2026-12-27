import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  RadialGradient,
  Stop,
} from "react-native-svg";

type BubbleVariant = "water" | "cream" | "peach";

type GlossyBubbleProps = {
  size: number;
  variant: BubbleVariant;
  idSuffix: string;
};

const BUBBLE_PALETTE: Record<
  BubbleVariant,
  {
    core: string;
    mid: string;
    edge: string;
    rim: string;
    shadow: string;
  }
> = {
  water: {
    core: "#FFFFFF",
    mid: "#6CB5F0",
    edge: "#2476BC",
    rim: "#CFE8FC",
    shadow: "rgba(36, 118, 188, 0.22)",
  },
  cream: {
    core: "#FFFFFF",
    mid: "#F5EAA8",
    edge: "#E6C768",
    rim: "#FFF9DC",
    shadow: "rgba(168, 100, 8, 0.16)",
  },
  peach: {
    core: "#FFFFFF",
    mid: "#F7CE9A",
    edge: "#E59D5A",
    rim: "#FFEBD2",
    shadow: "rgba(180, 95, 32, 0.18)",
  },
};

function GlossyBubbleSvg({ size, variant, idSuffix }: GlossyBubbleProps) {
  const palette = BUBBLE_PALETTE[variant];
  const bodyGradId = `bubble-body-${variant}-${idSuffix}`;
  const rimGradId = `bubble-rim-${variant}-${idSuffix}`;
  const specGradId = `bubble-spec-${variant}-${idSuffix}`;
  const half = size / 2;

  return (
    <View
      style={[
        styles.bubbleShadowWrap,
        {
          width: size,
          height: size,
          borderRadius: half,
          shadowColor: palette.shadow,
        },
      ]}
      pointerEvents="none"
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={bodyGradId} cx="34%" cy="30%" r="68%">
            <Stop offset="0%" stopColor={palette.core} stopOpacity="0.92" />
            <Stop offset="38%" stopColor={palette.mid} stopOpacity="0.44" />
            <Stop offset="78%" stopColor={palette.mid} stopOpacity="0.24" />
            <Stop offset="100%" stopColor={palette.edge} stopOpacity="0.34" />
          </RadialGradient>
          <LinearGradient id={rimGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
            <Stop offset="55%" stopColor={palette.rim} stopOpacity="0.35" />
            <Stop offset="100%" stopColor={palette.edge} stopOpacity="0.45" />
          </LinearGradient>
          <RadialGradient id={specGradId} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <Stop offset="70%" stopColor="#FFFFFF" stopOpacity="0.42" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        {/* Sphere body */}
        <Circle
          cx="50"
          cy="50"
          r="46"
          fill={`url(#${bodyGradId})`}
          stroke={`url(#${rimGradId})`}
          strokeWidth="2.2"
        />

        {/* Inner specular highlight (top-left glossy reflection) */}
        <Ellipse
          cx="34"
          cy="29"
          rx="16"
          ry="9.5"
          transform="rotate(-32 34 29)"
          fill={`url(#${specGradId})`}
        />
        <Circle cx="24" cy="40" r="3.6" fill="#FFFFFF" fillOpacity="0.72" />

        {/* Subtle bottom-right bounce light */}
        <Ellipse
          cx="68"
          cy="74"
          rx="12"
          ry="5"
          transform="rotate(-28 68 74)"
          fill="#FFFFFF"
          fillOpacity="0.28"
        />
      </Svg>
    </View>
  );
}

type GlassBubblesProps = {
  placement: "header" | "bottomBar";
  scrollY?: SharedValue<number>;
  tilt?: SharedValue<number>;
  idPrefix: string;
};

/**
 * 3D glossy soap/water bubbles with Reanimated parallax & micro-tilt.
 * Always pointerEvents="none" so touches pass straight through at 60fps.
 */
export default function GlassBubbles({
  placement,
  scrollY,
  tilt,
  idPrefix,
}: GlassBubblesProps) {
  const isHeader = placement === "header";

  const leftBubbleStyle = useAnimatedStyle(() => {
    const sy = scrollY ? scrollY.get() : 0;
    const t = tilt ? tilt.get() : 0;
    const ty = interpolate(sy, [-40, 0, 220], [5, 0, -14], Extrapolation.CLAMP);
    const scale = interpolate(sy, [0, 220], [1, 0.9], Extrapolation.CLAMP);
    const rotateDeg =
      interpolate(sy, [0, 220], [0, -8], Extrapolation.CLAMP) + t * -6;
    return {
      transform: [
        { translateY: ty },
        { translateX: t * -4 },
        { scale },
        { rotate: `${rotateDeg}deg` },
      ],
    };
  });

  const rightBubbleStyle = useAnimatedStyle(() => {
    const sy = scrollY ? scrollY.get() : 0;
    const t = tilt ? tilt.get() : 0;
    const ty = interpolate(sy, [-40, 0, 220], [-4, 0, 12], Extrapolation.CLAMP);
    const scale = interpolate(sy, [0, 220], [1, 1.08], Extrapolation.CLAMP);
    const rotateDeg =
      interpolate(sy, [0, 220], [0, 10], Extrapolation.CLAMP) + t * 6;
    return {
      transform: [
        { translateY: ty },
        { translateX: t * 4 },
        { scale },
        { rotate: `${rotateDeg}deg` },
      ],
    };
  });

  const accentBubbleStyle = useAnimatedStyle(() => {
    const sy = scrollY ? scrollY.get() : 0;
    const t = tilt ? tilt.get() : 0;
    const ty = interpolate(sy, [0, 220], [0, -9], Extrapolation.CLAMP);
    return {
      transform: [{ translateY: ty }, { scale: 1 + Math.abs(t) * 0.08 }],
    };
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View
        pointerEvents="none"
        style={[
          isHeader ? styles.headerLeftPos : styles.barLeftPos,
          leftBubbleStyle,
        ]}
      >
        <GlossyBubbleSvg
          size={isHeader ? 68 : 56}
          variant="water"
          idSuffix={`${idPrefix}-l`}
        />
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          isHeader ? styles.headerRightPos : styles.barRightPos,
          rightBubbleStyle,
        ]}
      >
        <GlossyBubbleSvg
          size={isHeader ? 58 : 48}
          variant={isHeader ? "cream" : "peach"}
          idSuffix={`${idPrefix}-r`}
        />
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          isHeader ? styles.headerAccentPos : styles.barAccentPos,
          accentBubbleStyle,
        ]}
      >
        <GlossyBubbleSvg
          size={isHeader ? 26 : 22}
          variant={isHeader ? "peach" : "cream"}
          idSuffix={`${idPrefix}-a`}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bubbleShadowWrap: {
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 2,
  },
  headerLeftPos: {
    position: "absolute",
    top: -22,
    left: 22,
  },
  headerRightPos: {
    position: "absolute",
    bottom: -24,
    right: 26,
  },
  headerAccentPos: {
    position: "absolute",
    top: 8,
    right: 98,
  },
  barLeftPos: {
    position: "absolute",
    top: -18,
    left: 14,
  },
  barRightPos: {
    position: "absolute",
    bottom: -18,
    right: 16,
  },
  barAccentPos: {
    position: "absolute",
    top: 6,
    left: 88,
  },
});
