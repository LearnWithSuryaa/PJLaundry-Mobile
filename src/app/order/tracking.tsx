import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  Check,
  CheckCircle2,
  Clock,
  Home,
  Package,
  Printer,
  RefreshCw,
  Share2,
  Star,
  Truck,
  WashingMachine,
  XCircle,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { useAuth } from "../../features/auth/AuthProvider";
import {
  type OrderReceiptPayload,
  printOrderReceipt,
  shareOrderReceiptPdf,
  triggerHapticImpact,
  triggerHapticNotification,
} from "../../features/device/deviceAccess";
import { acknowledgeCheckout } from "../../features/services/checkoutSubmission";
import {
  cancelOrder,
  getMyOrders,
  getOrderById,
  type OrderApiItem,
} from "../../features/services/servicesApi";
import {
  formatPickupDate,
  formatRupiah,
  PICKUP_TIME_SLOTS,
} from "../../features/services/servicesData";
import {
  COLORS,
  RADIUS,
  SHADOWS,
  SPACING,
  TOUCH_TARGET,
} from "../../theme/tokens";

const TRACKING_STEPS = [
  {
    statusKey: "pending",
    title: "Menunggu Konfirmasi",
    description: "Pesanan diterima dan menunggu konfirmasi outlet.",
    icon: Clock,
    badgeText: "Menunggu",
  },
  {
    statusKey: "confirmed",
    title: "Pesanan Dikonfirmasi",
    description: "Outlet telah mengonfirmasi pesanan Anda.",
    icon: CheckCircle2,
    badgeText: "Dikonfirmasi",
  },
  {
    statusKey: "pickup_scheduled",
    title: "Penjemputan Terjadwal",
    description: "Jadwal penjemputan sudah ditetapkan.",
    icon: Truck,
    badgeText: "Terjadwal",
  },
  {
    statusKey: "processing",
    title: "Sedang Dicuci",
    description: "Cucian sedang diproses oleh outlet.",
    icon: WashingMachine,
    badgeText: "Diproses",
  },
  {
    statusKey: "completed",
    title: "Selesai",
    description: "Proses layanan telah selesai.",
    icon: Package,
    badgeText: "Selesai",
  },
];

