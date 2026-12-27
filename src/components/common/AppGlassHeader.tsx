import { BlurView } from "expo-blur";
import { ArrowLeft } from "lucide-react-native";
import React from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { COLORS, LAYOUT, SHADOWS, TOUCH_TARGET } from "../../theme/tokens";
import ScalePressable from "./ScalePressable";

type AppGlassHeaderProps = {
  title: string;
  subtitle?: string;
  scrollY?: SharedValue<number>;
  idPrefix: string;
  onBackPress?: () => void;
  backLabel?: string;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  align?: "center" | "left";
};

/**
 * Seamless edge-to-edge frosted header matching the screen's porcelain-slate canvas.
 * No chopped-off bubbles or harsh double borders — blends cleanly from status bar into content.
 */
export default function AppGlassHeader({
  title,
  subtitle,
  onBackPress,
  backLabel = "Kembali",
  leftSlot,
  rightSlot,
  align = "center",
}: AppGlassHeaderProps) {
  const insets = useSafeAreaInsets();
  const hasLeft = Boolean(leftSlot || onBackPress);

  return (
    <BlurView
      intensity={Platform.OS === "ios" ? 45 : 70}
      tint="light"
      experimentalBlurMethod="dimezisBlurView"
      style={[styles.header, { paddingTop: insets.top + 6 }]}
    >
      <View style={styles.row}>
        {leftSlot ? (
          leftSlot
        ) : onBackPress ? (
          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            onPress={onBackPress}
            style={styles.touchTarget}
          >
            <View style={styles.iconButtonSurface}>
              <ArrowLeft size={19} color={COLORS.textPrimary} strokeWidth={2.2} />
            </View>
          </ScalePressable>
        ) : align === "center" ? (
          <View style={styles.spacer} />
        ) : null}

        <View
          style={[
            styles.titleBlock,
            align === "left" && styles.titleBlockLeft,
            align === "left" && hasLeft && styles.titleBlockIndent,
          ]}
        >
          <Text
            style={[styles.title, align === "left" && styles.titleLeft]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.subtitle, align === "left" && styles.subtitleLeft]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {rightSlot ? rightSlot : align === "center" ? <View style={styles.spacer} /> : null}
      </View>
    </BlurView>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingBottom: 10,
    backgroundColor: COLORS.chromeSurface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.chromeBorder,
    zIndex: 10,
  },
  row: {
    minHeight: TOUCH_TARGET.min,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  touchTarget: {
    minWidth: TOUCH_TARGET.min,
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
  },
  iconButtonSurface: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: "rgba(255, 255, 255, 0.85)",
    borderWidth: 1,
    borderColor: COLORS.chromeBorder,
    alignItems: "center",
    justifyContent: "center",
    ...SHADOWS.subtle,
  },
  spacer: {
    width: TOUCH_TARGET.min,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  titleBlockLeft: {
    alignItems: "flex-start",
  },
  titleBlockIndent: {
    paddingLeft: 2,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
    textAlign: "center",
  },
  titleLeft: {
    textAlign: "left",
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "500",
    marginTop: 1,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  subtitleLeft: {
    textAlign: "left",
  },
});
