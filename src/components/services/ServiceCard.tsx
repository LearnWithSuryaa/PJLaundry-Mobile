import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { ArrowRight, Check, ChevronRight, Clock, Minus, Plus } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  FadeInDown,
  FadeOutUp,
  LinearTransition,
} from "react-native-reanimated";

import { triggerHapticImpact } from "../../features/device/deviceAccess";
import type {
  LaundryService,
  ServiceCategory,
} from "../../features/services/servicesData";
import { formatRupiah } from "../../features/services/servicesData";
import { COLORS, RADIUS, SHADOWS, TOUCH_TARGET } from "../../theme/tokens";
import ScalePressable from "../common/ScalePressable";

const CATEGORY_IMAGES: Record<Exclude<ServiceCategory, "all">, number> = {
  kiloan: require("../../../assets/images/service-kiloan.png"),
  satuan: require("../../../assets/images/service-satuan.png"),
  special: require("../../../assets/images/service-special.png"),
};

const BORDER_WIDTH = 1.5;

type ServiceCardProps = {
  service: LaundryService;
  isSelected: boolean;
  quantity: number;
  isNarrow: boolean;
  onSelect: (service: LaundryService) => void;
  onDecreaseQuantity: () => void;
  onIncreaseQuantity: () => void;
  onViewDetail?: (service: LaundryService) => void;
  onOrderPress?: (service: LaundryService) => void;
};

