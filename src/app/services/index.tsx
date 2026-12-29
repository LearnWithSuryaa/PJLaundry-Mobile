import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { PackageSearch, Tag } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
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

import LiquidBackdrop from "../../components/common/LiquidBackdrop";
import MainBottomNavigation from "../../components/common/MainBottomNavigation";
import ScalePressable from "../../components/common/ScalePressable";
import ServiceCard from "../../components/services/ServiceCard";
import ServiceHeader from "../../components/services/ServiceHeader";
import ServiceSearchFilter from "../../components/services/ServiceSearchFilter";
import {
  getPromos,
  getServices,
  type LaundryPromo,
} from "../../features/services/servicesApi";
import type {
  LaundryService,
  ServiceCategory,
} from "../../features/services/servicesData";
import {
  COLORS,
  LAYOUT,
  RADIUS,
  SHADOWS,
  SPACING,
  TOUCH_TARGET,
} from "../../theme/tokens";

function CatalogSkeleton() {
  const pulse = useSharedValue(0.5);

  useEffect(() => {
    pulse.set(withRepeat(withTiming(1, { duration: 820 }), -1, true));
  }, [pulse]);

  const animStyle = useAnimatedStyle(() => ({ opacity: pulse.get() }));

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(160)}
    >
      <Animated.View style={[styles.skeletonList, animStyle]}>
        <View style={styles.skeletonHero} />
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.skeletonCard}>
            <View style={styles.skeletonCardLeft}>
              <View style={[styles.skeletonLine, { width: "62%", height: 16 }]} />
              <View style={[styles.skeletonLine, { width: "88%", height: 12 }]} />
              <View style={[styles.skeletonLine, { width: "42%", height: 14 }]} />
            </View>
            <View style={styles.skeletonThumb} />
          </View>
        ))}
      </Animated.View>
    </Animated.View>
  );
}

