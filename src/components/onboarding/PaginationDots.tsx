import { Pressable, StyleSheet, View } from "react-native";

import type { OnboardingData } from "../../features/onboarding/onboardingData";
import { COLORS, TOUCH_TARGET } from "../../theme/tokens";

type PaginationDotsProps = {
  activeIndex: number;
  steps: OnboardingData[];
  onSelectStep?: (index: number) => void;
};

export default function PaginationDots({
  activeIndex,
  steps,
  onSelectStep,
}: PaginationDotsProps) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`Langkah ${activeIndex + 1} dari ${steps.length}`}
      style={styles.container}
    >
      {steps.map((step, index) => {
        const isActive = index === activeIndex;

        return (
          <Pressable
            key={step.id}
            accessibilityRole="button"
            accessibilityLabel={`Pindah ke langkah ${index + 1}: ${step.title}`}
            onPress={() => onSelectStep?.(index)}
            style={styles.dotTouch}
          >
            <View
              style={[
                styles.dot,
                isActive ? styles.dotActive : styles.dotInactive,
              ]}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 36,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  dotTouch: {
    height: TOUCH_TARGET.min,
    minWidth: 28,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    width: 28,
    backgroundColor: COLORS.brandBlueDark,
  },
  dotInactive: {
    width: 8,
    backgroundColor: "rgba(36, 118, 188, 0.22)",
  },
});
