import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

import { registerPushToken } from "../services/servicesApi";
import { appendNotificationHistory } from "./notificationHistory";

export const ORDER_UPDATES_CHANNEL_ID = "order-updates";
export const PICKUP_REMINDERS_CHANNEL_ID = "pickup-reminders";

export interface ScheduledReminderItem {
  id: string;
  title: string;
  body: string;
  orderNumber?: string;
  kind: "pickup-reminder" | "daily-reminder" | "date-reminder";
  scheduleLabel?: string;
}

const formatIndonesianDateTime = (date: Date) =>
  date.toLocaleString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

async function ensureAndroidChannel(
  channelId: string,
  name: string,
  importance: AndroidImportance,
): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(channelId, {
    name,
    importance,
    vibrationPattern: [0, 250, 150, 250],
    lightColor: "#3998E5",
  });
}

async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted
    ? current
    : await Notifications.requestPermissionsAsync();
  return permission.granted;
}

export async function registerForRemotePush(accessToken: string): Promise<string | null> {
  if (Platform.OS === "web") return null;

  if (!Device.isDevice) {
    if (__DEV__) {
      console.warn("[Push] Dilewati: push token hanya tersedia di perangkat fisik.");
    }
    return null;
  }

  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    if (__DEV__) {
      console.warn("[Push] Dilewati: gunakan Development Build, bukan Expo Go.");
    }
    return null;
  }

  await ensureAndroidChannel(
    ORDER_UPDATES_CHANNEL_ID,
    "Pembaruan pesanan",
    AndroidImportance.MAX,
  );

  if (!(await ensureNotificationPermission())) {
    if (__DEV__) {
      console.warn("[Push] Dilewati: izin notifikasi belum diberikan pengguna.");
    }
    return null;
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn("[Push] Remote push memerlukan EAS projectId di app.json.");
    return null;
  }

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await registerPushToken(accessToken, token, Platform.OS as "ios" | "android");
  if (__DEV__) {
    console.log("[Push] Expo push token berhasil disimpan ke backend:", token);
  }
  return token;
}

export async function sendInstantOrderNotification(
  orderNumber: string,
  message?: string,
  status = "pending",
): Promise<string> {
  if (Platform.OS === "web") {
    throw new Error("Notifikasi lokal tersedia di aplikasi Android dan iOS.");
  }
  await ensureAndroidChannel(
    ORDER_UPDATES_CHANNEL_ID,
    "Pembaruan pesanan",
    AndroidImportance.MAX,
  );
  if (!(await ensureNotificationPermission())) {
    throw new Error("Izin notifikasi belum diberikan.");
  }

  const normalizedStatus = status.toLowerCase();
  const isCompleted =
    normalizedStatus === "completed" || normalizedStatus.includes("selesai");
  const isCancelled =
    normalizedStatus === "cancelled" || normalizedStatus.includes("batal");
  const isProcessing =
    normalizedStatus === "processing" || normalizedStatus.includes("cuci");

  const defaultTitle = isCompleted
    ? `Pesanan #${orderNumber} selesai`
    : isCancelled
      ? `Pesanan #${orderNumber} dibatalkan`
      : isProcessing
        ? `Pesanan #${orderNumber} sedang diproses`
        : `Pesanan #${orderNumber} diterima`;

  const defaultBody = isCompleted
    ? "Cucian Anda sudah selesai dan siap diambil atau diantar."
    : isCancelled
      ? "Pesanan ini telah dibatalkan. Ketuk untuk melihat rincian."
      : isProcessing
        ? "Cucian Anda sedang dikerjakan oleh tim PJLaundry."
        : "Kurir PJLaundry akan segera menjadwalkan penjemputan cucian Anda.";

  const identifier = await Notifications.scheduleNotificationAsync({
    content: {
      title: defaultTitle,
      body: message ?? defaultBody,
      sound: "default",
      data: {
        screen: "/order/tracking",
        orderNumber,
        status,
        kind: "order-created",
      },
    },
    trigger: null,
  });

  void appendNotificationHistory({
    id: identifier || `order-${orderNumber}-${Date.now()}`,
    title: defaultTitle,
    body: message ?? defaultBody,
    orderNumber,
    status,
    screen: "/order/tracking",
  }).catch(() => undefined);

  return identifier;
}

export async function scheduleQuickPickupReminder(
  orderNumber: string,
  delaySeconds = 5,
  status?: string,
): Promise<string> {
  if (Platform.OS === "web") {
    throw new Error("Pengingat lokal tersedia di aplikasi Android dan iOS.");
  }
  await ensureAndroidChannel(
    PICKUP_REMINDERS_CHANNEL_ID,
    "Pengingat laundry",
    AndroidImportance.HIGH,
  );
  if (!(await ensureNotificationPermission())) {
    throw new Error("Izin notifikasi belum diberikan.");
  }
  if (!Number.isInteger(delaySeconds) || delaySeconds < 1 || delaySeconds > 86400) {
    throw new Error("Waktu pengingat harus antara 1 sampai 86400 detik.");
  }

  const normalizedStatus = status?.toLowerCase() ?? "";
  const isCompleted =
    normalizedStatus === "completed" || normalizedStatus.includes("selesai");
  const isCancelled =
    normalizedStatus === "cancelled" || normalizedStatus.includes("batal");

  const title = isCompleted
    ? `Pengingat pesanan #${orderNumber}`
    : isCancelled
      ? `Status pesanan #${orderNumber}`
      : "Pengingat penjemputan laundry";

  const body = isCompleted
    ? `Pesanan #${orderNumber} sudah selesai. Ketuk untuk melihat detail pesanan.`
    : isCancelled
      ? `Pesanan #${orderNumber} telah dibatalkan. Ketuk untuk melihat rincian.`
      : `Pesanan #${orderNumber} siap dijemput. Siapkan pakaian Anda.`;

  return Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: "default",
      data: {
        screen: "/order/tracking",
        orderNumber,
        ...(status ? { status } : {}),
        kind: "pickup-reminder",
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      channelId: Platform.OS === "android" ? PICKUP_REMINDERS_CHANNEL_ID : undefined,
      seconds: delaySeconds,
      repeats: false,
    },
  });
}

