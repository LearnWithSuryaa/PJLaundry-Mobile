import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  Clock,
  Droplets,
  MapPin,
  Navigation,
  Sparkles,
  X,
} from "lucide-react-native";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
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
import LocationMapPickerModal from "../../components/order/LocationMapPickerModal";

import {
  DETERGENT_OPTIONS,
  formatRupiah,
  getSpeedExtraFee,
  hasAnySlotAvailable,
  isSlotAvailable,
  getUpcomingPickupDates,
  normalizeSpeedOption,
  PICKUP_TIME_SLOTS,
} from "../../features/services/servicesData";
import { getServices } from "../../features/services/servicesApi";
import type { LaundryService } from "../../features/services/servicesData";
import { useAuth } from "../../features/auth/AuthProvider";
import {
  getSavedAddresses,
  type SavedAddress,
} from "../../features/profile/savedProfileStorage";
import {
  calculateDeliveryFee,
  calculateDistanceKm,
  type Coordinates,
  formatDistanceKm,
  geocodePickupAddress,
  requestCurrentLocation,
  resolveReadableAddress,
  triggerHapticImpact,
  triggerHapticNotification,
} from "../../features/device/deviceAccess";
import { fetchOutlets } from "../../services/outletReviewService";
import type { Outlet } from "../../types/api";
import { COLORS, RADIUS, SHADOWS, SPACING, TOUCH_TARGET } from "../../theme/tokens";

