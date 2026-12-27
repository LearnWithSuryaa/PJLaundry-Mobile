import { Image } from "expo-image";
import { Clock, Search, ShieldCheck, Sparkles, X } from "lucide-react-native";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import {
  CATEGORIES,
  type LaundryService,
  type ServiceCategory,
} from "../../features/services/servicesData";
import { COLORS, LAYOUT, RADIUS, SHADOWS, TOUCH_TARGET } from "../../theme/tokens";
import ScalePressable from "../common/ScalePressable";

type ServiceSearchFilterProps = {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedCategoryId: ServiceCategory;
  onSelectCategory: (categoryId: ServiceCategory) => void;
  services: LaundryService[];
};

export default function ServiceSearchFilter({
  searchQuery,
  onSearchChange,
  selectedCategoryId,
  onSelectCategory,
  services,
}: ServiceSearchFilterProps) {
  const { width } = useWindowDimensions();
  const isCompactWidth = width < 360;

  return (
    <View style={styles.container}>
      {/* Tinted Liquid-Glass Hero Banner with Brand Logo Palette */}
      <View style={styles.heroCard}>
        <Svg
          width="100%"
          height="100%"
          style={StyleSheet.absoluteFill}
          preserveAspectRatio="none"
          pointerEvents="none"
        >
          <Defs>
            <LinearGradient id="hero-tint" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#E6F4FE" stopOpacity="0.96" />
              <Stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <Stop offset="100%" stopColor="#FFF5DF" stopOpacity="0.96" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#hero-tint)" />
        </Svg>
        <View style={styles.heroSpecularTop} pointerEvents="none" />

        <View style={[styles.heroTopRow, isCompactWidth && styles.heroTopRowCompact]}>
          <View style={styles.heroTextGroup}>
            <View style={styles.heroBadge}>
              <Sparkles size={12} color={COLORS.brandBlueDark} />
              <Text style={styles.heroBadgeText}>PJLaundry Express & Care</Text>
            </View>
            <Text style={styles.heroTitle}>Pilihan Perawatan Cucian</Text>
            <Text style={styles.heroDescription}>
              Pilih paket sesuai jenis kain, atur estimasi berat, dan kurir siap
              menjemput ke alamatmu.
            </Text>
          </View>

          <View
            style={[
              styles.heroIllustrationFrame,
              isCompactWidth && styles.heroIllustrationFrameCompact,
            ]}
          >
            <Image
              source={require("../../../assets/images/hero-laundry.png")}
              style={[
                styles.heroIllustration,
                isCompactWidth && styles.heroIllustrationCompact,
              ]}
              contentFit="cover"
              accessibilityLabel="Ilustrasi layanan cuci dan antar jemput PJLaundry"
            />
          </View>
        </View>

        <View style={styles.guaranteeRow}>
          <View style={[styles.guaranteeItem, styles.guaranteeBlue]}>
            <View style={styles.guaranteeIconBlue}>
              <ShieldCheck size={13} color={COLORS.brandBlueDark} />
            </View>
            <Text style={styles.guaranteeText}>Garansi Bersih & Higienis</Text>
          </View>
          <View style={[styles.guaranteeItem, styles.guaranteeWarm]}>
            <View style={styles.guaranteeIconWarm}>
              <Clock size={13} color={COLORS.textOnWarm} />
            </View>
            <Text style={styles.guaranteeText}>Antar Jemput Terjadwal</Text>
          </View>
        </View>
      </View>

      {/* Search Input Bar (Elevated white card with tinted icon badge) */}
      <View style={styles.searchWrapper}>
        <View style={styles.searchIconBadge}>
          <Search size={16} color={COLORS.brandBlueDark} />
        </View>
        <TextInput
          style={styles.searchInput}
          placeholder="Cari layanan (misal: kemeja, kiloan, bedcover)..."
          placeholderTextColor={COLORS.textDisabled}
          value={searchQuery}
          onChangeText={onSearchChange}
          accessibilityLabel="Cari paket layanan laundry"
        />
        {searchQuery.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hapus pencarian"
            onPress={() => onSearchChange("")}
            style={({ pressed }) => [
              styles.clearButtonTouchTarget,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.clearButtonSurface}>
              <X size={14} color={COLORS.textSecondary} />
            </View>
          </Pressable>
        ) : null}
      </View>

      {/* Category Filter Chips with Tactile Scale + High Contrast */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryScroll}
      >
        {CATEGORIES.map((cat) => {
          const isActive = selectedCategoryId === cat.id;
          const count =
            cat.id === "all"
              ? services.length
              : services.filter((s) => s.category === cat.id).length;

          return (
            <ScalePressable
              key={cat.id}
              accessibilityRole="button"
              accessibilityLabel={`Kategori ${cat.label}, berisi ${count} layanan`}
              accessibilityState={{ selected: isActive }}
              onPress={() => onSelectCategory(cat.id)}
              style={styles.categoryChipTouch}
            >
              <View
                style={[
                  styles.categoryChipSurface,
                  isActive
                    ? styles.categoryChipSurfaceActive
                    : styles.categoryChipSurfaceInactive,
                ]}
              >
                <Text
                  style={[
                    styles.categoryChipText,
                    isActive
                      ? styles.categoryChipTextActive
                      : styles.categoryChipTextInactive,
                  ]}
                >
                  {cat.label} ({count})
                </Text>
              </View>
            </ScalePressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  heroCard: {
    backgroundColor: COLORS.surfacePrimary,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1.2,
    borderColor: COLORS.glassBorder,
    overflow: "hidden",
    ...SHADOWS.card,
  },
  heroSpecularTop: {
    position: "absolute",
    top: 0,
    left: 16,
    right: 16,
    height: 1.5,
    backgroundColor: COLORS.glassHighlight,
  },
  heroBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: "rgba(108, 181, 240, 0.2)",
    marginBottom: 8,
  },
  heroBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 14,
  },
  heroTopRowCompact: {
    flexDirection: "column-reverse",
    alignItems: "stretch",
  },
  heroTextGroup: {
    flex: 1,
    minWidth: 0,
  },
  heroIllustrationFrame: {
    padding: 4,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(108, 181, 240, 0.35)",
    ...SHADOWS.subtle,
  },
  heroIllustrationFrameCompact: {
    width: "100%",
  },
  heroIllustration: {
    width: 90,
    height: 70,
    borderRadius: 12,
    backgroundColor: COLORS.brandBlueSoft,
    flexShrink: 0,
  },
  heroIllustrationCompact: {
    width: "100%",
    height: 120,
  },
  heroTitle: {
    color: COLORS.textPrimary,
    fontSize: 19,
    fontWeight: "800",
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  heroDescription: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
  },
  guaranteeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(226, 232, 240, 0.8)",
    gap: 8,
  },
  guaranteeItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  guaranteeBlue: {
    backgroundColor: "rgba(234, 245, 255, 0.9)",
    borderColor: "rgba(108, 181, 240, 0.4)",
  },
  guaranteeWarm: {
    backgroundColor: "rgba(255, 244, 229, 0.9)",
    borderColor: "rgba(247, 206, 154, 0.65)",
  },
  guaranteeIconBlue: {
    width: 22,
    height: 22,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  guaranteeIconWarm: {
    width: 22,
    height: 22,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.brandYellow,
    alignItems: "center",
    justifyContent: "center",
  },
  guaranteeText: {
    color: COLORS.textPrimary,
    fontSize: 11.5,
    fontWeight: "700",
  },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderRadius: 16,
    marginTop: 16,
    paddingHorizontal: 12,
    minHeight: LAYOUT.controlHeight,
    borderWidth: 1,
    borderColor: "rgba(203, 213, 225, 0.85)",
    gap: 10,
    ...SHADOWS.subtle,
  },
  searchIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.brandBlueSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    paddingVertical: 10,
  },
  clearButtonTouchTarget: {
    minWidth: TOUCH_TARGET.min,
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
  },
  clearButtonSurface: {
    width: 26,
    height: 26,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryScroll: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 14,
  },
  categoryChipTouch: {
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
  },
  categoryChipSurface: {
    minHeight: 40,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryChipSurfaceActive: {
    backgroundColor: COLORS.brandBlue,
    borderWidth: 1,
    borderColor: COLORS.brandBlueDark,
    ...SHADOWS.subtle,
  },
  categoryChipSurfaceInactive: {
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  categoryChipTextActive: {
    color: COLORS.textPrimary,
  },
  categoryChipTextInactive: {
    color: COLORS.textSecondary,
  },
  pressed: {
    opacity: 0.8,
  },
});
