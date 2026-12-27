import React from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

type LiquidBackdropProps = {
  scrollY?: SharedValue<number>;
  variant?: "default" | "warm" | "cool";
  idPrefix: string;
};

/**
 * Brand-identity sky-blue laundry backdrop:
 * - Soft sky-blue base (#E5F2FD -> #F0F7FE -> #E2EFFC) so crisp white cards stand out cleanly
 * - Subtle organic flowing water-wave silk motif & tiny translucent droplet rings
 * - UI-thread Reanimated parallax on scroll, strictly pointerEvents="none"
 */
export default function LiquidBackdrop({
  scrollY,
  variant = "default",
  idPrefix,
}: LiquidBackdropProps) {
  const { width, height } = useWindowDimensions();

  const waveParallaxStyle = useAnimatedStyle(() => {
    const sy = scrollY ? scrollY.get() : 0;
    const ty = interpolate(sy, [-40, 0, 420], [14, 0, -36], Extrapolation.CLAMP);
    return { transform: [{ translateY: ty }] };
  });

  const dropletParallaxStyle = useAnimatedStyle(() => {
    const sy = scrollY ? scrollY.get() : 0;
    const ty = interpolate(sy, [-40, 0, 420], [-10, 0, 28], Extrapolation.CLAMP);
    return { transform: [{ translateY: ty }] };
  });

  const baseId = `lb-base-${idPrefix}`;
  const auraId = `lb-aura-${idPrefix}`;
  const waveGrad1 = `lb-wg1-${idPrefix}`;
  const waveGrad2 = `lb-wg2-${idPrefix}`;

  const topHex = variant === "warm" ? "#E8F2FC" : "#DFF0FD";
  const midHex = "#EEF6FE";
  const botHex = variant === "cool" ? "#DCEEFD" : "#E6F2FC";

  return (
    <View style={styles.root} pointerEvents="none">
      {/* Cool sky-blue atmospheric base */}
      <Svg
        width={width}
        height={height}
        style={StyleSheet.absoluteFill}
        preserveAspectRatio="none"
      >
        <Defs>
          <LinearGradient id={baseId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={topHex} stopOpacity="1" />
            <Stop offset="52%" stopColor={midHex} stopOpacity="1" />
            <Stop offset="100%" stopColor={botHex} stopOpacity="1" />
          </LinearGradient>
          <RadialGradient id={auraId} cx="82%" cy="14%" r="55%">
            <Stop offset="0%" stopColor="#6CB5F0" stopOpacity="0.22" />
            <Stop offset="65%" stopColor="#6CB5F0" stopOpacity="0.06" />
            <Stop offset="100%" stopColor="#6CB5F0" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={width} height={height} fill={`url(#${baseId})`} />
        <Rect x="0" y="0" width={width} height={height} fill={`url(#${auraId})`} />
      </Svg>

      {/* Organic flowing water-wave silk motif (laundry identity) */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, waveParallaxStyle]}
      >
        <Svg
          width={width}
          height={height}
          viewBox="0 0 390 844"
          preserveAspectRatio="xMidYMid slice"
        >
          <Defs>
            <LinearGradient id={waveGrad1} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#6CB5F0" stopOpacity="0.16" />
              <Stop offset="100%" stopColor="#2476BC" stopOpacity="0.03" />
            </LinearGradient>
            <LinearGradient id={waveGrad2} x1="100%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
              <Stop offset="100%" stopColor="#6CB5F0" stopOpacity="0.08" />
            </LinearGradient>
          </Defs>

          {/* Soft sweeping water ribbon upper-mid */}
          <Path
            d="M -20 190 C 90 130, 210 245, 410 165 L 410 275 C 220 340, 100 220, -20 295 Z"
            fill={`url(#${waveGrad1})`}
          />
          <Path
            d="M -20 215 C 95 160, 225 270, 410 190"
            fill="none"
            stroke="rgba(255, 255, 255, 0.72)"
            strokeWidth="1.4"
          />

          {/* Secondary flowing fabric/water curve lower section */}
          <Path
            d="M -20 580 C 120 510, 255 640, 410 555 L 410 685 C 245 755, 115 625, -20 695 Z"
            fill={`url(#${waveGrad2})`}
          />
          <Path
            d="M -20 605 C 125 540, 260 660, 410 580"
            fill="none"
            stroke="rgba(108, 181, 240, 0.28)"
            strokeWidth="1.2"
          />
        </Svg>
      </Animated.View>

      {/* Subtle micro water-droplet rings (clean & refined) */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, dropletParallaxStyle]}
      >
        <Svg
          width={width}
          height={height}
          viewBox="0 0 390 844"
          preserveAspectRatio="xMidYMid slice"
        >
          <Circle
            cx="326"
            cy="152"
            r="26"
            fill="rgba(255, 255, 255, 0.24)"
            stroke="rgba(108, 181, 240, 0.26)"
            strokeWidth="1"
          />
          <Circle
            cx="354"
            cy="188"
            r="10"
            fill="rgba(108, 181, 240, 0.16)"
            stroke="rgba(255, 255, 255, 0.6)"
            strokeWidth="0.8"
          />
          <Circle
            cx="54"
            cy="432"
            r="18"
            fill="rgba(255, 255, 255, 0.26)"
            stroke="rgba(108, 181, 240, 0.22)"
            strokeWidth="1"
          />
          <Circle
            cx="330"
            cy="684"
            r="22"
            fill="rgba(255, 255, 255, 0.22)"
            stroke="rgba(108, 181, 240, 0.25)"
            strokeWidth="1"
          />
          <Circle
            cx="76"
            cy="724"
            r="12"
            fill="rgba(108, 181, 240, 0.14)"
            stroke="rgba(255, 255, 255, 0.55)"
            strokeWidth="0.8"
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
  },
});
