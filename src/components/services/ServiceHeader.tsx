import { useRouter } from "expo-router";
import { Building2, ClipboardList, UserRound } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";

import BrandLogo from "../common/BrandLogo";
import { useAuth } from "../../features/auth/AuthProvider";
import { COLORS, LAYOUT, RADIUS, TOUCH_TARGET } from "../../theme/tokens";

export default function ServiceHeader() {
  const router = useRouter();
  const { session } = useAuth();

  return (
    <View style={styles.header}>
      <View style={styles.brandContainer}>
        <BrandLogo size={28} subtitle="Katalog Layanan Resmi" />
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            session ? "Buka riwayat dan pelacakan pesanan" : "Masuk untuk melihat pesanan"
          }
          onPress={() => router.push(session ? "/orders" : "/auth")}
          style={({ pressed }) => [
            styles.touchTarget,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.ordersButtonSurface}>
            <ClipboardList size={18} color={COLORS.brandBlueDark} />
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            session ? "Buka halaman profil akun" : "Masuk atau daftar akun"
          }
          onPress={() => router.push(session ? "/profile" : "/auth")}
          style={({ pressed }) => [
            styles.touchTarget,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.profileButtonSurface}>
            <UserRound size={18} color={COLORS.brandBlueDark} />
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Buka daftar cabang outlet dan ulasan pelanggan"
          onPress={() => router.push("/outlets" as any)}
          style={({ pressed }) => [
            styles.touchTarget,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.outletButtonSurface}>
            <Building2 size={18} color={COLORS.brandBlueDark} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: LAYOUT.headerHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: LAYOUT.screenPadding,
    paddingVertical: 10,
    backgroundColor: COLORS.surfacePrimary,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDefault,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 0,
  },
  touchTarget: {
    minWidth: 44,
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
  },
  ordersButtonSurface: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.brandYellow,
    alignItems: "center",
    justifyContent: "center",
  },
  profileButtonSurface: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surfacePrimary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
  },
  outletButtonSurface: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.brandBlueSoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
  },
  brandContainer: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
    justifyContent: "center",
  },
  headerRightPlaceholder: {
    width: TOUCH_TARGET.min,
  },
  pressed: {
    opacity: 0.75,
  },
});
