import { ArrowLeft, ArrowRight } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";

import { COLORS, LAYOUT, SHADOWS, TOUCH_TARGET } from "../../theme/tokens";
import ScalePressable from "../common/ScalePressable";

type OnboardingActionsProps = {
  isFirstStep: boolean;
  isLastStep: boolean;
  onContinue: () => void;
  onBack: () => void;
};

export default function OnboardingActions({
  isFirstStep,
  isLastStep,
  onContinue,
  onBack,
}: OnboardingActionsProps) {
  const continueLabel = isLastStep ? "Mulai PJLaundry" : "Lanjut";

  if (isFirstStep) {
    return (
      <View style={styles.singleButtonContainer}>
        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel="Lanjut ke langkah pengenalan berikutnya"
          haptic="medium"
          onPress={onContinue}
          style={styles.fullWidthTouch}
        >
          <View style={styles.continueSurface}>
            <Text style={styles.continueText}>{continueLabel}</Text>
            <ArrowRight size={18} color={COLORS.textOnAccent} strokeWidth={2.4} />
          </View>
        </ScalePressable>
      </View>
    );
  }

  return (
    <View style={styles.dualButtonContainer}>
      <View style={styles.backButtonWrapper}>
        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel="Kembali ke langkah sebelumnya"
          onPress={onBack}
          style={styles.fullSizeTouch}
        >
          <View style={styles.backButtonSurface}>
            <ArrowLeft size={20} color={COLORS.textPrimary} strokeWidth={2.2} />
          </View>
        </ScalePressable>
      </View>

      <View style={styles.continueButtonWrapper}>
        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel={
            isLastStep
              ? "Mulai menggunakan PJLaundry dan lihat katalog layanan"
              : "Lanjut ke langkah pengenalan berikutnya"
          }
          haptic="medium"
          onPress={onContinue}
          style={styles.fullSizeTouch}
        >
          <View style={styles.continueSurface}>
            <Text style={styles.continueText}>{continueLabel}</Text>
            <ArrowRight size={18} color={COLORS.textOnAccent} strokeWidth={2.4} />
          </View>
        </ScalePressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  singleButtonContainer: {
    width: "100%",
    alignSelf: "stretch",
  },
  dualButtonContainer: {
    width: "100%",
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backButtonWrapper: {
    width: LAYOUT.controlHeight,
    height: LAYOUT.controlHeight,
    flexShrink: 0,
  },
  continueButtonWrapper: {
    flex: 1,
    minHeight: LAYOUT.controlHeight,
    alignSelf: "stretch",
  },
  fullWidthTouch: {
    width: "100%",
    minHeight: LAYOUT.controlHeight,
    alignSelf: "stretch",
  },
  fullSizeTouch: {
    width: "100%",
    height: "100%",
    minHeight: TOUCH_TARGET.min,
    alignSelf: "stretch",
  },
  backButtonSurface: {
    width: LAYOUT.controlHeight,
    height: LAYOUT.controlHeight,
    borderRadius: 16,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    ...SHADOWS.subtle,
  },
  continueSurface: {
    width: "100%",
    height: LAYOUT.controlHeight,
    paddingHorizontal: LAYOUT.screenPadding,
    borderRadius: 16,
    backgroundColor: COLORS.brandBlueDark,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...SHADOWS.card,
  },
  continueText: {
    color: COLORS.textOnAccent,
    fontSize: 15.5,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
});
