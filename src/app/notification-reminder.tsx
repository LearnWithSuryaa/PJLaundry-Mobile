import { Stack, useFocusEffect, useRouter, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  RefreshCw,
  Trash2,
  Truck,
  WashingMachine,
  XCircle,
} from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeInDown,
  useAnimatedScrollHandler,
  useSharedValue,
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

const formatShortOrderRef = (orderNumber: string) => {
  const clean = orderNumber.replace(/^#/, "");
  if (clean.length <= 14) return `#${clean}`;
  return `#${clean.slice(0, 8)}…${clean.slice(-4)}`;
};

const formatRelativeTime = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfItem = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
  const dayDiff = Math.round((startOfToday - startOfItem) / 86_400_000);

  const time = date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (dayDiff === 0) return time;
  if (dayDiff === 1) return `Kemarin, ${time}`;
  return `${date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  })}, ${time}`;
};

const getDayBucket = (iso: string): "Hari ini" | "Kemarin" | "Sebelumnya" => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Sebelumnya";
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfItem = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
  const dayDiff = Math.round((startOfToday - startOfItem) / 86_400_000);
  if (dayDiff === 0) return "Hari ini";
  if (dayDiff === 1) return "Kemarin";
  return "Sebelumnya";
};

const getNotificationTone = (status?: string) => {
  const s = (status ?? "").toLowerCase();
  if (s === "completed" || s.includes("selesai")) {
    return {
      bg: COLORS.successSurface,
      fg: COLORS.success,
      label: "Selesai",
      icon: CheckCircle2,
    };
  }
  if (s === "cancelled" || s.includes("batal")) {
    return {
      bg: COLORS.errorSurface,
      fg: COLORS.error,
      label: "Dibatalkan",
      icon: XCircle,
    };
  }
  if (s === "processing" || s.includes("cuci")) {
    return {
      bg: COLORS.brandBlueSoft,
      fg: COLORS.brandBlueDark,
      label: "Diproses",
      icon: WashingMachine,
    };
  }
  if (s === "pickup_scheduled") {
    return {
      bg: COLORS.brandOrangeSoft,
      fg: COLORS.textOnWarm,
      label: "Penjemputan",
      icon: Truck,
    };
  }
  if (s === "confirmed") {
    return {
      bg: COLORS.brandBlueSoft,
      fg: COLORS.brandBlueDark,
      label: "Dikonfirmasi",
      icon: CheckCircle2,
    };
  }
  if (s === "pending") {
    return {
      bg: COLORS.warningSurface,
      fg: COLORS.textOnWarm,
      label: "Menunggu",
      icon: Clock,
    };
  }
  return {
    bg: COLORS.brandBlueSoft,
    fg: COLORS.brandBlueDark,
    label: "Info",
    icon: Bell,
  };
};

