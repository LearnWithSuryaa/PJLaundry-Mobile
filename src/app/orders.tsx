import * as Haptics from "expo-haptics";
import { Stack, useRouter } from "expo-router";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  PackageSearch,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  WashingMachine,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StatusBar } from "expo-status-bar";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import MainBottomNavigation from "../components/common/MainBottomNavigation";
import ScalePressable from "../components/common/ScalePressable";
import { useAuth } from "../features/auth/AuthProvider";
import { triggerHapticImpact } from "../features/device/deviceAccess";
import { PICKUP_TIME_SLOTS } from "../features/services/servicesData";
import {
  getMyOrders,
  type OrderApiItem,
  ApiRequestError,
} from "../features/services/servicesApi";
import {
  COLORS,
  LAYOUT,
  RADIUS,
  SPACING,
  TOUCH_TARGET,
} from "../theme/tokens";

const STATUS_FILTERS = [
  { id: "all", label: "Semua" },
  { id: "active", label: "Diproses" },
  { id: "completed", label: "Selesai" },
  { id: "cancelled", label: "Dibatalkan" },
] as const;

type OrderStatusFilter = (typeof STATUS_FILTERS)[number]["id"];

const STATUS_LABELS: Record<string, string> = {
  pending: "Menunggu",
  confirmed: "Dikonfirmasi",
  pickup_scheduled: "Penjemputan dijadwalkan",
  processing: "Sedang diproses",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

// Warna badge per status: antre/baru hangat, diproses biru, selesai hijau, batal merah.
const getStatusTone = (status: string) => {
  const s = status.toLowerCase();
  if (s === "completed" || s.includes("selesai")) {
    return { bg: COLORS.successSurface, fg: COLORS.success };
  }
  if (s === "cancelled" || s.includes("batal")) {
    return { bg: COLORS.errorSurface, fg: COLORS.error };
  }
  if (s === "processing") {
    return { bg: COLORS.brandBlueSoft, fg: COLORS.brandBlueDark };
  }
  if (s === "pickup_scheduled") {
    return { bg: COLORS.brandOrangeSoft, fg: COLORS.textOnWarm };
  }
  return { bg: COLORS.warningSurface, fg: COLORS.textOnWarm };
};

function OrdersSkeleton() {
  const pulse = useSharedValue(0.55);

  useEffect(() => {
    pulse.set(withRepeat(withTiming(1, { duration: 800 }), -1, true));
  }, [pulse]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: pulse.get() }));

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(160)}
      accessibilityLabel="Memuat riwayat pesanan"
    >
      <Animated.View style={animatedStyle}>
        {[0, 1, 2].map((key) => (
          <View key={key} style={styles.orderCard}>
            <View style={styles.skeletonRow}>
              <View style={styles.skeletonCol}>
                <View style={[styles.skeletonBlock, { width: 140, height: 14 }]} />
                <View style={[styles.skeletonBlock, { width: 96, height: 11 }]} />
              </View>
              <View
                style={[styles.skeletonBlock, { width: 72, height: 22, borderRadius: RADIUS.full }]}
              />
            </View>
            <View style={styles.divider} />
            <View style={[styles.skeletonBlock, { width: 180, height: 16 }]} />
            <View style={[styles.skeletonBlock, { width: 70, height: 12, marginTop: SPACING.sm }]} />
            <View style={[styles.skeletonBlock, { width: "100%", height: 40, marginTop: SPACING.base }]} />
          </View>
        ))}
      </Animated.View>
    </Animated.View>
  );
}

