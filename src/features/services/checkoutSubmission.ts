import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ApiRequestError,
  createOrder,
  resolveCheckoutRequest,
  type CreateOrderPayload,
  type OrderApiItem,
} from "./servicesApi";

type CheckoutInput = Omit<CreateOrderPayload, "request_key">;
type PendingCheckout = CreateOrderPayload;

const active = new Set<string>();

async function exclusive<T>(userId: string, action: () => Promise<T>): Promise<T> {
  if (active.has(userId)) throw new Error("Checkout masih diproses.");
  active.add(userId);
  try { return await action(); }
  finally { active.delete(userId); }
}
const storageKey = (userId: string) => `pjlaundry_pending_checkout_${userId}`;

function isDefinitiveRejection(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 408 &&
    error.status !== 429 &&
    error.message !== "Riwayat permintaan tidak dapat diperiksa."
  );
}

export async function getPendingCheckout(userId: string): Promise<PendingCheckout | null> {
  const raw = await AsyncStorage.getItem(storageKey(userId));
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as PendingCheckout;
    if (!saved || typeof saved !== "object") {
      await AsyncStorage.removeItem(storageKey(userId));
      return null;
    }
    if (!saved.request_key && "key" in saved) {
      return { ...saved, request_key: String(saved.key) } as PendingCheckout;
    }
    if (!saved.request_key) {
      await AsyncStorage.removeItem(storageKey(userId));
      return null;
    }
    return saved;
  } catch {
    await AsyncStorage.removeItem(storageKey(userId));
    return null;
  }
}

export function submitCheckout(
  userId: string, token: string, input?: CheckoutInput,
): Promise<OrderApiItem> {
  return exclusive(userId, async () => {
    let pending = await getPendingCheckout(userId);
    if (pending && input) {
      const { request_key: _key, ...savedInput } = pending;
      if (JSON.stringify(savedInput) !== JSON.stringify(input))
        throw new Error("Ada checkout sebelumnya yang perlu diselesaikan.");
    }
    if (!pending) {
      if (!input) throw new Error("Tidak ada checkout untuk diulang.");
      pending = { ...input, request_key: `mobile-${Date.now()}-${Math.random().toString(36).slice(2)}` };
      await AsyncStorage.setItem(storageKey(userId), JSON.stringify(pending));
    }
    if (!pending.items || !pending.outlet_id) {
      await AsyncStorage.removeItem(storageKey(userId));
      throw new Error("Data permintaan lama tidak lengkap dan telah direset. Silakan coba lagi.");
    }
    try {
      const order = await createOrder(pending, token);
      await AsyncStorage.removeItem(storageKey(userId));
      return order;
    } catch (error) {
      if (isDefinitiveRejection(error)) {
        await AsyncStorage.removeItem(storageKey(userId));
      }
      throw error;
    }
  });
}

export async function resolvePendingCheckout(userId: string, token: string): Promise<OrderApiItem | null> {
  return exclusive(userId, async () => {
    const pending = await getPendingCheckout(userId);
    if (!pending) return null;
    const order = await resolveCheckoutRequest(pending.request_key, token);
    await AsyncStorage.removeItem(storageKey(userId));
    return order;
  });
}

export async function acknowledgeCheckout(userId: string, requestKey: string) {
  return exclusive(userId, async () => {
    const pending = await getPendingCheckout(userId);
    if (pending?.request_key === requestKey) await AsyncStorage.removeItem(storageKey(userId));
  });
}
