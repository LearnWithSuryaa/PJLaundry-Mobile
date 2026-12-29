import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import {
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from "lucide-react-native";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import AppGlassHeader from "../../components/common/AppGlassHeader";
import LiquidBackdrop from "../../components/common/LiquidBackdrop";
import ScalePressable from "../../components/common/ScalePressable";

import {
  DETERGENT_OPTIONS,
  formatPickupDate,
  formatRupiah,
  getSpeedExtraFee,
  normalizeSpeedOption,
  PICKUP_TIME_SLOTS,
} from "../../features/services/servicesData";
import {
  ApiRequestError,
  quoteOrder,
  type CreateOrderPayload,
  type PriceBreakdown,
  type OrderApiItem,
  getPromos,
  getServiceById,
  type LaundryPromo,
} from "../../features/services/servicesApi";
import {
  getPendingCheckout, submitCheckout, resolvePendingCheckout,
} from "../../features/services/checkoutSubmission";
import type { LaundryService } from "../../features/services/servicesData";
import { useAuth } from "../../features/auth/AuthProvider";
import { sendInstantOrderNotification } from "../../features/device/notifications";
import {
  calculateDeliveryFee,
  formatDistanceKm,
  triggerHapticImpact,
  triggerHapticNotification,
} from "../../features/device/deviceAccess";
import { COLORS, RADIUS, SHADOWS, SPACING, TOUCH_TARGET } from "../../theme/tokens";

export default function OrderSummaryScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });
  const { session, signOut } = useAuth();
  const params = useLocalSearchParams<{
    serviceId?: string;
    quantity?: string;
    slotId?: string;
    detergentId?: string;
    dateId?: string;
    pickupDate?: string;
    address?: string;
    notes?: string;
    outletId?: string;
    outletName?: string;
    pickupLat?: string;
    pickupLng?: string;
    distanceKm?: string;
    promoCode?: string;
    speedOption?: string;
    subtotal?: string;
    deliveryFee?: string;
    detergentFee?: string;
    total?: string;
  }>();

  const [selectedService, setSelectedService] = useState<LaundryService | null>(null);
  const [promos, setPromos] = useState<LaundryPromo[]>([]);
  const [promoCodeInput, setPromoCodeInput] = useState<string>(params.promoCode ?? "");
  const [appliedPromoCode, setAppliedPromoCode] = useState<string>(params.promoCode ?? "");
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    getPromos()
      .then((list) => setPromos(list.filter((item) => item.is_active)))
      .catch(() => undefined);

    if (!params.serviceId) {
      return;
    }

    getServiceById(params.serviceId)
      .then((service) => {
        if (!service) throw new Error("Layanan pesanan tidak ditemukan.");
        setSelectedService(service);
      })
      .catch((error: unknown) => {
        setServiceError(
          error instanceof Error ? error.message : "Layanan pesanan tidak dapat dimuat.",
        );
      });
  }, [params.serviceId]);

  const resolvedServiceError =
    serviceError ??
    (!params.serviceId ? "Layanan pesanan tidak ditemukan." : null);

  const quantity = parseInt(params.quantity || "1", 10);
  const selectedSlot = useMemo(() => {
    return (
      PICKUP_TIME_SLOTS.find((s) => s.id === params.slotId) ??
      PICKUP_TIME_SLOTS[0]
    );
  }, [params.slotId]);

  const selectedDetergent = useMemo(() => {
    return (
      DETERGENT_OPTIONS.find((d) => d.id === params.detergentId) ??
      DETERGENT_OPTIONS[0]
    );
  }, [params.detergentId]);

  // [MODUL 2 - useState]
  //  Pilihan metode bayar 
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "tunai">("qris");

  const [quote, setQuote] = useState<{ key: string; price: PriceBreakdown } | null>(null);
  const [quoteError, setQuoteError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [quoteRevision, setQuoteRevision] = useState(0);
  const submittingRef = useRef(false);
  const [hasPendingCheckout, setHasPendingCheckout] = useState(false);
  const [isCheckingPending, setIsCheckingPending] = useState(false);
  const activePromo = useMemo(() => {
    const code = appliedPromoCode.trim().toUpperCase();
    return promos.find((item) => item.code.toUpperCase() === code) ?? null;
  }, [appliedPromoCode, promos]);

  const parsedPickupLat = params.pickupLat ? Number(params.pickupLat) : NaN;
  const parsedPickupLng = params.pickupLng ? Number(params.pickupLng) : NaN;
  const hasPickupCoords =
    Number.isFinite(parsedPickupLat) && Number.isFinite(parsedPickupLng);
  const parsedDistanceKm = params.distanceKm ? Number(params.distanceKm) : NaN;
  const fallbackDistanceKm = Number.isFinite(parsedDistanceKm)
    ? parsedDistanceKm
    : null;

  const resolvedSpeedOption = normalizeSpeedOption(
    params.speedOption,
    selectedService?.isExpress,
  );
  const speedExtraPerUnit = selectedService
    ? getSpeedExtraFee(resolvedSpeedOption, selectedService.isExpress)
    : 0;

  const checkout = useMemo((): Omit<CreateOrderPayload, "request_key" | "expected_total"> | null => {
    if (!selectedService || !params.outletId || !params.pickupDate) return null;
    return {
      pickup_address: params.address || "",
      ...(hasPickupCoords
        ? {
            pickup_latitude: parsedPickupLat,
            pickup_longitude: parsedPickupLng,
          }
        : {}),
      pickup_date: params.pickupDate,
      pickup_slot: (params.slotId || "pagi") as "pagi",
      outlet_id: params.outletId,
      order_notes: params.notes?.trim() || undefined,
      detergent_id: (params.detergentId || "regular") as CreateOrderPayload["detergent_id"],
      speed_option: resolvedSpeedOption,
      express_upgrade: resolvedSpeedOption !== "regular" && !selectedService.isExpress,
      promo_code: appliedPromoCode.trim().toUpperCase() || undefined,
      payment_method: paymentMethod === "qris" ? "qris_pickup" : "cash_pickup",
      items: [{ service_id: selectedService.id, quantity, notes: selectedDetergent.name }],
    };
  }, [selectedService, params.outletId, params.pickupDate, params.address, hasPickupCoords,
    parsedPickupLat, parsedPickupLng, params.slotId, params.notes, params.detergentId,
    resolvedSpeedOption, appliedPromoCode, paymentMethod, quantity, selectedDetergent.name]);
  const quoteKey = JSON.stringify(checkout);
  const visibleQuoteError =
    quoteError?.key === quoteKey ? quoteError.message : null;
  useEffect(() => {
    let current = true;
    if (!checkout || !session?.access_token) {
      return;
    }
    quoteOrder(checkout, session.access_token).then((price) => {
      if (current) {
        setQuote({ key: quoteKey, price });
        setQuoteError(null);
      }
    }).catch((error: unknown) => {
      if (current) {
        setQuoteError({
          key: quoteKey,
          message:
            error instanceof Error
              ? error.message
              : "Estimasi tidak tersedia.",
        });
      }
    });
    return () => { current = false; };
  }, [checkout, quoteKey, quoteRevision, session?.access_token]);
  const price = quote?.key === quoteKey ? quote.price : null;
  const isQuoting = Boolean(
    checkout &&
      session?.access_token &&
      quote?.key !== quoteKey &&
      quoteError?.key !== quoteKey,
  );
  const fallbackSubtotal = selectedService
    ? (selectedService.price + speedExtraPerUnit) * quantity
    : 0;
  const fallbackDeliveryFee = selectedService
    ? calculateDeliveryFee(fallbackDistanceKm)
    : 0;
  const resolvedDistanceKm =
    price && typeof price.distance_km === "number"
      ? price.distance_km
      : fallbackDistanceKm;
  const fallbackDetergentFee = selectedDetergent.extraPrice;
  const baseSubtotal = price
    ? price.service_subtotal + price.express_fee
    : fallbackSubtotal;
  const initialDeliveryFee = price ? price.delivery_fee : fallbackDeliveryFee;
  const initialDetergentFee = price
    ? price.detergent_fee
    : fallbackDetergentFee;
  const promoDiscount = price?.discount ?? 0;
  const adminFee = 0;
  const grandTotal = price
    ? price.total
    : baseSubtotal + initialDetergentFee + initialDeliveryFee;
  const isPayDisabled =
    isSubmitting || isCheckingPending || !price || hasPendingCheckout;

  const dismissOrderModal = useCallback(() => {
    const parentNav = navigation.getParent();
    if (parentNav?.canGoBack()) {
      parentNav.goBack();
      return;
    }
    if (router.canGoBack()) {
      router.dismiss();
    } else {
      router.replace("/services");
    }
  }, [navigation, router]);

  // ==========================================================================
  // [MODUL 2 - push() & back()]
  // router.back() untuk kembali ke Form Jadwal Penjemputan
  // ==========================================================================
  const handleBackToForm = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/order");
    }
  };

  // ==========================================================================
  // [MODUL 2 - Fungsi Router Lain]
  // router.dismiss() untuk membatalkan seluruh flow order dan menutup modal
  // serta router.canGoBack() untuk validasi keamanan navigasi
  // ==========================================================================
  const handleDismissOrder = () => {
    Alert.alert(
      "Batalkan Pemesanan?",
      "Detail penjemputan yang telah diisi akan dibatalkan.",
      [
        { text: "Lanjutkan Isi Form", style: "cancel" },
        {
          text: "Ya, Batalkan",
          style: "destructive",
          onPress: () => {
            // [MODUL 2 - Fungsi Router Lain] Menutup modal checkout dan kembali ke katalog
            dismissOrderModal();
          },
        },
      ]
    );
  };

  // ==========================================================================
  // [MODUL 2 - push() & back()]
  // Navigasi router.push() dari Ringkasan Pembayaran -> Pemantauan Status Cuci
  // ==========================================================================
  const openOrder = useCallback(
    (order: OrderApiItem) => {
      void sendInstantOrderNotification(order.order_number ?? order.id).catch(
        () => undefined,
      );
      const matchedSlot =
        PICKUP_TIME_SLOTS.find(
          (slot) => slot.id === (order.pickup_slot || params.slotId),
        ) ?? selectedSlot;
      const resolvedTotal = order.total_price ?? order.total_amount ?? grandTotal;
      const resolvedPaymentMethod =
        (order.payment_method ??
          (paymentMethod === "qris" ? "qris_pickup" : "cash_pickup")) ===
        "qris_pickup"
          ? "QRIS saat Dijemput"
          : "Tunai saat Dijemput";

      router.push({
        pathname: "/order/tracking",
        params: {
          orderNumber: order.order_number ?? order.id,
          orderId: order.id,
          status: order.status,
          serviceName: selectedService?.name ?? "",
          quantity: selectedService
            ? `${quantity} ${selectedService.unit}`
            : String(quantity),
          pickupDate: order.pickup_date || params.pickupDate || "",
          slotName: matchedSlot.slotName,
          slotHours: matchedSlot.hours,
          detergentName: selectedDetergent.name,
          address: order.pickup_address || params.address || "",
          outletName: params.outletName || "",
          paymentMethod: resolvedPaymentMethod,
          grandTotal: String(resolvedTotal),
          fromCheckout: "1",
        },
      });
    },
    [
      grandTotal,
      params.address,
      params.outletName,
      params.pickupDate,
      params.slotId,
      paymentMethod,
      quantity,
      router,
      selectedDetergent.name,
      selectedService,
      selectedSlot,
    ],
  );

  const openOrderRef = useRef(openOrder);
  useEffect(() => {
    openOrderRef.current = openOrder;
  }, [openOrder]);

  const currentUserId = session?.user.id;
  const currentAccessToken = session?.access_token;

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      if (!currentUserId) {
        return () => {
          mounted = false;
        };
      }

      getPendingCheckout(currentUserId)
        .then(async (pending) => {
          if (!mounted) return;
          if (!pending) {
            setHasPendingCheckout(false);
            setIsCheckingPending(false);
            return;
          }
          if (!currentAccessToken || submittingRef.current) {
            setHasPendingCheckout(true);
            return;
          }
          setIsCheckingPending(true);
          try {
            const existingOrder = await resolvePendingCheckout(
              currentUserId,
              currentAccessToken,
            );
            if (!mounted) return;
            setHasPendingCheckout(false);
            if (existingOrder) {
              openOrderRef.current(existingOrder);
            }
          } catch {
            if (mounted) setHasPendingCheckout(true);
          } finally {
            if (mounted) setIsCheckingPending(false);
          }
        })
        .catch(() => {
          if (mounted) setIsCheckingPending(false);
        });

      return () => {
        mounted = false;
      };
    }, [currentAccessToken, currentUserId]),
  );

  const recoverCheckout = async (close: boolean) => {
    if (!session?.access_token || submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const order = close
        ? await resolvePendingCheckout(session.user.id, session.access_token)
        : await submitCheckout(session.user.id, session.access_token);
      setHasPendingCheckout(false);
      if (order) openOrder(order);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Checkout belum dapat diperiksa.");
      const pending = await getPendingCheckout(session.user.id).catch(() => null);
      setHasPendingCheckout(!!pending);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleConfirmAndPay = async () => {
    if (!selectedService || !checkout || !price || submittingRef.current) return;
    const redirectParams = Object.entries(params)
      .filter(([, value]) => typeof value === "string")
      .map(
        ([key, value]) =>
          `${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`,
      )
      .join("&");
    const redirectPath = `/order/summary${redirectParams ? `?${redirectParams}` : ""}`;

    if (!session?.access_token) {
      router.replace({
        pathname: "/auth",
        params: { redirect: redirectPath },
      });
      return;
    }

    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Medium);
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const order = await submitCheckout(session.user.id, session.access_token, {
        ...checkout, expected_total: price.total,
      });
      setHasPendingCheckout(false);
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
      openOrder(order);
    } catch (error: unknown) {
      if (error instanceof ApiRequestError && error.status === 401) {
        try {
          await signOut();
        } catch {
          // Continue to auth even if the expired session cannot be cleared remotely.
        }
        router.replace({
          pathname: "/auth",
          params: { redirect: redirectPath },
        });
        return;
      }

      void triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
      setSubmitError(
        error instanceof ApiRequestError && error.validationErrors?.length
          ? `Validasi request gagal: ${error.validationErrors
              .map((issue) => issue.message)
              .join("; ")}`
          : error instanceof Error
            ? error.message
            : "Pesanan tidak dapat dibuat. Silakan coba lagi.",
      );
    } finally {
      if (session?.user.id) {
        const pending = await getPendingCheckout(session.user.id).catch(() => null);
        setHasPendingCheckout(!!pending);
      }
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (resolvedServiceError || !selectedService) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.emptyState}>
          <Text style={styles.cardHeaderTitle}>
            {resolvedServiceError ?? "Memuat layanan..."}
          </Text>
          {serviceError ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kembali ke formulir pemesanan"
              onPress={handleBackToForm}
              style={styles.retryButton}
            >
              <Text style={styles.retryButtonText}>Kembali</Text>
            </Pressable>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.safeArea}>
      <StatusBar style="dark" />
      <LiquidBackdrop scrollY={scrollY} variant="cool" idPrefix="order-summary" />

      <AppGlassHeader
        title="Ringkasan Pembayaran"
        subtitle="Langkah 2 dari 2 · Verifikasi & bayar"
        scrollY={scrollY}
        idPrefix="order-summary-header"
        onBackPress={handleBackToForm}
        backLabel="Kembali ke formulir jadwal"
        rightSlot={
          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel="Batalkan pesanan dan tutup checkout"
            onPress={handleDismissOrder}
            style={styles.navTouch}
          >
            <View style={styles.iconCircle}>
              <X size={20} color={COLORS.textPrimary} />
            </View>
          </ScalePressable>
        }
      />

      <Animated.ScrollView
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 110 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {isCheckingPending ? (
          <View style={styles.pendingInfoCard}>
            <ActivityIndicator size="small" color={COLORS.brandBlueDark} />
            <Text style={styles.pendingInfoText}>
              Memeriksa status permintaan sebelumnya...
            </Text>
          </View>
        ) : hasPendingCheckout ? (
          <View style={styles.card}>
            <Text style={styles.cardHeaderTitle}>Checkout belum selesai</Text>
            <Text style={styles.pendingDescText}>
              Permintaan sebelumnya belum dapat dipastikan karena gangguan jaringan. Anda dapat mengulangi atau menutup permintaan lama tersebut.
            </Text>
            <View style={styles.recoveryActionsCol}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ulangi permintaan checkout sebelumnya"
                disabled={isSubmitting}
                onPress={() => void recoverCheckout(false)}
                style={({ pressed }) => [
                  pressed && !isSubmitting && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.recoveryPrimaryBtn,
                    isSubmitting && styles.controlDisabled,
                  ]}
                >
                  <Text style={styles.recoveryPrimaryText}>Ulangi Permintaan</Text>
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Periksa dan tutup permintaan lama"
                disabled={isSubmitting}
                onPress={() => void recoverCheckout(true)}
                style={({ pressed }) => [
                  pressed && !isSubmitting && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.recoverySecondaryBtn,
                    isSubmitting && styles.controlDisabled,
                  ]}
                >
                  <Text style={styles.recoverySecondaryText}>
                    Periksa & Tutup Permintaan Lama
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>
        ) : null}
        {submitError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{submitError}</Text>
          </View>
        ) : null}
        {/* Card Rincian Layanan & Penjemputan */}
        <View style={styles.card}>
          <Text style={styles.cardHeaderTitle}>Rincian Penjemputan</Text>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Paket Layanan</Text>
            <Text style={styles.detailValueBold}>{selectedService.name}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Beban / Qty</Text>
            <Text style={styles.detailValue}>
              {quantity} {selectedService.unit}
            </Text>
          </View>

          {params.outletName ? (
            <View style={styles.detailRow}>
              <View style={styles.labelWithIcon}>
                <Building2 size={14} color={COLORS.brandBlue} />
                <Text style={styles.detailLabel}>Cabang Outlet</Text>
              </View>
              <Text style={styles.detailValue}>{params.outletName}</Text>
            </View>
          ) : null}

          {params.pickupDate ? (
            <View style={styles.detailRow}>
              <View style={styles.labelWithIcon}>
                <Calendar size={14} color={COLORS.brandBlue} />
                <Text style={styles.detailLabel}>Tanggal Jemput</Text>
              </View>
              <Text style={styles.detailValue}>
                {formatPickupDate(params.pickupDate)}
              </Text>
            </View>
          ) : null}

          <View style={styles.detailRow}>
            <View style={styles.labelWithIcon}>
              <Clock size={14} color={COLORS.brandBlue} />
              <Text style={styles.detailLabel}>Slot Penjemputan</Text>
            </View>
            <Text style={styles.detailValue}>
              {selectedSlot.slotName} ({selectedSlot.hours})
            </Text>
          </View>

          <View style={styles.detailRow}>
            <View style={styles.labelWithIcon}>
              <Sparkles size={14} color={COLORS.brandBlue} />
              <Text style={styles.detailLabel}>Pewangi Pakaian</Text>
            </View>
            <Text style={styles.detailValue}>{selectedDetergent.name}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.addressBlock}>
            <View style={styles.labelWithIcon}>
              <MapPin size={14} color={COLORS.brandBlue} />
              <Text style={styles.detailLabel}>Alamat Antar-Jemput</Text>
            </View>
            <Text style={styles.addressText}>
              {params.address || "Alamat belum diisi"}
            </Text>
          </View>
        </View>

        {/* 
          [MODUL 2 - useState]
          Komponen Pilihan Metode Pembayaran (QRIS / Tunai)
        */}
        <View style={styles.card}>
          <View style={styles.methodHeader}>
            <CreditCard size={18} color={COLORS.brandBlue} />
            <Text style={styles.cardHeaderTitle}>Metode Pembayaran</Text>
          </View>
          <Text style={styles.methodSubtitle}>
            Pilih metode transaksi yang paling mudah bagi Anda:
          </Text>

          {/* Opsi QRIS */}
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: paymentMethod === "qris" }}
            onPress={() => setPaymentMethod("qris")}
            style={({ pressed }) => [
              styles.paymentOptionCard,
              paymentMethod === "qris" && styles.paymentOptionActive,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.paymentLeft}>
              <View style={styles.paymentIconBadge}>
                <QrCode size={22} color={COLORS.brandBlueDark} />
              </View>
              <View>
                <Text style={styles.paymentTitle}>QRIS (GoPay, OVO, BCA, DANA)</Text>
                <Text style={styles.paymentCaption}>
                  Scan instan & otomatis terverifikasi
                </Text>
              </View>
            </View>
            {paymentMethod === "qris" ? (
              <CheckCircle2 size={20} color={COLORS.brandBlue} />
            ) : null}
          </Pressable>

          {/* Opsi Tunai (COD) */}
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: paymentMethod === "tunai" }}
            onPress={() => setPaymentMethod("tunai")}
            style={({ pressed }) => [
              styles.paymentOptionCard,
              paymentMethod === "tunai" && styles.paymentOptionActive,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.paymentLeft}>
              <View style={styles.paymentIconBadge}>
                <Banknote size={22} color={COLORS.brandBlueDark} />
              </View>
              <View>
                <Text style={styles.paymentTitle}>Tunai (Bayar saat Jemput)</Text>
                <Text style={styles.paymentCaption}>
                  Bayar langsung ke kurir saat timbang cucian
                </Text>
              </View>
            </View>
            {paymentMethod === "tunai" ? (
              <CheckCircle2 size={20} color={COLORS.brandBlue} />
            ) : null}
          </Pressable>
        </View>


        {/* Card Voucher / Kode Promo */}
        <View style={styles.card}>
          <View style={styles.promoHeaderRow}>
            <Tag size={16} color={COLORS.brandBlueDark} />
            <Text style={styles.cardHeaderTitleNoMargin}>Kode Promo & Voucher</Text>
          </View>
          <View style={styles.promoInputRow}>
            <TextInput
              style={styles.promoInput}
              value={promoCodeInput}
              onChangeText={setPromoCodeInput}
              placeholder="Masukkan kode promo (misal: KILATHEMAT)"
              placeholderTextColor={COLORS.textDisabled}
              autoCapitalize="characters"
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
                setAppliedPromoCode(promoCodeInput.trim());
              }}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <View style={styles.promoApplyButton}>
                <Text style={styles.promoApplyText}>Pakai</Text>
              </View>
            </Pressable>
          </View>

          {promos.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.promoChipsRow}
            >
              {promos.map((promo) => {
                const isSelected = appliedPromoCode.toUpperCase() === promo.code.toUpperCase();
                return (
                  <Pressable
                    key={promo.id}
                    accessibilityRole="button"
                    onPress={() => {
                      void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
                      const next = isSelected ? "" : promo.code;
                      setPromoCodeInput(next);
                      setAppliedPromoCode(next);
                    }}
                    style={({ pressed }) => [pressed && styles.pressed]}
                  >
                    <View
                      style={[
                        styles.promoChip,
                        isSelected && styles.promoChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.promoChipText,
                          isSelected && styles.promoChipTextActive,
                        ]}
                      >
                        {promo.code}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {activePromo ? (
            <Text style={styles.promoHintText}>
              {[
                activePromo.first_order_only ? "Pesanan pertama" : "",
                activePromo.max_uses_per_user != null ? `Maks. ${activePromo.max_uses_per_user} kali per pelanggan` : "",
                activePromo.remaining_uses != null ? `Sisa ${activePromo.remaining_uses} penggunaan` : "",
                activePromo.express_only ? "Layanan express" : "",
                activePromo.eligible_categories?.length ? activePromo.eligible_categories.join(", ") : "",
                `Min. ${formatRupiah(activePromo.min_order_amount)}`,
              ].filter(Boolean).join(" · ")}
            </Text>
          ) : null}
          {appliedPromoCode ? (
            <View style={styles.appliedPromoBox}>
              <Text
                style={
                  promoDiscount > 0
                    ? styles.promoSuccessText
                    : visibleQuoteError
                      ? styles.promoRejectedText
                      : styles.promoHintText
                }
              >
                {promoDiscount > 0
                  ? `Promo ${appliedPromoCode.toUpperCase()} diterapkan: hemat ${formatRupiah(promoDiscount)}`
                  : visibleQuoteError ?? "Memeriksa kelayakan promo..."}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hapus kode promo yang dipilih"
                onPress={() => {
                  setAppliedPromoCode("");
                  setPromoCodeInput("");
                }}
                style={({ pressed }) => [pressed && styles.pressed]}
              >
                <View style={styles.removePromoBtn}>
                  <Text style={styles.removePromoText}>Hapus Promo</Text>
                </View>
              </Pressable>
            </View>
          ) : null}
        </View>

        {paymentMethod === "qris" ? (
          <View style={styles.qrisCard}>
            <View style={styles.qrisIconTile}>
              <QrCode size={36} color={COLORS.brandBlueDark} />
            </View>
            <View style={styles.qrisInfo}>
              <Text style={styles.qrisTitle}>Pembayaran QRIS saat Penjemputan</Text>
              <Text style={styles.qrisDesc}>
                Scan kode QRIS melalui aplikasi e-wallet atau mobile banking saat kurir tiba, sebesar{" "}
                <Text style={styles.qrisAmount}>{formatRupiah(grandTotal)}</Text>.
              </Text>
            </View>
          </View>
        ) : null}

        {/* 
          [MODUL 2 - useEffect]
          Rincian Perhitungan Tagihan Hasil Otomatis useEffect
        */}
        <View style={styles.card}>
          <Text style={styles.cardHeaderTitle}>
            Rincian Pembayaran
          </Text>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Subtotal Cucian</Text>
            <Text style={styles.detailValue}>{formatRupiah(baseSubtotal)}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Biaya Formula Pewangi</Text>
            <Text style={styles.detailValue}>
              {initialDetergentFee === 0
                ? "Gratis"
                : formatRupiah(initialDetergentFee)}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>
              {resolvedDistanceKm !== null
                ? `Ongkos Kirim (${formatDistanceKm(resolvedDistanceKm)})`
                : "Ongkos Kirim Kurir"}
            </Text>
            <Text
              style={[
                styles.detailValue,
                initialDeliveryFee === 0 && styles.freeBadge,
              ]}
            >
              {initialDeliveryFee === 0
                ? "Gratis (Radius <= 5 km)"
                : formatRupiah(initialDeliveryFee)}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Biaya Layanan/Admin</Text>
            <Text style={styles.detailValue}>
              {adminFee === 0 ? "Gratis (Rp 0)" : formatRupiah(adminFee)}
            </Text>
          </View>

          {promoDiscount > 0 ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Potongan Promo ({activePromo?.code})</Text>
              <Text style={styles.promoDiscountVal}>
                -{formatRupiah(promoDiscount)}
              </Text>
            </View>
          ) : null}

          <View style={styles.divider} />

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total yang Harus Dibayar</Text>
            <Text style={styles.totalValue}>{formatRupiah(grandTotal)}</Text>
          </View>
        </View>

        {/* Jaminan Keamanan Transaksi */}
        <View style={styles.guaranteeBox}>
          <ShieldCheck size={20} color={COLORS.success} />
          <Text style={styles.guaranteeText}>
            Garansi cuci ulang gratis jika pakaian tidak wangi atau kurang bersih.
          </Text>
        </View>
      </Animated.ScrollView>

      {/* 
        Bottom Action (Liquid Glass):
        [MODUL 2 - push() & back()]
        Tombol untuk konfirmasi pesanan dan router.push() ke Tracking Cucian
      */}
      <BlurView
        intensity={Platform.OS === "ios" ? 55 : 80}
        tint="light"
        blurMethod="none"
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <View style={styles.bottomBarLeft}>
          {visibleQuoteError && !appliedPromoCode ? (
            <Text style={styles.bottomErrorText} numberOfLines={2}>
              {visibleQuoteError}
            </Text>
          ) : null}
          {visibleQuoteError || submitError ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Muat ulang estimasi harga"
              onPress={() => {
                setSubmitError(null);
                setQuote(null);
                setQuoteError(null);
                setQuoteRevision((n) => n + 1);
              }}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <View style={styles.reloadQuoteTouch}>
                <Text style={styles.reloadQuoteText}>Muat ulang estimasi</Text>
              </View>
            </Pressable>
          ) : null}
          <Text style={styles.bottomTotalCaption}>Total Tagihan</Text>
          <Text style={styles.bottomTotalAmount}>
            {price
              ? formatRupiah(grandTotal)
              : isQuoting
                ? "Memuat estimasi..."
                : appliedPromoCode && visibleQuoteError
                  ? `${formatRupiah(grandTotal)} (tanpa promo)`
                  : "Estimasi belum tersedia"}
          </Text>
        </View>

        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel="Konfirmasi dan bayar sekarang"
          accessibilityState={{ disabled: isPayDisabled }}
          haptic="medium"
          onPress={handleConfirmAndPay}
          disabled={isPayDisabled}
          style={styles.payTouch}
        >
          <View
            style={[
              styles.paySurface,
              isPayDisabled && styles.paySurfaceDisabled,
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={COLORS.textPrimary} />
            ) : null}
            <Text style={styles.payText}>
              {isSubmitting ? "Mengirim pesanan..." : "Konfirmasi Pesanan"}
            </Text>
          </View>
        </ScalePressable>
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  retryButton: {
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.xl,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlueDark,
  },
  retryButtonText: {
    color: COLORS.textOnAccent,
    fontSize: 15,
    fontWeight: "700",
  },
  pendingInfoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: SPACING.base,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  pendingInfoText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: "600",
  },
  pendingDescText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  recoveryActionsCol: {
    gap: 10,
  },
  recoveryPrimaryBtn: {
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlueDark,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.base,
  },
  recoveryPrimaryText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  recoverySecondaryBtn: {
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.base,
  },
  recoverySecondaryText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  controlDisabled: {
    opacity: 0.5,
  },
  errorBox: {
    marginBottom: SPACING.md,
    padding: SPACING.base,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.errorSurface,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 14,
    lineHeight: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: COLORS.glassSurface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.glassBorder,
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
  headerCenter: {
    flex: 1,
    alignItems: "center",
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
  navTouch: {
    minWidth: TOUCH_TARGET.min,
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    padding: SPACING.base,
    gap: SPACING.base,
  },
  card: {
    backgroundColor: COLORS.surfaceCard,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    ...SHADOWS.card,
  },
  cardHeaderTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  detailLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  detailValue: {
    fontSize: 13,
    color: COLORS.textPrimary,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  detailValueBold: {
    fontSize: 14,
    color: COLORS.brandBlueDark,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  labelWithIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderDefault,
    marginVertical: 10,
  },
  addressBlock: {
    gap: 6,
  },
  addressText: {
    fontSize: 13,
    color: COLORS.textPrimary,
    lineHeight: 18,
  },
  methodHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  methodSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 12,
    marginTop: -6,
  },
  paymentOptionCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    backgroundColor: COLORS.surfaceSecondary,
    marginBottom: 10,
  },
  paymentOptionActive: {
    borderColor: COLORS.brandBlue,
    backgroundColor: COLORS.brandBlueSoft,
  },
  paymentLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  paymentIconBadge: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  paymentTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  paymentCaption: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  freeBadge: {
    color: COLORS.success,
    fontWeight: "700",
  },
  promoHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  cardHeaderTitleNoMargin: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  promoInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  promoInput: {
    flex: 1,
    minHeight: 44,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.input,
    paddingHorizontal: 12,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  promoApplyButton: {
    minHeight: TOUCH_TARGET.min,
    paddingHorizontal: 16,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.brandBlueDark,
    alignItems: "center",
    justifyContent: "center",
  },
  promoApplyText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  promoChipsRow: {
    gap: 6,
    marginTop: 10,
  },
  promoChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.brandOrangeSoft,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
  },
  promoChipActive: {
    backgroundColor: COLORS.brandBlueDark,
    borderColor: COLORS.brandBlueDark,
  },
  promoChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.textOnWarm,
  },
  promoChipTextActive: {
    color: "#FFFFFF",
  },
  appliedPromoBox: {
    marginTop: 10,
    gap: 8,
  },
  promoSuccessText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.success,
  },
  promoRejectedText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: "600",
    color: COLORS.error,
  },
  promoHintText: {
    marginTop: 8,
    fontSize: 12,
    color: COLORS.textOnWarm,
  },
  removePromoBtn: {
    alignSelf: "flex-start",
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    alignItems: "center",
    justifyContent: "center",
  },
  removePromoText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  promoDiscountVal: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.success,
  },
  qrisCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: COLORS.brandBlueSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
    borderRadius: RADIUS.card,
    padding: 14,
  },
  qrisIconTile: {
    width: 60,
    height: 60,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  qrisInfo: {
    flex: 1,
    minWidth: 0,
  },
  qrisTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  qrisDesc: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  qrisAmount: {
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 4,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  totalValue: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.brandBlueDark,
    fontVariant: ["tabular-nums"],
  },
  guaranteeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.successSurface,
    padding: 12,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.success,
  },
  guaranteeText: {
    fontSize: 12,
    color: COLORS.success,
    fontWeight: "600",
    flex: 1,
    lineHeight: 16,
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: COLORS.glassSurface,
    borderTopWidth: 1.2,
    borderTopColor: COLORS.glassBorder,
    overflow: "hidden",
    ...SHADOWS.card,
  },
  bottomBarLeft: {
    flex: 1,
    marginRight: 12,
  },
  bottomErrorText: {
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.error,
    fontWeight: "600",
    marginBottom: 4,
  },
  reloadQuoteTouch: {
    alignSelf: "flex-start",
    minHeight: 36,
    justifyContent: "center",
    marginBottom: 2,
  },
  reloadQuoteText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
    textDecorationLine: "underline",
  },
  bottomTotalCaption: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  bottomTotalAmount: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.brandBlueDark,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  payTouch: {
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
  },
  paySurface: {
    minHeight: TOUCH_TARGET.min,
    paddingHorizontal: 22,
    backgroundColor: COLORS.brandBlue,
    borderRadius: RADIUS.button,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: COLORS.brandBlueDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  paySurfaceDisabled: {
    opacity: 0.45,
    elevation: 0,
    shadowOpacity: 0,
  },
  payText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.8,
  },
});
