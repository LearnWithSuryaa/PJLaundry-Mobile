import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import { usePathname, useRouter, type Href } from "expo-router";
import {
  Building2,
  ClipboardList,
  User,
  WashingMachine,
} from "lucide-react-native";
import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { triggerHapticImpact } from "../../features/device/deviceAccess";
import { COLORS, RADIUS, SHADOWS, TOUCH_TARGET } from "../../theme/tokens";

const NAV_ITEMS = [
  { route: "/services", label: "Layanan", icon: WashingMachine },
  { route: "/orders", label: "Pesanan", icon: ClipboardList },
  { route: "/outlets", label: "Outlet", icon: Building2 },
  { route: "/profile", label: "Profil", icon: User },
] as const;

type NavRoute = (typeof NAV_ITEMS)[number]["route"];

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type MainBottomNavigationProps = {
  scrollY?: SharedValue<number>;
};

type TabButtonProps = {
  label: string;
  Icon: React.ComponentType<{ size?: number; color?: string }>;
  isActive: boolean;
  onPress: () => void;
};

function NavTabButton({ label, Icon, isActive, onPress }: TabButtonProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="tab"
      accessibilityLabel={`Buka ${label}`}
      accessibilityState={{ selected: isActive }}
      onPressIn={() => {
        scale.set(withSpring(0.93, { damping: 16, stiffness: 280 }));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, { damping: 14, stiffness: 240 }));
      }}
      onPress={onPress}
      style={[styles.item, animatedStyle]}
    >
      <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
        <Icon
          size={19}
          color={isActive ? COLORS.textOnAccent : "#3B5A78"}
        />
      </View>
      <Text
        style={[styles.label, isActive && styles.activeLabel]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </AnimatedPressable>
  );
}

/**
 * Clean Apple-style floating frosted bottom dock with 4 evenly spaced tabs.
 */
export default function MainBottomNavigation(_props: MainBottomNavigationProps) {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleTabPress = (route: NavRoute) => {
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    if (!pathname.startsWith(route)) {
      router.replace(route as Href);
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.floatingWrapper,
        { paddingBottom: Math.max(insets.bottom, 10) },
      ]}
    >
      <BlurView
        intensity={Platform.OS === "ios" ? 60 : 85}
        tint="light"
        experimentalBlurMethod="dimezisBlurView"
        style={styles.glassBar}
      >
        <View style={styles.row}>
          {NAV_ITEMS.map(({ route, label, icon }) => (
            <NavTabButton
              key={route}
              label={label}
              Icon={icon}
              isActive={pathname.startsWith(route)}
              onPress={() => handleTabPress(route)}
            />
          ))}
        </View>
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingWrapper: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 6,
    backgroundColor: "transparent",
  },
  glassBar: {
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: COLORS.chromeSurface,
    borderWidth: 1,
    borderColor: COLORS.chromeBorder,
    ...SHADOWS.modal,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 4,
  },
  item: {
    flex: 1,
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADIUS.input,
    gap: 3,
  },
  iconWrap: {
    width: 44,
    height: 28,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
  iconWrapActive: {
    backgroundColor: COLORS.brandBlueDark,
  },
  label: {
    color: "#3B5A78",
    fontSize: 11,
    fontWeight: "600",
  },
  activeLabel: {
    color: COLORS.brandBlueDark,
    fontWeight: "800",
  },
});
