import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import BrandLogo from "../components/common/BrandLogo";
import LiquidBackdrop from "../components/common/LiquidBackdrop";
import OnboardingActions from "../components/onboarding/OnboardingActions";
import OnboardingStep from "../components/onboarding/OnboardingStep";
import PaginationDots from "../components/onboarding/PaginationDots";
import { ONBOARDING_STEPS } from "../features/onboarding/onboardingData";
import { COLORS, LAYOUT, RADIUS, SHADOWS, TOUCH_TARGET } from "../theme/tokens";

const ONBOARDING_COMPLETED_KEY = "@pjlaundry/onboarding-completed";

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isCompact = width < 360 || height < 700;

  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [isCheckingOnboarding, setIsCheckingOnboarding] = useState(true);
  const isFirstStep = activeStepIndex === 0;
  const isLastStep = activeStepIndex === ONBOARDING_STEPS.length - 1;
  const activeStep = ONBOARDING_STEPS[activeStepIndex];

  useEffect(() => {
    AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY)
      .then((value) => {
        if (value === "true") {
          router.replace("/services");
        }
      })
      .catch(() => {
        // Keep onboarding visible when local storage cannot be read.
      })
      .finally(() => setIsCheckingOnboarding(false));
  }, [router]);

  const completeOnboarding = async () => {
    await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, "true");
    router.replace("/services");
  };

  const handleContinue = () => {
    if (isLastStep) {
      void completeOnboarding();
      return;
    }
    setActiveStepIndex((prev) => prev + 1);
  };

  const handleBack = () => {
    if (isFirstStep) return;
    setActiveStepIndex((prev) => prev - 1);
  };

  const handleSkip = () => {
    void completeOnboarding();
  };

  const handleSelectStep = (index: number) => {
    setActiveStepIndex(index);
  };

  return (
    <View style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <LiquidBackdrop idPrefix="onboarding" />

      {isCheckingOnboarding ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={COLORS.brandBlueDark} />
          <Text style={styles.loadingText}>Memuat aplikasi...</Text>
        </View>
      ) : (
        <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
          {/* Top Bar: hide small logo on Slide 1 so brand hero stays clean */}
          <View style={styles.header}>
            {isFirstStep ? (
              <View style={styles.headerSpacer} />
            ) : (
              <BrandLogo size={30} subtitle="Solusi Laundry Modern" />
            )}

            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Masuk atau daftar akun PJLaundry"
                onPress={() => router.push("/auth")}
                style={({ pressed }) => [
                  styles.loginTouchTarget,
                  pressed && styles.pressedFade,
                ]}
              >
                <Text style={styles.loginText}>Masuk</Text>
              </Pressable>

              {!isLastStep ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Lewati pengenalan dan langsung ke katalog layanan"
                  onPress={handleSkip}
                  style={({ pressed }) => [
                    styles.skipTouchTarget,
                    pressed && styles.pressedFade,
                  ]}
                >
                  <View style={styles.skipButtonSurface}>
                    <Text style={styles.skipText}>Lewati</Text>
                  </View>
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Main Flexible Content Area (Always fills middle cleanly) */}
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollBody}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <OnboardingStep step={activeStep} isCompact={isCompact} />
          </ScrollView>

          {/* Bottom Footer (Always pinned neatly at bottom) */}
          <View
            style={[
              styles.footer,
              { paddingBottom: Math.max(insets.bottom + 16, 28) },
            ]}
          >
            <PaginationDots
              activeIndex={activeStepIndex}
              steps={ONBOARDING_STEPS}
              onSelectStep={handleSelectStep}
            />
            <OnboardingActions
              isFirstStep={isFirstStep}
              isLastStep={isLastStep}
              onContinue={handleContinue}
              onBack={handleBack}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  container: {
    flex: 1,
    width: "100%",
  },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: LAYOUT.screenPadding,
  },
  headerSpacer: {
    width: 1,
    height: 1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  loginTouchTarget: {
    minWidth: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 8,
  },
  loginText: {
    color: COLORS.brandBlueDark,
    fontSize: 14,
    fontWeight: "700",
  },
  skipTouchTarget: {
    minWidth: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    justifyContent: "center",
    alignItems: "flex-end",
  },
  skipButtonSurface: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    ...SHADOWS.subtle,
  },
  skipText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: "600",
  },
  pressedFade: {
    opacity: 0.72,
  },
  scrollView: {
    flex: 1,
    width: "100%",
  },
  scrollBody: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: LAYOUT.screenPadding,
    paddingVertical: 12,
  },
  footer: {
    width: "100%",
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: 10,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 14,
  },
});
