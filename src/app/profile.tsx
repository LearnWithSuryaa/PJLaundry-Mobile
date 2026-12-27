import * as Haptics from "expo-haptics";
import { Stack, useRouter, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  Bell,
  ChevronRight,
  Headphones,
  History,
  LogOut,
  MapPin,
  Plus,
  Trash2,
  UserRound,
  UserRoundPen,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import AppGlassHeader from "../components/common/AppGlassHeader";
import LiquidBackdrop from "../components/common/LiquidBackdrop";
import MainBottomNavigation from "../components/common/MainBottomNavigation";
import { useAuth } from "../features/auth/AuthProvider";
import {
  triggerHapticImpact,
  triggerHapticNotification,
} from "../features/device/deviceAccess";
import {
  addSavedAddress,
  getProfilePreferences,
  getSavedAddresses,
  removeSavedAddress,
  saveProfilePreferences,
  type SavedAddress,
} from "../features/profile/savedProfileStorage";
import {
  COLORS,
  LAYOUT,
  RADIUS,
  SHADOWS,
  SPACING,
  TOUCH_TARGET,
} from "../theme/tokens";

type FieldName = "fullName" | "phone" | "addressLabel" | "addressText";

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });
  const { session, isLoading, signOut } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [newAddressLabel, setNewAddressLabel] = useState("");
  const [newAddressText, setNewAddressText] = useState("");
  const [focusedField, setFocusedField] = useState<FieldName | null>(null);

  const user = session?.user;

  useEffect(() => {
    if (!user?.id) return;
    Promise.all([getProfilePreferences(user.id), getSavedAddresses(user.id)])
      .then(([prefs, addresses]) => {
        setFullName(prefs.fullName);
        setPhoneNumber(prefs.phoneNumber);
        setSavedAddresses(addresses);
      })
      .catch(() => undefined);
  }, [user?.id]);

  const handleSaveProfile = async () => {
    if (!user?.id) return;
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    setIsSavingProfile(true);
    try {
      await saveProfilePreferences(user.id, {
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
      });
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        "Profil Disimpan",
        "Nama dan nomor kontak berhasil diperbarui.",
      );
    } catch {
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Gagal Menyimpan", "Tidak dapat menyimpan profil saat ini.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleAddAddress = async () => {
    if (!user?.id) return;
    if (newAddressText.trim().length < 8) {
      Alert.alert(
        "Alamat Terlalu Pendek",
        "Masukkan alamat lengkap minimal 8 karakter.",
      );
      return;
    }
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    try {
    const updated = await addSavedAddress(
      user.id,
      newAddressLabel || "Rumah",
      newAddressText,
    );
    setSavedAddresses(updated);
    setNewAddressLabel("");
    setNewAddressText("");
    void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
    } catch {
      Alert.alert("Gagal Menyimpan", "Alamat belum tersimpan. Silakan coba lagi.");
    }
  };

  const handleRemoveAddress = async (addressId: string) => {
    if (!user?.id) return;
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    try {
      const updated = await removeSavedAddress(user.id, addressId);
      setSavedAddresses(updated);
    } catch {
      Alert.alert("Gagal Menghapus", "Alamat belum dihapus. Silakan coba lagi.");
    }
  };

  const handleOpenHelpCenter = () => {
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    Linking.openURL(
      "https://wa.me/6281234567890?text=Halo%20CS%20PJLaundry%2C%20saya%20butuh%20bantuan",
    ).catch(() => {
      Alert.alert(
        "Pusat Bantuan PJLaundry",
        "Hubungi Layanan Pelanggan kami di 0812-3456-7890 (08.00 - 21.00 WIB).",
      );
    });
  };
  const provider =
    user?.app_metadata?.provider === "email"
      ? "Email"
      : String(user?.app_metadata?.provider ?? "Supabase");

  const expiresAt = session?.expires_at
    ? new Date(session.expires_at * 1000).toLocaleString("id-ID")
    : "Tidak tersedia";

  const handleSignOut = async () => {
    setErrorMessage(null);
    setIsSigningOut(true);
    try {
      await signOut();
      router.replace("/auth");
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Logout gagal. Silakan coba lagi.",
      );
    } finally {
      setIsSigningOut(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.safeArea}>
        <Stack.Screen options={{ headerShown: false }} />
        <StatusBar style="dark" />
        <LiquidBackdrop variant="cool" idPrefix="profile-loading" />
        <AppGlassHeader
          title="Profil Akun"
          subtitle="Memuat informasi akun..."
          idPrefix="profile-header-loading"
        />
        <View style={styles.loadingState}>
          <ActivityIndicator color={COLORS.brandBlueDark} />
          <Text style={styles.loadingText}>Memuat akun...</Text>
        </View>
        <MainBottomNavigation />
      </View>
    );
  }

  if (!session || !user) return null;

  return (
    <View style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <LiquidBackdrop scrollY={scrollY} variant="cool" idPrefix="profile" />

      <AppGlassHeader
        title="Profil Akun"
        subtitle="Kelola alamat, notifikasi & sesi"
        scrollY={scrollY}
        idPrefix="profile-header"
      />

      <Animated.ScrollView
        style={styles.scroll}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 108 + insets.bottom },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Tinted Liquid-Glass Hero akun */}
        <View style={styles.accountHero}>
          <Svg
            width="100%"
            height="100%"
            style={StyleSheet.absoluteFill}
            preserveAspectRatio="none"
            pointerEvents="none"
          >
            <Defs>
              <LinearGradient id="profile-hero-tint" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#E6F4FE" stopOpacity="0.96" />
                <Stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.95" />
                <Stop offset="100%" stopColor="#FFF5DF" stopOpacity="0.95" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#profile-hero-tint)" />
          </Svg>
          <View style={styles.heroSpecular} pointerEvents="none" />
          <View style={styles.avatar}>
            <UserRound size={28} color={COLORS.brandBlueDark} strokeWidth={2.2} />
          </View>
          <View style={styles.accountIdentity}>
            <View style={styles.accountBadgeRow}>
              <Text style={styles.accountLabel}>Akun aktif</Text>
              <View style={styles.statusPill}>
                <View style={styles.statusDot} />
                <Text style={styles.statusPillText}>Terverifikasi</Text>
              </View>
            </View>
            <Text style={styles.email} numberOfLines={1}>
              {user.email ?? "Email tidak tersedia"}
            </Text>
          </View>
        </View>

        {/* Detail sesi */}
        <View style={styles.detailsCard}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Status</Text>
            <View style={styles.statusPill}>
              <View style={styles.statusDot} />
              <Text style={styles.statusPillText}>Sedang masuk</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Metode login</Text>
            <Text style={styles.detailValue}>{provider}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Sesi berakhir</Text>
            <Text style={styles.detailValueSmall}>{expiresAt}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.detailRowStacked}>
            <Text style={styles.detailLabel}>ID pengguna</Text>
            <Text selectable style={styles.detailValueId}>
              {user.id}
            </Text>
          </View>
        </View>

        {errorMessage ? (
          <View style={styles.errorMessage}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {/* Riwayat notifikasi */}
        <View style={styles.menuWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Buka riwayat notifikasi"
            onPress={() => router.push("/notification-reminder" as Href)}
            style={({ pressed }) => [pressed && styles.pressed]}
          >
            <View style={styles.menuCard}>
              <View style={styles.historyIcon}>
                <Bell size={20} color={COLORS.brandBlueDark} strokeWidth={2} />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Riwayat notifikasi</Text>
                <Text style={styles.menuSubtitle}>
                  Lihat pembaruan status pesanan dan notifikasi masuk
                </Text>
              </View>
              <ChevronRight
                size={18}
                color={COLORS.textSecondary}
                strokeWidth={2.2}
              />
            </View>
          </Pressable>
        </View>

        <View style={styles.menuWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Buka riwayat pesanan"
            onPress={() => router.push("/orders")}
            style={({ pressed }) => [pressed && styles.pressed]}
          >
            <View style={styles.menuCard}>
              <View style={styles.historyIcon}>
                <History
                  size={20}
                  color={COLORS.brandBlueDark}
                  strokeWidth={2}
                />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Riwayat pesanan</Text>
                <Text style={styles.menuSubtitle}>
                  Lihat pesanan aktif dan sebelumnya
                </Text>
              </View>
              <ChevronRight
                size={18}
                color={COLORS.textSecondary}
                strokeWidth={2.2}
              />
            </View>
          </Pressable>
        </View>

        {/* Edit profil kontak */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <View style={styles.sectionIconBadge}>
              <UserRoundPen
                size={15}
                color={COLORS.brandBlueDark}
                strokeWidth={2.2}
              />
            </View>
            <Text style={styles.sectionCardTitle}>Edit Profil Kontak</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Nama lengkap</Text>
            <TextInput
              style={[
                styles.profileInput,
                focusedField === "fullName" && styles.profileInputFocused,
              ]}
              value={fullName}
              onChangeText={setFullName}
              onFocus={() => setFocusedField("fullName")}
              onBlur={() => setFocusedField(null)}
              placeholder="Nama lengkap"
              placeholderTextColor={COLORS.textDisabled}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Nomor WhatsApp / Telepon</Text>
            <TextInput
              style={[
                styles.profileInput,
                focusedField === "phone" && styles.profileInputFocused,
              ]}
              value={phoneNumber}
              onChangeText={setPhoneNumber}
              onFocus={() => setFocusedField("phone")}
              onBlur={() => setFocusedField(null)}
              placeholder="Nomor aktif"
              placeholderTextColor={COLORS.textDisabled}
              keyboardType="phone-pad"
            />
          </View>

          <View style={styles.actionWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Simpan profil"
              disabled={isSavingProfile}
              onPress={handleSaveProfile}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <View
                style={[
                  styles.primaryActionSurface,
                  isSavingProfile && styles.disabled,
                ]}
              >
                <Text style={styles.primaryActionText}>
                  {isSavingProfile ? "Menyimpan..." : "Simpan Profil"}
                </Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* Alamat tersimpan */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <View style={styles.sectionIconBadge}>
              <MapPin
                size={15}
                color={COLORS.brandBlueDark}
                strokeWidth={2.2}
              />
            </View>
            <Text style={styles.sectionCardTitle}>Alamat Tersimpan</Text>
          </View>

          {savedAddresses.length === 0 ? (
            <Text style={styles.emptyAddressText}>
              Belum ada alamat tersimpan. Tambahkan alamat penjemputan di bawah.
            </Text>
          ) : (
            savedAddresses.map((item) => (
              <View key={item.id} style={styles.savedAddressItem}>
                <View style={styles.savedAddressInfo}>
                  <Text style={styles.savedAddressLabel}>{item.label}</Text>
                  <Text style={styles.savedAddressText} numberOfLines={2}>
                    {item.address}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Hapus alamat ${item.label}`}
                  hitSlop={6}
                  onPress={() => handleRemoveAddress(item.id)}
                  style={({ pressed }) => [pressed && styles.pressed]}
                >
                  <View style={styles.deleteAddressSurface}>
                    <Trash2 size={16} color={COLORS.error} strokeWidth={2} />
                  </View>
                </Pressable>
              </View>
            ))
          )}

          <View style={styles.addressForm}>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Label alamat</Text>
              <TextInput
                style={[
                  styles.profileInput,
                  focusedField === "addressLabel" && styles.profileInputFocused,
                ]}
                value={newAddressLabel}
                onChangeText={setNewAddressLabel}
                onFocus={() => setFocusedField("addressLabel")}
                onBlur={() => setFocusedField(null)}
                placeholder="Contoh: Rumah, Kos, Kantor"
                placeholderTextColor={COLORS.textDisabled}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Alamat lengkap</Text>
              <TextInput
                style={[
                  styles.profileInput,
                  focusedField === "addressText" && styles.profileInputFocused,
                ]}
                value={newAddressText}
                onChangeText={setNewAddressText}
                onFocus={() => setFocusedField("addressText")}
                onBlur={() => setFocusedField(null)}
                placeholder="Alamat lengkap penjemputan..."
                placeholderTextColor={COLORS.textDisabled}
              />
            </View>
          </View>

          <View style={styles.actionWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tambah alamat"
              onPress={handleAddAddress}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <View style={styles.secondaryActionSurface}>
                <Plus
                  size={16}
                  color={COLORS.brandBlueDark}
                  strokeWidth={2.4}
                />
                <Text style={styles.secondaryActionText}>Tambah Alamat</Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* Pusat bantuan */}
        <View style={styles.menuWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hubungi Pusat Bantuan PJLaundry"
            onPress={handleOpenHelpCenter}
            style={({ pressed }) => [pressed && styles.pressed]}
          >
            <View style={styles.menuCard}>
              <View style={styles.helpIcon}>
                <Headphones
                  size={20}
                  color={COLORS.textOnWarm}
                  strokeWidth={2}
                />
              </View>
              <View style={styles.menuTextContainer}>
                <Text style={styles.menuTitle}>Pusat Bantuan & CS</Text>
                <Text style={styles.menuSubtitle}>
                  Hubungi tim PJLaundry via WhatsApp
                </Text>
              </View>
              <ChevronRight
                size={18}
                color={COLORS.textSecondary}
                strokeWidth={2.2}
              />
            </View>
          </Pressable>
        </View>

        {/* Keluar */}
        <View style={styles.logoutWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Keluar dari akun"
            disabled={isSigningOut}
            onPress={handleSignOut}
            style={({ pressed }) => [pressed && styles.pressed]}
          >
            <View
              style={[styles.logoutSurface, isSigningOut && styles.disabled]}
            >
              {isSigningOut ? (
                <ActivityIndicator color={COLORS.error} />
              ) : (
                <>
                  <LogOut size={19} color={COLORS.error} strokeWidth={2.2} />
                  <Text style={styles.logoutText}>Keluar</Text>
                </>
              )}
            </View>
          </Pressable>
        </View>
      </Animated.ScrollView>

      <MainBottomNavigation scrollY={scrollY} />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },

  /* Header */
  header: {
    minHeight: LAYOUT.headerHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: LAYOUT.screenPadding,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.glassBorder,
    backgroundColor: COLORS.glassSurface,
    overflow: "hidden",
  },
  headerSpecular: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 1.5,
    backgroundColor: COLORS.glassHighlight,
  },
  scroll: {
    flex: 1,
  },
  iconButtonSurface: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  headerSpacer: {
    width: TOUCH_TARGET.min,
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.2,
  },

  /* Konten */
  content: {
    width: "100%",
    flexGrow: 1,
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING["2xl"],
  },

  /* Hero */
  accountHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.base,
    marginBottom: SPACING.lg,
    padding: SPACING.base,
    borderRadius: 20,
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1.2,
    borderColor: COLORS.glassBorder,
    overflow: "hidden",
    ...SHADOWS.card,
  },
  heroSpecular: {
    position: "absolute",
    top: 0,
    left: 16,
    right: 16,
    height: 1.5,
    backgroundColor: COLORS.glassHighlight,
  },
  accountBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1.5,
    borderColor: COLORS.brandBlue,
    ...SHADOWS.subtle,
  },
  accountIdentity: {
    flex: 1,
    minWidth: 0,
  },
  accountLabel: {
    color: COLORS.brandBlueDark,
    fontSize: 12.5,
    fontWeight: "700",
    marginBottom: 2,
  },
  email: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.2,
  },

  /* Detail sesi */
  detailsCard: {
    backgroundColor: COLORS.surfaceCard,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    paddingHorizontal: SPACING.base,
    ...SHADOWS.card,
  },
  detailRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  detailRowStacked: {
    paddingVertical: SPACING.md,
    gap: 4,
  },
  detailLabel: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: "500",
  },
  detailValue: {
    flexShrink: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "right",
  },
  detailValueSmall: {
    flexShrink: 1,
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: "500",
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  detailValueId: {
    color: COLORS.textPrimary,
    fontSize: 12,
    lineHeight: 17,
    fontVariant: ["tabular-nums"],
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderDefault,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.successSurface,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.success,
  },
  statusPillText: {
    color: COLORS.success,
    fontSize: 12,
    fontWeight: "700",
  },

  errorMessage: {
    marginTop: SPACING.base,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.errorSurface,
    padding: SPACING.base,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 13,
    lineHeight: 19,
  },

  /* Menu (riwayat, bantuan) */
  menuWrap: {
    marginTop: SPACING.base,
  },
  menuCard: {
    minHeight: 72,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    backgroundColor: COLORS.surfacePrimary,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.base,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
    ...SHADOWS.subtle,
  },
  menuTextContainer: {
    flex: 1,
    minWidth: 0,
  },
  menuTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  menuSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  historyIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.brandBlueSoft,
  },
  helpIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.brandOrangeSoft,
  },

  /* Section card */
  sectionCard: {
    marginTop: SPACING.base,
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    gap: SPACING.md,
    ...SHADOWS.subtle,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  sectionIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.brandBlueSoft,
  },
  sectionCardTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },

  /* Form */
  field: {
    gap: 6,
  },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  profileInput: {
    minHeight: 46,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1.5, // sama di semua state -> tanpa layout shift
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.input,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  profileInputFocused: {
    borderColor: COLORS.brandBlue,
    backgroundColor: COLORS.surfacePrimary,
  },
  addressForm: {
    gap: SPACING.md,
  },
  actionWrap: {
    marginTop: SPACING.xs,
  },
  primaryActionSurface: {
    minHeight: 46,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlue,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: COLORS.brandBlueDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 2,
  },
  primaryActionText: {
    color: COLORS.textOnAccent,
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryActionSurface: {
    minHeight: 46,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlueSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  secondaryActionText: {
    color: COLORS.brandBlueDark,
    fontSize: 14,
    fontWeight: "700",
  },

  /* Alamat */
  emptyAddressText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  savedAddressItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.input,
    paddingVertical: SPACING.sm + 2,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
  },
  savedAddressInfo: {
    flex: 1,
    minWidth: 0,
  },
  savedAddressLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  savedAddressText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  deleteAddressSurface: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.errorSurface,
  },

  /* Logout */
  logoutWrap: {
    marginTop: SPACING.xl,
  },
  logoutSurface: {
    minHeight: LAYOUT.controlHeight,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    borderColor: COLORS.error,
    backgroundColor: COLORS.errorSurface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
  },
  logoutText: {
    color: COLORS.error,
    fontSize: 16,
    fontWeight: "700",
  },

  /* Loading & state */
  loadingState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    color: COLORS.textSecondary,
    marginTop: SPACING.sm,
  },
  pressed: {
    opacity: 0.75,
  },
  disabled: {
    opacity: 0.55,
  },
});