export async function schedulePickupReminder(
  orderNumber: string,
  delayMinutes: number,
): Promise<string> {
  if (!Number.isInteger(delayMinutes) || delayMinutes < 1 || delayMinutes > 1440) {
    throw new Error("Waktu pengingat harus antara 1 sampai 1440 menit.");
  }
  return scheduleQuickPickupReminder(orderNumber, delayMinutes * 60);
}

export async function scheduleDailyLaundryReminder(
  hour = 7,
  minute = 0,
): Promise<{ id: string; nextTriggerDate: Date; scheduleLabel: string }> {
  if (Platform.OS === "web") {
    throw new Error("Pengingat lokal tersedia di aplikasi Android dan iOS.");
  }
  await ensureAndroidChannel(
    PICKUP_REMINDERS_CHANNEL_ID,
    "Pengingat laundry",
    AndroidImportance.HIGH,
  );
  if (!(await ensureNotificationPermission())) {
    throw new Error("Izin notifikasi belum diberikan.");
  }
  if (
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59
  ) {
    throw new Error("Jam pengingat harian tidak valid.");
  }

  const formattedTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const scheduleLabel = `Setiap hari pukul ${formattedTime}`;
  const nextTriggerDate = new Date();
  nextTriggerDate.setHours(hour, minute, 0, 0);
  if (nextTriggerDate.getTime() <= Date.now()) {
    nextTriggerDate.setDate(nextTriggerDate.getDate() + 1);
  }

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: "Waktunya cek cucian hari ini",
      body: "Ada pakaian kotor yang menumpuk? Jadwalkan penjemputan di PJLaundry.",
      sound: "default",
      data: {
        screen: "/services",
        kind: "daily-reminder",
        scheduleLabel,
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      channelId: Platform.OS === "android" ? PICKUP_REMINDERS_CHANNEL_ID : undefined,
      hour,
      minute,
      delivery: "alarmClock",
    },
  });

  return { id, nextTriggerDate, scheduleLabel };
}

export async function scheduleDatedLaundryReminder(
  targetDate: Date,
): Promise<{ id: string; nextTriggerDate: Date; scheduleLabel: string }> {
  if (Platform.OS === "web") {
    throw new Error("Pengingat lokal tersedia di aplikasi Android dan iOS.");
  }
  await ensureAndroidChannel(
    PICKUP_REMINDERS_CHANNEL_ID,
    "Pengingat laundry",
    AndroidImportance.HIGH,
  );
  if (!(await ensureNotificationPermission())) {
    throw new Error("Izin notifikasi belum diberikan.");
  }
  if (Number.isNaN(targetDate.getTime()) || targetDate.getTime() <= Date.now()) {
    throw new Error("Tanggal dan jam pengingat harus berada di masa depan.");
  }

  const scheduleLabel = formatIndonesianDateTime(targetDate);
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: "Pengingat jadwal laundry",
      body: `Waktunya cek cucian Anda (${scheduleLabel}).`,
      sound: "default",
      data: {
        screen: "/services",
        kind: "date-reminder",
        scheduleLabel,
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: targetDate,
      channelId: Platform.OS === "android" ? PICKUP_REMINDERS_CHANNEL_ID : undefined,
      delivery: "alarmClock",
    },
  });

  return { id, nextTriggerDate: targetDate, scheduleLabel };
}

export async function cancelScheduledReminder(notificationId: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(notificationId);
}

export async function getScheduledReminders(): Promise<ScheduledReminderItem[]> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled
    .filter((notification) => {
      const kind = notification.content.data?.kind;
      return (
        kind === "pickup-reminder" ||
        kind === "daily-reminder" ||
        kind === "date-reminder"
      );
    })
    .map((notification) => {
      const data = notification.content.data as {
        orderNumber?: string;
        kind?: "pickup-reminder" | "daily-reminder" | "date-reminder";
        scheduleLabel?: string;
      };
      const kind =
        data.kind === "daily-reminder" || data.kind === "date-reminder"
          ? data.kind
          : "pickup-reminder";
      return {
        id: notification.identifier,
        title: notification.content.title ?? "Pengingat PJLaundry",
        body: notification.content.body ?? "",
        orderNumber: data.orderNumber ? String(data.orderNumber) : undefined,
        kind,
        scheduleLabel: data.scheduleLabel ? String(data.scheduleLabel) : undefined,
      };
    });
}

export async function getScheduledReminderIds(): Promise<string[]> {
  const reminders = await getScheduledReminders();
  return reminders.map((reminder) => reminder.id);
}
