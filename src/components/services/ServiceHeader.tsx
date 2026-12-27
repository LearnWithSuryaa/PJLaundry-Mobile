import { BlurView } from "expo-blur";
import { useRouter } from "expo-router";
import { BellRing } from "lucide-react-native";
import { Platform, StyleSheet, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "../../features/auth/AuthProvider";
import { COLORS, LAYOUT, SHADOWS, TOUCH_TARGET } from "../../theme/tokens";
import BrandLogo from "../common/BrandLogo";
import ScalePressable from "../common/ScalePressable";

type ServiceHeaderProps = {
  scrollY?: SharedValue<number>;
};

export default function ServiceHeader(_props: ServiceHeaderProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();

  return (
    <BlurView
      intensity={Platform.OS === "ios" ? 45 : 70}
      tint="light"
      experimentalBlurMethod="dimezisBlurView"
      style={[styles.header, { paddingTop: insets.top + 6 }]}
    >
      <View style={styles.row}>
        <View style={styles.brandContainer}>
          <BrandLogo size={30} subtitle="Katalog Layanan Resmi" />
        </View>

        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel={
            session
              ? "Buka riwayat notifikasi"
              : "Masuk untuk melihat riwayat notifikasi"
          }
          onPress={() => router.push(session ? "/notification-reminder" : "/auth")}
          style={styles.touchTarget}
        >
          <View style={styles.notifButtonSurface}>
            <BellRing size={18} color={COLORS.brandBlueDark} />
          </View>
        </ScalePressable>
      </View>
    </BlurView>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingBottom: 10,
    backgroundColor: COLORS.chromeSurface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.chromeBorder,
    zIndex: 10,
  },
  row: {
    minHeight: TOUCH_TARGET.min,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  touchTarget: {
    minWidth: TOUCH_TARGET.min,
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
  },
  notifButtonSurface: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: "rgba(255, 255, 255, 0.85)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.chromeBorder,
    ...SHADOWS.subtle,
  },
  brandContainer: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
    justifyContent: "center",
  },
});
