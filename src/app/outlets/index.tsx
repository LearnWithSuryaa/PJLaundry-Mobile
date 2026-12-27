import * as Haptics from "expo-haptics";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  ArrowLeft,
  Building2,
  CheckCircle,
  ChevronRight,
  MapPin,
  MessageSquare,
  Navigation,
  PenLine,
  RefreshCw,
  Search,
  Star,
  X,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "../../features/auth/AuthProvider";
import ServerHealthBadge from "../../components/common/ServerHealthBadge";
import OutletCard from "../../components/outlets/OutletCard";
import ReviewCard from "../../components/reviews/ReviewCard";
import {
  calculateDistanceKm,
  type Coordinates,
  formatDistanceKm,
  requestCurrentLocation,
  triggerHapticImpact,
  triggerHapticNotification,
} from "../../features/device/deviceAccess";
import {
  fetchCustomerReviews,
  fetchOutlets,
  getBackendHealth,
  postReview,
  validateOutletObject,
} from "../../services/outletReviewService";
import {
  COLORS,
  LAYOUT,
  RADIUS,
  SHADOWS,
  SPACING,
  TOUCH_TARGET,
} from "../../theme/tokens";
import type { HealthData, Outlet, Review } from "../../types/api";

type ActiveTab = "outlets" | "reviews";
type FieldName = "search" | "name" | "comment";