const formatRupiah = (amount: number) =>
  `Rp ${amount.toLocaleString("id-ID")}`;

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export default function OrderHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session, isLoading: isAuthLoading, signOut } = useAuth();
  const accessToken = session?.access_token;
  const [orders, setOrders] = useState<OrderApiItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const scrollY = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  const orderSummaryStats = useMemo(() => {
    let activeCount = 0;
    let completedCount = 0;
    for (const o of orders) {
      const s = o.status.toLowerCase();
      if (s === "completed" || s.includes("selesai")) {
        completedCount += 1;
      } else if (s !== "cancelled" && !s.includes("batal")) {
        activeCount += 1;
      }
    }
    return { total: orders.length, active: activeCount, completed: completedCount };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const normalizedStatus = order.status.toLowerCase();
      const matchesStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "completed"
            ? normalizedStatus === "completed" || normalizedStatus.includes("selesai")
            : statusFilter === "cancelled"
              ? normalizedStatus === "cancelled" || normalizedStatus.includes("batal")
              : normalizedStatus !== "completed" &&
                normalizedStatus !== "cancelled" &&
                !normalizedStatus.includes("selesai") &&
                !normalizedStatus.includes("batal");

      if (!matchesStatus) return false;
      if (!q) return true;

      const orderRef = (order.order_number ?? order.id).toLowerCase();
      const serviceName = (order.items?.[0]?.service?.name ?? "").toLowerCase();
      return orderRef.includes(q) || serviceName.includes(q);
    });
  }, [orders, searchQuery, statusFilter]);

  const loadOrders = useCallback(async () => {
    if (!accessToken) {
      setIsLoading(false);
      return;
    }

    setErrorMessage(null);
    try {
      const data = await getMyOrders(accessToken);
      setOrders(data);
    } catch (error: unknown) {
      if (error instanceof ApiRequestError && error.status === 401) {
        await signOut().catch(() => undefined);
        router.replace("/auth");
        return;
      }
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Riwayat pesanan tidak dapat dimuat.",
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [accessToken, router, signOut]);

  useEffect(() => {
    if (isAuthLoading) return;
    const timer = setTimeout(() => void loadOrders(), 0);
    return () => clearTimeout(timer);
  }, [isAuthLoading, loadOrders]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void loadOrders();
  };

  if (isAuthLoading || isLoading) {
    return (
      <View style={styles.safeArea}>
        <Stack.Screen options={{ headerShown: false }} />
        <StatusBar style="dark" />
        <LiquidBackdrop idPrefix="orders-loading" />
        <AppGlassHeader
          title="Riwayat Pesanan"
          subtitle="Memuat daftar cucian..."
          idPrefix="orders-header-loading"
        />
        <View style={styles.content}>
          <OrdersSkeleton />
        </View>
        <MainBottomNavigation />
      </View>
    );
  }

  if (!session) return null;

  return (
    <View style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <LiquidBackdrop scrollY={scrollY} idPrefix="orders" />

      <AppGlassHeader
        title="Riwayat Pesanan"
        subtitle={`${orders.length} transaksi tercatat`}
        scrollY={scrollY}
        idPrefix="orders-header"
        rightSlot={
          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel="Muat ulang riwayat pesanan"
            onPress={handleRefresh}
            style={styles.iconButton}
          >
            <View style={styles.headerActionSurface}>
              <RefreshCw
                size={18}
                color={isRefreshing ? COLORS.textDisabled : COLORS.brandBlueDark}
              />
            </View>
          </ScalePressable>
        }
      />

      <Animated.ScrollView
        style={styles.scroll}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 108 + insets.bottom },
        ]}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      >
        {errorMessage ? (
          <View style={styles.errorMessage}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {!errorMessage && orders.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <PackageSearch size={32} color={COLORS.brandBlueDark} />
            </View>
            <Text style={styles.emptyTitle}>Belum ada pesanan</Text>
            <Text style={styles.emptySubtitle}>
              Pesanan yang dibuat dari akun ini akan tampil di halaman ini.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buka katalog layanan"
              onPress={() => router.replace("/services")}
              style={({ pressed }) => [
                styles.catalogButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.catalogButtonText}>Lihat layanan</Text>
            </Pressable>
          </View>
        ) : null}

        {!errorMessage && orders.length > 0 ? (
          <View style={styles.filterSection}>
            {/* Tinted Summary Strip */}
            <View style={styles.summaryStrip}>
              <View style={[styles.summaryTile, styles.summaryTileBlue]}>
                <View style={styles.summaryIconBlue}>
                  <ClipboardList size={15} color={COLORS.brandBlueDark} />
                </View>
                <Text style={styles.summaryNumber}>{orderSummaryStats.total}</Text>
                <Text style={styles.summaryCaption}>Total</Text>
              </View>
              <View style={[styles.summaryTile, styles.summaryTileWarm]}>
                <View style={styles.summaryIconWarm}>
                  <Clock size={15} color={COLORS.textOnWarm} />
                </View>
                <Text style={styles.summaryNumber}>{orderSummaryStats.active}</Text>
                <Text style={styles.summaryCaption}>Diproses</Text>
              </View>
              <View style={[styles.summaryTile, styles.summaryTileGreen]}>
                <View style={styles.summaryIconGreen}>
                  <CheckCircle2 size={15} color={COLORS.success} />
                </View>
                <Text style={styles.summaryNumber}>{orderSummaryStats.completed}</Text>
                <Text style={styles.summaryCaption}>Selesai</Text>
              </View>
            </View>

            <View style={styles.searchBar}>
              <Search size={16} color={COLORS.textSecondary} />
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Cari no. pesanan atau layanan..."
                placeholderTextColor={COLORS.textDisabled}
              />
              {searchQuery.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hapus pencarian pesanan"
                  onPress={() => setSearchQuery("")}
                >
                  <X size={16} color={COLORS.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterChipsRow}
            >
              {STATUS_FILTERS.map((filter) => {
                const isActive = statusFilter === filter.id;
                return (
                  <Pressable
                    key={filter.id}
                    accessibilityRole="button"
                    onPress={() => {
                      void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
                      setStatusFilter(filter.id);
                    }}
                    style={({ pressed }) => [pressed && styles.pressed]}
                  >
                    <View
                      style={[
                        styles.filterChip,
                        isActive && styles.filterChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          isActive && styles.filterChipTextActive,
                        ]}
                      >
                        {filter.label}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {!errorMessage && orders.length > 0 && filteredOrders.length === 0 ? (
          <View style={styles.emptyFilterBox}>
            <Text style={styles.emptyTitle}>Pesanan tidak ditemukan</Text>
            <Text style={styles.emptySubtitle}>
              Tidak ada pesanan yang cocok dengan filter atau kata kunci saat ini.
            </Text>
          </View>
        ) : null}

        {filteredOrders.map((order, idx) => {
          const statusLabel = STATUS_LABELS[order.status] ?? order.status;
          const firstItem = order.items?.[0];
          const itemName =
            firstItem?.service?.name ??
            (order.items?.length ? "Pesanan laundry" : "Pesanan laundry");
          const itemQuantity = firstItem?.quantity
            ? `${firstItem.quantity} ${firstItem.service?.unit ?? "unit"}`
            : null;
          const total = order.total_price ?? order.total_amount ?? 0;

          return (
            <Animated.View
              key={order.id}
              entering={FadeInDown.delay(Math.min(idx, 6) * 45).duration(280)}
              style={styles.orderCard}
            >
              <View style={styles.orderTopRow}>
                <View
                  style={[
                    styles.orderIconTile,
                    { backgroundColor: getStatusTone(order.status).bg },
                  ]}
                >
                  <WashingMachine
                    size={18}
                    color={getStatusTone(order.status).fg}
                  />
                </View>
                <View style={styles.orderIdentity}>
                  <Text style={styles.orderNumber}>
                    {order.order_number ?? `Pesanan #${order.id.slice(0, 8)}`}
                  </Text>
                  <Text style={styles.orderDate}>
                    {formatDate(order.created_at)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: getStatusTone(order.status).bg },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      { color: getStatusTone(order.status).fg },
                    ]}
                    numberOfLines={1}
                  >
                    {statusLabel}
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              <Text style={styles.serviceName}>{itemName}</Text>
              {itemQuantity ? (
                <Text style={styles.serviceMeta}>{itemQuantity}</Text>
              ) : null}
              {order.pickup_address ? (
                <Text style={styles.address} numberOfLines={2}>
                  Penjemputan: {order.pickup_address}
                </Text>
              ) : null}

              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>{formatRupiah(total)}</Text>
              </View>

              <View style={styles.cardActionsRow}>
                <ScalePressable
                  accessibilityRole="button"
                  accessibilityLabel={`Lacak dan lihat struk pesanan ${order.order_number ?? order.id}`}
                  onPress={() => {
                    const matchedSlot = PICKUP_TIME_SLOTS.find(
                      (slot) => slot.id === order.pickup_slot,
                    );
                    router.push({
                      pathname: "/order/tracking",
                      params: {
                        orderNumber: order.order_number ?? order.id,
                        orderId: order.id,
                        status: order.status,
                        serviceName: itemName,
                        quantity: itemQuantity ?? "1 unit",
                        pickupDate: order.pickup_date ?? "",
                        slotName: matchedSlot?.slotName ?? order.pickup_slot ?? "Jadwal Terpilih",
                        slotHours: matchedSlot?.hours ?? "-",
                        detergentName: firstItem?.notes ?? "Formula Standar",
                        address: order.pickup_address ?? "Alamat penjemputan",
                        paymentMethod: order.payment_method === "qris_pickup" ? "QRIS saat Dijemput" : order.payment_method === "cash_pickup" ? "Tunai saat Dijemput" : "Belum tercatat",
                        grandTotal: String(total),
                      },
                    });
                  }}
                  style={styles.cardActionTouch}
                >
                  <View style={[styles.cardActionButton, styles.trackButton]}>
                    <FileText size={15} color={COLORS.brandBlueDark} />
                    <Text style={styles.trackButtonText} numberOfLines={1}>
                      Lacak & Struk PDF
                    </Text>
                  </View>
                </ScalePressable>

                {order.status.toLowerCase() === "completed" ? (
                  <ScalePressable
                    accessibilityRole="button"
                    accessibilityLabel={`Beri ulasan untuk pesanan ${order.order_number ?? order.id}`}
                    onPress={() => {
                      router.push({
                        pathname: "/outlets",
                        params: { tab: "reviews" },
                      } as any);
                    }}
                    style={styles.cardActionTouch}
                  >
                    <View style={[styles.cardActionButton, styles.reviewButton]}>
                      <Star size={14} color={COLORS.textOnWarm} />
                      <Text style={styles.reviewButtonText} numberOfLines={1}>
                        Ulasan
                      </Text>
                    </View>
                  </ScalePressable>
                ) : firstItem?.service_id ? (
                  <ScalePressable
                    accessibilityRole="button"
                    accessibilityLabel={`Pesan lagi layanan ${itemName}`}
                    onPress={() => {
                      router.push({
                        pathname: "/order",
                        params: {
                          serviceId: firstItem.service_id,
                          quantity: String(firstItem.quantity ?? 1),
                        },
                      });
                    }}
                    style={styles.cardActionTouch}
                  >
                    <View style={[styles.cardActionButton, styles.reorderButton]}>
                      <RotateCcw size={15} color={COLORS.textPrimary} />
                      <Text style={styles.reorderButtonText} numberOfLines={1}>
                        Pesan Lagi
                      </Text>
                    </View>
                  </ScalePressable>
                ) : null}
              </View>
            </Animated.View>
          );
        })}
      </Animated.ScrollView>

      <MainBottomNavigation scrollY={scrollY} />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bgPrimary },
  header: {
    minHeight: LAYOUT.headerHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDefault,
    backgroundColor: COLORS.glassSurface,
    overflow: "hidden",
  },
  scroll: { flex: 1 },
  headerSpecular: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 1.5,
    backgroundColor: COLORS.glassHighlight,
  },
  summaryStrip: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 4,
  },
  summaryTile: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: "center",
    borderWidth: 1,
    gap: 4,
  },
  summaryTileBlue: {
    backgroundColor: "rgba(234, 245, 255, 0.92)",
    borderColor: "rgba(108, 181, 240, 0.45)",
  },
  summaryTileWarm: {
    backgroundColor: "rgba(255, 244, 229, 0.92)",
    borderColor: "rgba(247, 206, 154, 0.65)",
  },
  summaryTileGreen: {
    backgroundColor: "rgba(232, 247, 239, 0.92)",
    borderColor: "rgba(22, 132, 91, 0.28)",
  },
  summaryIconBlue: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryIconWarm: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: COLORS.brandYellow,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryIconGreen: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryNumber: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.textPrimary,
    fontVariant: ["tabular-nums"],
  },
  summaryCaption: {
    fontSize: 11.5,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  orderIconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  skeletonCol: { gap: SPACING.sm },
  skeletonBlock: {
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceSecondary,
  },
  iconButton: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
  },
  headerActionSurface: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.78)",
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
  },
  content: {
    width: "100%",
    flexGrow: 1,
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.base,
    paddingBottom: SPACING["2xl"],
  },
  loadingState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    color: COLORS.textSecondary,
    marginTop: SPACING.sm,
  },
  errorMessage: {
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.errorSurface,
    padding: SPACING.base,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 13,
  },
  emptyState: {
    flexGrow: 1,
    minHeight: 420,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING["2xl"],
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.card,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.brandBlueSoft,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    marginTop: SPACING.base,
  },
  emptySubtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    marginTop: SPACING.sm,
    textAlign: "center",
  },
  catalogButton: {
    minHeight: LAYOUT.controlHeight,
    minWidth: 160,
    alignItems: "center",
    justifyContent: "center",
    marginTop: SPACING.xl,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlue,
  },
  catalogButtonText: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  orderCard: {
    backgroundColor: COLORS.surfaceCard,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    marginBottom: SPACING.base,
  },
  orderTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  orderIdentity: {
    flex: 1,
  },
  orderNumber: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  orderDate: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: SPACING.xs,
    fontVariant: ["tabular-nums"],
  },
  statusBadge: {
    maxWidth: 150,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.brandBlueSoft,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  statusText: {
    color: COLORS.brandBlueDark,
    fontSize: 12,
    fontWeight: "700",
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderDefault,
    marginVertical: SPACING.base,
  },
  serviceName: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  serviceMeta: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: SPACING.xs,
    fontVariant: ["tabular-nums"],
  },
  address: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: SPACING.sm,
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: SPACING.base,
  },
  totalLabel: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  totalValue: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  cardActionsRow: {
    flexDirection: "row",
    gap: SPACING.sm,
    marginTop: SPACING.base,
  },
  cardActionTouch: {
    flex: 1,
    minHeight: TOUCH_TARGET.min,
  },
  cardActionButton: {
    flex: 1,
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.input,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: SPACING.sm,
  },
  trackButton: {
    backgroundColor: COLORS.brandBlueSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
  },
  trackButtonText: {
    color: COLORS.brandBlueDark,
    fontSize: 13,
    fontWeight: "700",
  },
  reorderButton: {
    backgroundColor: COLORS.brandBlue,
  },
  reorderButtonText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  reviewButton: {
    backgroundColor: COLORS.brandOrangeSoft,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
  },
  reviewButtonText: {
    color: COLORS.textOnWarm,
    fontSize: 13,
    fontWeight: "700",
  },
  filterSection: {
    marginBottom: SPACING.base,
    gap: SPACING.sm,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfaceCard,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.input,
    paddingHorizontal: SPACING.md,
    minHeight: 44,
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 13,
  },
  filterChipsRow: {
    gap: SPACING.sm,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceCard,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  filterChipActive: {
    backgroundColor: COLORS.brandBlue,
    borderColor: COLORS.brandBlue,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: COLORS.textPrimary,
  },
  emptyFilterBox: {
    backgroundColor: COLORS.surfaceCard,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.card,
    padding: SPACING.xl,
    alignItems: "center",
  },
  pressed: { opacity: 0.75 },
});