export default function OrderPickupFormScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
  const scrollY = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });
  const { session } = useAuth();
  const params = useLocalSearchParams<{
    serviceId?: string;
    quantity?: string;
    promoCode?: string;
    speedOption?: string;
  }>();
  const [services, setServices] = useState<LaundryService[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletError, setOutletError] = useState<string | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedOutletId, setSelectedOutletId] = useState<string>("");
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [isLoadingService, setIsLoadingService] = useState(true);
  const [serviceError, setServiceError] = useState<string | null>(null);

  const selectedService = useMemo(() => {
    return services.find((service) => service.id === params.serviceId) ?? null;
  }, [params.serviceId, services]);

  useEffect(() => {
    Promise.all([
      getServices(),
      fetchOutlets().catch(() => {
        setOutletError("Outlet tidak dapat dimuat.");
        return [] as Outlet[];
      }),
    ])
      .then(([serviceList, outletList]) => {
        setServices(serviceList);
        const activeOutlets = outletList.filter((outlet) => outlet.is_active);
        setOutlets(activeOutlets);
        if (activeOutlets[0]) {
          setSelectedOutletId(activeOutlets[0].id);
        }
      })
      .catch((error: unknown) => {
        setServiceError(
          error instanceof Error
            ? error.message
            : "Layanan tidak dapat dimuat.",
        );
      })
      .finally(() => setIsLoadingService(false));
  }, []);

  const retryOutlets = async () => {
    setOutletError(null);
    try {
      const active = (await fetchOutlets()).filter((outlet) => outlet.is_active);
      setOutlets(active);
      setSelectedOutletId(active[0]?.id ?? "");
      if (!active.length) setOutletError("Belum ada outlet aktif.");
    } catch {
      setOutletError("Outlet tidak dapat dimuat.");
    }
  };

  const quantity = selectedService
    ? Math.max(
        selectedService.minOrder,
        parseInt(params.quantity || `${selectedService.minOrder}`, 10) ||
          selectedService.minOrder,
      )
    : 1;
  // [MODUL 2 - useState]
  const [selectedSlotId, setSelectedSlotId] = useState<string>(() =>
    PICKUP_TIME_SLOTS.find((slot) => isSlotAvailable(slot, "today"))?.id ?? "pagi",
  );

  // pewangi 
  const [selectedDetergentId, setSelectedDetergentId] = useState<string>("lavender");

  // State pendukung form penjemputan
  const [selectedDateId, setSelectedDateId] = useState<string>(() =>
    PICKUP_TIME_SLOTS.some((slot) => isSlotAvailable(slot, "today")) ? "today" : "tomorrow",
  );
  const [pickupAddress, setPickupAddress] = useState<string>("");

  useEffect(() => {
    if (!session?.user?.id) return;
    getSavedAddresses(session.user.id)
      .then((list) => {
        setSavedAddresses(list);
        if (list[0]?.address) {
          setPickupAddress(list[0].address);
        }
      })
      .catch(() => undefined);
  }, [session?.user?.id]);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isLocatingAddress, setIsLocatingAddress] = useState<boolean>(false);
  const [isGeocodingAddress, setIsGeocodingAddress] = useState<boolean>(false);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState<boolean>(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [canOpenLocationSettings, setCanOpenLocationSettings] = useState<boolean>(false);
  const [orderNotes, setOrderNotes] = useState<string>("");
  const lastGpsAddressRef = useRef<string | null>(null);

  useEffect(() => {
    const trimmed = pickupAddress.trim();
    if (trimmed.length < 8) {
      setUserCoords(null);
      setIsGeocodingAddress(false);
      return;
    }
    if (lastGpsAddressRef.current && trimmed === lastGpsAddressRef.current) {
      return;
    }

    let cancelled = false;
    setIsGeocodingAddress(true);
    const timerId = setTimeout(() => {
      void geocodePickupAddress(trimmed)
        .then((coords) => {
          if (cancelled) return;
          setUserCoords(coords);
        })
        .finally(() => {
          if (!cancelled) setIsGeocodingAddress(false);
        });
    }, 650);

    return () => {
      cancelled = true;
      clearTimeout(timerId);
    };
  }, [pickupAddress]);

  const handleConfirmMapPoint = (picked: { coords: Coordinates; address: string }) => {
    lastGpsAddressRef.current = picked.address.trim();
    setUserCoords(picked.coords);
    setPickupAddress(picked.address);
    setAddressError(null);
    setLocationNotice(null);
    setIsMapPickerOpen(false);
    void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
  };

  const handleUseCurrentLocation = async () => {
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    setIsLocatingAddress(true);
    setLocationNotice(null);
    setCanOpenLocationSettings(false);

    const result = await requestCurrentLocation();
    if (!result.ok) {
      setIsLocatingAddress(false);
      setLocationNotice(result.message);
      setCanOpenLocationSettings(result.canOpenSettings);
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    const resolvedAddress = await resolveReadableAddress(result.coords);
    lastGpsAddressRef.current = resolvedAddress.trim();
    setUserCoords(result.coords);
    if (outlets.length > 0) {
      const nearest = [...outlets].sort(
        (a, b) =>
          calculateDistanceKm(result.coords, { latitude: a.latitude, longitude: a.longitude }) -
          calculateDistanceKm(result.coords, { latitude: b.latitude, longitude: b.longitude }),
      )[0];
      if (nearest) {
        setSelectedOutletId(nearest.id);
      }
    }
    setPickupAddress(resolvedAddress);
    setAddressError(null);
    setIsLocatingAddress(false);
    void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
  };

  //  harga dan ongkir 
  const [subtotalService, setSubtotalService] = useState<number>(0);
  const [deliveryFee, setDeliveryFee] = useState<number>(0);
  const [detergentFee, setDetergentFee] = useState<number>(0);
  const [totalEstimated, setTotalEstimated] = useState<number>(0);

  const pickupDates = useMemo(() => getUpcomingPickupDates(), []);

  const resolvedSpeedOption = normalizeSpeedOption(
    params.speedOption,
    selectedService?.isExpress,
  );
  const speedExtraPerUnit = selectedService
    ? getSpeedExtraFee(resolvedSpeedOption, selectedService.isExpress)
    : 0;

  const selectedOutlet = useMemo(
    () => outlets.find((o) => o.id === selectedOutletId) ?? null,
    [outlets, selectedOutletId],
  );

  const selectedOutletDistanceKm = useMemo(() => {
    if (!userCoords || !selectedOutlet) return null;
    if (
      typeof selectedOutlet.latitude !== "number" ||
      typeof selectedOutlet.longitude !== "number"
    ) {
      return null;
    }
    return Number(
      calculateDistanceKm(userCoords, {
        latitude: selectedOutlet.latitude,
        longitude: selectedOutlet.longitude,
      }).toFixed(2),
    );
  }, [selectedOutlet, userCoords]);

  // [MODUL 2 - useEffect]
  // Otomatis hitung total harga + ongkir berbasis jarak radius 5 km + biaya detergen secara reaktif
  useEffect(() => {
    const timerId = setTimeout(() => {
      if (!selectedService) return;
      const unitPrice = selectedService.price + speedExtraPerUnit;
      const baseSubtotal = unitPrice * quantity;
      const detergent = DETERGENT_OPTIONS.find((d) => d.id === selectedDetergentId);
      const extraDetergent = detergent ? detergent.extraPrice : 0;

      // Gratis jika masih dalam radius 5 km dari outlet; selebihnya Rp 2.000/km
      const calculatedDelivery = calculateDeliveryFee(selectedOutletDistanceKm);
      const finalTotal = baseSubtotal + extraDetergent + calculatedDelivery;

      setSubtotalService(baseSubtotal);
      setDetergentFee(extraDetergent);
      setDeliveryFee(calculatedDelivery);
      setTotalEstimated(finalTotal);
    }, 0);

    return () => clearTimeout(timerId);
  }, [
    selectedService,
    quantity,
    selectedDetergentId,
    speedExtraPerUnit,
    selectedOutletDistanceKm,
  ]);

  // ==========================================================================
  // [MODUL 2 - Fungsi Router Lain]
  // router.dismiss() (menutup modal checkout) atau router.canGoBack() untuk
  // validasi pembatalan order penjemputan
  // ==========================================================================
  const handleCancelOrder = () => {
    const parentNav = navigation.getParent();
    if (parentNav?.canGoBack()) {
      parentNav.goBack();
      return;
    }
    if (router.canGoBack()) {
      // Menutup modal checkout dan kembali ke katalog layanan
      router.dismiss();
    } else {
      router.replace("/services");
    }
  };

  // ==========================================================================
  // [MODUL 2 - push() & back()]
  // Navigasi dari Form Jadwal -> Ringkasan Pembayaran menggunakan router.push()
  // ==========================================================================
  const handleProceedToSummary = () => {
    if (!selectedService) return;
    if (!selectedOutletId || !outlets.some((o) => o.id === selectedOutletId)) {
      setFormError("Cabang outlet belum dipilih atau belum tersedia. Muat ulang outlet dan coba lagi.");
      return;
    }
    const slot = PICKUP_TIME_SLOTS.find((s) => s.id === selectedSlotId);
    if (!slot || !isSlotAvailable(slot, selectedDateId)) {
      setFormError("Slot waktu penjemputan sudah ditutup. Pilih tanggal atau slot lain.");
      return;
    }
    if (pickupAddress.trim().length < 8) {
      setAddressError("Alamat penjemputan wajib diisi lengkap (minimal 8 karakter).");
      setFormError(null);
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setAddressError(null);
    setFormError(null);

    const selectedOutlet = outlets.find((o) => o.id === selectedOutletId);

    // Navigasi ke Ringkasan Pembayaran dengan mengirimkan parameter
    router.push({
      pathname: "/order/summary",
      params: {
        serviceId: selectedService.id,
        quantity: quantity.toString(),
        slotId: selectedSlotId,
        detergentId: selectedDetergentId,
        dateId: selectedDateId,
        pickupDate: pickupDates.find((d) => d.id === selectedDateId)?.isoDate ?? "",
        address: pickupAddress.trim(),
        notes: orderNotes,
        outletId: selectedOutlet?.id ?? "",
        outletName: selectedOutlet?.name ?? "",
        pickupLat: userCoords ? userCoords.latitude.toString() : "",
        pickupLng: userCoords ? userCoords.longitude.toString() : "",
        distanceKm:
          selectedOutletDistanceKm !== null
            ? selectedOutletDistanceKm.toString()
            : "",
        promoCode: params.promoCode ?? "",
        speedOption: resolvedSpeedOption,
        subtotal: subtotalService.toString(),
        deliveryFee: deliveryFee.toString(),
        detergentFee: detergentFee.toString(),
        total: totalEstimated.toString(),
      },
    });
  };

  if (isLoadingService || serviceError || !selectedService) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.emptyState}>
          <Text style={styles.sectionTitle}>
            {isLoadingService ? "Memuat layanan..." : "Layanan tidak tersedia"}
          </Text>
          <Text style={styles.sectionSubtitle}>
            {serviceError ?? "Kembali ke katalog dan pilih layanan yang tersedia."}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali ke katalog layanan"
            onPress={() => router.replace("/services")}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>Kembali ke Katalog</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.safeArea}>
      <StatusBar style="dark" />
      <LiquidBackdrop scrollY={scrollY} idPrefix="order-form" />

      <AppGlassHeader
        title="Jadwal Penjemputan"
        subtitle="Langkah 1 dari 2 · Jadwal & preferensi cuci"
        align="left"
        scrollY={scrollY}
        idPrefix="order-form-header"
        rightSlot={
          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel="Tutup formulir pemesanan"
            onPress={handleCancelOrder}
            style={styles.closeTouchTarget}
          >
            <View style={styles.closeButtonSurface}>
              <X size={20} color={COLORS.textPrimary} />
            </View>
          </ScalePressable>
        }
      />

      <KeyboardAvoidingView
        style={styles.keyboardAvoidingView}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Animated.ScrollView
          ref={scrollViewRef}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: 110 + insets.bottom },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
        {/* Ringkasan Singkat Paket Terpilih */}
        <View style={styles.servicePreviewCard}>
          <View style={styles.servicePreviewHeader}>
            <Text style={styles.serviceName}>{selectedService.name}</Text>
            <Text style={styles.servicePrice}>
              {formatRupiah(subtotalService)}
            </Text>
          </View>
          <Text style={styles.serviceSubDetail}>
            Jumlah: {quantity} {selectedService.unit} · Durasi:{" "}
            {resolvedSpeedOption === "super_fast"
              ? "Super Cepat (6 Jam Kerja)"
              : resolvedSpeedOption === "fast"
                ? "Cepat (1 Hari Kerja)"
                : "Reguler (3 Hari Kerja)"}
          </Text>
        </View>

        {/* Form Group 1: Alamat Penjemputan */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionTitleRow}>
            <MapPin size={18} color={COLORS.brandBlue} />
            <Text style={styles.sectionTitle}>Alamat Penjemputan</Text>
          </View>

          {savedAddresses.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.savedAddressChipsRow}
            >
              {savedAddresses.map((saved) => {
                const isUsed = pickupAddress === saved.address;
                return (
                  <Pressable
                    key={saved.id}
                    accessibilityRole="button"
                    onPress={() => {
                      void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
                      setPickupAddress(saved.address);
                      setAddressError(null);
                    }}
                    style={({ pressed }) => [pressed && styles.pressed]}
                  >
                    <View
                      style={[
                        styles.savedAddressChip,
                        isUsed && styles.savedAddressChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.savedAddressChipText,
                          isUsed && styles.savedAddressChipTextActive,
                        ]}
                      >
                        {saved.label}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <View style={styles.locationActionsRow}>
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel="Pilih titik lokasi penjemputan di peta"
              onPress={() => setIsMapPickerOpen(true)}
              style={styles.locationActionFlex}
            >
              <View style={styles.pickMapButton}>
                <MapPin size={15} color={COLORS.textOnAccent} />
                <Text style={styles.pickMapButtonText}>Pilih di Peta</Text>
              </View>
            </ScalePressable>

            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel="Gunakan lokasi perangkat saat ini untuk alamat penjemputan"
              disabled={isLocatingAddress}
              onPress={handleUseCurrentLocation}
              style={styles.locationActionFlex}
            >
              <View style={styles.useLocationButton}>
                {isLocatingAddress ? (
                  <ActivityIndicator size="small" color={COLORS.brandBlueDark} />
                ) : (
                  <Navigation size={15} color={COLORS.brandBlueDark} />
                )}
                <Text style={styles.useLocationButtonText} numberOfLines={1}>
                  {isLocatingAddress ? "Mengambil GPS..." : "Lokasi Saat Ini"}
                </Text>
              </View>
            </ScalePressable>
          </View>

          {locationNotice ? (
            <View style={styles.locationWarningBox}>
              <Text style={styles.locationWarningText}>{locationNotice}</Text>
              {canOpenLocationSettings ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void Linking.openSettings()}
                  style={styles.settingsLinkButton}
                >
                  <Text style={styles.settingsLinkText}>Buka Pengaturan</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <TextInput
            style={[
              styles.textInput,
              addressError ? styles.textInputError : null,
            ]}
            value={pickupAddress}
            onChangeText={(text) => {
              setPickupAddress(text);
              if (addressError && text.trim().length >= 8) {
                setAddressError(null);
              }
            }}
            placeholder="Tuliskan nama jalan, no. rumah/kos, patokan"
            placeholderTextColor={COLORS.textDisabled}
          />
          {addressError ? (
            <View style={styles.errorRow}>
              <AlertTriangle size={14} color={COLORS.error} />
              <Text style={styles.errorText}>{addressError}</Text>
            </View>
          ) : null}
        </View>

        {!isLoadingService && !outlets.length ? (
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionSubtitle}>{outletError ?? "Belum ada outlet aktif."}</Text>
            <Pressable accessibilityRole="button" onPress={() => void retryOutlets()}>
              <Text style={styles.settingsLinkText}>Muat ulang outlet</Text>
            </Pressable>
          </View>
        ) : null}

        {outlets.length > 0 ? (
          <View style={styles.sectionContainer}>
            <View style={styles.sectionTitleRow}>
              <Building2 size={18} color={COLORS.brandBlue} />
              <Text style={styles.sectionTitle}>Pilih Cabang Outlet</Text>
            </View>
            <Text style={styles.sectionSubtitle}>
              {userCoords
                ? "Cabang terdekat otomatis dipilih berdasarkan lokasi GPS Anda:"
                : "Pilih cabang PJLaundry yang menangani pesanan Anda:"}
            </Text>
            <View style={styles.slotsColumn}>
              {outlets.map((outlet) => {
                const isSelected = selectedOutletId === outlet.id;
                const distanceKm = userCoords
                  ? calculateDistanceKm(userCoords, {
                      latitude: outlet.latitude,
                      longitude: outlet.longitude,
                    })
                  : null;
                return (
                  <Pressable
                    key={outlet.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedOutletId(outlet.id);
                      setFormError(null);
                    }}
                    style={({ pressed }) => [
                      styles.slotCard,
                      isSelected && styles.slotCardActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.slotLeft}>
                      <View
                        style={[
                          styles.radioCircle,
                          isSelected && styles.radioCircleActive,
                        ]}
                      >
                        {isSelected ? <View style={styles.radioInnerDot} /> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.slotName,
                            isSelected && styles.slotNameActive,
                          ]}
                        >
                          {outlet.name}
                          {distanceKm !== null ? ` · ${formatDistanceKm(distanceKm)}` : ""}
                        </Text>
                        <Text style={styles.slotNote} numberOfLines={1}>
                          {outlet.address}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Form Group 2: Tanggal Penjemputan */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionTitleRow}>
            <Calendar size={18} color={COLORS.brandBlue} />
            <Text style={styles.sectionTitle}>Pilih Tanggal</Text>
          </View>
          <View style={styles.datesRow}>
            {pickupDates.map((d) => {
              const isDateOpen = hasAnySlotAvailable(d.id);
              const isActive = selectedDateId === d.id && isDateOpen;
              return (
                <Pressable
                  key={d.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isActive, disabled: !isDateOpen }}
                  disabled={!isDateOpen}
                  onPress={() => {
                    setSelectedDateId(d.id);
                    setFormError(null);
                    const available = PICKUP_TIME_SLOTS.find((slot) => isSlotAvailable(slot, d.id));
                    if (available) setSelectedSlotId(available.id);
                  }}
                  style={({ pressed }) => [
                    styles.dateChip,
                    isActive && styles.dateChipActive,
                    !isDateOpen && styles.dateChipDisabled,
                    pressed && isDateOpen && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.dateChipDay,
                      isActive && styles.dateChipTextActive,
                      !isDateOpen && styles.dateChipTextDisabled,
                    ]}
                  >
                    {d.dayLabel}
                  </Text>
                  <Text
                    style={[
                      styles.dateChipDate,
                      isActive && styles.dateChipTextActive,
                      !isDateOpen && styles.dateChipTextDisabled,
                    ]}
                  >
                    {isDateOpen ? d.dateLabel : "Tutup"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 
          [MODUL 2 - useState]
          Komponen Pemilihan Slot Waktu Jemput 
        */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionTitleRow}>
            <Clock size={18} color={COLORS.brandBlue} />
            <Text style={styles.sectionTitle}>Slot Waktu Jemput</Text>
          </View>
          <Text style={styles.sectionSubtitle}>
            Pilih rentang jam kedatangan kurir ke lokasi Anda:
          </Text>

          <View style={styles.slotsColumn}>
            {PICKUP_TIME_SLOTS.map((slot) => {
              const isAvailable = isSlotAvailable(slot, selectedDateId);
              const isSelected = selectedSlotId === slot.id && isAvailable;
              return (
                <Pressable
                  key={slot.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected, disabled: !isAvailable }}
                  disabled={!isAvailable}
                  onPress={() => {
                    setSelectedSlotId(slot.id);
                    setFormError(null);
                  }}
                  style={({ pressed }) => [
                    styles.slotCard,
                    isSelected && styles.slotCardActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.slotLeft}>
                    <View
                      style={[
                        styles.radioCircle,
                        isSelected && styles.radioCircleActive,
                      ]}
                    >
                      {isSelected ? (
                        <View style={styles.radioInnerDot} />
                      ) : null}
                    </View>
                    <View>
                      <Text
                        style={[
                          styles.slotName,
                          isSelected && styles.slotNameActive,
                        ]}
                      >
                        {slot.slotName} ({slot.hours})
                      </Text>
                      <Text style={styles.slotNote}>{isAvailable ? slot.note : "Slot sudah ditutup"}</Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 
          [MODUL 2 - useState]
          Komponen Pemilihan Opsi Detergen Khusus / Pewangi
        */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionTitleRow}>
            <Droplets size={18} color={COLORS.brandBlue} />
            <Text style={styles.sectionTitle}>Opsi Detergen & Pewangi</Text>
          </View>
          <Text style={styles.sectionSubtitle}>
            Pilih aroma dan formula perlindungan serat kain favorit Anda:
          </Text>

          <View style={styles.detergentGrid}>
            {DETERGENT_OPTIONS.map((opt) => {
              const isSelected = selectedDetergentId === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setSelectedDetergentId(opt.id)}
                  style={({ pressed }) => [
                    styles.detergentCard,
                    isSelected && styles.detergentCardActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.detergentHeader}>
                    <Text
                      style={[
                        styles.detergentName,
                        isSelected && styles.detergentNameActive,
                      ]}
                    >
                      {opt.name}
                    </Text>
                    {isSelected ? (
                      <Check size={16} color={COLORS.brandBlueDark} strokeWidth={2.5} />
                    ) : null}
                  </View>

                  <Text style={styles.detergentDesc}>{opt.description}</Text>

                  <View style={styles.detergentPriceBadge}>
                    <Text
                      style={[
                        styles.detergentPriceText,
                        isSelected && styles.detergentPriceTextActive,
                      ]}
                    >
                      {opt.extraPrice === 0
                        ? "Termasuk (Gratis)"
                        : `+${formatRupiah(opt.extraPrice)}`}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Catatan Tambahan */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>Catatan Tambahan (Opsional)</Text>
          <TextInput
            style={[styles.textInput, styles.textArea]}
            value={orderNotes}
            onChangeText={setOrderNotes}
            placeholder="Contoh: Pisahkan kemeja putih, hubungi jika tiba di depan pagar."
            placeholderTextColor={COLORS.textDisabled}
            multiline
            numberOfLines={3}
          />
        </View>

        {formError ? (
          <View style={styles.formErrorBanner}>
            <AlertTriangle size={16} color={COLORS.error} />
            <Text style={styles.formErrorText}>{formError}</Text>
          </View>
        ) : null}

        {/* 
          [MODUL 2 - useEffect]
          Kotak Ringkasan Otomatis dari Hasil Hitung useEffect
        */}
        <View style={styles.calculationBox}>
          <View style={styles.calculationHeader}>
            <Sparkles size={16} color={COLORS.brandBlueDark} />
            <Text style={styles.calculationTitle}>
              Ringkasan Biaya
            </Text>
          </View>
          <View style={styles.calculationRow}>
            <Text style={styles.calculationLabel}>Subtotal Layanan:</Text>
            <Text style={styles.calculationVal}>
              {formatRupiah(subtotalService)}
            </Text>
          </View>
          <View style={styles.calculationRow}>
            <Text style={styles.calculationLabel}>Biaya Detergen Khusus:</Text>
            <Text style={styles.calculationVal}>
              {detergentFee === 0 ? "Gratis" : formatRupiah(detergentFee)}
            </Text>
          </View>
          <View style={styles.calculationRow}>
            <Text style={styles.calculationLabel}>
              {isGeocodingAddress
                ? "Ongkos Kirim (menghitung jarak...):"
                : selectedOutletDistanceKm !== null
                  ? `Ongkos Kirim (${formatDistanceKm(selectedOutletDistanceKm)}):`
                  : "Ongkos Kirim Kurir:"}
            </Text>
            <Text
              style={[
                styles.calculationVal,
                !isGeocodingAddress && deliveryFee === 0 && styles.freeOngkir,
              ]}
            >
              {isGeocodingAddress
                ? "..."
                : deliveryFee === 0
                  ? selectedOutletDistanceKm !== null
                    ? "Gratis (<= 5 km)"
                    : "Gratis (Radius 5 km)"
                  : formatRupiah(deliveryFee)}
            </Text>
          </View>
          <View style={styles.calcDivider} />
          <View style={styles.calculationRow}>
            <Text style={styles.calculationTotalLabel}>Estimasi Total:</Text>
            <Text style={styles.calculationTotalVal}>
              {formatRupiah(totalEstimated)}
            </Text>
          </View>
        </View>
        </Animated.ScrollView>
      </KeyboardAvoidingView>

      {/* 
        Bottom Action Bar (Liquid Glass):
        [MODUL 2 - push() & back()]
        Tombol untuk push() ke Ringkasan Pembayaran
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
          <Text style={styles.bottomTotalCaption}>Total Tagihan</Text>
          <Text style={styles.bottomTotalAmount}>
            {formatRupiah(totalEstimated)}
          </Text>
        </View>

        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel="Lanjut ke Ringkasan Pembayaran"
          haptic="medium"
          onPress={handleProceedToSummary}
          style={styles.continueTouch}
        >
          <View style={styles.continueSurface}>
            <Text style={styles.continueText}>Lanjut Bayar</Text>
            <ArrowRight size={18} color={COLORS.textPrimary} />
          </View>
        </ScalePressable>
      </BlurView>

      <LocationMapPickerModal
        visible={isMapPickerOpen}
        initialCoords={userCoords}
        selectedOutlet={
          selectedOutlet &&
          typeof selectedOutlet.latitude === "number" &&
          typeof selectedOutlet.longitude === "number"
            ? {
                id: selectedOutlet.id,
                name: selectedOutlet.name,
                latitude: selectedOutlet.latitude,
                longitude: selectedOutlet.longitude,
              }
            : null
        }
        onClose={() => setIsMapPickerOpen(false)}
        onConfirm={handleConfirmMapPoint}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  primaryButton: {
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.xl,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlue,
  },
  primaryButtonText: {
    color: COLORS.textOnAccent,
    fontSize: 15,
    fontWeight: "700",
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
  headerTextContainer: {
    flex: 1,
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  closeTouchTarget: {
    minWidth: TOUCH_TARGET.min,
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
    alignItems: "center",
  },
  closeButtonSurface: {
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
  servicePreviewCard: {
    backgroundColor: COLORS.surfaceTintedBlue,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    borderWidth: 1.2,
    borderColor: COLORS.brandBlue,
    ...SHADOWS.card,
  },
  servicePreviewHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  locationActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  locationActionFlex: {
    flex: 1,
    minWidth: 0,
  },
  pickMapButton: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.brandBlueDark,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  pickMapButtonText: {
    color: COLORS.textOnAccent,
    fontSize: 13,
    fontWeight: "700",
  },
  useLocationButton: {
    minHeight: TOUCH_TARGET.min,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.brandBlueSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
    borderRadius: RADIUS.input,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
  },
  useLocationButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  savedAddressChipsRow: {
    gap: 8,
    marginBottom: SPACING.sm,
  },
  savedAddressChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  savedAddressChipActive: {
    backgroundColor: COLORS.brandBlue,
    borderColor: COLORS.brandBlue,
  },
  savedAddressChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  savedAddressChipTextActive: {
    color: COLORS.textOnAccent,
  },
  locationWarningBox: {
    backgroundColor: COLORS.warningSurface,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
    borderRadius: RADIUS.input,
    padding: SPACING.sm + 2,
    marginBottom: SPACING.sm,
    gap: 6,
  },
  locationWarningText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textOnWarm,
  },
  settingsLinkButton: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.surfacePrimary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
  },
  settingsLinkText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.textOnWarm,
  },
  serviceName: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  servicePrice: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  serviceSubDetail: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  sectionContainer: {
    backgroundColor: COLORS.surfaceCard,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    ...SHADOWS.card,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  textInput: {
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.input,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.surfaceSecondary,
    marginTop: 8,
  },
  textInputError: {
    borderColor: COLORS.error,
  },
  textArea: {
    height: 80,
    textAlignVertical: "top",
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  errorText: {
    fontSize: 12,
    color: COLORS.error,
  },
  datesRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  dateChip: {
    flex: 1,
    minHeight: TOUCH_TARGET.min,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    backgroundColor: COLORS.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  dateChipActive: {
    borderColor: COLORS.brandBlue,
    backgroundColor: COLORS.brandBlueSoft,
  },
  dateChipDisabled: {
    opacity: 0.6,
  },
  dateChipDay: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  dateChipDate: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  dateChipTextActive: {
    color: COLORS.brandBlueDark,
  },
  dateChipTextDisabled: {
    color: COLORS.textDisabled,
  },
  formErrorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: SPACING.md,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.errorSurface,
    borderWidth: 1,
    borderColor: COLORS.error,
  },
  formErrorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.error,
    fontWeight: "600",
  },
  slotsColumn: {
    gap: 8,
  },
  slotCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    backgroundColor: COLORS.surfaceSecondary,
  },
  slotCardActive: {
    borderColor: COLORS.brandBlue,
    backgroundColor: COLORS.brandBlueSoft,
  },
  slotLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.borderDefault,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surfacePrimary,
  },
  radioCircleActive: {
    borderColor: COLORS.brandBlue,
  },
  radioInnerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.brandBlue,
  },
  slotName: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.textPrimary,
  },
  slotNameActive: {
    color: COLORS.brandBlueDark,
    fontWeight: "700",
  },
  slotNote: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  detergentGrid: {
    gap: 10,
  },
  detergentCard: {
    padding: 12,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    backgroundColor: COLORS.surfaceSecondary,
  },
  detergentCardActive: {
    borderColor: COLORS.brandBlue,
    backgroundColor: COLORS.brandBlueSoft,
  },
  detergentHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  detergentName: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.textPrimary,
  },
  detergentNameActive: {
    color: COLORS.brandBlueDark,
    fontWeight: "700",
  },
  detergentDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  detergentPriceBadge: {
    marginTop: 8,
    alignSelf: "flex-start",
  },
  detergentPriceText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.textSecondary,
  },
  detergentPriceTextActive: {
    color: COLORS.brandBlueDark,
  },
  calculationBox: {
    backgroundColor: COLORS.brandBlueSoft,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  calculationHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  calculationTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  calculationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  calculationLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  calculationVal: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.textPrimary,
    fontVariant: ["tabular-nums"],
  },
  freeOngkir: {
    color: COLORS.success,
    fontWeight: "700",
  },
  calcDivider: {
    height: 1,
    backgroundColor: COLORS.borderDefault,
    marginVertical: 8,
  },
  calculationTotalLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  calculationTotalVal: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.brandBlueDark,
    fontVariant: ["tabular-nums"],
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
  continueTouch: {
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
  },
  continueSurface: {
    minHeight: TOUCH_TARGET.min,
    paddingHorizontal: 20,
    backgroundColor: COLORS.brandBlue,
    borderRadius: RADIUS.button,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: COLORS.brandBlueDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  continueText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.8,
  },
});
