import * as Notifications from "expo-notifications"; // #modul 6
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  Clock,
  Copy,
  RefreshCw,
  Send,
  Smartphone,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  registerForPushNotificationsAsync,
  scheduleLaundryReminderNotification,
  sendImmediateLaundryNotification,
  sendRemoteTestPushNotification,
} from "../features/notifications/notificationService"; // #modul 6
import { COLORS, RADIUS, SHADOWS, SPACING, TOUCH_TARGET } from "../theme/tokens";

export default function NotificationsDemoScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // #modul 6 - State token push, notifikasi terakhir, dan status pengiriman
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState<boolean>(true);
  const [copiedToken, setCopiedToken] = useState<boolean>(false);

  const [isSendingRemote, setIsSendingRemote] = useState<boolean>(false);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [lastNotification, setLastNotification] =
    useState<Notifications.Notification | null>(null);
  const [lastTappedRoute, setLastTappedRoute] = useState<string | null>(null);

  // #modul 6 - Mendaftarkan push token & memasang listener notifikasi di layar
  const loadPushToken = async () => {
    setIsRegistering(true);
    setTokenError(null);
    const result = await registerForPushNotificationsAsync();
    setExpoPushToken(result.token);
    setTokenError(result.error);
    setIsRegistering(false);
  };

  useEffect(() => {
    let active = true;
    registerForPushNotificationsAsync().then((result) => {
      if (!active) return;
      setExpoPushToken(result.token);
      setTokenError(result.error);
      setIsRegistering(false);
    });

    const receivedSub = Notifications.addNotificationReceivedListener((notif) => {
      setLastNotification(notif);
    });

    const responseSub = Notifications.addNotificationResponseReceivedListener((res) => {
      const data = res.notification.request.content.data as { route?: string } | undefined;
      setLastTappedRoute(data?.route ?? "/notifications");
    });

    return () => {
      active = false;
      receivedSub.remove();
      responseSub.remove();
    };
  }, []);

  const handleCopyToken = async () => {
    if (!expoPushToken) return;
    await Share.share({ message: expoPushToken });
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  // #modul 6 - Kirim pemberitahuan lokal instan 
  const handleSendLocalNow = async () => {
    setActionError(null);
    try {
      await sendImmediateLaundryNotification(
        "Pesanan Cucian Diterima",
        "Kurir PJLaundry sedang menuju lokasi Anda. Ketuk untuk melacak.",
        "/order/tracking"
      );
      setActionStatus("Notifikasi lokal instan berhasil dikirim.");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Gagal mengirim notifikasi lokal.");
    }
  };

  // #modul 6 - Jadwalkan pemberitahuan lokal 5 detik ke depan
  const handleSchedule5Seconds = async () => {
    setActionError(null);
    try {
      await scheduleLaundryReminderNotification(
        5,
        "Pengingat Cucian (Terjadwal 5 Detik)",
        "Cucian Anda siap diproses! Ketuk untuk membuka pemantauan status.",
        "/order/tracking"
      );
      setActionStatus("Notifikasi terjadwal akan muncul dalam 5 detik.");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Gagal menjadwalkan notifikasi.");
    }
  };

  // #modul 6 - Pengujian push jarak jauh via Expo Push Service
  const handleSendRemotePush = async () => {
    if (!expoPushToken) {
      setActionError("Expo Push Token belum tersedia untuk pengujian jarak jauh.");
      return;
    }

    setIsSendingRemote(true);
    setActionError(null);
    setActionStatus(null);
    try {
      const res = await sendRemoteTestPushNotification(expoPushToken);
      setActionStatus(res.message);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Gagal mengirim remote push.");
    } finally {
      setIsSendingRemote(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kembali"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/services"))}
          style={({ pressed }) => [styles.backTouch, pressed && styles.pressed]}
        >
          <ArrowLeft size={20} color={COLORS.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Pusat Notifikasi PJLaundry</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 32 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Pendaftaran Token Push */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Smartphone size={18} color={COLORS.brandBlueDark} />
            <Text style={styles.cardTitle}>Pendaftaran Token Push (5%)</Text>
          </View>
          <Text style={styles.cardDesc}>
            Token ini digunakan server Expo Push untuk mengirim notifikasi jarak jauh ke perangkat Anda.
          </Text>

          {isRegistering ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={COLORS.brandBlueDark} />
              <Text style={styles.loadingText}>Mendaftarkan Expo Push Token...</Text>
            </View>
          ) : expoPushToken ? (
            <View style={styles.tokenBox}>
              <Text style={styles.tokenText} selectable>
                {expoPushToken}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Salin Expo Push Token"
                onPress={handleCopyToken}
                style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}
              >
                {copiedToken ? (
                  <Check size={14} color={COLORS.success} />
                ) : (
                  <Copy size={14} color={COLORS.brandBlueDark} />
                )}
                <Text style={styles.smallButtonText}>
                  {copiedToken ? "Tersalin" : "Salin Token"}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>
                {tokenError || "Token tidak tersedia."}
              </Text>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Muat ulang pendaftaran token push"
            onPress={loadPushToken}
            disabled={isRegistering}
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
          >
            <RefreshCw size={15} color={COLORS.brandBlueDark} />
            <Text style={styles.secondaryButtonText}>Daftar Ulang Token</Text>
          </Pressable>
        </View>

        {/* 2. Pemberitahuan Lokal & Terjadwal */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <BellRing size={18} color={COLORS.brandBlueDark} />
            <Text style={styles.cardTitle}>Pemberitahuan Lokal & Terjadwal (5%)</Text>
          </View>
          <Text style={styles.cardDesc}>
            Ketuk notifikasi yang muncul untuk menguji perutean otomatis ke halaman pelacakan cucian.
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kirim notifikasi lokal sekarang"
            onPress={handleSendLocalNow}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          >
            <Bell size={16} color={COLORS.textOnAccent} />
            <Text style={styles.primaryButtonText}>Kirim Notifikasi Lokal Sekarang</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jadwalkan notifikasi 5 detik lagi"
            onPress={handleSchedule5Seconds}
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
          >
            <Clock size={16} color={COLORS.brandBlueDark} />
            <Text style={styles.secondaryButtonText}>Jadwalkan Pengingat (5 Detik)</Text>
          </Pressable>
        </View>

        {/* 3. Pengujian Push Jarak Jauh */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Send size={18} color={COLORS.brandBlueDark} />
            <Text style={styles.cardTitle}>Uji Push Jarak Jauh (10%)</Text>
          </View>
          <Text style={styles.cardDesc}>
            Mengirim permintaan HTTP POST ke Expo Push Service menggunakan token perangkat di atas.
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kirim uji push jarak jauh"
            onPress={handleSendRemotePush}
            disabled={isSendingRemote}
            style={({ pressed }) => [
              styles.primaryButton,
              isSendingRemote && styles.disabledButton,
              pressed && !isSendingRemote && styles.pressed,
            ]}
          >
            {isSendingRemote ? (
              <ActivityIndicator size="small" color={COLORS.textOnAccent} />
            ) : (
              <Send size={16} color={COLORS.textOnAccent} />
            )}
            <Text style={styles.primaryButtonText}>
              {isSendingRemote ? "Mengirim ke Expo Push..." : "Kirim Remote Push Test"}
            </Text>
          </Pressable>

          {actionStatus ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{actionStatus}</Text>
            </View>
          ) : null}

          {actionError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{actionError}</Text>
            </View>
          ) : null}
        </View>

        {/* 4. Penerima Pemberitahuan & Perutean Dalam Aplikasi */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Penerima & Perutean Notifikasi (10%)</Text>
          <Text style={styles.cardDesc}>
            Menampilkan notifikasi terakhir yang diterima listener saat aplikasi aktif.
          </Text>

          <View style={styles.infoBox}>
            <Text style={styles.infoLabel}>Judul Terakhir:</Text>
            <Text style={styles.infoValue}>
              {lastNotification?.request.content.title ?? "Belum ada notifikasi masuk"}
            </Text>
            <Text style={styles.infoLabel}>Isi Pesan:</Text>
            <Text style={styles.infoValue}>
              {lastNotification?.request.content.body ?? "-"}
            </Text>
            <Text style={styles.infoLabel}>Rute Tujuan Terakhir:</Text>
            <Text style={styles.infoValue}>
              {lastTappedRoute ??
                ((lastNotification?.request.content.data as { route?: string } | undefined)
                  ?.route ??
                  "-")}
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bgPrimary },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.base,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surfacePrimary,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDefault,
  },
  backTouch: {
    minWidth: TOUCH_TARGET.min,
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: { fontSize: 16, fontWeight: "700", color: COLORS.textPrimary },
  headerSpacer: { width: TOUCH_TARGET.min },
  content: { padding: SPACING.base, gap: SPACING.base },
  card: {
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    gap: 10,
    ...SHADOWS.subtle,
  },
  cardHeaderRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: "700", color: COLORS.textPrimary },
  cardDesc: { fontSize: 12.5, color: COLORS.textSecondary, lineHeight: 18 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  loadingText: { fontSize: 13, color: COLORS.textSecondary },
  tokenBox: {
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.input,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  tokenText: { fontSize: 12, color: COLORS.textPrimary, fontFamily: "monospace" },
  smallButton: {
    alignSelf: "flex-start",
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.brandBlueSoft,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  smallButtonText: { fontSize: 12, fontWeight: "600", color: COLORS.brandBlueDark },
  primaryButton: {
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlue,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  disabledButton: { opacity: 0.7 },
  primaryButtonText: { fontSize: 13.5, fontWeight: "700", color: COLORS.textOnAccent },
  secondaryButton: {
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlueSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  secondaryButtonText: { fontSize: 13, fontWeight: "600", color: COLORS.brandBlueDark },
  successBox: {
    backgroundColor: COLORS.successSurface,
    padding: 10,
    borderRadius: RADIUS.input,
  },
  successText: { fontSize: 12.5, color: COLORS.success, fontWeight: "500" },
  errorBox: {
    backgroundColor: COLORS.errorSurface,
    padding: 10,
    borderRadius: RADIUS.input,
  },
  errorText: { fontSize: 12.5, color: COLORS.error },
  infoBox: {
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.input,
    padding: 12,
    gap: 4,
  },
  infoLabel: { fontSize: 11.5, color: COLORS.textSecondary, marginTop: 4 },
  infoValue: { fontSize: 13, fontWeight: "600", color: COLORS.textPrimary },
  pressed: { opacity: 0.75 },
});
