import { Stack, useFocusEffect, useRouter, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  Bell,
  BellOff,
  CheckCheck,
  CheckCircle2,
  Clock,
  Trash2,
  Truck,
  WashingMachine,
  XCircle,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AppGlassHeader from "../components/common/AppGlassHeader";
import LiquidBackdrop from "../components/common/LiquidBackdrop";
import ScalePressable from "../components/common/ScalePressable";
import { useAuth } from "../features/auth/AuthProvider";
import {
  clearNotificationHistory,
  deleteNotificationHistoryItem,
  getNotificationHistory,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationHistoryItem,
} from "../features/device/notificationHistory";
import {
  getMyOrders,
  type OrderApiItem,
} from "../features/services/servicesApi";
import {
  COLORS,
  LAYOUT,
  RADIUS,
  SHADOWS,
  SPACING,
  TOUCH_TARGET,
} from "../theme/tokens";

type FilterTab = "all" | "unread" | "orders";

const FILTER_TABS: readonly { id: FilterTab; label: string }[] = [
  { id: "all", label: "Semua" },
  { id: "unread", label: "Belum Dibaca" },
  { id: "orders", label: "Pesanan" },
];

const formatTimestamp = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getNotificationTone = (status?: string) => {
  const s = (status ?? "").toLowerCase();
  if (s === "completed" || s.includes("selesai")) {
    return { bg: COLORS.successSurface, fg: COLORS.success, icon: CheckCircle2 };
  }
  if (s === "cancelled" || s.includes("batal")) {
    return { bg: COLORS.errorSurface, fg: COLORS.error, icon: XCircle };
  }
  if (s === "processing" || s.includes("cuci")) {
    return { bg: COLORS.brandBlueSoft, fg: COLORS.brandBlueDark, icon: WashingMachine };
  }
  if (s === "pickup_scheduled") {
    return { bg: COLORS.brandOrangeSoft, fg: COLORS.textOnWarm, icon: Truck };
  }
  if (s === "pending" || s === "confirmed") {
    return { bg: COLORS.warningSurface, fg: COLORS.textOnWarm, icon: Clock };
  }
  return { bg: COLORS.brandBlueSoft, fg: COLORS.brandBlueDark, icon: Bell };
};

const buildOrderHistoryItem = (order: OrderApiItem): NotificationHistoryItem => {
  const ref = order.order_number ?? order.id.slice(0, 8);
  const status = order.status.toLowerCase();
  const title =
    status === "completed"
      ? `Pesanan #${ref} selesai`
      : status === "cancelled"
        ? `Pesanan #${ref} dibatalkan`
        : status === "processing"
          ? `Pesanan #${ref} sedang dicuci`
          : status === "pickup_scheduled"
            ? `Penjemputan #${ref} terjadwal`
            : status === "confirmed"
              ? `Pesanan #${ref} dikonfirmasi`
              : `Pesanan #${ref} diterima`;

  const serviceName = order.items?.[0]?.service?.name ?? "Layanan PJLaundry";
  const body =
    status === "completed"
      ? `${serviceName} sudah selesai dan siap diambil atau diantar.`
      : status === "cancelled"
        ? `Pesanan ${serviceName} telah dibatalkan.`
        : `Status terbaru untuk ${serviceName}. Ketuk untuk memantau progres cucian.`;

  return {
    id: `order-activity-${order.id}-${order.status}`,
    title,
    body,
    receivedAt: order.created_at,
    read: true,
    orderNumber: order.order_number ?? order.id,
    orderId: order.id,
    status: order.status,
    screen: "/order/tracking",
  };
};

function HistorySkeleton() {
  const pulse = useSharedValue(0.5);

  useEffect(() => {
    pulse.set(withRepeat(withTiming(1, { duration: 820 }), -1, true));
  }, [pulse]);

  const animStyle = useAnimatedStyle(() => ({ opacity: pulse.get() }));

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(150)}
      style={[styles.listGap, animStyle]}
    >
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.card}>
          <View style={styles.cardRow}>
            <View style={styles.skeletonIcon} />
            <View style={styles.skeletonBody}>
              <View style={[styles.skeletonLine, { width: "68%", height: 14 }]} />
              <View style={[styles.skeletonLine, { width: "92%", height: 12 }]} />
              <View style={[styles.skeletonLine, { width: "38%", height: 11 }]} />
            </View>
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

