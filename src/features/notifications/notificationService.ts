import Constants from "expo-constants"; // #modul 6
import * as Device from "expo-device"; // #modul 6
import * as Notifications from "expo-notifications"; // #modul 6
import { AndroidImportance } from "expo-notifications"; // #modul 6
import { Platform } from "react-native";

// #modul 6 - Mengatur perilaku notifikasi saat aplikasi aktif di foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export interface PushRegistrationResult {
  token: string | null;
  error: string | null;
}

// #modul 6 - Pendaftaran Push Token & permintaan izin notifikasi
export async function registerForPushNotificationsAsync(): Promise<PushRegistrationResult> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "PJLaundry Notifikasi",
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#3998E5",
    });
  }

  if (!Device.isDevice) {
    return {
      token: null,
      error: "Push token memerlukan perangkat fisik (bukan emulator/simulator).",
    };
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    return {
      token: null,
      error: "Izin notifikasi ditolak. Aktifkan izin notifikasi di pengaturan perangkat.",
    };
  }

  try {
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    const pushTokenResponse = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    return {
      token: pushTokenResponse.data,
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      token: null,
      error: `Gagal mengambil Expo Push Token: ${message}`,
    };
  }
}

// #modul 6 - Pemberitahuan Lokal Instan (trigger: null)
export async function sendImmediateLaundryNotification(
  title: string,
  body: string,
  route: string = "/order/tracking"
): Promise<string> {
  return Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      data: {
        route,
        orderNumber: "DEMO-PJL-LOKAL-01",
      },
    },
    trigger: null,
  });
}

// #modul 6 - Pemberitahuan Terjadwal (TIME_INTERVAL dalam detik) (ini)
export async function scheduleLaundryReminderNotification(
  seconds: number = 5,
  title: string = "Kurir PJLaundry Segera Tiba",
  body: string = "Ketuk notifikasi ini untuk memantau status cucian Anda.",
  route: string = "/order/tracking"
): Promise<string> {
  return Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      data: {
        route,
        orderNumber: "DEMO-PJL-JADWAL-05",
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
      repeats: false,
    },
  });
}


// #modul 6 - Pengujian Pemberitahuan Push Jarak Jauh via Expo Push Service API
export async function sendRemoteTestPushNotification(
  expoPushToken: string
): Promise<{ ok: boolean; message: string }> {
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-encoding": "gzip, deflate",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: expoPushToken,
      sound: "default",
      title: "Status Cucian PJLaundry (Remote Push)",
      body: "Cucian Anda sudah selesai disetrika! Ketuk untuk buka pelacakan.",
      data: {
        route: "/order/tracking",
        orderNumber: "DEMO-PJL-REMOTE-99",
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} saat mengirim push jarak jauh.`);
  }

  const json = await response.json();
  const ticketStatus = json?.data?.status;
  if (ticketStatus === "error") {
    throw new Error(json?.data?.message || "Expo Push Service mengembalikan error.");
  }

  return {
    ok: true,
    message: "Push jarak jauh berhasil dikirim ke Expo Push Service.",
  };
}
