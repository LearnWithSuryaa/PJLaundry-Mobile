import {
  Footprints,
  Layers,
  PackageCheck,
  Shirt,
  WashingMachine,
  Wind,
} from "lucide-react-native";
import type { LaundryService } from "./servicesData";

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  "https://pj-laundry-backend.vercel.app/api/v1";

export interface ServiceApiItem {
  id: string;
  name: string;
  category: "kiloan" | "satuan" | "special";
  price: number;
  unit: string;
  min_order: number;
  max_order: number;
  duration: string;
  icon: string;
  is_express: boolean;
  tagline: string;
  features: string[];
  is_active: boolean;
}

export interface PromoApiItem {
  id: string;
  code: string;
  title: string;
  description: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  min_order_amount: number;
  max_discount: number | null;
  max_uses?: number | null;
  max_uses_per_user?: number | null;
  used_uses?: number;
  remaining_uses?: number | null;
  first_order_only?: boolean;
  express_only?: boolean;
  eligible_categories?: ("kiloan" | "satuan" | "special")[] | null;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: { totalPages?: number; page?: number };
}

export type LaundryPromo = PromoApiItem;

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly validationErrors?: {
      field: string;
      message: string;
    }[],
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export interface CreateOrderPayload {
  pickup_address: string;
  pickup_latitude?: number;
  pickup_longitude?: number;
  pickup_date: string;
  pickup_slot: string;
  order_notes?: string;
  items: {
    service_id: string;
    quantity: number;
    notes?: string;
  }[];
  outlet_id: string;
  detergent_id: "regular" | "lavender" | "sensitive" | "extra";
  speed_option?: "regular" | "fast" | "super_fast";
  express_upgrade: boolean;
  promo_code?: string;
  payment_method: "qris_pickup" | "cash_pickup";
  request_key: string;
  expected_total: number;
}

export interface PriceBreakdown {
  service_subtotal: number;
  express_fee: number;
  detergent_fee: number;
  delivery_fee: number;
  distance_km?: number | null;
  discount: number;
  total: number;
}

export const quoteOrder = (payload: Omit<CreateOrderPayload, "request_key" | "expected_total">, accessToken: string) =>
  requestJson<ApiResponse<PriceBreakdown>>(`${API_BASE_URL}/orders/quote`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(payload),
  }).then((response) => {
    if (!response.success) throw new Error(response.message);
    return response.data;
  });

export interface OrderApiItem {
  id: string;
  request_key?: string | null;
  order_number?: string;
  status: string;
  total_amount?: number;
  total_price?: number;
  price_breakdown?: PriceBreakdown | null;
  payment_method?: string | null;
  payment_status?: string;
  pickup_address?: string;
  pickup_date?: string;
  pickup_slot?: string;
  order_notes?: string;
  created_at: string;
  updated_at?: string;
  items?: {
    id: string;
    service_id: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
    notes?: string;
    service?: {
      name: string;
      unit: string;
      category: string;
    };
  }[];
}

const SERVICE_ICONS = {
  Footprints,
  Layers,
  PackageCheck,
  Shirt,
  WashingMachine,
  Wind,
} as const;

const getServiceIcon = (iconName: string) =>
  SERVICE_ICONS[iconName as keyof typeof SERVICE_ICONS] ?? WashingMachine;

