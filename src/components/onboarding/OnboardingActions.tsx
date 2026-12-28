import * as Haptics from "expo-haptics";
import { ArrowLeft, ArrowRight } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { COLORS, LAYOUT, SHADOWS } from "../../theme/tokens";

type OnboardingActionsProps = {
  isFirstStep: boolean;
  isLastStep: boolean;
  onContinue: () => void;
  onBack: () => void;
};

const BUTTON_HEIGHT = LAYOUT.controlHeight;

export default function OnboardingActions({
  isFirstStep,
  isLastStep,
  onContinue,
  onBack,
}: OnboardingActionsProps) {
  const continueLabel = isLastStep ? "Mulai PJLaundry" : "Lanjut";

  const triggerHaptic = (medium: boolean) => {
    void Haptics.impactAsync(
      medium
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Light,
    ).catch(() => undefined);
  };

  if (isFirstStep) {
    return (
      <View style={styles.rowContainer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Lanjut ke langkah pengenalan berikutnya"
          onPress={() => {
            triggerHaptic(true);
            onContinue();
          }}
          style={({ pressed }) => [
            styles.continueButton,
            pressed && styles.buttonPressed,
          ]}
        >
          <Text style={styles.continueText}>{continueLabel}</Text>
          <ArrowRight size={18} color={COLORS.textOnAccent} strokeWidth={2.4} />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.rowContainer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Kembali ke langkah sebelumnya"
        onPress={() => {
          triggerHaptic(false);
          onBack();
        }}
        style={({ pressed }) => [
          styles.backButton,
          pressed && styles.buttonPressed,
        ]}
      >
        <ArrowLeft size={20} color={COLORS.textPrimary} strokeWidth={2.3} />
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          isLastStep
            ? "Mulai menggunakan PJLaundry dan lihat katalog layanan"
            : "Lanjut ke langkah pengenalan berikutnya"
        }
        onPress={() => {
          triggerHaptic(true);
          onContinue();
        }}
        style={({ pressed }) => [
          styles.continueButton,
          pressed && styles.buttonPressed,
        ]}
      >
        <Text style={styles.continueText}>{continueLabel}</Text>
        <ArrowRight size={18} color={COLORS.textOnAccent} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  rowContainer: {
    width: "100%",
    height: BUTTON_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backButton: {
    width: BUTTON_HEIGHT,
    height: BUTTON_HEIGHT,
    borderRadius: 16,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.2,
    borderColor: COLORS.borderDefault,
    ...SHADOWS.subtle,
  },
  continueButton: {
    flex: 1,
    height: BUTTON_HEIGHT,
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: COLORS.brandBlueDark,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...SHADOWS.card,
  },
  buttonPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
  continueText: {
    color: COLORS.textOnAccent,
    fontSize: 15.5,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
});
