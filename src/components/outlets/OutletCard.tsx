import { Building2, Clock, ExternalLink, MapPin, Phone } from "lucide-react-native";
import { Alert, Linking, StyleSheet, Text, View } from "react-native";

import type { Outlet } from "../../types/api";
import { COLORS, RADIUS, SHADOWS, SPACING, TOUCH_TARGET } from "../../theme/tokens";
import ScalePressable from "../common/ScalePressable";

interface OutletCardProps {
  outlet: Outlet;
  distanceLabel?: string;
  onSelect?: (outlet: Outlet) => void;
}

export default function OutletCard({ outlet, distanceLabel, onSelect }: OutletCardProps) {
  const handleCall = () => {
    const cleanPhone = outlet.phone.replace(/[^0-9+]/g, "");
    Linking.openURL(`tel:${cleanPhone}`).catch(() => {
      Alert.alert("Gagal Membuka Telepon", `Silakan hubungi manual ke nomor ${outlet.phone}`);
    });
  };

  const handleOpenMaps = () => {
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${outlet.latitude},${outlet.longitude}`;
    Linking.openURL(mapsUrl).catch(() => {
      Alert.alert("Gagal Membuka Peta", "Aplikasi peta tidak dapat dibuka di perangkat ini.");
    });
  };

  return (
    <View style={styles.card}>
      {/* Top Header: Info Left + Visual Anchor Right (Mirrors heroCard) */}
      <View style={styles.topRow}>
        <View style={styles.nameContainer}>
          <Text style={styles.outletName} numberOfLines={1}>
            {outlet.name}
          </Text>
          <View style={styles.infoRow}>
            <MapPin size={13} color={COLORS.brandBlueDark} style={styles.iconMargin} />
            <Text style={styles.addressText} numberOfLines={2}>
              {outlet.address}
            </Text>
          </View>
          <View style={styles.badgeRow}>
            <View style={[styles.statusBadge, outlet.is_active ? styles.badgeActive : styles.badgeInactive]}>
              <View style={[styles.statusDot, outlet.is_active ? styles.dotGreen : styles.dotGray]} />
              <Text style={[styles.statusText, outlet.is_active ? styles.textActive : styles.textInactive]}>
                {outlet.is_active ? "Buka Sekarang" : "Tutup Sementara"}
              </Text>
            </View>
            {distanceLabel ? (
              <View style={styles.distanceBadge}>
                <Text style={styles.distanceBadgeText}>{distanceLabel}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.outletVisualTile}>
          <Building2 size={24} color={COLORS.brandBlueDark} />
        </View>
      </View>

      {/* Divider + Pill Metadata Row (Mirrors guaranteeRow) */}
      <View style={styles.metaPillsRow}>
        <View style={styles.metaPill}>
          <Clock size={12} color={COLORS.textSecondary} />
          <Text style={styles.metaPillText}>{outlet.opening_hours}</Text>
        </View>
        <View style={styles.metaPill}>
          <Phone size={12} color={COLORS.textSecondary} />
          <Text style={styles.metaPillText}>{outlet.phone}</Text>
        </View>
      </View>

      {/* Action Buttons — label ringkas + padding cukup agar tidak pernah tumpang tindih */}
      <View style={styles.actionRow}>
        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel={`Telepon outlet ${outlet.name}`}
          style={styles.actionTouch}
          onPress={handleCall}
        >
          <View style={[styles.actionButton, styles.callButton]}>
            <Phone size={15} color={COLORS.brandBlueDark} />
            <Text
              style={styles.callButtonText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              Hubungi
            </Text>
          </View>
        </ScalePressable>

        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel={`Buka rute peta ke ${outlet.name}`}
          style={styles.actionTouch}
          onPress={handleOpenMaps}
        >
          <View style={[styles.actionButton, styles.mapsButton]}>
            <ExternalLink size={15} color={COLORS.textPrimary} />
            <Text
              style={styles.mapsButtonText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              Buka Maps
            </Text>
          </View>
        </ScalePressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surfaceCard,
    borderRadius: RADIUS.card,
    padding: SPACING.base,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    marginBottom: SPACING.md,
    ...SHADOWS.card,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 12,
  },
  nameContainer: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  outletVisualTile: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.brandBlueSoft,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  metaPillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderDefault,
  },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.bgPrimary,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textPrimary,
  },
  outletName: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  distanceBadge: {
    backgroundColor: COLORS.brandBlueSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  distanceBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
    fontVariant: ["tabular-nums"],
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  badgeActive: {
    backgroundColor: COLORS.successSurface,
  },
  badgeInactive: {
    backgroundColor: COLORS.surfaceSecondary,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotGreen: {
    backgroundColor: COLORS.success,
  },
  dotGray: {
    backgroundColor: COLORS.textDisabled,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "600",
  },
  textActive: {
    color: COLORS.success,
  },
  textInactive: {
    color: COLORS.textSecondary,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: SPACING.xs + 2,
  },
  iconMargin: {
    marginTop: 2,
    marginRight: 8,
  },
  addressText: {
    fontSize: 13,
    color: COLORS.textPrimary,
    flex: 1,
    lineHeight: 18,
  },
  detailText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    flex: 1,
    fontVariant: ["tabular-nums"],
  },
  actionRow: {
    flexDirection: "row",
    gap: SPACING.sm,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderDefault,
  },
  actionTouch: {
    flex: 1,
    minWidth: 0,
    minHeight: TOUCH_TARGET.min,
  },
  actionButton: {
    flex: 1,
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.button,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    gap: 6,
  },
  callButton: {
    backgroundColor: COLORS.brandBlueSoft,
    borderWidth: 1,
    borderColor: "rgba(36, 118, 188, 0.25)",
  },
  callButtonText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  mapsButton: {
    backgroundColor: COLORS.brandBlue,
  },
  mapsButtonText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  pressed: {
    opacity: 0.8,
  },
});
