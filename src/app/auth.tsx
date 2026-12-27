import { Stack, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ArrowLeft, Eye, EyeOff, Lock, Mail, Shirt } from "lucide-react-native";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import LiquidBackdrop from "../components/common/LiquidBackdrop";
import { useAuth } from "../features/auth/AuthProvider";
import {
  COLORS,
  LAYOUT,
  RADIUS,
  SHADOWS,
  SPACING,
  TOUCH_TARGET,
} from "../theme/tokens";

type AuthMode = "sign-in" | "sign-up";
type FieldName = "email" | "password" | "confirmPassword";

export default function AuthScreen() {
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const { configError, signIn, signUp } = useAuth();
  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<FieldName | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isSignIn = mode === "sign-in";
  const isSubmitDisabled = isSubmitting || Boolean(configError);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleSubmit = async () => {
    const normalizedEmail = email.trim();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!normalizedEmail || password.length < 6) {
      setErrorMessage("Masukkan email dan password minimal 6 karakter.");
      return;
    }

    if (mode === "sign-up" && password !== confirmPassword) {
      setErrorMessage("Konfirmasi password tidak sama.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "sign-in") {
        await signIn(normalizedEmail, password);
        router.replace((redirect || "/services") as Href);
        return;
      }

      const session = await signUp(normalizedEmail, password);
      if (session) {
        router.replace((redirect || "/services") as Href);
      } else {
        setSuccessMessage(
          "Akun berhasil dibuat. Periksa email untuk mengonfirmasi akun, lalu masuk.",
        );
      }
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Autentikasi gagal. Silakan coba lagi.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <LiquidBackdrop scrollY={scrollY} variant="cool" idPrefix="auth" />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Animated.ScrollView
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Tombol kembali */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali ke katalog layanan"
            hitSlop={8}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/services");
              }
            }}
            style={({ pressed }) => [
              styles.backTouch,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.backSurface}>
              <ArrowLeft
                size={14}
                color={COLORS.textSecondary}
                strokeWidth={2.4}
              />
              <Text style={styles.backButtonText}>Kembali</Text>
            </View>
          </Pressable>

          {/* Brand + judul */}
          <View style={styles.heading}>
            <View style={styles.logoBadge}>
              <Shirt size={26} color={COLORS.brandBlueDark} strokeWidth={2} />
            </View>
            <Text style={styles.brandName}>
              PJ<Text style={styles.brandNameAccent}>Laundry</Text>
            </Text>
            <Text style={styles.title}>
              {isSignIn ? "Masuk ke akunmu" : "Buat akun baru"}
            </Text>
            <Text style={styles.subtitle}>
              {isSignIn
                ? "Simpan pesanan dan lanjutkan transaksi laundry dengan aman."
                : "Daftar untuk membuat pesanan dan memantau laundrymu."}
            </Text>
          </View>

          {/* Kartu form */}
          <View style={styles.card}>
            <View style={styles.modeSwitcher}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tampilkan formulir masuk"
                accessibilityState={{ selected: isSignIn }}
                onPress={() => switchMode("sign-in")}
                style={styles.modeTouch}
              >
                <View
                  style={[
                    styles.modeSurface,
                    isSignIn && styles.modeSurfaceActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeButtonText,
                      isSignIn && styles.modeButtonTextActive,
                    ]}
                  >
                    Masuk
                  </Text>
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tampilkan formulir daftar"
                accessibilityState={{ selected: !isSignIn }}
                onPress={() => switchMode("sign-up")}
                style={styles.modeTouch}
              >
                <View
                  style={[
                    styles.modeSurface,
                    !isSignIn && styles.modeSurfaceActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.modeButtonText,
                      !isSignIn && styles.modeButtonTextActive,
                    ]}
                  >
                    Daftar
                  </Text>
                </View>
              </Pressable>
            </View>

            {configError ? (
              <View style={styles.messageError}>
                <Text style={styles.messageText}>{configError}</Text>
              </View>
            ) : null}

            <View style={styles.form}>
              <View style={styles.field}>
                <Text style={styles.label}>Email</Text>
                <View
                  style={[
                    styles.inputWrap,
                    focusedField === "email" && styles.inputWrapFocused,
                  ]}
                >
                  <Mail
                    size={17}
                    color={
                      focusedField === "email"
                        ? COLORS.brandBlueDark
                        : COLORS.textSecondary
                    }
                    strokeWidth={2}
                  />
                  <TextInput
                    accessibilityLabel="Email"
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    onBlur={() => setFocusedField(null)}
                    onChangeText={setEmail}
                    onFocus={() => setFocusedField("email")}
                    placeholder="email@example.com"
                    placeholderTextColor={COLORS.textDisabled}
                    style={styles.input}
                    value={email}
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Password</Text>
                <View
                  style={[
                    styles.inputWrap,
                    focusedField === "password" && styles.inputWrapFocused,
                  ]}
                >
                  <Lock
                    size={17}
                    color={
                      focusedField === "password"
                        ? COLORS.brandBlueDark
                        : COLORS.textSecondary
                    }
                    strokeWidth={2}
                  />
                  <TextInput
                    accessibilityLabel="Password"
                    autoCapitalize="none"
                    autoComplete={isSignIn ? "password" : "new-password"}
                    onBlur={() => setFocusedField(null)}
                    onChangeText={setPassword}
                    onFocus={() => setFocusedField("password")}
                    placeholder="Minimal 6 karakter"
                    placeholderTextColor={COLORS.textDisabled}
                    secureTextEntry={!showPassword}
                    style={styles.input}
                    value={password}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword
                        ? "Sembunyikan password"
                        : "Tampilkan password"
                    }
                    hitSlop={8}
                    onPress={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? (
                      <EyeOff
                        size={18}
                        color={COLORS.textSecondary}
                        strokeWidth={2}
                      />
                    ) : (
                      <Eye
                        size={18}
                        color={COLORS.textSecondary}
                        strokeWidth={2}
                      />
                    )}
                  </Pressable>
                </View>
              </View>

              {!isSignIn ? (
                <View style={styles.field}>
                  <Text style={styles.label}>Konfirmasi password</Text>
                  <View
                    style={[
                      styles.inputWrap,
                      focusedField === "confirmPassword" &&
                        styles.inputWrapFocused,
                    ]}
                  >
                    <Lock
                      size={17}
                      color={
                        focusedField === "confirmPassword"
                          ? COLORS.brandBlueDark
                          : COLORS.textSecondary
                      }
                      strokeWidth={2}
                    />
                    <TextInput
                      accessibilityLabel="Konfirmasi password"
                      autoCapitalize="none"
                      autoComplete="new-password"
                      onBlur={() => setFocusedField(null)}
                      onChangeText={setConfirmPassword}
                      onFocus={() => setFocusedField("confirmPassword")}
                      placeholder="Ulangi password"
                      placeholderTextColor={COLORS.textDisabled}
                      secureTextEntry={!showPassword}
                      style={styles.input}
                      value={confirmPassword}
                    />
                  </View>
                </View>
              ) : null}
            </View>

            {errorMessage ? (
              <View style={styles.messageError}>
                <Text style={styles.messageText}>{errorMessage}</Text>
              </View>
            ) : null}
            {successMessage ? (
              <View style={styles.messageSuccess}>
                <Text style={styles.messageSuccessText}>{successMessage}</Text>
              </View>
            ) : null}

            <View style={styles.submitWrap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isSignIn ? "Masuk ke akun" : "Daftar akun baru"
                }
                disabled={isSubmitDisabled}
                onPress={handleSubmit}
                style={({ pressed }) => [pressed && styles.pressed]}
              >
                <View
                  style={[
                    styles.submitSurface,
                    isSubmitDisabled && styles.disabled,
                  ]}
                >
                  <Text style={styles.submitButtonText}>
                    {isSubmitting
                      ? "Memproses..."
                      : isSignIn
                        ? "Masuk"
                        : "Daftar"}
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>

          {/* Tautan ganti mode */}
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>
              {isSignIn ? "Belum punya akun?" : "Sudah punya akun?"}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isSignIn
                  ? "Pindah ke formulir daftar"
                  : "Pindah ke formulir masuk"
              }
              hitSlop={8}
              onPress={() => switchMode(isSignIn ? "sign-up" : "sign-in")}
            >
              <Text style={styles.footerLink}>
                {isSignIn ? "Daftar" : "Masuk"}
              </Text>
            </Pressable>
          </View>
        </Animated.ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bgPrimary },
  container: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
  },

  backTouch: {
    alignSelf: "flex-start",
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
  },
  backSurface: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  backButtonText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: "600",
  },

  heading: {
    alignItems: "center",
    marginTop: SPACING.base,
    marginBottom: SPACING.xl,
  },
  logoBadge: {
    width: 62,
    height: 62,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1.5,
    borderColor: COLORS.brandBlue,
    ...SHADOWS.card,
  },
  brandName: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.3,
    marginTop: SPACING.sm + 2,
  },
  brandNameAccent: {
    color: COLORS.brandBlueDark,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.4,
    marginTop: SPACING.base,
    textAlign: "center",
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 6,
    paddingHorizontal: SPACING.base,
    textAlign: "center",
  },

  card: {
    backgroundColor: COLORS.surfaceCard,
    borderRadius: RADIUS.card,
    borderWidth: 1.2,
    borderColor: COLORS.glassBorder,
    padding: SPACING.base + 2,
    ...SHADOWS.card,
  },

  modeSwitcher: {
    flexDirection: "row",
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.button,
    marginBottom: SPACING.lg,
    padding: 4,
  },
  modeTouch: {
    flex: 1,
  },
  modeSurface: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    borderRadius: RADIUS.button - 2,
  },
  modeSurfaceActive: {
    backgroundColor: COLORS.surfacePrimary,
    shadowColor: "#172033",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  modeButtonText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  modeButtonTextActive: {
    color: COLORS.brandBlueDark,
    fontWeight: "700",
  },

  form: { gap: SPACING.base },
  field: { gap: 6 },
  label: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: LAYOUT.controlHeight,
    paddingHorizontal: SPACING.base,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.input,
    borderWidth: 1.5, // sama di semua state -> tanpa layout shift
    borderColor: COLORS.borderDefault,
  },
  inputWrapFocused: {
    borderColor: COLORS.brandBlue,
    backgroundColor: COLORS.surfacePrimary,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: COLORS.textPrimary,
    fontSize: 15,
    paddingVertical: 10,
  },

  submitWrap: {
    marginTop: SPACING.xl + 4,
  },
  submitSurface: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: LAYOUT.controlHeight,
    backgroundColor: COLORS.brandBlue,
    borderRadius: RADIUS.button,
    shadowColor: COLORS.brandBlueDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
  },
  submitButtonText: {
    color: COLORS.textOnAccent,
    fontSize: 16,
    fontWeight: "700",
  },

  messageError: {
    backgroundColor: COLORS.errorSurface,
    borderRadius: RADIUS.input,
    marginTop: SPACING.base,
    padding: SPACING.base,
  },
  messageText: { color: COLORS.error, fontSize: 13, lineHeight: 19 },
  messageSuccess: {
    backgroundColor: COLORS.successSurface,
    borderRadius: RADIUS.input,
    marginTop: SPACING.base,
    padding: SPACING.base,
  },
  messageSuccessText: {
    color: COLORS.success,
    fontSize: 13,
    lineHeight: 19,
  },

  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: SPACING.lg,
  },
  footerText: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
  },
  footerLink: {
    color: COLORS.brandBlueDark,
    fontSize: 13.5,
    fontWeight: "700",
  },

  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
});
