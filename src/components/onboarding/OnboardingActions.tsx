import { ArrowLeft, ArrowRight } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";

import { COLORS, LAYOUT, RADIUS, SHADOWS } from "../../theme/tokens";
import ScalePressable from "../common/ScalePressable";

type OnboardingActionsProps = {
  isFirstStep: boolean;
  isLastStep: boolean;
  isBusy?: boolean;
  onContinue: () => void;
  onBack: () => void;
};

const BUTTON_HEIGHT = LAYOUT.controlHeight;

export default function OnboardingActions({
  isFirstStep,
  isLastStep,
  isBusy = false,
  onContinue,
  onBack,
}: OnboardingActionsProps) {
  const continueLabel = isLastStep ? "Mulai PJLaundry" : "Lanjut";

  return (
    <View style={styles.rowContainer}>
      {!isFirstStep ? (
        <ScalePressable
          key="onboarding-back-btn"
          accessibilityRole="button"
          accessibilityLabel="Kembali ke langkah sebelumnya"
          disabled={isBusy}
          haptic="light"
          scaleTo={0.97}
          onPress={onBack}
          style={styles.backTouch}
        >
          <View style={styles.backSurface}>
            <ArrowLeft size={18} color={COLORS.textPrimary} strokeWidth={2.3} />
            <Text style={styles.backText} numberOfLines={1}>
              Kembali
            </Text>
          </View>
        </ScalePressable>
      ) : null}

      <ScalePressable
        key="onboarding-continue-btn"
        accessibilityRole="button"
        accessibilityLabel={
          isLastStep
            ? "Mulai menggunakan PJLaundry dan lihat katalog layanan"
            : "Lanjut ke langkah pengenalan berikutnya"
        }
        disabled={isBusy}
        haptic="medium"
        scaleTo={0.98}
        onPress={onContinue}
        style={styles.continueTouch}
      >
        <View
          style={[
            styles.continueSurface,
            isBusy && styles.surfaceDisabled,
          ]}
        >
          <Text style={styles.continueText} numberOfLines={1}>
            {continueLabel}
          </Text>
          <ArrowRight size={18} color={COLORS.textOnAccent} strokeWidth={2.4} />
        </View>
      </ScalePressable>
    </View>
  );
}

const styles = StyleSheet.create({
  rowContainer: {
    width: "100%",
    minHeight: BUTTON_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backTouch: {
    flexShrink: 0,
  },
  backSurface: {
    height: BUTTON_HEIGHT,
    paddingHorizontal: 18,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.surfacePrimary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1.2,
    borderColor: "rgba(36, 118, 188, 0.24)",
    ...SHADOWS.subtle,
  },
  backText: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: "700",
    letterSpacing: -0.1,
  },
  continueTouch: {
    flex: 1,
    minWidth: 0,
  },
  continueSurface: {
    width: "100%",
    height: BUTTON_HEIGHT,
    paddingHorizontal: 20,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlueDark,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...SHADOWS.card,
  },
  surfaceDisabled: {
    opacity: 0.65,
  },
  continueText: {
    color: COLORS.textOnAccent,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
});
