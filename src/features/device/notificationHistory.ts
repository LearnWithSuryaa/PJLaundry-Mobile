import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "@pjlaundry/notification-history";
const MAX_HISTORY_ITEMS = 50;

export interface NotificationHistoryItem {
  id: string;
  title: string;
  body: string;
  receivedAt: string;
  read: boolean;
  orderNumber?: string;
  orderId?: string;
  status?: string;
  screen?: string;
}

export async function getNotificationHistory(): Promise<
  NotificationHistoryItem[]
> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is NotificationHistoryItem =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.title === "string",
    );
  } catch {
    return [];
  }
}

async function saveNotificationHistory(
  items: NotificationHistoryItem[],
): Promise<void> {
  await AsyncStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)),
  );
}

export async function appendNotificationHistory(
  entry: Omit<NotificationHistoryItem, "receivedAt" | "read"> & {
    receivedAt?: string;
    read?: boolean;
  },
): Promise<NotificationHistoryItem[]> {
  const existing = await getNotificationHistory();
  const nextItem: NotificationHistoryItem = {
    ...entry,
    receivedAt: entry.receivedAt ?? new Date().toISOString(),
    read: entry.read ?? false,
  };
  const deduped = existing.filter((item) => item.id !== nextItem.id);
  const updated = [nextItem, ...deduped].slice(0, MAX_HISTORY_ITEMS);
  await saveNotificationHistory(updated);
  return updated;
}

export async function markNotificationRead(
  id: string,
): Promise<NotificationHistoryItem[]> {
  const existing = await getNotificationHistory();
  const updated = existing.map((item) =>
    item.id === id ? { ...item, read: true } : item,
  );
  await saveNotificationHistory(updated);
  return updated;
}

export async function markAllNotificationsRead(): Promise<
  NotificationHistoryItem[]
> {
  const existing = await getNotificationHistory();
  const updated = existing.map((item) => ({ ...item, read: true }));
  await saveNotificationHistory(updated);
  return updated;
}

export async function deleteNotificationHistoryItem(
  id: string,
): Promise<NotificationHistoryItem[]> {
  const existing = await getNotificationHistory();
  const updated = existing.filter((item) => item.id !== id);
  await saveNotificationHistory(updated);
  return updated;
}

export async function clearNotificationHistory(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