const requestJson = async <T>(endpoint: string, options: RequestInit = {}): Promise<T> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(endpoint, {
      ...options, signal: controller.signal,
      headers: { Accept: "application/json", ...options.headers },
    });
    const body = await response.json().catch(() => null) as
      (T & { message?: string; errors?: { field: string; message: string }[] }) | null;
    if (!response.ok) {
      return Promise.reject(
        new ApiRequestError(
          body?.errors?.[0]?.message ??
            body?.message ??
            `Permintaan gagal (${response.status}).`,
          response.status,
          body?.errors,
        ),
      );
    }
    if (!body) return Promise.reject(new Error("Respons server tidak valid."));
    return Promise.resolve(body);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError")
      throw new Error("Koneksi terlalu lama. Silakan coba lagi.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

async function getAllPages<T>(endpoint: string, headers?: Record<string, string>): Promise<T[]> {
  const results: T[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const response = await requestJson<ApiResponse<T[]>>(
      `${endpoint}?page=${page}&limit=50`, { headers },
    );
    if (!response.success || !Array.isArray(response.data)) throw new Error(response.message);
    results.push(...response.data);
    totalPages = response.meta?.totalPages ?? 1;
    page++;
  } while (page <= totalPages);
  return results;
}

export const getServices = (): Promise<LaundryService[]> =>
  getAllPages<ServiceApiItem>(`${API_BASE_URL}/services`).then((services) => {
    return services.map((service) => ({
      id: service.id,
      name: service.name,
      category: service.category,
      price: service.price,
      unit: service.unit,
      minOrder: service.min_order,
      maxOrder: service.max_order,
      duration: service.duration,
      icon: getServiceIcon(service.icon),
      isExpress: service.is_express,
      tagline: service.tagline,
      features: service.features,
    }));
  });

export const getServiceById = async (
  serviceId: string,
): Promise<LaundryService | null> => {
  const services = await getServices();
  return services.find((service) => service.id === serviceId) ?? null;
};

export const getPromos = (): Promise<LaundryPromo[]> =>
  requestJson<ApiResponse<PromoApiItem[]>>(`${API_BASE_URL}/promos`).then((response) => {
    if (!response.success) {
      throw new Error(response.message);
    }

    return response.data;
  });

export function calculatePromoDiscount(
  promo: PromoApiItem | null | undefined,
  baseAmount: number,
): number {
  if (!promo || !promo.is_active || baseAmount < promo.min_order_amount) {
    return 0;
  }

  const rawDiscount =
    promo.discount_type === "percentage"
      ? Math.round((baseAmount * promo.discount_value) / 100)
      : promo.discount_value;

  const capped =
    (promo.max_discount ?? 0) > 0 ? Math.min(rawDiscount, promo.max_discount ?? 0) : rawDiscount;

  return Math.max(0, Math.min(capped, baseAmount));
}

export const createOrder = (
  payload: CreateOrderPayload,
  accessToken: string,
): Promise<OrderApiItem> =>
  requestJson<ApiResponse<OrderApiItem>>(`${API_BASE_URL}/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  }).then((response) => {
    if (!response.success || !response.data?.id) {
      throw new Error(response.message || "Pesanan tidak dapat dibuat.");
    }

    return response.data;
  });

export const getMyOrders = (accessToken: string): Promise<OrderApiItem[]> =>
  getAllPages<OrderApiItem>(`${API_BASE_URL}/orders/me`, {
    Authorization: `Bearer ${accessToken}`,
  });

export const resolveCheckoutRequest = (key: string, accessToken: string): Promise<OrderApiItem | null> =>
  requestJson<ApiResponse<{ order: OrderApiItem | null }>>(
    `${API_BASE_URL}/orders/requests/${encodeURIComponent(key)}/resolve`, {
      method: "POST", headers: { Authorization: `Bearer ${accessToken}` },
    },
  ).then((response) => {
    if (!response.success) throw new Error(response.message);
    const order = response.data?.order;
    return order?.id ? order : null;
  });

export const getOrderById = (id: string, accessToken: string): Promise<OrderApiItem> =>
  requestJson<ApiResponse<OrderApiItem>>(`${API_BASE_URL}/orders/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  }).then((response) => {
    if (!response.success) throw new Error(response.message);
    return response.data;
  });

export const cancelOrder = (id: string, accessToken: string): Promise<OrderApiItem> =>
  requestJson<ApiResponse<OrderApiItem>>(`${API_BASE_URL}/orders/${encodeURIComponent(id)}/cancel`, {
    method: "POST", headers: { Authorization: `Bearer ${accessToken}` },
  }).then((response) => {
    if (!response.success) throw new Error(response.message);
    return response.data;
  });

export const registerPushToken = (
  accessToken: string,
  token: string,
  platform: "ios" | "android",
): Promise<void> =>
  requestJson<ApiResponse<null>>(`${API_BASE_URL}/push-tokens`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ expo_push_token: token, platform }),
  }).then((response) => {
    if (!response.success) throw new Error(response.message);
  });

export const unregisterPushToken = (
  accessToken: string,
  token: string,
): Promise<void> =>
  requestJson<ApiResponse<null>>(`${API_BASE_URL}/push-tokens`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ expo_push_token: token }),
  }).then((response) => {
    if (!response.success) throw new Error(response.message);
  });