export default function OutletsAndReviewsScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const params = useLocalSearchParams<{ tab?: string }>();

  // Tab State: otomatis ke "reviews" jika dipanggil dengan params tab=reviews
  const [activeTab, setActiveTab] = useState<ActiveTab>(
    params.tab === "reviews" ? "reviews" : "outlets",
  );
  const [isFormVisible, setIsFormVisible] = useState<boolean>(true);

  // Sync tab jika params berubah
  useEffect(() => {
    if (params.tab === "reviews") {
      const timer = setTimeout(() => {
        setActiveTab("reviews");
        setIsFormVisible(true);
      }, 0);

      return () => clearTimeout(timer);
    }
  }, [params.tab]);

  // API Data States (Object dari response API menggunakan Interface)
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [health, setHealth] = useState<HealthData | null>(null);

  // Loading & Error States
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedRatingFilter, setSelectedRatingFilter] = useState<
    number | "all"
  >("all");
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [canOpenLocationSettings, setCanOpenLocationSettings] =
    useState<boolean>(false);
  const [focusedField, setFocusedField] = useState<FieldName | null>(null);

  // Form Input Ulasan Baru
  const [newCustomerName, setNewCustomerName] = useState<string>("");
  const [newRating, setNewRating] = useState<number>(5);
  const [newComment, setNewComment] = useState<string>("");
  const [newServiceName, setNewServiceName] = useState<string>(
    "Cuci Komplit Reguler",
  );
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);

  const availableServices = [
    "Cuci Komplit Reguler",
    "Express Kilat 6 Jam",
    "Cuci Bed Cover",
    "Dry Clean Jas & Gaun",
    "Shoes & Bag Spa",
  ];

  /**
   * [MODUL 3 - POST API CALL]
   * Mengirim ulasan pengalaman pelanggan ke server menggunakan:
   * 1. custom async function
   * 2. fetch() method POST
   * 3. .then() chaining
   * 4. .resolve() dan .reject() untuk validasi form & response
   */
  const handleSubmitReview = async () => {
    if (!session?.access_token) {
      router.push({ pathname: "/auth", params: { redirect: "/outlets?tab=reviews" } });
      return;
    }
    if (!newCustomerName.trim()) {
      Alert.alert(
        "Nama Wajib Diisi",
        "Silakan masukkan nama Anda sebelum mengirim ulasan.",
      );
      return;
    }
    if (!newComment.trim()) {
      Alert.alert(
        "Pengalaman Wajib Diisi",
        "Silakan ceritakan pengalaman Anda mencuci di PJLaundry.",
      );
      return;
    }

    setIsSubmittingReview(true);

    postReview({
      customer_name: newCustomerName.trim(),
      rating: newRating,
      comment: newComment.trim(),
      service_name: newServiceName,
    }, session.access_token)
      .then((createdReview: Review) => {
        // Tambahkan review ke list state
        setReviews((prev) => [createdReview, ...prev]);
        setNewCustomerName("");
        setNewComment("");
        setNewRating(5);
        setIsFormVisible(false);
        Alert.alert(
          "Ulasan Terkirim!",
          "Terima kasih telah membagikan pengalaman Anda. Data telah berhasil dikirim ke server PJLaundry.",
        );
      })
      .catch((err: Error) => {
        Alert.alert(
          "Gagal Mengirim",
          err.message || "Terjadi kendala saat mengirim ke server.",
        );
      })
      .finally(() => {
        setIsSubmittingReview(false);
      });
  };

  /**
   * 4. IMPLEMENTASI custom async function
   * Mengambil semua data secara asynchronous dari API backend
   * Menggunakan Promise.all untuk eksekusi paralel yang efisien
   */
  const loadAllData = async (isPullRefresh = false) => {
    if (isPullRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage(null);

    try {
      // 5. IMPLEMENTASI .then() pada pemanggilan Promise
      getBackendHealth()
        .then((healthResult) => {
          setHealth(healthResult);
        })
        .catch((err) => {
          console.warn("Gagal mengecek kesehatan server:", err);
        });

      // Mengambil data outlet & ulasan secara paralel
      const [outletsData, reviewsData] = await Promise.all([
        fetchOutlets(),
        fetchCustomerReviews(),
      ]);

      // 6. Validasi setiap objek outlet menggunakan Promise resolve/reject
      const validatedOutlets: Outlet[] = [];
      for (const item of outletsData) {
        try {
          const valid = await validateOutletObject(item);
          validatedOutlets.push(valid);
        } catch (validationErr) {
          console.warn("Item outlet tidak lolos validasi:", validationErr);
        }
      }

      setOutlets(validatedOutlets);
      setReviews(reviewsData);
    } catch (error: any) {
      console.error("[loadAllData Error]:", error);
      setErrorMessage(
        error?.message || "Terjadi kendala saat menghubungi server PJLaundry.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAllData();
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  const handleFindNearestOutlets = async () => {
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    setIsLocating(true);
    setLocationError(null);
    setCanOpenLocationSettings(false);

    const result = await requestCurrentLocation();
    setIsLocating(false);

    if (!result.ok) {
      setLocationError(result.message);
      setCanOpenLocationSettings(result.canOpenSettings);
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    setUserCoords(result.coords);
    void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
  };

  // Filter Outlets berdasarkan pencarian + urutkan terdekat jika koordinat tersedia
  const filteredOutlets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = !q
      ? outlets
      : outlets.filter(
          (o) =>
            o.name.toLowerCase().includes(q) ||
            o.address.toLowerCase().includes(q),
        );

    const withDistance = list.map((outlet) => ({
      outlet,
      distanceKm: userCoords
        ? calculateDistanceKm(userCoords, {
            latitude: outlet.latitude,
            longitude: outlet.longitude,
          })
        : null,
    }));

    if (userCoords) {
      withDistance.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    }

    return withDistance;
  }, [outlets, searchQuery, userCoords]);

  // Filter Reviews berdasarkan rating bintang
  const filteredReviews = useMemo(() => {
    if (selectedRatingFilter === "all") return reviews;
    return reviews.filter((r) => r.rating === selectedRatingFilter);
  }, [reviews, selectedRatingFilter]);

  // Rata-rata rating
  const averageRating = useMemo(() => {
    if (reviews.length === 0) return 5.0;
    const total = reviews.reduce((acc, curr) => acc + curr.rating, 0);
    return (total / reviews.length).toFixed(1);
  }, [reviews]);

  // Form tampil jika belum ada ulasan atau sedang dibuka; footer submit mengikuti form
  const showForm = reviews.length === 0 || isFormVisible;
  const showStickyFooter = !loading && activeTab === "reviews" && showForm;

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={["top", "bottom", "left", "right"]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kembali"
          hitSlop={8}
          onPress={() => router.back()}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <View style={styles.headerButtonSurface}>
            <ArrowLeft size={20} color={COLORS.textPrimary} strokeWidth={2.2} />
          </View>
        </Pressable>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Cabang & Ulasan</Text>
          <Text style={styles.headerSubtitle}>PJLaundry Multi-Outlet</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Muat ulang data"
          hitSlop={8}
          onPress={() => loadAllData()}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <View style={styles.headerButtonSurface}>
            <RefreshCw
              size={18}
              color={COLORS.brandBlueDark}
              strokeWidth={2.2}
            />
          </View>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.keyboardAvoidingView}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            showStickyFooter && styles.scrollContentWithFooter,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadAllData(true)}
              colors={[COLORS.brandBlue]}
              tintColor={COLORS.brandBlue}
            />
          }
        >
          {/* Backend Health Status Badge */}
          <ServerHealthBadge health={health} loading={loading} />

          {/* Tab Switcher */}
          <View style={styles.tabContainer}>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === "outlets" }}
              onPress={() => setActiveTab("outlets")}
              style={styles.tabTouch}
            >
              <View
                style={[
                  styles.tabSurface,
                  activeTab === "outlets" && styles.tabSurfaceActive,
                ]}
              >
                <Building2
                  size={16}
                  color={
                    activeTab === "outlets"
                      ? COLORS.brandBlueDark
                      : COLORS.textSecondary
                  }
                  strokeWidth={2.2}
                />
                <Text
                  style={[
                    styles.tabText,
                    activeTab === "outlets" && styles.tabTextActive,
                  ]}
                >
                  Outlet ({outlets.length})
                </Text>
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === "reviews" }}
              onPress={() => setActiveTab("reviews")}
              style={styles.tabTouch}
            >
              <View
                style={[
                  styles.tabSurface,
                  activeTab === "reviews" && styles.tabSurfaceActive,
                ]}
              >
                <MessageSquare
                  size={16}
                  color={
                    activeTab === "reviews"
                      ? COLORS.brandBlueDark
                      : COLORS.textSecondary
                  }
                  strokeWidth={2.2}
                />
                <Text
                  style={[
                    styles.tabText,
                    activeTab === "reviews" && styles.tabTextActive,
                  ]}
                >
                  Ulasan ({reviews.length})
                </Text>
              </View>
            </Pressable>
          </View>

          {/* Loading Indicator */}
          {loading && !refreshing ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={COLORS.brandBlue} />
              <Text style={styles.loadingText}>
                Memuat data dari server backend...
              </Text>
            </View>
          ) : null}

          {/* Error Message */}
          {errorMessage && !loading ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorTitle}>Gagal Mengambil Data</Text>
              <Text style={styles.errorDescription}>{errorMessage}</Text>
              <View style={styles.errorActionWrap}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Coba muat ulang data"
                  onPress={() => loadAllData()}
                  style={({ pressed }) => [pressed && styles.pressed]}
                >
                  <View style={styles.retryButtonSurface}>
                    <Text style={styles.retryButtonText}>Coba Lagi</Text>
                  </View>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* ================= TAB 1: OUTLETS ================= */}
          {!loading && activeTab === "outlets" ? (
            <View>
              {/* Banner ajakan menulis ulasan */}
              <View style={styles.promoWrap}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Buka tab tulis ulasan pengalaman"
                  onPress={() => {
                    setActiveTab("reviews");
                    setIsFormVisible(true);
                  }}
                  style={({ pressed }) => [pressed && styles.pressed]}
                >
                  <View style={styles.reviewPromoBanner}>
                    <View style={styles.reviewPromoIcon}>
                      <PenLine
                        size={18}
                        color={COLORS.brandBlueDark}
                        strokeWidth={2.2}
                      />
                    </View>
                    <View style={styles.reviewPromoTextWrap}>
                      <Text style={styles.reviewPromoTitle}>
                        Pernah Mencuci di PJLaundry?
                      </Text>
                      <Text style={styles.reviewPromoSubtitle}>
                        Tulis pengalaman Anda & bantu pelanggan lain
                      </Text>
                    </View>
                    <ChevronRight
                      size={18}
                      color={COLORS.textOnWarm}
                      strokeWidth={2.4}
                    />
                  </View>
                </Pressable>
              </View>

              {/* Search outlet */}
              <View
                style={[
                  styles.searchBar,
                  focusedField === "search" && styles.searchBarFocused,
                ]}
              >
                <Search
                  size={18}
                  color={
                    focusedField === "search"
                      ? COLORS.brandBlueDark
                      : COLORS.textSecondary
                  }
                  strokeWidth={2.2}
                />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Cari outlet atau area terdekat..."
                  placeholderTextColor={COLORS.textDisabled}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  onFocus={() => setFocusedField("search")}
                  onBlur={() => setFocusedField(null)}
                />
              </View>

              {/* Urutkan terdekat (expo-location) */}
              <View style={styles.locationBar}>
                <View style={styles.locationButtonWrap}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Urutkan outlet terdekat menggunakan lokasi perangkat"
                    disabled={isLocating}
                    onPress={handleFindNearestOutlets}
                    style={({ pressed }) => [pressed && styles.pressed]}
                  >
                    <View
                      style={[
                        styles.locationButton,
                        userCoords && styles.locationButtonActive,
                      ]}
                    >
                      {isLocating ? (
                        <ActivityIndicator
                          size="small"
                          color={COLORS.brandBlueDark}
                        />
                      ) : (
                        <Navigation
                          size={15}
                          color={
                            userCoords ? COLORS.success : COLORS.brandBlueDark
                          }
                          strokeWidth={2.2}
                        />
                      )}
                      <Text
                        style={[
                          styles.locationButtonText,
                          userCoords && styles.locationButtonTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {isLocating
                          ? "Mendeteksi Lokasi..."
                          : userCoords
                            ? "Diurutkan dari Lokasi Anda"
                            : "Urutkan Outlet Terdekat"}
                      </Text>
                    </View>
                  </Pressable>
                </View>

                {userCoords ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reset urutan lokasi"
                    onPress={() => {
                      void triggerHapticImpact(
                        Haptics.ImpactFeedbackStyle.Light,
                      );
                      setUserCoords(null);
                    }}
                    style={({ pressed }) => [pressed && styles.pressed]}
                  >
                    <View style={styles.locationResetButton}>
                      <Text style={styles.locationResetText}>Reset</Text>
                    </View>
                  </Pressable>
                ) : null}
              </View>

              {locationError ? (
                <View style={styles.locationWarningBox}>
                  <View style={styles.locationWarningHeader}>
                    <MapPin
                      size={15}
                      color={COLORS.warning}
                      strokeWidth={2.2}
                    />
                    <Text style={styles.locationWarningText}>
                      {locationError}
                    </Text>
                  </View>
                  {canOpenLocationSettings ? (
                    <View style={styles.settingsLinkWrap}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Buka pengaturan lokasi"
                        onPress={() => void Linking.openSettings()}
                        style={({ pressed }) => [pressed && styles.pressed]}
                      >
                        <View style={styles.settingsLinkSurface}>
                          <Text style={styles.settingsLinkText}>
                            Buka Pengaturan
                          </Text>
                        </View>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {filteredOutlets.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <Building2
                    size={40}
                    color={COLORS.textDisabled}
                    strokeWidth={1.8}
                  />
                  <Text style={styles.emptyTitle}>Outlet Tidak Ditemukan</Text>
                  <Text style={styles.emptySubtitle}>
                    Tidak ada cabang outlet yang cocok dengan pencarian &quot;
                    {searchQuery}
                    &quot;
                  </Text>
                </View>
              ) : (
                <View style={styles.listGap}>
                  {filteredOutlets.map(({ outlet, distanceKm }) => (
                    <OutletCard
                      key={outlet.id}
                      outlet={outlet}
                      distanceLabel={
                        distanceKm !== null
                          ? `${formatDistanceKm(distanceKm)} dari Anda`
                          : undefined
                      }
                    />
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {/* ================= TAB 2: REVIEWS ================= */}
          {!loading && activeTab === "reviews" ? (
            <View>
              {/* Ringkasan rating */}
              {reviews.length > 0 ? (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryLeft}>
                    <Text style={styles.summaryScore}>{averageRating}</Text>
                    <View style={styles.starRow}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          size={14}
                          color={COLORS.brandOrange}
                          fill={COLORS.brandOrange}
                        />
                      ))}
                    </View>
                    <Text style={styles.summarySubtext}>Ringkasan ulasan</Text>
                  </View>

                  <View style={styles.summaryDivider} />

                  <View style={styles.summaryRight}>
                    <Text style={styles.summaryTotal}>
                      {reviews.length} Ulasan Terverifikasi
                    </Text>
                    <Text style={styles.summaryNote}>
                      Ulasan yang tersedia dari pelanggan PJLaundry.
                    </Text>
                  </View>
                </View>
              ) : null}

              {/* Tombol buka form (jika ada ulasan dan form ditutup) */}
              {reviews.length > 0 && !isFormVisible ? (
                <View style={styles.openFormWrap}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Tulis ulasan pengalaman Anda"
                    onPress={() => setIsFormVisible(true)}
                    style={({ pressed }) => [pressed && styles.pressed]}
                  >
                    <View style={styles.openFormButton}>
                      <PenLine
                        size={16}
                        color={COLORS.brandBlueDark}
                        strokeWidth={2.2}
                      />
                      <Text style={styles.openFormButtonText}>
                        Tulis Pengalaman Anda
                      </Text>
                    </View>
                  </Pressable>
                </View>
              ) : null}

              {/* FORM INPUT ULASAN */}
              {showForm ? (
                <View style={styles.formContainer}>
                  <View style={styles.formHeader}>
                    <View style={styles.formTitleRow}>
                      <View style={styles.formIconBadge}>
                        <PenLine
                          size={15}
                          color={COLORS.brandBlueDark}
                          strokeWidth={2.2}
                        />
                      </View>
                      <Text style={styles.formTitle}>
                        {reviews.length === 0
                          ? "Belum Ada Ulasan. Tulis Pengalaman Anda!"
                          : "Tulis Pengalaman Anda"}
                      </Text>
                    </View>
                    {reviews.length > 0 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Tutup form ulasan"
                        hitSlop={8}
                        onPress={() => setIsFormVisible(false)}
                        style={({ pressed }) => [pressed && styles.pressed]}
                      >
                        <View style={styles.closeFormSurface}>
                          <X
                            size={16}
                            color={COLORS.textSecondary}
                            strokeWidth={2.4}
                          />
                        </View>
                      </Pressable>
                    ) : null}
                  </View>

                  <Text style={styles.formSubtitle}>
                    Bagikan pengalaman mencuci Anda di PJLaundry agar data
                    ulasan masuk langsung ke server.
                  </Text>

                  {/* Nama */}
                  <View style={styles.formField}>
                    <Text style={styles.inputLabel}>Nama Anda</Text>
                    <TextInput
                      style={[
                        styles.inputField,
                        focusedField === "name" && styles.inputFieldFocused,
                      ]}
                      placeholder="Contoh: Budi Santoso"
                      placeholderTextColor={COLORS.textDisabled}
                      value={newCustomerName}
                      onChangeText={setNewCustomerName}
                      onFocus={() => setFocusedField("name")}
                      onBlur={() => setFocusedField(null)}
                    />
                  </View>

                  {/* Rating */}
                  <View style={styles.formField}>
                    <Text style={styles.inputLabel}>Beri Rating</Text>
                    <View style={styles.starPickerRow}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Pressable
                          key={s}
                          accessibilityRole="button"
                          accessibilityLabel={`Beri ${s} bintang`}
                          hitSlop={4}
                          onPress={() => setNewRating(s)}
                        >
                          <Star
                            size={30}
                            color={
                              s <= newRating
                                ? COLORS.brandOrange
                                : COLORS.borderDefault
                            }
                            fill={
                              s <= newRating
                                ? COLORS.brandOrange
                                : "transparent"
                            }
                          />
                        </Pressable>
                      ))}
                      <Text style={styles.ratingNumberLabel}>
                        {newRating} dari 5
                      </Text>
                    </View>
                  </View>

                  {/* Layanan */}
                  <View style={styles.formField}>
                    <Text style={styles.inputLabel}>
                      Layanan yang Digunakan
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      contentContainerStyle={styles.serviceChipsContent}
                    >
                      {availableServices.map((svc) => {
                        const isSelected = newServiceName === svc;
                        return (
                          <Pressable
                            key={svc}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                            onPress={() => setNewServiceName(svc)}
                          >
                            <View
                              style={[
                                styles.serviceChip,
                                isSelected && styles.serviceChipActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.serviceChipText,
                                  isSelected && styles.serviceChipTextActive,
                                ]}
                              >
                                {svc}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>

                  {/* Komentar */}
                  <View style={styles.formField}>
                    <Text style={styles.inputLabel}>Tulis Pengalaman Anda</Text>
                    <TextInput
                      style={[
                        styles.textAreaField,
                        focusedField === "comment" && styles.inputFieldFocused,
                      ]}
                      placeholder="Tulis pengalaman Anda mencuci di PJLaundry..."
                      placeholderTextColor={COLORS.textDisabled}
                      value={newComment}
                      onChangeText={setNewComment}
                      onFocus={() => setFocusedField("comment")}
                      onBlur={() => setFocusedField(null)}
                      multiline
                      numberOfLines={4}
                      textAlignVertical="top"
                    />
                  </View>
                </View>
              ) : null}

              {/* Filter rating (hanya jika ada ulasan) */}
              {reviews.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterRow}
                  style={styles.filterScroll}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: selectedRatingFilter === "all",
                    }}
                    onPress={() => setSelectedRatingFilter("all")}
                  >
                    <View
                      style={[
                        styles.filterPill,
                        selectedRatingFilter === "all" &&
                          styles.filterPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          selectedRatingFilter === "all" &&
                            styles.filterPillTextActive,
                        ]}
                      >
                        Semua ({reviews.length})
                      </Text>
                    </View>
                  </Pressable>

                  {[5, 4, 3].map((starVal) => {
                    const count = reviews.filter(
                      (r) => r.rating === starVal,
                    ).length;
                    const isActive = selectedRatingFilter === starVal;
                    return (
                      <Pressable
                        key={starVal}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isActive }}
                        onPress={() => setSelectedRatingFilter(starVal)}
                      >
                        <View
                          style={[
                            styles.filterPill,
                            isActive && styles.filterPillActive,
                          ]}
                        >
                          <Star
                            size={12}
                            color={
                              isActive
                                ? COLORS.brandOrange
                                : COLORS.textSecondary
                            }
                            fill={isActive ? COLORS.brandOrange : "transparent"}
                          />
                          <Text
                            style={[
                              styles.filterPillText,
                              isActive && styles.filterPillTextActive,
                            ]}
                          >
                            {starVal} Bintang ({count})
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

              {/* Daftar ulasan */}
              {reviews.length > 0 && filteredReviews.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <MessageSquare
                    size={40}
                    color={COLORS.textDisabled}
                    strokeWidth={1.8}
                  />
                  <Text style={styles.emptyTitle}>Tidak Ada Ulasan</Text>
                  <Text style={styles.emptySubtitle}>
                    Tidak ada ulasan dengan filter {selectedRatingFilter}{" "}
                    bintang.
                  </Text>
                </View>
              ) : (
                <View style={styles.listGap}>
                  {filteredReviews.map((review) => (
                    <ReviewCard key={review.id} review={review} />
                  ))}
                </View>
              )}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Footer sticky: satu-satunya tombol kirim, hanya tampil saat form terbuka */}
      {showStickyFooter ? (
        <View style={styles.stickyFooterBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Simpan dan kirim ulasan ke API server"
            disabled={isSubmittingReview}
            onPress={handleSubmitReview}
            style={({ pressed }) => [pressed && styles.pressed]}
          >
            <View
              style={[
                styles.submitSurface,
                isSubmittingReview && styles.buttonDisabled,
              ]}
            >
              {isSubmittingReview ? (
                <ActivityIndicator size="small" color={COLORS.textOnAccent} />
              ) : (
                <>
                  <CheckCircle
                    size={18}
                    color={COLORS.textOnAccent}
                    strokeWidth={2.2}
                  />
                  <Text style={styles.submitText}>Simpan & Kirim Ulasan</Text>
                </>
              )}
            </View>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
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

  /* Header */
  header: {
    minHeight: LAYOUT.headerHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: LAYOUT.screenPadding,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surfacePrimary,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDefault,
  },
  headerButtonSurface: {
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  headerCenter: {
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.2,
    color: COLORS.textPrimary,
  },
  headerSubtitle: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },

  /* Scroll */
  scrollContent: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.base,
    paddingBottom: 40,
  },
  scrollContentWithFooter: {
    paddingBottom: 24,
  },
  listGap: {
    gap: SPACING.md,
  },

  /* Tab switcher */
  tabContainer: {
    flexDirection: "row",
    backgroundColor: COLORS.surfaceSecondary,
    borderRadius: RADIUS.button,
    padding: 4,
    marginBottom: SPACING.base,
  },
  tabTouch: {
    flex: 1,
  },
  tabSurface: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    borderRadius: RADIUS.button - 2,
    gap: 6,
  },
  tabSurfaceActive: {
    backgroundColor: COLORS.surfacePrimary,
    shadowColor: "#172033",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.brandBlueDark,
    fontWeight: "700",
  },

  /* Loading & error */
  loadingContainer: {
    paddingVertical: 40,
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  errorBox: {
    backgroundColor: COLORS.errorSurface,
    padding: SPACING.base,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.error,
    marginBottom: SPACING.base,
  },
  errorTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.error,
  },
  errorDescription: {
    fontSize: 12.5,
    color: COLORS.textPrimary,
    marginTop: 4,
    lineHeight: 18,
  },
  errorActionWrap: {
    alignSelf: "flex-start",
    marginTop: SPACING.md,
  },
  retryButtonSurface: {
    minHeight: 36,
    paddingHorizontal: SPACING.base,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.error,
    borderRadius: RADIUS.button,
  },
  retryButtonText: {
    color: COLORS.textOnAccent,
    fontSize: 12.5,
    fontWeight: "700",
  },

  /* Banner promo ulasan */
  promoWrap: {
    marginBottom: SPACING.base,
  },
  reviewPromoBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: COLORS.brandOrangeSoft,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
    borderRadius: RADIUS.card,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.base,
  },
  reviewPromoIcon: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  reviewPromoTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  reviewPromoTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  reviewPromoSubtitle: {
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.textOnWarm,
    marginTop: 2,
  },

  /* Search & lokasi */
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: RADIUS.input,
    paddingHorizontal: SPACING.base,
    minHeight: 46,
    borderWidth: 1.5,
    borderColor: COLORS.borderDefault,
    marginBottom: SPACING.md,
    gap: 8,
  },
  searchBarFocused: {
    borderColor: COLORS.brandBlue,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    paddingVertical: 8,
  },
  locationBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: SPACING.base,
  },
  locationButtonWrap: {
    flex: 1,
  },
  locationButton: {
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
  },
  locationButtonActive: {
    backgroundColor: COLORS.successSurface,
    borderColor: COLORS.success,
  },
  locationButtonText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  locationButtonTextActive: {
    color: COLORS.success,
  },
  locationResetButton: {
    minHeight: TOUCH_TARGET.min,
    paddingHorizontal: SPACING.base,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.input,
  },
  locationResetText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  locationWarningBox: {
    backgroundColor: COLORS.warningSurface,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
    borderRadius: RADIUS.input,
    padding: SPACING.md,
    marginBottom: SPACING.base,
    gap: 8,
  },
  locationWarningHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  locationWarningText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textOnWarm,
  },
  settingsLinkWrap: {
    alignSelf: "flex-start",
  },
  settingsLinkSurface: {
    minHeight: 34,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
  },
  settingsLinkText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.textOnWarm,
  },

  /* Empty state */
  emptyContainer: {
    paddingVertical: 40,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  emptySubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textSecondary,
    textAlign: "center",
    paddingHorizontal: 20,
  },

  /* Ringkasan rating */
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    marginBottom: SPACING.base,
    ...SHADOWS.subtle,
  },
  summaryLeft: {
    alignItems: "center",
    paddingRight: SPACING.base,
  },
  summaryScore: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -0.5,
    color: COLORS.textPrimary,
  },
  starRow: {
    flexDirection: "row",
    gap: 2,
    marginTop: 2,
  },
  summarySubtext: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  summaryDivider: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: COLORS.borderDefault,
    marginRight: SPACING.base,
  },
  summaryRight: {
    flex: 1,
    minWidth: 0,
  },
  summaryTotal: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  summaryNote: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    lineHeight: 16,
    marginTop: 4,
  },

  /* Filter rating */
  filterScroll: {
    flexGrow: 0,
    marginBottom: SPACING.base,
  },
  filterRow: {
    gap: SPACING.sm,
    paddingRight: SPACING.base,
  },
  filterPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    gap: 5,
  },
  filterPillActive: {
    borderColor: COLORS.brandBlue,
    backgroundColor: COLORS.brandBlueSoft,
  },
  filterPillText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: "500",
  },
  filterPillTextActive: {
    color: COLORS.brandBlueDark,
    fontWeight: "700",
  },

  /* Tombol buka form */
  openFormWrap: {
    marginBottom: SPACING.base,
  },
  openFormButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 46,
    backgroundColor: COLORS.brandBlueSoft,
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
    borderRadius: RADIUS.button,
    gap: 8,
  },
  openFormButtonText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },

  /* Form ulasan */
  formContainer: {
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    marginBottom: SPACING.base,
    ...SHADOWS.subtle,
  },
  formHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  formTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  formIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.brandBlueSoft,
  },
  formTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
  closeFormSurface: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surfaceSecondary,
  },
  formSubtitle: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginTop: 8,
    marginBottom: SPACING.xs,
    lineHeight: 18,
  },
  formField: {
    marginTop: SPACING.md,
    gap: 6,
  },
  inputLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  inputField: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1.5,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.input,
    paddingHorizontal: SPACING.base,
    minHeight: 46,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  inputFieldFocused: {
    borderColor: COLORS.brandBlue,
    backgroundColor: COLORS.surfacePrimary,
  },
  starPickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ratingNumberLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textOnWarm,
    marginLeft: 6,
  },
  serviceChipsContent: {
    gap: 8,
    paddingRight: SPACING.base,
  },
  serviceChip: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  serviceChipActive: {
    backgroundColor: COLORS.brandBlueSoft,
    borderColor: COLORS.brandBlue,
  },
  serviceChipText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: "500",
  },
  serviceChipTextActive: {
    color: COLORS.brandBlueDark,
    fontWeight: "700",
  },
  textAreaField: {
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1.5,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.input,
    paddingHorizontal: SPACING.base,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.textPrimary,
    minHeight: 100,
  },

  /* Footer sticky */
  stickyFooterBar: {
    backgroundColor: COLORS.surfacePrimary,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderDefault,
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
  },
  submitSurface: {
    minHeight: LAYOUT.controlHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.brandBlue,
    borderRadius: RADIUS.button,
    shadowColor: COLORS.brandBlueDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
  },
  submitText: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.textOnAccent,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.75,
  },
});