const buildOrderHistoryItem = (order: OrderApiItem): NotificationHistoryItem => {
  const status = order.status.toLowerCase();
  const title =
    status === "completed"
      ? "Cucian selesai dan siap diantar"
      : status === "cancelled"
        ? "Pesanan dibatalkan"
        : status === "processing"
          ? "Cucian sedang diproses"
          : status === "pickup_scheduled"
            ? "Penjemputan cucian terjadwal"
            : status === "confirmed"
              ? "Pesanan dikonfirmasi outlet"
              : "Pesanan berhasil diterima";

  const serviceName = order.items?.[0]?.service?.name ?? "Layanan PJLaundry";
  const extraCount = (order.items?.length ?? 0) - 1;
  const serviceSummary =
    extraCount > 0 ? `${serviceName} +${extraCount} lainnya` : serviceName;

  const body =
    status === "completed"
      ? `${serviceSummary} telah selesai dikerjakan. Ketuk untuk melihat rincian pesanan.`
      : status === "cancelled"
        ? `${serviceSummary} dibatalkan. Ketuk untuk melihat catatan pembatalan.`
        : `${serviceSummary} sedang mengikuti jadwal layanan. Ketuk untuk memantau progres.`;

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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");

  const loadNotifications = useCallback(async () => {
    setLoadError(null);
    try {
      const localHistory = await getNotificationHistory();
      setStoredItems(localHistory);

      if (session?.access_token) {
        try {
          const myOrders = await getMyOrders(session.access_token);
          setOrderItems(myOrders.slice(0, 15).map(buildOrderHistoryItem));
        } catch {
          setLoadError(
            "Sebagian riwayat pesanan dari server gagal dimuat. Menampilkan notifikasi tersimpan di perangkat.",
          );
        }
      } else {
        setOrderItems([]);
      }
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

  const allNotifications = useMemo(() => {
    const seenOrderKeys = new Set(
      storedItems
        .filter((item) => item.orderNumber && item.status)
        .map((item) => `${item.orderNumber}:${item.status}`),
    );
    const mergedOrders = orderItems.filter(
      (item) =>
        !(
          item.orderNumber &&
          item.status &&
          seenOrderKeys.has(`${item.orderNumber}:${item.status}`)
        ),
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

  const orderNotifCount = useMemo(
    () => allNotifications.filter((item) => Boolean(item.orderNumber)).length,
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

  const groupedSections = useMemo(() => {
    const buckets: Record<
      "Hari ini" | "Kemarin" | "Sebelumnya",
      NotificationHistoryItem[]
    > = {
      "Hari ini": [],
      Kemarin: [],
      Sebelumnya: [],
    };
    for (const item of filteredNotifications) {
      buckets[getDayBucket(item.receivedAt)].push(item);
    }
    return (["Hari ini", "Kemarin", "Sebelumnya"] as const)
      .map((label) => ({ label, items: buckets[label] }))
      .filter((section) => section.items.length > 0);
  }, [filteredNotifications]);

  const storedIds = useMemo(
    () => new Set(storedItems.map((i) => i.id)),
    [storedItems],
  );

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
      "Bersihkan notifikasi tersimpan?",
      "Semua notifikasi lokal yang tersimpan di perangkat ini akan dihapus.",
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

  const tabs: { id: FilterTab; label: string; count: number }[] = [
    { id: "all", label: "Semua", count: allNotifications.length },
    { id: "unread", label: "Belum dibaca", count: unreadCount },
    { id: "orders", label: "Pesanan", count: orderNotifCount },
  ];

  return (
    <View style={styles.safeArea}>
      <StatusBar style="dark" />
      <Stack.Screen options={{ headerShown: false }} />
      <LiquidBackdrop scrollY={scrollY} idPrefix="notif-history" />

      <AppGlassHeader
        title="Riwayat Notifikasi"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} belum dibaca`
            : `${allNotifications.length} aktivitas tercatat`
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
          { paddingBottom: Math.max(insets.bottom + 28, 36) },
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
        {/* Clean Single-Row Segmented Filter Bar */}
        <View style={styles.segmentedBar} accessibilityRole="tablist">
          {tabs.map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <ScalePressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                onPress={() => setActiveFilter(tab.id)}
                style={styles.segmentTouch}
              >
                <View
                  style={[styles.segmentItem, isActive && styles.segmentActive]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      isActive && styles.segmentTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                  {tab.count > 0 ? (
                    <View
                      style={[
                        styles.segmentBadge,
                        isActive && styles.segmentBadgeActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentBadgeText,
                          isActive && styles.segmentBadgeTextActive,
                        ]}
                      >
                        {tab.count > 99 ? "99+" : tab.count}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </ScalePressable>
            );
          })}
        </View>

        {/* Contextual Secondary Action Strip */}
        {unreadCount > 0 || storedItems.length > 0 ? (
          <View style={styles.actionStrip}>
            <Text style={styles.actionStripHint}>
              {unreadCount > 0
                ? `${unreadCount} pembaruan baru menunggu dibaca`
                : `${storedItems.length} notifikasi tersimpan di perangkat`}
            </Text>
            <View style={styles.actionStripButtons}>
              {unreadCount > 0 ? (
                <ScalePressable
                  accessibilityRole="button"
                  accessibilityLabel="Tandai semua dibaca"
                  onPress={() => void handleMarkAllRead()}
                  style={styles.inlineActionTouch}
                >
                  <Text style={styles.inlineActionPrimary}>Tandai dibaca</Text>
                </ScalePressable>
              ) : null}
              {storedItems.length > 0 ? (
                <ScalePressable
                  accessibilityRole="button"
                  accessibilityLabel="Bersihkan notifikasi lokal"
                  onPress={handleClearStored}
                  style={styles.inlineActionTouch}
                >
                  <Text style={styles.inlineActionDanger}>Bersihkan</Text>
                </ScalePressable>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Non-blocking Server Sync Warning */}
        {loadError ? (
          <View style={styles.errorBanner}>
            <AlertCircle size={18} color={COLORS.error} />
            <Text style={styles.errorBannerText}>{loadError}</Text>
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel="Muat ulang riwayat notifikasi"
              onPress={handleRefresh}
              style={styles.retryTouch}
            >
              <RefreshCw size={15} color={COLORS.brandBlueDark} />
            </ScalePressable>
          </View>
        ) : null}

        {isLoading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color={COLORS.brandBlueDark} />
            <Text style={styles.loadingText}>Memuat riwayat notifikasi…</Text>
          </View>
        ) : groupedSections.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconBadge}>
              <BellOff size={26} color={COLORS.brandBlueDark} />
            </View>
            <Text style={styles.emptyTitle}>
              {activeFilter === "unread"
                ? "Semua notifikasi sudah dibaca"
                : activeFilter === "orders"
                  ? "Belum ada aktivitas pesanan"
                  : "Belum ada notifikasi masuk"}
            </Text>
            <Text style={styles.emptySubtitle}>
              {activeFilter === "unread"
                ? "Pembaruan status terbaru akan muncul otomatis saat pesanan Anda diproses."
                : "Setiap perubahan status penjemputan, pencucian, hingga pesanan selesai akan tercatat rapi di sini."}
            </Text>
            {activeFilter !== "all" ? (
              <ScalePressable
                accessibilityRole="button"
                accessibilityLabel="Lihat semua notifikasi"
                onPress={() => setActiveFilter("all")}
                style={styles.emptyCtaTouch}
              >
                <View style={styles.emptyCtaButton}>
                  <Text style={styles.emptyCtaText}>Lihat semua notifikasi</Text>
                </View>
              </ScalePressable>
            ) : (
              <ScalePressable
                accessibilityRole="button"
                accessibilityLabel="Lihat katalog layanan laundry"
                onPress={() => router.push("/services")}
                style={styles.emptyCtaTouch}
              >
                <View style={styles.emptyCtaButton}>
                  <Text style={styles.emptyCtaText}>Lihat layanan laundry</Text>
                </View>
              </ScalePressable>
            )}
          </View>
        ) : (
          <View style={styles.sectionsStack}>
            {groupedSections.map((section, sectionIdx) => (
              <View key={section.label} style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionHeading}>{section.label}</Text>
                  <Text style={styles.sectionCount}>
                    {section.items.length} item
                  </Text>
                </View>

                <View style={styles.listGap}>
                  {section.items.map((item, idx) => {
                    const tone = getNotificationTone(item.status);
                    const Icon = tone.icon;
                    const isDeletable = storedIds.has(item.id);
                    const animDelay = Math.min(sectionIdx * 3 + idx, 6) * 35;

                    return (
                      <Animated.View
                        key={item.id}
                        entering={FadeInDown.delay(animDelay).duration(220)}
                        style={[styles.card, !item.read && styles.cardUnread]}
                      >
                        <ScalePressable
                          accessibilityRole="button"
                          accessibilityLabel={`Buka notifikasi ${item.title}`}
                          scaleTo={0.985}
                          onPress={() => void handleOpenItem(item)}
                          style={styles.cardMainPress}
                        >
                          <View style={styles.cardTopRow}>
                            <View
                              style={[
                                styles.iconBadge,
                                { backgroundColor: tone.bg },
                              ]}
                            >
                              <Icon size={18} color={tone.fg} strokeWidth={2.2} />
                            </View>

                            <View style={styles.cardContent}>
                              <View style={styles.cardTitleRow}>
                                <Text style={styles.cardTitle} numberOfLines={2}>
                                  {item.title}
                                </Text>
                                {!item.read ? (
                                  <View
                                    style={styles.unreadPill}
                                    accessibilityLabel="Belum dibaca"
                                  >
                                    <Text style={styles.unreadPillText}>Baru</Text>
                                  </View>
                                ) : null}
                              </View>

                              {item.body ? (
                                <Text
                                  style={styles.cardMessage}
                                  numberOfLines={2}
                                >
                                  {item.body}
                                </Text>
                              ) : null}
                            </View>
                          </View>

                          <View style={styles.cardFooter}>
                            <View style={styles.footerLeft}>
                              <Text style={styles.timestamp}>
                                {formatRelativeTime(item.receivedAt)}
                              </Text>
                              {item.orderNumber ? (
                                <View style={styles.orderChip}>
                                  <Text style={styles.orderChipText}>
                                    {formatShortOrderRef(item.orderNumber)}
                                  </Text>
                                </View>
                              ) : null}
                            </View>

                            <View style={styles.footerRight}>
                              <Text style={styles.openHint}>Detail</Text>
                              <ChevronRight
                                size={15}
                                color={COLORS.brandBlueDark}
                              />
                            </View>
                          </View>
                        </ScalePressable>

                        {isDeletable ? (
                          <View style={styles.cardActionDivider}>
                            <ScalePressable
                              accessibilityRole="button"
                              accessibilityLabel={`Hapus notifikasi ${item.title}`}
                              onPress={() => void handleDeleteOne(item.id)}
                              style={styles.deleteButton}
                            >
                              <Trash2 size={14} color={COLORS.error} />
                              <Text style={styles.deleteButtonText}>
                                Hapus dari perangkat
                              </Text>
                            </ScalePressable>
                          </View>
                        ) : null}
                      </Animated.View>
                    );
                  })}
                </View>
              </View>
            ))}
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
    paddingTop: SPACING.md,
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
  segmentedBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    padding: 4,
    gap: 4,
    ...SHADOWS.subtle,
  },
  segmentTouch: {
    flex: 1,
    minHeight: 42,
    justifyContent: "center",
  },
  segmentItem: {
    minHeight: 40,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    gap: 5,
  },
  segmentActive: {
    backgroundColor: COLORS.brandBlueDark,
  },
  segmentText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: COLORS.textOnAccent,
  },
  segmentBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: RADIUS.full,
    paddingHorizontal: 5,
    backgroundColor: COLORS.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentBadgeActive: {
    backgroundColor: "rgba(255, 255, 255, 0.22)",
  },
  segmentBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
    fontVariant: ["tabular-nums"],
  },
  segmentBadgeTextActive: {
    color: COLORS.textOnAccent,
  },
  actionStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 2,
  },
  actionStripHint: {
    flex: 1,
    fontSize: 12,
    fontWeight: "500",
    color: COLORS.textSecondary,
  },
  actionStripButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  inlineActionTouch: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  inlineActionPrimary: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  inlineActionDanger: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.error,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.errorSurface,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: "rgba(201, 54, 54, 0.22)",
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.error,
    fontWeight: "500",
  },
  retryTouch: {
    minWidth: 36,
    minHeight: 36,
    borderRadius: 10,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingCard: {
    backgroundColor: COLORS.surfaceCard,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    paddingVertical: 36,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 13.5,
    fontWeight: "500",
    color: COLORS.textSecondary,
  },
  sectionsStack: {
    gap: SPACING.lg,
  },
  sectionBlock: {
    gap: SPACING.sm,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  sectionHeading: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  listGap: {
    gap: SPACING.md,
  },
  card: {
    backgroundColor: COLORS.surfaceCard,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    overflow: "hidden",
    ...SHADOWS.subtle,
  },
  cardUnread: {
    backgroundColor: "#F5FAFF",
    borderColor: "rgba(36, 118, 188, 0.34)",
  },
  cardMainPress: {
    padding: 15,
    gap: 12,
  },
  cardTopRow: {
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
  cardContent: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  unreadPill: {
    backgroundColor: COLORS.brandBlueDark,
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 1,
  },
  unreadPillText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: COLORS.textOnAccent,
  },
  cardMessage: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(36, 118, 188, 0.08)",
  },
  footerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    flex: 1,
  },
  timestamp: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  orderChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.brandBlueSoft,
  },
  orderChipText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
    fontVariant: ["tabular-nums"],
  },
  footerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  openHint: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  cardActionDivider: {
    borderTopWidth: 1,
    borderTopColor: "rgba(36, 118, 188, 0.08)",
    backgroundColor: "rgba(247, 249, 252, 0.7)",
    paddingHorizontal: 15,
  },
  deleteButton: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
  },
  deleteButtonText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.error,
  },
  emptyCard: {
    backgroundColor: COLORS.surfaceCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    paddingVertical: SPACING["2xl"],
    paddingHorizontal: SPACING.xl,
    alignItems: "center",
    marginTop: SPACING.sm,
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
    fontSize: 16.5,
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
    maxWidth: 300,
  },
  emptyCtaTouch: {
    marginTop: 18,
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
  },
  emptyCtaButton: {
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlueDark,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCtaText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.textOnAccent,
  },
});
