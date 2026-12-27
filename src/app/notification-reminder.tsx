import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  Repeat,
  Send,
  Trash2,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { useAuth } from "../features/auth/AuthProvider";
import {
  cancelScheduledReminder,
  getScheduledReminders,
  scheduleDailyLaundryReminder,
  scheduleDatedLaundryReminder,
  scheduleQuickPickupReminder,
  sendInstantOrderNotification,
  type ScheduledReminderItem,
} from "../features/device/notifications";
import {
  getMyOrders,
  type OrderApiItem,
} from "../features/services/servicesApi";
import { COLORS, LAYOUT, RADIUS, SPACING, TOUCH_TARGET } from "../theme/tokens";

type Action = "instant" | "seconds" | "daily" | "cancel";
type ScheduleMode = "daily" | "date";

const DELAY_PRESETS = [
  { label: "5 dtk", value: "5" },
  { label: "30 dtk", value: "30" },
  { label: "1 mnt", value: "60" },
  { label: "15 mnt", value: "900" },
] as const;

const buildUpcomingDays = () => {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(base);
    date.setDate(base.getDate() + offset);
    const dayName =
      offset === 0
        ? "Hari ini"
        : offset === 1
          ? "Besok"
          : date.toLocaleDateString("id-ID", { weekday: "short" });
    const dateLabel = date.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
    });
    return {
      key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
      dayName,
      dateLabel,
      date,
    };
  });
};

const formatDateTimePreview = (date: Date) =>
  date.toLocaleString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const digitsOnly = (set: (value: string) => void) => (value: string) =>
  set(value.replace(/\D/g, ""));

function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={COLORS.textDisabled}
        style={styles.input}
        returnKeyType="done"
        {...props}
      />
    </View>
  );
}

