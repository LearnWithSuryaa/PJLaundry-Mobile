import {
  MapPin,
  Sparkles,
  Truck,
  type LucideIcon,
} from "lucide-react-native";

import { COLORS } from "../../theme/tokens";

export type OnboardingVisualType = "brand" | "order" | "tracking";

export type OnboardingData = {
  id: string;
  tag: string;
  title: string;
  description: string;
  icon: LucideIcon;
  visualType: OnboardingVisualType;
};

export const ONBOARDING_COLORS = {
  background: COLORS.bgPrimary,
  surface: COLORS.surfacePrimary,
  surfaceSecondary: COLORS.surfaceSecondary,
  border: COLORS.borderDefault,
  peach: COLORS.brandOrangeSoft,
  lightBlue: COLORS.brandBlueSoft,
  yellow: COLORS.brandYellow,
  blue: COLORS.brandBlue,
  blueDark: COLORS.brandBlueDark,
  text: COLORS.textPrimary,
  textSecondary: COLORS.textSecondary,
} as const;

export const ONBOARDING_STEPS: OnboardingData[] = [
  {
    id: "welcome",
    tag: "Selamat Datang",
    title: "Solusi Laundry Modern dari Genggaman",
    description:
      "Cucian bersih, wangi tahan lama, dan diantar-jemput langsung ke pintu tanpa antre.",
    icon: Sparkles,
    visualType: "brand",
  },
  {
    id: "order",
    tag: "Pesan Cepat & Transparan",
    title: "Atur Paket, Auto-GPS & Bayar QRIS Sekali Tap",
    description:
      "Pilih kiloan, kilat 6 jam, atau bed cover. Alamat terisi otomatis lewat GPS dan lebih hemat pakai promo.",
    icon: Truck,
    visualType: "order",
  },
  {
    id: "tracking",
    tag: "Live Tracking & Notifikasi",
    title: "Pantau Progres Real-Time Hingga Siap Diantar",
    description:
      "Terima notifikasi otomatis di setiap tahap, unduh struk PDF resmi, atau cek cabang outlet terdekat.",
    icon: MapPin,
    visualType: "tracking",
  },
];