export default function NotificationHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const scrollY = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  const [storedItems, setStoredItems] = useState<NotificationHistoryItem[]>([]);
  const [orderItems, setOrderItems] = useState<NotificationHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");

  const loadNotifications = useCallback(async () => {
    try {
      const [localHistory, myOrders] = await Promise.all([
        getNotificationHistory(),
        session?.access_token
          ? getMyOrders(session.access_token).catch(() => [] as OrderApiItem[])
          : Promise.resolve([] as OrderApiItem[]),
      ]);
      setStoredItems(localHistory);
      setOrderItems(myOrders.slice(0, 15).map(buildOrderHistoryItem));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [session?.access_token]);

  useFocusEffect(
    useCallback(() => {
      void loadNotifications();
    }, [loadNotifications]),
  );

  // Gabungkan notifikasi perangkat & aktivitas pesanan tanpa duplikat
  const allNotifications = useMemo(() => {
    const seenOrderKeys = new Set(
      storedItems
        .filter((item) => item.orderNumber && item.status)
        .map((item) => `${item.orderNumber}:${item.status}`),
    );
    const mergedOrders = orderItems.filter(
      (item) =>
        !(item.orderNumber && item.status && seenOrderKeys.has(`${item.orderNumber}:${item.status}`)),
    );
    return [...storedItems, ...mergedOrders].sort(
      (a, b) =>
        new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime(),
    );
  }, [orderItems, storedItems]);

  const unreadCount = useMemo(
    () => allNotifications.filter((item) => !item.read).length,
    [allNotifications],
  );

  const filteredNotifications = useMemo(() => {
    if (activeFilter === "unread") {
      return allNotifications.filter((item) => !item.read);
    }
    if (activeFilter === "orders") {
      return allNotifications.filter((item) => Boolean(item.orderNumber));
    }
    return allNotifications;
  }, [activeFilter, allNotifications]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void loadNotifications();
  };

  const handleOpenItem = async (item: NotificationHistoryItem) => {
    if (!item.read) {
      const updated = await markNotificationRead(item.id);
      setStoredItems(updated);
    }

    if (item.orderNumber) {
      router.push({
        pathname: "/order/tracking",
        params: {
          orderNumber: item.orderNumber,
          ...(item.orderId ? { orderId: item.orderId } : {}),
          ...(item.status ? { status: item.status } : {}),
        },
      } as Href);
      return;
    }

    if (item.screen && item.screen !== "/notification-reminder") {
      router.push(item.screen as Href);
    } else {
      router.push("/orders");
    }
  };

  const handleMarkAllRead = async () => {
    const updated = await markAllNotificationsRead();
    setStoredItems(updated);
  };

  const handleDeleteOne = async (id: string) => {
    const updated = await deleteNotificationHistoryItem(id);
    setStoredItems(updated);
  };

  const handleClearStored = () => {
    Alert.alert(
      "Bersihkan riwayat notifikasi?",
      "Semua notifikasi yang tersimpan di perangkat ini akan dihapus.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void clearNotificationHistory().then(() => setStoredItems([]));
          },
        },
      ],
    );
  };

  const storedIds = useMemo(
    () => new Set(storedItems.map((i) => i.id)),
    [storedItems],
  );

  return (
    <View style={styles.safeArea}>
      <StatusBar style="dark" />
      <Stack.Screen options={{ headerShown: false }} />
      <LiquidBackdrop scrollY={scrollY} idPrefix="notif-history" />

      <AppGlassHeader
        title="Riwayat Notifikasi"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} notifikasi belum dibaca`
            : `${allNotifications.length} pembaruan tercatat`
        }
        scrollY={scrollY}
        idPrefix="notif-header"
        onBackPress={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace("/services");
          }
        }}
        rightSlot={
          unreadCount > 0 ? (
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel="Tandai semua notifikasi sudah dibaca"
              onPress={() => void handleMarkAllRead()}
              style={styles.headerActionTouch}
            >
              <View style={styles.headerActionSurface}>
                <CheckCheck size={18} color={COLORS.brandBlueDark} />
              </View>
            </ScalePressable>
          ) : undefined
        }
      />

      <Animated.ScrollView
        style={styles.scroll}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.brandBlueDark}
          />
        }
      >
        {/* Filter Bar + Clear Action */}
        <View style={styles.toolbarRow}>
          <View style={styles.filterGroup}>
            {FILTER_TABS.map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <ScalePressable
                  key={tab.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isActive }}
                  onPress={() => setActiveFilter(tab.id)}
                  style={styles.chipTouch}
                >
                  <View
                    style={[styles.chip, isActive && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        isActive && styles.chipTextActive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </View>
                </ScalePressable>
              );
            })}
          </View>

          {storedItems.length > 0 ? (
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel="Hapus semua riwayat notifikasi tersimpan"
              onPress={handleClearStored}
              style={styles.clearTouch}
            >
              <Text style={styles.clearText}>Bersihkan</Text>
            </ScalePressable>
          ) : null}
        </View>

        {isLoading ? (
          <HistorySkeleton />
        ) : filteredNotifications.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconBadge}>
              <BellOff size={28} color={COLORS.brandBlueDark} />
            </View>
            <Text style={styles.emptyTitle}>
              {activeFilter === "unread"
                ? "Semua sudah dibaca"
                : "Belum ada notifikasi"}
            </Text>
            <Text style={styles.emptySubtitle}>
              {activeFilter === "unread"
                ? "Tidak ada notifikasi baru yang belum Anda baca."
                : "Pembaruan status penjemputan, pencucian, dan pesanan selesai akan muncul otomatis di sini."}
            </Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            {filteredNotifications.map((item, idx) => {
              const tone = getNotificationTone(item.status);
              const Icon = tone.icon;
              const isDeletable = storedIds.has(item.id);

              return (
                <Animated.View
                  key={item.id}
                  entering={FadeInDown.delay(Math.min(idx, 6) * 40).duration(260)}
                >
                  <ScalePressable
                    accessibilityRole="button"
                    accessibilityLabel={`Buka notifikasi ${item.title}`}
                    scaleTo={0.98}
                    onPress={() => void handleOpenItem(item)}
                  >
                    <View
                      style={[
                        styles.card,
                        !item.read && styles.cardUnread,
                      ]}
                    >
                      <View style={styles.cardRow}>
                        <View
                          style={[
                            styles.iconBadge,
                            { backgroundColor: tone.bg },
                          ]}
                        >
                          <Icon size={18} color={tone.fg} />
                        </View>

                        <View style={styles.cardBody}>
                          <View style={styles.titleRow}>
                            <Text style={styles.cardTitle} numberOfLines={1}>
                              {item.title}
                            </Text>
                            {!item.read ? (
                              <View style={styles.unreadDot} />
                            ) : null}
                          </View>

                          {item.body ? (
                            <Text style={styles.cardMessage} numberOfLines={2}>
                              {item.body}
                            </Text>
                          ) : null}

                          <View style={styles.metaRow}>
                            <Text style={styles.timestamp}>
                              {formatTimestamp(item.receivedAt)}
                            </Text>
                            {item.orderNumber ? (
                              <View style={styles.orderChip}>
                                <Text style={styles.orderChipText}>
                                  #{item.orderNumber}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        </View>

                        {isDeletable ? (
                          <ScalePressable
                            accessibilityRole="button"
                            accessibilityLabel={`Hapus notifikasi ${item.title}`}
                            onPress={() => void handleDeleteOne(item.id)}
                            style={styles.deleteTouch}
                          >
                            <Trash2 size={16} color={COLORS.textSecondary} />
                          </ScalePressable>
                        ) : null}
                      </View>
                    </View>
                  </ScalePressable>
                </Animated.View>
              );
            })}
          </View>
        )}
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.base,
    gap: SPACING.base,
  },
  headerActionTouch: {
    minWidth: TOUCH_TARGET.min,
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
  },
  headerActionSurface: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    alignItems: "center",
    justifyContent: "center",
    ...SHADOWS.subtle,
  },
  toolbarRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  filterGroup: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    flex: 1,
  },
  chipTouch: {
    minHeight: 40,
    justifyContent: "center",
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  chipActive: {
    backgroundColor: COLORS.brandBlueDark,
    borderColor: COLORS.brandBlueDark,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  chipTextActive: {
    color: COLORS.textOnAccent,
  },
  clearTouch: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  clearText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.error,
  },
  listGap: {
    gap: SPACING.md,
  },
  card: {
    backgroundColor: COLORS.surfaceCard,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    padding: 14,
    ...SHADOWS.subtle,
  },
  cardUnread: {
    backgroundColor: COLORS.surfaceTintedBlue,
    borderColor: "rgba(36, 118, 188, 0.28)",
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.brandBlueDark,
    flexShrink: 0,
  },
  cardMessage: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  timestamp: {
    fontSize: 11.5,
    fontWeight: "500",
    color: COLORS.textDisabled,
    fontVariant: ["tabular-nums"],
  },
  orderChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceSecondary,
  },
  orderChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
    fontVariant: ["tabular-nums"],
  },
  deleteTouch: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -8,
    marginTop: -6,
  },
  emptyCard: {
    backgroundColor: COLORS.surfaceCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    padding: SPACING["2xl"],
    alignItems: "center",
    marginTop: SPACING.lg,
    ...SHADOWS.subtle,
  },
  emptyIconBadge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: COLORS.brandBlueSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.textPrimary,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginTop: 6,
  },
  skeletonIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.surfaceSecondary,
  },
  skeletonBody: {
    flex: 1,
    gap: 8,
  },
  skeletonLine: {
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSecondary,
  },
});