function ActionButton({
  label,
  icon: Icon,
  onPress,
  disabled,
  primary,
}: {
  label: string;
  icon: typeof Send;
  onPress: () => void;
  disabled: boolean;
  primary?: boolean;
}) {
  const color = primary ? COLORS.textOnAccent : COLORS.brandBlueDark;
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}>
      {({ pressed }) => (
        <View
          style={[
            styles.button,
            primary && styles.buttonPrimary,
            pressed && styles.pressed,
            disabled && styles.disabled,
          ]}
        >
          <Icon size={18} color={color} />
          <Text style={[styles.buttonText, { color }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export default function NotificationReminderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [orderNumber, setOrderNumber] = useState("");
  const [orderError, setOrderError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState("5");
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>("date");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const upcomingDays = useMemo(() => buildUpcomingDays(), []);
  const [selectedDayKey, setSelectedDayKey] = useState(
    () => buildUpcomingDays()[0].key,
  );
  const [dailyHour, setDailyHour] = useState(() => {
    const next = new Date(Date.now() + 2 * 60 * 1000);
    return String(next.getHours());
  });
  const [dailyMinute, setDailyMinute] = useState(() => {
    const next = new Date(Date.now() + 2 * 60 * 1000);
    return String(next.getMinutes());
  });
  const [reminders, setReminders] = useState<ScheduledReminderItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeAction, setActiveAction] = useState<Action | null>(null);
  const isBusy = activeAction !== null;

  const refreshReminders = useCallback(async () => {
    try {
      setReminders(await getScheduledReminders());
    } catch {
      setReminders([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    getScheduledReminders()
      .then((items) => {
        if (active) setReminders(items);
      })
      .catch(() => {
        if (active) setReminders([]);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const runAction = async (
    action: Action,
    failTitle: string,
    task: () => Promise<void>,
  ) => {
    Keyboard.dismiss();
    setActiveAction(action);
    try {
      await task();
    } catch (error) {
      Alert.alert(
        failTitle,
        error instanceof Error ? error.message : "Coba lagi nanti.",
      );
    } finally {
      setActiveAction(null);
    }
  };

  const requireOrderNumber = () => {
    const trimmed = orderNumber.trim();
    if (!trimmed) {
      setOrderError("Nomor pesanan wajib diisi.");
      Alert.alert(
        "Nomor pesanan diperlukan",
        "Masukkan nomor pesanan untuk isi notifikasi.",
      );
      return "";
    }
    return trimmed;
  };

  const verifyExistingOrder = async (
    rawOrder: string,
  ): Promise<OrderApiItem> => {
    if (!session?.access_token) {
      const message = "Sesi login tidak ditemukan. Silakan masuk kembali.";
      setOrderError(message);
      throw new Error(message);
    }

    const orders = await getMyOrders(session.access_token);
    const normalizedInput = rawOrder.toLowerCase();
    const matched = orders.find(
      (order) =>
        order.order_number?.toLowerCase() === normalizedInput ||
        order.id.toLowerCase() === normalizedInput,
    );

    if (!matched) {
      const message = `Pesanan #${rawOrder} tidak ditemukan di riwayat pesanan Anda.`;
      setOrderError(message);
      throw new Error(message);
    }

    setOrderError(null);
    return matched;
  };

  const handleInstant = () => {
    const order = requireOrderNumber();
    if (!order) return;
    void runAction("instant", "Gagal mengirim notifikasi", async () => {
      const verifiedOrder = await verifyExistingOrder(order);
      const canonicalOrderNumber =
        verifiedOrder.order_number ?? verifiedOrder.id;
      await sendInstantOrderNotification(
        canonicalOrderNumber,
        undefined,
        verifiedOrder.status,
      );
      Alert.alert(
        "Notifikasi dikirim",
        `Notifikasi instan untuk pesanan #${canonicalOrderNumber} sudah dipicu.`,
      );
    });
  };

  const handleSchedule = () => {
    const order = requireOrderNumber();
    if (!order) return;
    const delay = Number(seconds);
    if (!Number.isInteger(delay) || delay < 5 || delay > 86400) {
      Alert.alert(
        "Waktu tidak valid",
        "Gunakan waktu antara 5 sampai 86400 detik (24 jam).",
      );
      return;
    }
    void runAction("seconds", "Pengingat gagal dijadwalkan", async () => {
      const verifiedOrder = await verifyExistingOrder(order);
      const canonicalOrderNumber =
        verifiedOrder.order_number ?? verifiedOrder.id;
      await scheduleQuickPickupReminder(
        canonicalOrderNumber,
        delay,
        verifiedOrder.status,
      );
      await refreshReminders();
    });
  };

  const schedulePreview = useMemo(() => {
    const hour = Number(dailyHour);
    const minute = Number(dailyMinute);
    if (
      !dailyHour ||
      !dailyMinute ||
      !Number.isInteger(hour) ||
      !Number.isInteger(minute) ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59
    ) {
      return {
        date: null as Date | null,
        isPast: false,
        text: "Masukkan jam 0–23 dan menit 0–59.",
      };
    }

    if (scheduleMode === "daily") {
      const next = new Date(nowMs);
      next.setHours(hour, minute, 0, 0);
      const rolledToTomorrow = next.getTime() <= nowMs;
      if (rolledToTomorrow) next.setDate(next.getDate() + 1);
      return {
        date: next,
        isPast: false,
        text: rolledToTomorrow
          ? `Jam hari ini sudah lewat. Pengingat pertama: ${formatDateTimePreview(next)}.`
          : `Pengingat pertama: ${formatDateTimePreview(next)} (berulang tiap hari).`,
      };
    }

    const chosenDay =
      upcomingDays.find((day) => day.key === selectedDayKey) ?? upcomingDays[0];
    const target = new Date(chosenDay.date);
    target.setHours(hour, minute, 0, 0);
    const isPast = target.getTime() <= nowMs;
    return {
      date: target,
      isPast,
      text: isPast
        ? `Waktu ${formatDateTimePreview(target)} sudah lewat. Pilih jam atau tanggal berikutnya.`
        : `Dijadwalkan tepat pada: ${formatDateTimePreview(target)}.`,
    };
  }, [
    dailyHour,
    dailyMinute,
    nowMs,
    scheduleMode,
    selectedDayKey,
    upcomingDays,
  ]);

  const handleScheduleDaily = () => {
    const hour = Number(dailyHour);
    const minute = Number(dailyMinute);
    // Number("") bernilai 0, jadi input kosong harus ditolak lebih dulu
    if (
      !dailyHour ||
      !dailyMinute ||
      !Number.isInteger(hour) ||
      !Number.isInteger(minute) ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59
    ) {
      Alert.alert(
        "Jam tidak valid",
        "Masukkan jam 0 sampai 23 dan menit 0 sampai 59.",
      );
      return;
    }

    if (scheduleMode === "date") {
      if (!schedulePreview.date || schedulePreview.isPast) {
        Alert.alert(
          "Waktu sudah lewat",
          "Pilih tanggal atau jam di masa depan agar notifikasi dapat terkirim.",
        );
        return;
      }
      const targetDate = schedulePreview.date;
      void runAction("daily", "Pengingat jadwal gagal", async () => {
        const result = await scheduleDatedLaundryReminder(targetDate);
        await refreshReminders();
        Alert.alert(
          "Pengingat terjadwal aktif",
          `Notifikasi akan dikirim pada ${formatDateTimePreview(result.nextTriggerDate)}.`,
        );
      });
      return;
    }

    void runAction("daily", "Pengingat harian gagal", async () => {
      const result = await scheduleDailyLaundryReminder(hour, minute);
      await refreshReminders();
      Alert.alert(
        "Pengingat harian aktif",
        `Berulang tiap hari. Pengingat pertama: ${formatDateTimePreview(result.nextTriggerDate)}.`,
      );
    });
  };

  const handleCancelOne = (id: string) =>
    void runAction("cancel", "Gagal membatalkan", async () => {
      await cancelScheduledReminder(id);
      await refreshReminders();
    });

  const cancelAll = () =>
    void runAction("cancel", "Gagal membatalkan", async () => {
      await Promise.all(
        reminders.map((item) => cancelScheduledReminder(item.id)),
      );
      await refreshReminders();
      Alert.alert(
        "Pengingat dibatalkan",
        "Semua pengingat lokal PJLaundry sudah dibatalkan.",
      );
    });

  const confirmCancelAll = () =>
    Alert.alert("Batalkan semua pengingat?", "Semua jadwal akan dihapus.", [
      { text: "Kembali", style: "cancel" },
      { text: "Batalkan semua", style: "destructive", onPress: cancelAll },
    ]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <StatusBar style="dark" />
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kembali ke profil"
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <ArrowLeft size={20} color={COLORS.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Pengingat Lokal</Text>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + SPACING["2xl"] },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.intro}>
            <View style={styles.iconSurface}>
              <Bell size={22} color={COLORS.brandBlueDark} />
            </View>
            <Text style={styles.title}>Ingat jadwal laundry</Text>
            <Text style={styles.detail}>
              Uji notifikasi instan, atur pengingat penjemputan, atau jadwalkan
              alarm harian langsung di perangkat ini tanpa koneksi backend.
            </Text>
          </View>

          <View style={styles.card}>
            <Field
              label="Nomor pesanan"
              value={orderNumber}
              onChangeText={(value) => {
                setOrderNumber(value);
                if (orderError) setOrderError(null);
              }}
              placeholder="Contoh: PJ-102"
              autoCapitalize="characters"
              autoCorrect={false}
            />
            {orderError ? (
              <Text style={styles.errorText}>{orderError}</Text>
            ) : null}
            <ActionButton
              label={
                activeAction === "instant"
                  ? "Mengirim..."
                  : "Tes notifikasi instan"
              }
              icon={Send}
              onPress={handleInstant}
              disabled={isBusy}
            />
            <View style={styles.divider} />
            <Field
              label="Jadwalkan dalam (detik)"
              value={seconds}
              onChangeText={digitsOnly(setSeconds)}
              placeholder="5"
              keyboardType="number-pad"
              maxLength={5}
              selectTextOnFocus
            />
            <View style={styles.row}>
              {DELAY_PRESETS.map((preset) => (
                <Pressable
                  key={preset.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: seconds === preset.value }}
                  onPress={() => setSeconds(preset.value)}
                  style={[
                    styles.chip,
                    seconds === preset.value && styles.chipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      seconds === preset.value && styles.chipTextActive,
                    ]}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <ActionButton
              label={
                activeAction === "seconds"
                  ? "Menjadwalkan..."
                  : "Jadwalkan pengingat"
              }
              icon={CalendarClock}
              onPress={handleSchedule}
              disabled={isBusy}
              primary
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Jadwal & pengingat harian</Text>
            <Text style={styles.detail}>
              Pilih tanggal spesifik atau pengingat berulang setiap hari dengan
              mode alarm tepat waktu.
            </Text>
            <View style={styles.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: scheduleMode === "date" }}
                onPress={() => setScheduleMode("date")}
                style={[
                  styles.chip,
                  scheduleMode === "date" && styles.chipActive,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    scheduleMode === "date" && styles.chipTextActive,
                  ]}
                >
                  Pilih tanggal
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: scheduleMode === "daily" }}
                onPress={() => setScheduleMode("daily")}
                style={[
                  styles.chip,
                  scheduleMode === "daily" && styles.chipActive,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    scheduleMode === "daily" && styles.chipTextActive,
                  ]}
                >
                  Setiap hari
                </Text>
              </Pressable>
            </View>

            {scheduleMode === "date" ? (
              <View style={styles.field}>
                <Text style={styles.label}>Hari & tanggal</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.dateScroll}
                >
                  {upcomingDays.map((day) => {
                    const selected = day.key === selectedDayKey;
                    return (
                      <Pressable
                        key={day.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setSelectedDayKey(day.key)}
                        style={[styles.dateChip, selected && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.dateChipDay,
                            selected && styles.chipTextActive,
                          ]}
                        >
                          {day.dayName}
                        </Text>
                        <Text
                          style={[
                            styles.dateChipSub,
                            selected && styles.chipTextActive,
                          ]}
                        >
                          {day.dateLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <View style={styles.row}>
              <View style={styles.flex}>
                <Field
                  label="Jam (0–23)"
                  value={dailyHour}
                  onChangeText={digitsOnly(setDailyHour)}
                  keyboardType="number-pad"
                  maxLength={2}
                  selectTextOnFocus
                />
              </View>
              <View style={styles.flex}>
                <Field
                  label="Menit (0–59)"
                  value={dailyMinute}
                  onChangeText={digitsOnly(setDailyMinute)}
                  keyboardType="number-pad"
                  maxLength={2}
                  selectTextOnFocus
                />
              </View>
            </View>
            <Text
              style={schedulePreview.isPast ? styles.errorText : styles.detail}
            >
              {schedulePreview.text}
            </Text>
            <ActionButton
              label={
                activeAction === "daily"
                  ? "Menyimpan..."
                  : scheduleMode === "date"
                    ? "Jadwalkan tanggal & jam"
                    : "Aktifkan pengingat harian"
              }
              icon={Repeat}
              onPress={handleScheduleDaily}
              disabled={isBusy}
            />
          </View>

          <View style={styles.card}>
            <View style={styles.pendingHeader}>
              <View style={styles.pendingCopy}>
                <Text style={styles.sectionTitle}>Pengingat aktif</Text>
                <Text style={styles.detail}>
                  {isLoading
                    ? "Memuat daftar pengingat..."
                    : `${reminders.length} pengingat terjadwal di perangkat ini`}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Batalkan semua pengingat lokal"
                disabled={reminders.length === 0 || isBusy}
                onPress={confirmCancelAll}
                style={[
                  styles.cancelButton,
                  (reminders.length === 0 || isBusy) && styles.disabled,
                ]}
              >
                <Trash2 size={16} color={COLORS.error} />
                <Text style={styles.cancelText}>Batalkan semua</Text>
              </Pressable>
            </View>

            {isLoading ? (
              <ActivityIndicator color={COLORS.brandBlueDark} />
            ) : reminders.length === 0 ? (
              <Text style={styles.detail}>
                Belum ada pengingat terjadwal. Tambahkan lewat formulir di atas.
              </Text>
            ) : (
              reminders.map((item) => (
                <View key={item.id} style={styles.reminderRow}>
                  <View style={styles.reminderInfo}>
                    <Text style={styles.sectionTitle}>{item.title}</Text>
                    <Text style={styles.detail}>{item.body}</Text>
                    <Text style={styles.reminderMeta}>
                      {item.scheduleLabel
                        ? item.scheduleLabel
                        : item.kind === "daily-reminder"
                          ? "Berulang harian"
                          : item.kind === "date-reminder"
                            ? "Jadwal tanggal & jam"
                            : item.orderNumber
                              ? `Pesanan #${item.orderNumber}`
                              : "Pengingat sekali jalan"}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Batalkan ${item.title}`}
                    disabled={isBusy}
                    onPress={() => handleCancelOne(item.id)}
                    style={[styles.itemCancelButton, isBusy && styles.disabled]}
                  >
                    <Trash2 size={18} color={COLORS.error} />
                  </Pressable>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const center = { alignItems: "center", justifyContent: "center" } as const;
const outline = { borderWidth: 1, borderColor: COLORS.borderDefault } as const;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: COLORS.bgPrimary },
  header: {
    minHeight: LAYOUT.headerHeight,
    paddingHorizontal: SPACING.base,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    ...center,
    ...outline,
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    borderRadius: 14,
    backgroundColor: COLORS.surfacePrimary,
  },
  headerTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: "700" },
  headerSpacer: { width: TOUCH_TARGET.min },
  content: {
    paddingHorizontal: SPACING.base,
    paddingTop: SPACING.lg,
    gap: SPACING.lg,
  },
  intro: { gap: SPACING.sm },
  iconSurface: {
    ...center,
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: COLORS.brandBlueSoft,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 25,
    lineHeight: 31,
    fontWeight: "800",
  },
  detail: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 19 },
  errorText: { color: COLORS.error, fontSize: 12, lineHeight: 17 },
  card: {
    ...outline,
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    gap: SPACING.md,
  },
  sectionTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },
  field: { gap: 7 },
  label: { color: COLORS.textPrimary, fontSize: 13, fontWeight: "700" },
  input: {
    ...outline,
    minHeight: 52,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.bgPrimary,
    paddingHorizontal: SPACING.md,
    color: COLORS.textPrimary,
    fontSize: 16,
  },
  button: {
    ...center,
    minHeight: 50,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlueSoft,
    flexDirection: "row",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.base,
  },
  buttonPrimary: { backgroundColor: COLORS.brandBlueDark },
  buttonText: { fontSize: 14, fontWeight: "700" },
  divider: { height: 1, backgroundColor: COLORS.borderDefault },
  row: { flexDirection: "row", gap: SPACING.sm },
  chip: {
    ...center,
    ...outline,
    flex: 1,
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.button,
  },
  chipActive: {
    backgroundColor: COLORS.brandBlueDark,
    borderColor: COLORS.brandBlueDark,
  },
  chipText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: "700" },
  chipTextActive: { color: COLORS.textOnAccent },
  dateScroll: { gap: SPACING.sm, paddingVertical: 2 },
  dateChip: {
    ...center,
    ...outline,
    minWidth: 78,
    minHeight: 54,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.bgPrimary,
  },
  dateChipDay: { color: COLORS.textPrimary, fontSize: 12, fontWeight: "700" },
  dateChipSub: { color: COLORS.textSecondary, fontSize: 11, fontWeight: "600" },
  pendingHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.md,
  },
  pendingCopy: { flexGrow: 1, flexBasis: 180, gap: 4 },
  cancelButton: {
    ...center,
    minHeight: TOUCH_TARGET.min,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.errorSurface,
  },
  cancelText: { color: COLORS.error, fontSize: 13, fontWeight: "700" },
  reminderRow: {
    ...outline,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.bgPrimary,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  reminderInfo: { flex: 1, minWidth: 0, gap: 2 },
  reminderMeta: {
    color: COLORS.brandBlueDark,
    fontSize: 12,
    fontWeight: "600",
  },
  itemCancelButton: {
    ...center,
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.errorSurface,
  },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.5 },
});