export default function ServiceCard({
  service,
  isSelected,
  quantity,
  isNarrow,
  onSelect,
  onDecreaseQuantity,
  onIncreaseQuantity,
  onViewDetail,
  onOrderPress,
}: ServiceCardProps) {
  const thumbnailSource =
    CATEGORY_IMAGES[service.category] ?? CATEGORY_IMAGES.kiloan;

  return (
    // Wrapper luar: border + shadow + animasi accordion expand/collapse halus
    <Animated.View
      layout={LinearTransition.springify().damping(18).stiffness(200)}
      style={[
        styles.cardContainer,
        isSelected
          ? styles.cardContainerSelected
          : styles.cardContainerUnselected,
      ]}
    >
      {/* Wrapper dalam: hanya untuk clipping isi */}
      <View style={styles.cardSurface}>
        {/* Area utama yang bisa dipilih */}
        <Pressable
          accessibilityRole="radio"
          accessibilityLabel={`Paket layanan ${service.name}, harga ${formatRupiah(service.price)} per ${service.unit}`}
          accessibilityState={{ selected: isSelected }}
          onPress={() => onSelect(service)}
          style={({ pressed }) => [
            styles.cardMainPressable,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.cardTopRow}>
            <View style={styles.headerContent}>
              <View style={styles.nameRow}>
                <Text style={styles.serviceName} numberOfLines={1}>
                  {service.name}
                </Text>
                {service.isExpress && (
                  <View style={styles.expressPill}>
                    <Text style={styles.expressPillText}>Kilat 24J</Text>
                  </View>
                )}
              </View>

              <Text style={styles.serviceTagline} numberOfLines={2}>
                {service.tagline}
              </Text>

              <View style={styles.priceMetaRow}>
                <View style={styles.priceContainer}>
                  <Text style={styles.priceNumber}>
                    {formatRupiah(service.price)}
                  </Text>
                  <Text style={styles.priceUnit}>/{service.unit}</Text>
                </View>

                <View style={styles.durationBadge}>
                  <Clock
                    size={10}
                    color={COLORS.textSecondary}
                    strokeWidth={2}
                  />
                  <Text style={styles.durationText}>{service.duration}</Text>
                </View>
              </View>
            </View>

            <View style={styles.visualRightColumn}>
              <Image
                source={thumbnailSource}
                style={[
                  styles.serviceThumbnail,
                  isNarrow && styles.serviceThumbnailNarrow,
                  service.isExpress && styles.serviceThumbnailExpress,
                ]}
                contentFit="cover"
                accessibilityLabel={`Ilustrasi paket ${service.name}`}
              />
              <View
                style={[
                  styles.radioIndicator,
                  isSelected
                    ? styles.radioIndicatorSelected
                    : styles.radioIndicatorUnselected,
                ]}
              >
                {isSelected ? (
                  <Check size={10} color="#FFFFFF" strokeWidth={3} />
                ) : null}
              </View>
            </View>
          </View>
        </Pressable>

        {/* Bagian bawah: chip fitur di kiri, tombol detail di kanan */}
        <View style={styles.cardBottomSection}>
          <View style={styles.featuresWrap}>
            {service.features.slice(0, 2).map((feature, idx) => (
              <View key={idx} style={styles.featureChip}>
                <Check size={11} color={COLORS.success} strokeWidth={2.6} />
                <Text style={styles.featureChipText} numberOfLines={1}>
                  {feature}
                </Text>
              </View>
            ))}
          </View>

          {onViewDetail && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Lihat halaman detail paket ${service.name}`}
              hitSlop={8}
              onPress={() => onViewDetail(service)}
              style={({ pressed }) => [
                styles.detailButtonTouch,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.detailButtonSurface}>
                <Text style={styles.detailButtonText} numberOfLines={1}>
                  Detail
                </Text>
                <ChevronRight
                  size={12}
                  color={COLORS.brandBlueDark}
                  strokeWidth={2.5}
                />
              </View>
            </Pressable>
          )}
        </View>

        {/* Footer saat dipilih: animasi expand/collapse halus */}
        {isSelected && (
          <Animated.View
            entering={FadeInDown.duration(200)}
            exiting={FadeOutUp.duration(140)}
            style={styles.selectedFooterWrap}
          >
            <View style={styles.selectedFooter}>
              <View style={styles.selectedPriceInfo}>
                <Text style={styles.footerLabel}>
                  Subtotal · {quantity} {service.unit}
                </Text>
                <Text style={styles.subtotalHighlight}>
                  {formatRupiah(service.price * quantity)}
                </Text>
                {quantity >= service.maxOrder ? (
                  <Text style={styles.maxOrderHint}>
                    Maksimal {service.maxOrder} {service.unit}
                  </Text>
                ) : quantity === service.minOrder && service.minOrder > 1 ? (
                  <Text style={styles.minOrderHint}>
                    Min. {service.minOrder} {service.unit}
                  </Text>
                ) : null}
              </View>

              <View style={styles.stepperContainer}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Kurangi jumlah ${service.unit}`}
                  onPress={() => {
                    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
                    onDecreaseQuantity();
                  }}
                  disabled={quantity <= service.minOrder}
                  style={({ pressed }) => [
                    styles.stepperTouchTarget,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.stepperButtonSurface,
                      quantity <= service.minOrder &&
                        styles.stepperButtonDisabled,
                    ]}
                  >
                    <Minus
                      size={15}
                      color={
                        quantity <= service.minOrder
                          ? COLORS.textDisabled
                          : COLORS.textPrimary
                      }
                      strokeWidth={2.2}
                    />
                  </View>
                </Pressable>

                <View style={styles.stepperDisplay}>
                  <Text style={styles.stepperNumber}>{quantity}</Text>
                  <Text style={styles.stepperUnit}>{service.unit}</Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Tambah jumlah ${service.unit}`}
                  onPress={() => {
                    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
                    onIncreaseQuantity();
                  }}
                  disabled={quantity >= service.maxOrder}
                  style={({ pressed }) => [
                    styles.stepperTouchTarget,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.stepperButtonSurface,
                      quantity >= service.maxOrder &&
                        styles.stepperButtonDisabled,
                    ]}
                  >
                    <Plus
                      size={15}
                      color={
                        quantity >= service.maxOrder
                          ? COLORS.textDisabled
                          : COLORS.brandBlueDark
                      }
                      strokeWidth={2.2}
                    />
                  </View>
                </Pressable>
              </View>
            </View>

            {onOrderPress ? (
              <ScalePressable
                accessibilityRole="button"
                accessibilityLabel={`Lanjut pemesanan ${service.name}, subtotal ${formatRupiah(service.price * quantity)}`}
                haptic="medium"
                onPress={() => onOrderPress(service)}
                style={styles.orderCtaTouch}
              >
                <View style={styles.orderCtaButton}>
                  <Text style={styles.orderCtaText}>Lanjut Pemesanan</Text>
                  <ArrowRight size={16} color={COLORS.textPrimary} />
                </View>
              </ScalePressable>
            ) : null}
          </Animated.View>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    width: "100%",
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.surfaceCard,
    borderWidth: BORDER_WIDTH, // sama untuk selected/unselected -> tanpa layout shift
  },
  cardContainerUnselected: {
    borderColor: COLORS.borderDefault,
    ...SHADOWS.subtle,
  },
  cardContainerSelected: {
    borderColor: COLORS.brandBlue,
    shadowColor: COLORS.brandBlueDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 3,
  },
  cardSurface: {
    borderRadius: RADIUS.card - BORDER_WIDTH,
    overflow: "hidden",
  },
  cardMainPressable: {
    width: "100%",
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 100,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  visualRightColumn: {
    position: "relative",
    flexShrink: 0,
  },
  serviceThumbnail: {
    width: 72,
    height: 60,
    borderRadius: 10,
    backgroundColor: COLORS.brandBlueSoft,
  },
  serviceThumbnailNarrow: {
    width: 60,
    height: 52,
  },
  serviceThumbnailExpress: {
    borderWidth: 1.5,
    borderColor: COLORS.brandOrange,
  },
  headerContent: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  serviceName: {
    flexShrink: 1,
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: "700",
    lineHeight: 18,
    letterSpacing: -0.2,
  },
  expressPill: {
    flexShrink: 0,
    backgroundColor: COLORS.brandOrangeSoft,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.brandOrange,
  },
  expressPillText: {
    color: COLORS.textOnWarm,
    fontSize: 9,
    fontWeight: "700",
  },
  priceMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 2,
  },
  priceContainer: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  priceNumber: {
    color: COLORS.brandBlueDark,
    fontSize: 13.5,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  priceUnit: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: "500",
  },
  durationBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: COLORS.surfaceSecondary,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: RADIUS.full,
  },
  durationText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: "600",
  },
  serviceTagline: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    lineHeight: 15,
  },
  cardBottomSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderDefault,
  },
  featuresWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  featureChip: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.bgPrimary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  featureChipText: {
    flexShrink: 1,
    color: COLORS.textPrimary,
    fontSize: 10.5,
    fontWeight: "600",
  },
  detailButtonTouch: {
    flexShrink: 0,
  },
  detailButtonSurface: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.brandBlueSoft,
  },
  detailButtonText: {
    color: COLORS.brandBlueDark,
    fontSize: 10.5,
    fontWeight: "700",
  },
  radioIndicator: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  radioIndicatorUnselected: {
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: COLORS.surfacePrimary,
  },
  radioIndicatorSelected: {
    borderWidth: 0,
    backgroundColor: COLORS.brandBlue,
  },
  selectedFooterWrap: {
    backgroundColor: COLORS.brandBlueSoft,
    borderTopWidth: 1,
    borderTopColor: "#D6E9FA",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  selectedFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  orderCtaTouch: {
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
  },
  orderCtaButton: {
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlue,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  orderCtaText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  selectedPriceInfo: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  footerLabel: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: "500",
  },
  subtotalHighlight: {
    color: COLORS.brandBlueDark,
    fontSize: 14.5,
    fontWeight: "700",
    marginTop: 1,
    fontVariant: ["tabular-nums"],
  },
  minOrderHint: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginTop: 1,
  },
  maxOrderHint: {
    color: COLORS.warning,
    fontSize: 10,
    fontWeight: "600",
    marginTop: 1,
  },
  stepperContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  stepperTouchTarget: {
    minWidth: 36,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperButtonSurface: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    shadowColor: "#172033",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  stepperButtonDisabled: {
    opacity: 0.35,
  },
  stepperDisplay: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 2,
    minWidth: 38,
    justifyContent: "center",
  },
  stepperNumber: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  stepperUnit: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.8,
  },
});