export default function ServicesCatalogScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isNarrow = width < 360;
  const scrollY = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  // 1. useState: Filter kategori, Search query, Counter jumlah/berat cucian
  const [selectedCategoryId, setSelectedCategoryId] =
    useState<ServiceCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(
    "kiloan-komplit",
  );
  const [quantity, setQuantity] = useState<number>(3);
  const [services, setServices] = useState<LaundryService[]>([]);
  const [promos, setPromos] = useState<LaundryPromo[]>([]);
  const [selectedPromoCode, setSelectedPromoCode] = useState<string>("");
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const loadCatalog = useCallback(() => {
    setIsLoadingCatalog(true);
    setCatalogError(null);

    Promise.all([getServices(), getPromos()])
      .then(([serviceData, promoData]) => {
        setServices(serviceData);
        setPromos(promoData.filter((promo) => promo.is_active));
        setSelectedServiceId((currentId) =>
          serviceData.some((service) => service.id === currentId)
            ? currentId
            : (serviceData[0]?.id ?? null),
        );
      })
      .catch((error: unknown) => {
        setCatalogError(
          error instanceof Error
            ? error.message
            : "Katalog layanan tidak dapat dimuat.",
        );
      })
      .finally(() => setIsLoadingCatalog(false));
  }, []);

  useEffect(() => {
    const timer = setTimeout(loadCatalog, 0);

    return () => clearTimeout(timer);
  }, [loadCatalog]);

  // 2. useEffect: Log riwayat pencarian otomatis saat kata kunci berubah
  useEffect(() => {
    if (searchQuery.trim().length > 0) {
      console.log(`[Riwayat Pencarian]: "${searchQuery.trim()}"`);
    }
  }, [searchQuery]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) ?? null,
    [selectedServiceId, services],
  );

  const filteredServices = useMemo(() => {
    return services.filter((service) => {
      const matchCategory =
        selectedCategoryId === "all" || service.category === selectedCategoryId;
      const query = searchQuery.trim().toLowerCase();
      const matchSearch =
        query === "" ||
        service.name.toLowerCase().includes(query) ||
        service.tagline.toLowerCase().includes(query);
      return matchCategory && matchSearch;
    });
  }, [selectedCategoryId, searchQuery, services]);

  const handleSelectService = (service: LaundryService) => {
    if (selectedServiceId === service.id) return;
    setSelectedServiceId(service.id);
    setQuantity(service.minOrder);
  };

  // 3. push(): router.push("/services/[id]") dari daftar ke detail paket
  const handleViewDetail = (service: LaundryService) => {
    router.push({
      pathname: "/services/[id]",
      params: { id: service.id },
    } as any);
  };

  const handleDecreaseQuantity = () => {
    if (!selectedService) return;
    setQuantity((prev) => Math.max(selectedService.minOrder, prev - 1));
  };

  const handleIncreaseQuantity = () => {
    if (!selectedService) return;
    setQuantity((prev) => Math.min(selectedService.maxOrder, prev + 1));
  };

  const handleOpenOrderModal = useCallback(
    (service?: LaundryService) => {
      const target = service ?? selectedService;
      if (!target) {
        router.push("/order");
        return;
      }
      router.push({
        pathname: "/order",
        params: {
          serviceId: target.id,
          quantity: quantity.toString(),
          promoCode: selectedPromoCode,
        },
      });
    },
    [quantity, router, selectedPromoCode, selectedService],
  );

  return (
    <View style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />

      <View style={styles.container}>
        <LiquidBackdrop scrollY={scrollY} idPrefix="services" />
        <ServiceHeader scrollY={scrollY} />

        <Animated.ScrollView
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: 108 + insets.bottom },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {promos.length > 0 ? (
            <View style={styles.promoSection}>
              <View style={styles.promoHeaderRow}>
                <View style={styles.promoHeadingIcon}>
                  <Tag size={13} color={COLORS.textOnWarm} />
                </View>
                <Text style={styles.promoHeading}>Promo Tersedia</Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.promoScroll}
              >
                {promos.map((promo) => {
                  const isPromoSelected = selectedPromoCode === promo.code;
                  return (
                    <ScalePressable
                      key={promo.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Pilih promo ${promo.code}`}
                      onPress={() =>
                        setSelectedPromoCode((prev) =>
                          prev === promo.code ? "" : promo.code,
                        )
                      }
                    >
                      <View
                        style={[
                          styles.promoCard,
                          isPromoSelected && styles.promoCardSelected,
                        ]}
                      >
                        <View style={styles.promoTopRow}>
                          <View style={styles.promoCodePill}>
                            <Text style={styles.promoCode}>{promo.code}</Text>
                          </View>
                          <Text style={styles.promoSelectLabel}>
                            {isPromoSelected ? "Dipilih ✓" : "Pakai Promo"}
                          </Text>
                        </View>
                        <Text style={styles.promoTitle} numberOfLines={1}>
                          {promo.title}
                        </Text>
                        <Text style={styles.promoDescription} numberOfLines={2}>
                          {promo.description}
                        </Text>
                      </View>
                    </ScalePressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {isLoadingCatalog ? (
            <CatalogSkeleton />
          ) : catalogError ? (
            <View style={styles.statusState}>
              <Text style={styles.statusTitle}>Katalog belum tersedia</Text>
              <Text style={styles.statusSubtitle}>{catalogError}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Coba muat ulang katalog layanan"
                onPress={loadCatalog}
                style={({ pressed }) => [
                  styles.retryButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.retryButtonText}>Coba Lagi</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <ServiceSearchFilter
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                selectedCategoryId={selectedCategoryId}
                onSelectCategory={setSelectedCategoryId}
                services={services}
              />

              <View style={styles.servicesList}>
                {filteredServices.length === 0 ? (
                  <View style={styles.emptyState}>
                    <View style={styles.emptyIconBadge}>
                      <PackageSearch size={28} color={COLORS.brandBlueDark} />
                    </View>
                    <Text style={styles.emptyTitle}>
                      Layanan Tidak Ditemukan
                    </Text>
                    <Text style={styles.emptySubtitle}>
                      Tidak ada paket cucian yang cocok dengan kata kunci &quot;
                      {searchQuery}&quot;. Coba gunakan kata kunci lain atau
                      reset filter.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Reset pencarian dan kategori"
                      onPress={() => {
                        setSearchQuery("");
                        setSelectedCategoryId("all");
                      }}
                      style={({ pressed }) => [
                        styles.resetButtonTouch,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.resetButtonSurface}>
                        <Text style={styles.resetButtonText}>
                          Tampilkan Semua
                        </Text>
                      </View>
                    </Pressable>
                  </View>
                ) : (
                  filteredServices.map((service, idx) => (
                    <Animated.View
                      key={service.id}
                      entering={FadeInDown.delay(Math.min(idx, 6) * 45).duration(280)}
                    >
                      <ServiceCard
                        service={service}
                        isSelected={selectedServiceId === service.id}
                        quantity={quantity}
                        isNarrow={isNarrow}
                        onSelect={handleSelectService}
                        onDecreaseQuantity={handleDecreaseQuantity}
                        onIncreaseQuantity={handleIncreaseQuantity}
                        onViewDetail={handleViewDetail}
                        onOrderPress={handleOpenOrderModal}
                      />
                    </Animated.View>
                  ))
                )}
              </View>
            </>
          )}
        </Animated.ScrollView>

        <MainBottomNavigation scrollY={scrollY} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  container: {
    flex: 1,
    width: "100%",
  },
  scrollContent: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: 18,
  },
  servicesList: {
    gap: SPACING.md,
    marginTop: 8,
  },
  promoSection: {
    gap: SPACING.sm,
    marginBottom: SPACING.base,
  },
  promoHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  promoHeadingIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: COLORS.brandYellow,
    alignItems: "center",
    justifyContent: "center",
  },
  promoHeading: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  skeletonList: {
    gap: SPACING.md,
    marginTop: 6,
  },
  skeletonHero: {
    height: 148,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.85)",
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  skeletonCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: RADIUS.card,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  skeletonCardLeft: {
    flex: 1,
    gap: 10,
  },
  skeletonLine: {
    borderRadius: 6,
    backgroundColor: COLORS.surfaceSecondary,
  },
  skeletonThumb: {
    width: 68,
    height: 58,
    borderRadius: 12,
    backgroundColor: COLORS.brandBlueSoft,
  },
  emptyIconBadge: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: COLORS.brandBlueSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  promoScroll: {
    gap: SPACING.sm + 2,
    paddingRight: SPACING.xs,
  },
  promoCard: {
    width: 264,
    backgroundColor: COLORS.brandOrangeSoft,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
    padding: 14,
  },
  promoCardSelected: {
    borderWidth: 2,
    borderColor: COLORS.brandBlueDark,
    backgroundColor: COLORS.brandBlueSoft,
  },
  promoTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  promoSelectLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  promoCodePill: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: RADIUS.full,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
  },
  promoCode: {
    color: COLORS.textOnWarm,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  promoTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "700",
    marginTop: SPACING.sm,
  },
  promoDescription: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },
  statusState: {
    alignItems: "center",
    backgroundColor: COLORS.surfaceCard,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginTop: SPACING.base,
    padding: SPACING.xl,
  },
  statusTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  statusSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: SPACING.sm,
    textAlign: "center",
  },
  retryButton: {
    alignItems: "center",
    backgroundColor: COLORS.brandBlue,
    borderRadius: RADIUS.button,
    justifyContent: "center",
    marginTop: SPACING.base,
    minHeight: TOUCH_TARGET.min,
    paddingHorizontal: SPACING.xl,
  },
  retryButtonText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  emptyState: {
    backgroundColor: COLORS.surfaceCard,
    borderRadius: RADIUS.card,
    padding: 24,
    alignItems: "center",
    marginTop: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    ...SHADOWS.subtle,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  emptySubtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 16,
  },
  resetButtonTouch: {
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
  },
  resetButtonSurface: {
    minHeight: TOUCH_TARGET.min,
    paddingHorizontal: 20,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlueSoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.brandBlueSoft,
  },
  resetButtonText: {
    color: COLORS.brandBlueDark,
    fontSize: 14,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.8,
  },
});
