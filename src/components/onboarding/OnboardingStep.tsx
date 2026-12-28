import {
  BellRing,
  Check,
  CheckCircle2,
  FileText,
  MapPin,
  Navigation,
  PackageCheck,
  QrCode,
  ShieldCheck,
  Sparkles,
  TicketPercent,
  Truck,
  WashingMachine,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, StyleSheet, Text, View } from "react-native";

import type { OnboardingData } from "../../features/onboarding/onboardingData";
import { COLORS, RADIUS, SHADOWS } from "../../theme/tokens";

const LOGO_IMG = require("../../../assets/images/pjlaundry-logo.png");
const KILOAN_IMG = require("../../../assets/images/service-kiloan.png");

type OnboardingStepProps = {
  step: OnboardingData;
  isCompact: boolean;
};

export default function OnboardingStep({
  step,
  isCompact,
}: OnboardingStepProps) {
  const [fadeAnim] = useState(() => new Animated.Value(1));
  const [slideAnim] = useState(() => new Animated.Value(0));
  const prevStepId = useRef(step.id);

  useEffect(() => {
    if (prevStepId.current === step.id) return;
    prevStepId.current = step.id;

    fadeAnim.setValue(0);
    slideAnim.setValue(18);

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [step.id, fadeAnim, slideAnim]);

  const renderBrandVisual = () => (
    <View style={styles.brandHeroWrap}>
      {/* Concentric soft sky-blue halo rings */}
      <View style={[styles.haloOuter, isCompact && styles.haloOuterCompact]}>
        <View style={[styles.haloInner, isCompact && styles.haloInnerCompact]}>
          <View style={[styles.logoTile, isCompact && styles.logoTileCompact]}>
            <Image
              source={LOGO_IMG}
              style={[styles.logoImage, isCompact && styles.logoImageCompact]}
              resizeMode="contain"
            />
          </View>
        </View>
      </View>

      {/* Split-tone Brand Name */}
      <Text style={[styles.brandWordmark, isCompact && styles.brandWordmarkCompact]}>
        PJ<Text style={styles.brandWordmarkAccent}>Laundry</Text>
      </Text>

      <Text style={styles.brandSubtitle}>{step.title}</Text>
      <Text style={styles.brandDescription}>{step.description}</Text>

      {/* Minimalist feature highlights */}
      <View style={styles.brandPillsRow}>
        <View style={styles.brandPillBlue}>
          <Truck size={13} color={COLORS.brandBlueDark} strokeWidth={2.3} />
          <Text style={styles.brandPillBlueText}>Antar Jemput</Text>
        </View>
        <View style={styles.brandPillGreen}>
          <ShieldCheck size={13} color={COLORS.success} strokeWidth={2.3} />
          <Text style={styles.brandPillGreenText}>Garansi Bersih</Text>
        </View>
        <View style={styles.brandPillWarm}>
          <Sparkles size={13} color={COLORS.textOnWarm} strokeWidth={2.3} />
          <Text style={styles.brandPillWarmText}>Wangi Awet</Text>
        </View>
      </View>
    </View>
  );

  const renderOrderVisual = () => (
    <View style={styles.showcaseStack}>
      {/* Top Floating Service + Promo Card */}
      <View style={styles.glassHeroCard}>
        <View style={styles.serviceTopRow}>
          <View style={styles.promoMiniPill}>
            <TicketPercent size={12} color={COLORS.textOnWarm} strokeWidth={2.3} />
            <Text style={styles.promoMiniText}>PJNEW20 · HEMAT 20%</Text>
          </View>
          <View style={styles.liveTagBlue}>
            <Text style={styles.liveTagBlueText}>Transparan</Text>
          </View>
        </View>

        <View style={styles.serviceBodyRow}>
          <View style={styles.serviceInfoCol}>
            <Text style={styles.serviceCardTitle}>Cuci Komplit Kiloan</Text>
            <Text style={styles.serviceCardSub}>
              Cuci, kering, setrika uap &amp; parfum
            </Text>
            <View style={styles.priceRow}>
              <Text style={styles.priceValue}>Rp 8.000</Text>
              <Text style={styles.priceUnit}>/kg · Estimasi 2 Hari</Text>
            </View>
          </View>
          <Image
            source={KILOAN_IMG}
            style={styles.serviceThumb}
            resizeMode="cover"
          />
        </View>
      </View>

      {/* Modern 2-Column Bento Tiles */}
      <View style={styles.bentoRow}>
        <View style={[styles.bentoTile, styles.bentoTileBlue]}>
          <View style={styles.bentoIconCircleBlue}>
            <Navigation size={16} color={COLORS.brandBlueDark} strokeWidth={2.3} />
          </View>
          <Text style={styles.bentoTitle}>Auto-GPS</Text>
          <Text style={styles.bentoSub}>Alamat jemput terisi otomatis</Text>
        </View>

        <View style={[styles.bentoTile, styles.bentoTileGreen]}>
          <View style={styles.bentoIconCircleGreen}>
            <QrCode size={16} color={COLORS.success} strokeWidth={2.3} />
          </View>
          <Text style={styles.bentoTitle}>QRIS &amp; Tunai</Text>
          <Text style={styles.bentoSub}>Checkout instan tanpa antre</Text>
        </View>
      </View>
    </View>
  );

  const renderTrackingVisual = () => (
    <View style={styles.showcaseStack}>
      {/* iOS-Style Floating Push Notification Toast */}
      <View style={styles.notifToastCard}>
        <View style={styles.notifIconBox}>
          <BellRing size={16} color={COLORS.brandBlueDark} strokeWidth={2.3} />
        </View>
        <View style={styles.notifTextCol}>
          <View style={styles.notifTitleRow}>
            <Text style={styles.notifTitle}>Pesanan #PJ-2026 Selesai!</Text>
            <Text style={styles.notifTime}>Baru saja</Text>
          </View>
          <Text style={styles.notifBody} numberOfLines={1}>
            Cucian rapi &amp; wangi, kurir segera mengantar
          </Text>
        </View>
      </View>

      {/* Modern Segmented Live Progress Card */}
      <View style={styles.glassHeroCard}>
        <View style={styles.progressHeader}>
          <View style={styles.progressBadgeRow}>
            <CheckCircle2 size={14} color={COLORS.success} strokeWidth={2.4} />
            <Text style={styles.progressStatusText}>Progres Cucian Live</Text>
          </View>
          <View style={styles.progressPctPill}>
            <Text style={styles.progressPctText}>100%</Text>
          </View>
        </View>

        {/* Horizontal 3-node Progress Bar */}
        <View style={styles.stepperRow}>
          <View style={styles.stepNodeWrap}>
            <View style={styles.stepCircleDone}>
              <Check size={13} color="#FFFFFF" strokeWidth={3} />
            </View>
            <Text style={styles.stepNodeLabel}>Jemput</Text>
          </View>

          <View style={styles.stepLineActive} />

          <View style={styles.stepNodeWrap}>
            <View style={styles.stepCircleDone}>
              <WashingMachine size={13} color="#FFFFFF" strokeWidth={2.4} />
            </View>
            <Text style={styles.stepNodeLabel}>Cuci</Text>
          </View>

          <View style={styles.stepLineActive} />

          <View style={styles.stepNodeWrap}>
            <View style={styles.stepCircleFinal}>
              <PackageCheck size={13} color="#FFFFFF" strokeWidth={2.4} />
            </View>
            <Text style={styles.stepNodeLabelActive}>Selesai</Text>
          </View>
        </View>

        {/* Bottom Mini-Chips: Struk PDF + Outlet GPS */}
        <View style={styles.miniActionRow}>
          <View style={styles.miniChipBlue}>
            <FileText size={13} color={COLORS.brandBlueDark} strokeWidth={2.3} />
            <Text style={styles.miniChipBlueText}>Struk PDF Resmi</Text>
          </View>
          <View style={styles.miniChipWarm}>
            <MapPin size={13} color={COLORS.textOnWarm} strokeWidth={2.3} />
            <Text style={styles.miniChipWarmText}>Outlet Terdekat</Text>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: fadeAnim,
          transform: [{ translateX: slideAnim }],
        },
      ]}
    >
      {step.visualType === "brand" ? (
        renderBrandVisual()
      ) : (
        <>
          <View style={styles.visualArea}>
            {step.visualType === "order"
              ? renderOrderVisual()
              : renderTrackingVisual()}
          </View>

          <View style={styles.tagPill}>
            <Text style={styles.tagText}>{step.tag}</Text>
          </View>

          <Text style={[styles.title, isCompact && styles.compactTitle]}>
            {step.title}
          </Text>
          <Text
            style={[styles.description, isCompact && styles.compactDescription]}
          >
            {step.description}
          </Text>
        </>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    alignItems: "center",
  },

  // --- Slide 1: Clean Brand Welcome ---
  brandHeroWrap: {
    width: "100%",
    alignItems: "center",
    paddingVertical: 8,
  },
  haloOuter: {
    width: 214,
    height: 214,
    borderRadius: 107,
    backgroundColor: "rgba(108, 181, 240, 0.14)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  haloOuterCompact: {
    width: 176,
    height: 176,
    borderRadius: 88,
    marginBottom: 18,
  },
  haloInner: {
    width: 168,
    height: 168,
    borderRadius: 84,
    backgroundColor: "rgba(255, 255, 255, 0.62)",
    borderWidth: 1,
    borderColor: "rgba(108, 181, 240, 0.32)",
    alignItems: "center",
    justifyContent: "center",
  },
  haloInnerCompact: {
    width: 138,
    height: 138,
    borderRadius: 69,
  },
  logoTile: {
    width: 126,
    height: 126,
    borderRadius: 34,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "rgba(108, 181, 240, 0.35)",
    alignItems: "center",
    justifyContent: "center",
    ...SHADOWS.card,
  },
  logoTileCompact: {
    width: 104,
    height: 104,
    borderRadius: 28,
  },
  logoImage: {
    width: 82,
    height: 82,
  },
  logoImageCompact: {
    width: 68,
    height: 68,
  },
  brandWordmark: {
    fontSize: 38,
    fontWeight: "900",
    color: COLORS.textPrimary,
    letterSpacing: -1.1,
    marginBottom: 8,
  },
  brandWordmarkCompact: {
    fontSize: 32,
  },
  brandWordmarkAccent: {
    color: COLORS.brandBlueDark,
  },
  brandSubtitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.textPrimary,
    textAlign: "center",
    marginBottom: 8,
    paddingHorizontal: 12,
  },
  brandDescription: {
    maxWidth: 320,
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginBottom: 22,
  },
  brandPillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  brandPillBlue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.brandBlueSoft,
    borderWidth: 1,
    borderColor: "rgba(108, 181, 240, 0.45)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  brandPillBlueText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  brandPillGreen: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.successSurface,
    borderWidth: 1,
    borderColor: "rgba(14, 159, 110, 0.28)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  brandPillGreenText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.success,
  },
  brandPillWarm: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.brandOrangeSoft,
    borderWidth: 1,
    borderColor: "rgba(247, 206, 154, 0.7)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  brandPillWarmText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.textOnWarm,
  },

  // --- Slides 2 & 3: Modern Layered Bento Visuals ---
  visualArea: {
    width: "100%",
    maxWidth: 380,
    marginBottom: 24,
  },
  showcaseStack: {
    width: "100%",
    gap: 12,
  },
  glassHeroCard: {
    width: "100%",
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderRadius: 22,
    padding: 16,
    borderWidth: 1.2,
    borderColor: "rgba(108, 181, 240, 0.34)",
    ...SHADOWS.card,
  },
  serviceTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  promoMiniPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.brandOrangeSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  promoMiniText: {
    fontSize: 10.5,
    fontWeight: "800",
    color: COLORS.textOnWarm,
  },
  liveTagBlue: {
    backgroundColor: COLORS.brandBlueSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  liveTagBlueText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  serviceBodyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  serviceInfoCol: {
    flex: 1,
  },
  serviceCardTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.textPrimary,
  },
  serviceCardSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
    marginTop: 8,
  },
  priceValue: {
    fontSize: 16,
    fontWeight: "900",
    color: COLORS.brandBlueDark,
    fontVariant: ["tabular-nums"],
  },
  priceUnit: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  serviceThumb: {
    width: 66,
    height: 60,
    borderRadius: 14,
    backgroundColor: COLORS.brandBlueSoft,
  },
  bentoRow: {
    flexDirection: "row",
    gap: 10,
  },
  bentoTile: {
    flex: 1,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1.2,
    ...SHADOWS.subtle,
  },
  bentoTileBlue: {
    backgroundColor: "rgba(234, 245, 255, 0.94)",
    borderColor: "rgba(108, 181, 240, 0.45)",
  },
  bentoTileGreen: {
    backgroundColor: "rgba(231, 248, 240, 0.94)",
    borderColor: "rgba(14, 159, 110, 0.3)",
  },
  bentoIconCircleBlue: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  bentoIconCircleGreen: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  bentoTitle: {
    fontSize: 13.5,
    fontWeight: "800",
    color: COLORS.textPrimary,
  },
  bentoSub: {
    fontSize: 11,
    lineHeight: 15,
    color: COLORS.textSecondary,
    marginTop: 3,
  },

  // --- Slide 3: Notification Toast & Segmented Progress ---
  notifToastCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: "rgba(255, 255, 255, 0.96)",
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1.2,
    borderColor: "rgba(108, 181, 240, 0.45)",
    ...SHADOWS.card,
  },
  notifIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.brandBlueSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  notifTextCol: {
    flex: 1,
  },
  notifTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  notifTitle: {
    fontSize: 12.5,
    fontWeight: "800",
    color: COLORS.textPrimary,
  },
  notifTime: {
    fontSize: 10,
    fontWeight: "600",
    color: COLORS.brandBlueDark,
  },
  notifBody: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  progressHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  progressBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  progressStatusText: {
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.textPrimary,
  },
  progressPctPill: {
    backgroundColor: COLORS.successSurface,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  progressPctText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: COLORS.success,
    fontVariant: ["tabular-nums"],
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  stepNodeWrap: {
    alignItems: "center",
    gap: 5,
  },
  stepCircleDone: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.brandBlueDark,
    alignItems: "center",
    justifyContent: "center",
  },
  stepCircleFinal: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.success,
    alignItems: "center",
    justifyContent: "center",
  },
  stepLineActive: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.brandBlue,
    marginHorizontal: 6,
    marginBottom: 18,
  },
  stepNodeLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  stepNodeLabelActive: {
    fontSize: 11,
    fontWeight: "800",
    color: COLORS.success,
  },
  miniActionRow: {
    flexDirection: "row",
    gap: 8,
  },
  miniChipBlue: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: COLORS.brandBlueSoft,
    paddingVertical: 8,
    borderRadius: 11,
  },
  miniChipBlueText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: COLORS.brandBlueDark,
  },
  miniChipWarm: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: COLORS.brandOrangeSoft,
    paddingVertical: 8,
    borderRadius: 11,
  },
  miniChipWarmText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: COLORS.textOnWarm,
  },

  // --- Shared Copy Typography (Slides 2 & 3) ---
  tagPill: {
    backgroundColor: COLORS.brandBlueSoft,
    borderWidth: 1,
    borderColor: "rgba(108, 181, 240, 0.45)",
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    marginBottom: 10,
  },
  tagText: {
    color: COLORS.brandBlueDark,
    fontSize: 11.5,
    fontWeight: "800",
  },
  title: {
    maxWidth: 340,
    color: COLORS.textPrimary,
    fontSize: 23,
    lineHeight: 30,
    fontWeight: "900",
    textAlign: "center",
    letterSpacing: -0.5,
  },
  compactTitle: {
    fontSize: 20,
    lineHeight: 26,
  },
  description: {
    maxWidth: 336,
    color: COLORS.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 8,
  },
  compactDescription: {
    fontSize: 12.5,
    lineHeight: 18,
  },
});
