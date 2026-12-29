import type { LucideIcon } from "lucide-react-native";

export type ServiceCategory = "all" | "kiloan" | "satuan" | "special";

export type LaundrySpeedOption = "regular" | "fast" | "super_fast";

export type SpeedOptionConfig = {
  id: LaundrySpeedOption;
  label: string;
  duration: string;
  description: string;
  extraPricePerUnit: number;
};

export const LAUNDRY_SPEED_OPTIONS: readonly SpeedOptionConfig[] = [
  {
    id: "regular",
    label: "Reguler",
    duration: "3 Hari Kerja",
    description: "Pencucian higienis bertahap dengan tarif reguler hemat.",
    extraPricePerUnit: 0,
  },
  {
    id: "fast",
    label: "Cepat",
    duration: "1 Hari Kerja",
    description: "Prioritas pengerjaan agar cucian selesai dalam 1 hari kerja.",
    extraPricePerUnit: 3000,
  },
  {
    id: "super_fast",
    label: "Super Cepat",
    duration: "6 Jam Kerja",
    description: "Mesin khusus 1 pelanggan, selesai dan siap antar dalam 6 jam.",
    extraPricePerUnit: 7000,
  },
] as const;

export function normalizeSpeedOption(
  raw?: string,
  defaultExpress?: boolean,
): LaundrySpeedOption {
  if (raw === "fast") return "fast";
  if (raw === "super_fast" || raw === "express") return "super_fast";
  if (raw === "regular") return "regular";
  return defaultExpress ? "fast" : "regular";
}

export function getSpeedExtraFee(
  speedOption: LaundrySpeedOption,
  isServiceExpress?: boolean,
): number {
  if (isServiceExpress) {
    return speedOption === "super_fast" ? 4000 : 0;
  }
  if (speedOption === "fast") return 3000;
  if (speedOption === "super_fast") return 7000;
  return 0;
}

export type LaundryService = {
  id: string;
  name: string;
  category: "kiloan" | "satuan" | "special";
  price: number;
  unit: string;
  minOrder: number;
  maxOrder: number;
  duration: string;
  icon: LucideIcon;
  isExpress?: boolean;
  tagline: string;
  features: string[];
};

export type PickupDateOption = {
  id: string;
  dayLabel: string;
  dateLabel: string;
  fullDescription: string;
  isoDate: string;
};

export type PickupTimeOption = {
  id: string;
  slotName: string;
  hours: string;
  note: string;
  cutOffHour: number; // Jam cut-off pemesanan untuk hari yang sama
};

export const CATEGORIES: { id: ServiceCategory; label: string }[] = [
  { id: "all", label: "Semua" },
  { id: "kiloan", label: "Kiloan" },
  { id: "satuan", label: "Satuan" },
  { id: "special", label: "Spesial" },
];

export const PICKUP_TIME_SLOTS: PickupTimeOption[] = [
  {
    id: "pagi",
    slotName: "Slot Pagi",
    hours: "09:00 - 11:30",
    note: "Penjemputan awal sebelum jam kerja",
    cutOffHour: 10,
  },
  {
    id: "siang",
    slotName: "Slot Siang",
    hours: "13:00 - 15:30",
    note: "Penjemputan fleksibel jam istirahat",
    cutOffHour: 14,
  },
  {
    id: "sore",
    slotName: "Slot Sore",
    hours: "16:00 - 18:30",
    note: "Penjemputan santai sepulang kerja",
    cutOffHour: 17,
  },
];

export const formatRupiah = (amount: number): string =>
  `Rp ${amount.toLocaleString("id-ID")}`;

export const isSlotAvailable = (
  slot: PickupTimeOption,
  dateId: string,
): boolean => {
  // Hanya tanggal 'today' yang menerapkan batasan cut-off waktu lampau
  if (dateId !== "today") return true;
  const currentHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  return currentHour < slot.cutOffHour;
};

export const hasAnySlotAvailable = (dateId: string): boolean =>
  PICKUP_TIME_SLOTS.some((slot) => isSlotAvailable(slot, dateId));

export const formatPickupDate = (isoDate?: string): string => {
  if (!isoDate) return "Belum tersedia";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
};

export const getUpcomingPickupDates = (): PickupDateOption[] => {
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const part = (name: string) => parts.find((p) => p.type === name)?.value ?? "";
  const now = new Date(`${part("year")}-${part("month")}-${part("day")}T00:00:00Z`);

  const createOption = (
    offsetDays: number,
    id: string,
    dayLabel: string,
  ): PickupDateOption => {
    const targetDate = new Date(now);
    targetDate.setUTCDate(now.getUTCDate() + offsetDays);
    const dateString = `${targetDate.getUTCDate()} ${monthNames[targetDate.getUTCMonth()]}`;
    return {
      id,
      dayLabel,
      dateLabel: dateString,
      fullDescription: `${dayLabel}, ${dateString}`,
      isoDate: targetDate.toISOString().slice(0, 10),
    };
  };

  return [
    createOption(0, "today", "Hari Ini"),
    createOption(1, "tomorrow", "Besok"),
    createOption(2, "day_after", "Lusa"),
  ];
};

export type DetergentOption = {
  id: string;
  name: string;
  description: string;
  extraPrice: number;
};

export const DETERGENT_OPTIONS: DetergentOption[] = [
  {
    id: "regular",
    name: "Reguler Floral Fresh",
    description: "Wangi bunga segar harian, bersih dan lembut",
    extraPrice: 0,
  },
  {
    id: "lavender",
    name: "Lavender Relaxing",
    description: "Aroma lavender menenangkan, tahan hingga 7 hari",
    extraPrice: 3000,
  },
  {
    id: "sensitive",
    name: "Sensitive Skin / Baby",
    description: "Bebas alergen, tanpa pewarna keras, lembut untuk bayi",
    extraPrice: 5000,
  },
  {
    id: "extra",
    name: "Extra Wangi & Anti-Bakteri",
    description: "Double konsentrat pewangi dengan proteksi kuman",
    extraPrice: 4000,
  },
];