export default function OrderTrackingScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const params = useLocalSearchParams<{
    orderNumber?: string;
    orderId?: string;
    serviceName?: string;
    quantity?: string;
    pickupDate?: string;
    slotName?: string;
    slotHours?: string;
    detergentName?: string;
    address?: string;
    paymentMethod?: string;
    grandTotal?: string;
    status?: string;
    outletName?: string;
    fromCheckout?: string;
  }>();

  const [liveOrder, setLiveOrder] = useState<OrderApiItem | null>(null);
  const [liveStatus, setLiveStatus] = useState<string | undefined>(
    params.status,
  );
  const [isRefreshingStatus, setIsRefreshingStatus] = useState(false);

  useEffect(() => {
    if (!session?.access_token || !params.orderNumber) return;
    let active = true;
    const token = session.access_token;
    const refresh = async () => {
      try {
        const matched = params.orderId
          ? await getOrderById(params.orderId, token)
          : (await getMyOrders(token)).find(
              (order) =>
                order.order_number?.toLowerCase() ===
                  params.orderNumber?.toLowerCase() ||
                order.id.toLowerCase() === params.orderNumber?.toLowerCase(),
            );
        if (active && matched) {
          setLiveOrder(matched);
          setLiveStatus(matched.status);
        }
      } catch {
        // Keep the last received status until the next refresh.
      }
    };
    void refresh();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void refresh();
    }, 30000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      active = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [params.orderId, params.orderNumber, session?.access_token]);

  useEffect(() => {
    if (!session?.user.id || !liveOrder?.request_key) return;
    void acknowledgeCheckout(session.user.id, liveOrder.request_key).catch(
      () => undefined,
    );
  }, [session?.user.id, liveOrder?.request_key]);

  const effectiveStatus = liveOrder?.status ?? liveStatus ?? params.status;
  const firstOrderItem = liveOrder?.items?.[0];
  const resolvedServiceName =
    firstOrderItem?.service?.name || params.serviceName || "Belum tersedia";
  const resolvedQuantity = firstOrderItem
    ? `${firstOrderItem.quantity} ${firstOrderItem.service?.unit || "kg"}`
    : params.quantity || "Belum tersedia";
  const matchedSlot = PICKUP_TIME_SLOTS.find(
    (slot) => slot.id === liveOrder?.pickup_slot,
  );
  const rawPickupDate = liveOrder?.pickup_date || params.pickupDate || "";
  const resolvedPickupDate = rawPickupDate
    ? formatPickupDate(rawPickupDate)
    : "";
  const resolvedSlotName =
    matchedSlot?.slotName ||
    params.slotName ||
    liveOrder?.pickup_slot ||
    "Belum tersedia";
  const resolvedSlotHours = matchedSlot?.hours || params.slotHours || "";
  const resolvedDetergentName =
    firstOrderItem?.notes || params.detergentName || "Belum tersedia";
  const resolvedAddress =
    liveOrder?.pickup_address || params.address || "Alamat penjemputan";
  const resolvedGrandTotal =
    liveOrder?.total_amount ??
    liveOrder?.total_price ??
    parseInt(params.grandTotal || "0", 10);

  const isCancelled =
    effectiveStatus?.toLowerCase().includes("cancel") ||
    effectiveStatus?.toLowerCase().includes("batal");

  // ==========================================================================
  // [MODUL 2 - useState]
  // Menyimpan indeks langkah proses cucian yang sedang berjalan (0 -> 1 -> 2)
  // ==========================================================================
  const currentStepIndex = Math.max(
    0,
    TRACKING_STEPS.findIndex(
      (step) => step.statusKey === effectiveStatus?.toLowerCase(),
    ),
  );

  const handleRefreshStatus = async () => {
    if (!session?.access_token || !params.orderNumber) return;
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    setIsRefreshingStatus(true);
    try {
      const target = params.orderNumber.toLowerCase();
      const matched = params.orderId
        ? await getOrderById(params.orderId, session.access_token)
        : (await getMyOrders(session.access_token)).find(
            (order) =>
              order.order_number?.toLowerCase() === target ||
              order.id.toLowerCase() === target,
          );
      if (matched) {
        setLiveOrder(matched);
        setLiveStatus(matched.status);
        void triggerHapticNotification(
          Haptics.NotificationFeedbackType.Success,
        );
      } else {
        Alert.alert(
          "Pesanan Tidak Ditemukan",
          "Data pesanan belum tersedia untuk diperbarui.",
        );
      }
    } catch (error) {
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        "Gagal Memperbarui Status",
        error instanceof Error
          ? error.message
          : "Status pesanan tidak dapat diambil dari server.",
      );
    } finally {
      setIsRefreshingStatus(false);
    }
  };

  // ==========================================================================
  // [MODUL 2 - Fungsi Router Lain]
  // router.dismiss() (menutup modal checkout) atau kembali ke katalog layanan
  // ==========================================================================
  const handleFinishAndClose = useCallback(() => {
    const parentNav = navigation.getParent();
    if (parentNav?.canGoBack()) {
      parentNav.goBack();
      return;
    }
    // Menutup modal nested stack dan kembali ke layar katalog layanan
    if (router.canGoBack()) {
      router.dismiss();
    } else {
      router.replace("/services");
    }
  }, [navigation, router]);

  useEffect(() => {
    navigation.setOptions({
      gestureEnabled: params.fromCheckout !== "1",
    });
  }, [navigation, params.fromCheckout]);

  useEffect(() => {
    if (params.fromCheckout !== "1") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      handleFinishAndClose();
      return true;
    });
    return () => sub.remove();
  }, [handleFinishAndClose, params.fromCheckout]);

  const [isCancelling, setIsCancelling] = useState(false);
  const canCancel =
    !!liveOrder &&
    ["pending", "confirmed"].includes(liveOrder.status) &&
    liveOrder.payment_status === "unpaid";
  const confirmCancellation = () => {
    if (!liveOrder || !session?.access_token) return;
    const id = liveOrder.id;
    const token = session.access_token;
    Alert.alert(
      "Batalkan pesanan?",
      "Pesanan yang dibatalkan tidak dapat diproses kembali.",
      [
        { text: "Kembali", style: "cancel" },
        {
          text: "Batalkan",
          style: "destructive",
          onPress: () => {
            setIsCancelling(true);
            void cancelOrder(id, token)
              .then((order) => {
                setLiveOrder((previous) =>
                  previous ? { ...previous, ...order } : order,
                );
                setLiveStatus(order.status);
              })
              .catch((error: unknown) => {
                Alert.alert(
                  "Pembatalan gagal",
                  error instanceof Error ? error.message : "Silakan coba lagi.",
                );
              })
              .finally(() => setIsCancelling(false));
          },
        },
      ],
    );
  };

  const currentStep = TRACKING_STEPS[currentStepIndex];
  const isAllCompleted = currentStepIndex === TRACKING_STEPS.length - 1;

  const [isPrinting, setIsPrinting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  const receiptPayload = useMemo<OrderReceiptPayload>(
    () => ({
      orderNumber: liveOrder?.order_number || params.orderNumber || "PJ-DRAFT",
      statusLabel: isCancelled ? "Pesanan Dibatalkan" : currentStep.badgeText,
      serviceName: resolvedServiceName,
      quantity: resolvedQuantity,
      slotName: resolvedSlotName,
      slotHours: resolvedSlotHours,
      detergentName: resolvedDetergentName,
      address: resolvedAddress,
      paymentMethod:
        params.paymentMethod ||
        (liveOrder?.payment_method === "qris_pickup"
          ? "QRIS saat Dijemput"
          : liveOrder?.payment_method === "cash_pickup"
            ? "Tunai saat Dijemput"
            : "Belum tercatat"),
      grandTotalFormatted: formatRupiah(resolvedGrandTotal),
      printedAt: new Date().toLocaleString("id-ID"),
    }),
    [
      currentStep.badgeText,
      isCancelled,
      liveOrder?.order_number,
      liveOrder?.payment_method,
      params.orderNumber,
      params.paymentMethod,
      resolvedAddress,
      resolvedDetergentName,
      resolvedGrandTotal,
      resolvedQuantity,
      resolvedServiceName,
      resolvedSlotHours,
      resolvedSlotName,
    ],
  );

  const handlePrintReceipt = async () => {
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    setIsPrinting(true);
    try {
      await printOrderReceipt(receiptPayload);
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        "Gagal Mencetak Struk",
        error instanceof Error
          ? error.message
          : "Dialog cetak tidak tersedia di perangkat ini.",
      );
    } finally {
      setIsPrinting(false);
    }
  };

  const handleShareReceiptPdf = async () => {
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    setIsSharing(true);
    try {
      const result = await shareOrderReceiptPdf(receiptPayload);
      if (!result.shared) {
        Alert.alert(
          "Berbagi Tidak Tersedia",
          `File PDF berhasil dibuat di perangkat (${result.uri}), namun fitur berbagi tidak didukung pada platform ini.`,
        );
      } else {
        void triggerHapticNotification(
          Haptics.NotificationFeedbackType.Success,
        );
      }
    } catch (error) {
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        "Gagal Membagikan PDF",
        error instanceof Error
          ? error.message
          : "File PDF struk tidak dapat dibuat.",
      );
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <StatusBar style="dark" />

      {/* Header Pemantauan Status Cuci */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Pemantauan Status Cuci</Text>
          <Text style={styles.headerSubtitle}>
            No. Ref: {params.orderNumber || "Belum tersedia"}
          </Text>
        </View>

        {/* 
          [MODUL 2 - Fungsi Router Lain]
          Tombol router.dismiss() di header
        */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tutup pelacakan pesanan dan kembali ke katalog"
          onPress={handleFinishAndClose}
          style={({ pressed }) => [
            styles.headerTouch,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.homeIconSurface}>
            <Home size={18} color={COLORS.brandBlueDark} />
          </View>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 110 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Live Status Hero Card */}
        <View
          style={[styles.heroCard, isCancelled && styles.heroCardCancelled]}
        >
          <View style={styles.heroTopRow}>
            <View
              style={[
                styles.statusBadge,
                isCancelled && styles.statusBadgeCancelled,
              ]}
            >
              <CheckCircle2
                size={16}
                color={isCancelled ? COLORS.error : COLORS.success}
              />
              <Text
                style={[
                  styles.statusBadgeText,
                  isAllCompleted &&
                    !isCancelled &&
                    styles.statusBadgeTextCompleted,
                  isCancelled && styles.statusBadgeTextCancelled,
                ]}
              >
                {isCancelled ? "Pesanan Dibatalkan" : currentStep.badgeText}
              </Text>
            </View>

            <View style={styles.timerBadge}>
              <Clock size={13} color={COLORS.textSecondary} />
              <Text style={styles.timerBadgeText}>
                {effectiveStatus ?? "Status dari pesanan"}
              </Text>
            </View>
          </View>

          <Text style={styles.heroStepTitle}>
            {isCancelled ? "Pesanan Dibatalkan" : currentStep.title}
          </Text>
          <Text style={styles.heroStepDesc}>
            {isCancelled
              ? "Pesanan ini telah dibatalkan. Silakan buat pesanan baru jika masih membutuhkan layanan laundry."
              : currentStep.description}
          </Text>

          {/* Progress Bar Horizontal */}
          <View style={styles.progressBarBackground}>
            <View
              style={[
                styles.progressBarFill,
                {
                  width: `${((currentStepIndex + 1) / TRACKING_STEPS.length) * 100}%`,
                },
              ]}
            />
          </View>
        </View>

        {/* 
          [MODUL 2 - useEffect]
          Timeline Stepper: "Penjemputan" -> "Sedang Dicuci" -> "Selesai"
        */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardSectionTitleNoMargin}>
              Tahapan Pelacakan Cucian
            </Text>
            {session?.access_token && params.orderNumber ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Perbarui status pesanan dari server"
                disabled={isRefreshingStatus}
                onPress={handleRefreshStatus}
                style={({ pressed }) => [pressed && styles.pressed]}
              >
                <View style={styles.refreshStatusButton}>
                  {isRefreshingStatus ? (
                    <ActivityIndicator
                      size="small"
                      color={COLORS.brandBlueDark}
                    />
                  ) : (
                    <RefreshCw size={14} color={COLORS.brandBlueDark} />
                  )}
                  <Text style={styles.refreshStatusText}>
                    {isRefreshingStatus ? "Memuat..." : "Perbarui"}
                  </Text>
                </View>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.timelineList}>
            {TRACKING_STEPS.map((step, idx) => {
              const isPassed = currentStepIndex > idx;
              const isCurrent = currentStepIndex === idx;
              const StepIcon = step.icon;

              return (
                <View key={step.statusKey} style={styles.timelineItem}>
                  <View style={styles.timelineLeftColumn}>
                    {/* Circle Node */}
                    <View
                      style={[
                        styles.timelineNode,
                        isPassed && styles.timelineNodePassed,
                        isCurrent && styles.timelineNodeCurrent,
                      ]}
                    >
                      {isPassed ? (
                        <Check size={14} color="#FFFFFF" strokeWidth={3} />
                      ) : (
                        <StepIcon
                          size={14}
                          color={
                            isCurrent
                              ? COLORS.brandBlueDark
                              : COLORS.textDisabled
                          }
                        />
                      )}
                    </View>

                    {/* Connecting Line */}
                    {idx < TRACKING_STEPS.length - 1 ? (
                      <View
                        style={[
                          styles.timelineLine,
                          isPassed && styles.timelineLinePassed,
                        ]}
                      />
                    ) : null}
                  </View>

                  <View style={styles.timelineContent}>
                    <Text
                      style={[
                        styles.timelineTitle,
                        isCurrent && styles.timelineTitleCurrent,
                        isPassed && styles.timelineTitlePassed,
                      ]}
                    >
                      {step.title}
                    </Text>
                    <Text style={styles.timelineDesc}>{step.description}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Rincian Pesanan Aktif */}
        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>Informasi Pesanan</Text>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Layanan:</Text>
            <Text style={styles.infoVal}>
              {resolvedServiceName} ({resolvedQuantity})
            </Text>
          </View>

          {resolvedPickupDate ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Tanggal Jemput:</Text>
              <Text style={styles.infoVal}>{resolvedPickupDate}</Text>
            </View>
          ) : null}

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Slot Jadwal:</Text>
            <Text style={styles.infoVal}>
              {resolvedSlotHours
                ? `${resolvedSlotName} (${resolvedSlotHours})`
                : resolvedSlotName}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Formula Pewangi:</Text>
            <Text style={styles.infoVal}>{resolvedDetergentName}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Metode Pembayaran:</Text>
            <Text style={styles.infoVal}>
              {params.paymentMethod ||
                (liveOrder?.payment_method === "qris_pickup"
                  ? "QRIS saat Dijemput"
                  : liveOrder?.payment_method === "cash_pickup"
                    ? "Tunai saat Dijemput"
                    : "Belum tercatat")}
            </Text>
          </View>

          {params.outletName ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Cabang Outlet:</Text>
              <Text style={styles.infoVal}>{params.outletName}</Text>
            </View>
          ) : null}

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Status Pembayaran:</Text>
            <Text style={styles.infoVal}>
              {liveOrder?.payment_status === "paid"
                ? "Lunas"
                : liveOrder?.payment_status === "unpaid"
                  ? "Belum dibayar"
                  : "Belum tercatat"}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Total Pembayaran:</Text>
            <Text style={styles.infoValBold}>
              {formatRupiah(resolvedGrandTotal)}
            </Text>
          </View>
        </View>

        {canCancel ? (
          <View style={styles.card}>
            <Text style={styles.cardSectionTitle}>Pembatalan Pesanan</Text>
            <Text style={styles.receiptSubtitle}>
              Pesanan yang belum dibayar dan belum dijadwalkan kurir masih dapat dibatalkan.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Batalkan pesanan ini"
              disabled={isCancelling}
              onPress={confirmCancellation}
              style={({ pressed }) => [
                styles.cancelOrderTouch,
                pressed && !isCancelling && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.cancelOrderSurface,
                  isCancelling && styles.cancelOrderBtnDisabled,
                ]}
              >
                {isCancelling ? (
                  <ActivityIndicator size="small" color={COLORS.error} />
                ) : (
                  <XCircle size={17} color={COLORS.error} />
                )}
                <Text style={styles.cancelOrderBtnText}>
                  {isCancelling ? "Membatalkan pesanan..." : "Batalkan Pesanan"}
                </Text>
              </View>
            </Pressable>
          </View>
        ) : null}

        {/* Aksi Struk Digital (expo-print & expo-sharing) */}
        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>Struk Digital Pesanan</Text>
          <Text style={styles.receiptSubtitle}>
            Cetak langsung atau simpan dan bagikan bukti transaksi dalam format
            PDF.
          </Text>
          <View style={styles.receiptActionsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cetak struk pesanan"
              disabled={isPrinting || isSharing || !liveOrder}
              onPress={handlePrintReceipt}
              style={({ pressed }) => [
                styles.receiptButtonTouch,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.receiptButton, styles.printButton]}>
                {isPrinting ? (
                  <ActivityIndicator
                    size="small"
                    color={COLORS.brandBlueDark}
                  />
                ) : (
                  <Printer size={16} color={COLORS.brandBlueDark} />
                )}
                <Text style={styles.printButtonText} numberOfLines={1}>
                  {isPrinting ? "Menyiapkan..." : "Cetak Struk"}
                </Text>
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bagikan struk pesanan dalam format PDF"
              disabled={isPrinting || isSharing || !liveOrder}
              onPress={handleShareReceiptPdf}
              style={({ pressed }) => [
                styles.receiptButtonTouch,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.receiptButton, styles.shareButton]}>
                {isSharing ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Share2 size={16} color="#FFFFFF" />
                )}
                <Text style={styles.shareButtonText} numberOfLines={1}>
                  {isSharing ? "Membuat PDF..." : "Bagikan PDF"}
                </Text>
              </View>
            </Pressable>
          </View>

          {isAllCompleted && !isCancelled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Beri ulasan untuk layanan ini"
              onPress={() => {
                void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
                router.push({
                  pathname: "/outlets",
                  params: { tab: "reviews" },
                } as any);
              }}
              style={({ pressed }) => [
                styles.reviewPromptTouch,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.reviewPromptButton}>
                <Star size={15} color={COLORS.textOnWarm} />
                <Text style={styles.reviewPromptText}>
                  Puas dengan hasilnya? Beri Ulasan
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      {/* 
        Bottom Action:
        [MODUL 2 - Fungsi Router Lain]
        Tombol router.dismiss() untuk kembali ke katalog layanan
      */}
      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Selesai dan kembali ke katalog layanan"
          onPress={handleFinishAndClose}
          style={({ pressed }) => [styles.fullTouch, pressed && styles.pressed]}
        >
          <View style={styles.buttonSurface}>
            <Text style={styles.buttonText}>
              {isAllCompleted
                ? "Selesai (Kembali ke Katalog)"
                : "Tutup Pemantauan"}
            </Text>
          </View>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: COLORS.surfacePrimary,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDefault,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  headerTouch: {
    minWidth: TOUCH_TARGET.min,
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
  },
  homeIconSurface: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.brandBlueSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    padding: SPACING.base,
    gap: SPACING.base,
  },
  heroCard: {
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
    ...SHADOWS.card,
  },
  heroCardCancelled: {
    borderColor: COLORS.error,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.brandBlueSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  statusBadgeCancelled: {
    backgroundColor: COLORS.errorSurface,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  statusBadgeTextCompleted: {
    color: COLORS.success,
  },
  statusBadgeTextCancelled: {
    color: COLORS.error,
  },
  timerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  timerBadgeText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  heroStepTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.textPrimary,
  },
  heroStepDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 16,
  },
  progressBarBackground: {
    height: 6,
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: COLORS.brandBlue,
    borderRadius: 3,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    gap: 8,
  },
  cardSectionTitleNoMargin: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  refreshStatusButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.brandBlueSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
  },
  refreshStatusText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  card: {
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    ...SHADOWS.subtle,
  },
  cardSectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginBottom: 16,
  },
  timelineList: {
    gap: 0,
  },
  timelineItem: {
    flexDirection: "row",
    minHeight: 64,
  },
  timelineLeftColumn: {
    alignItems: "center",
    width: 32,
    marginRight: 12,
  },
  timelineNode: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.borderDefault,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  timelineNodePassed: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  timelineNodeCurrent: {
    backgroundColor: COLORS.brandBlueSoft,
    borderColor: COLORS.brandBlue,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: COLORS.borderDefault,
    marginVertical: 4,
  },
  timelineLinePassed: {
    backgroundColor: COLORS.success,
  },
  timelineContent: {
    flex: 1,
    paddingBottom: 16,
  },
  timelineTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  timelineTitleCurrent: {
    color: COLORS.brandBlueDark,
    fontWeight: "700",
  },
  timelineTitlePassed: {
    color: COLORS.textPrimary,
    fontWeight: "700",
  },
  timelineDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  infoLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  infoVal: {
    fontSize: 13,
    color: COLORS.textPrimary,
    fontWeight: "600",
  },
  infoValBold: {
    fontSize: 14,
    color: COLORS.brandBlueDark,
    fontWeight: "800",
  },
  receiptSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
    marginBottom: 12,
  },
  receiptActionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  receiptButtonTouch: {
    flex: 1,
    minHeight: TOUCH_TARGET.min,
  },
  receiptButton: {
    flex: 1,
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.input,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  printButton: {
    backgroundColor: COLORS.brandBlueSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
  },
  printButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  shareButton: {
    backgroundColor: COLORS.brandBlueDark,
  },
  shareButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  reviewPromptTouch: {
    marginTop: 10,
  },
  reviewPromptButton: {
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.input,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.brandOrangeSoft,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
    paddingHorizontal: 12,
  },
  reviewPromptText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textOnWarm,
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: COLORS.surfacePrimary,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderDefault,
    ...SHADOWS.card,
  },
  fullTouch: {
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
  },
  cancelOrderTouch: {
    minHeight: TOUCH_TARGET.min,
  },
  cancelOrderSurface: {
    minHeight: TOUCH_TARGET.min,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: SPACING.base,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.errorSurface,
    borderWidth: 1.5,
    borderColor: COLORS.error,
  },
  cancelOrderBtnDisabled: {
    opacity: 0.6,
  },
  cancelOrderBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.error,
  },
  buttonSurface: {
    minHeight: TOUCH_TARGET.min,
    backgroundColor: COLORS.brandBlueDark,
    borderRadius: RADIUS.button,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: COLORS.brandBlueDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.8,
  },
});
