import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createOrder, resolveCheckoutRequest,
  type CreateOrderPayload, type OrderApiItem,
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

export async function getPendingCheckout(userId: string): Promise<PendingCheckout | null> {
  const raw = await AsyncStorage.getItem(storageKey(userId));
  if (!raw) return null;
  const saved = JSON.parse(raw) as PendingCheckout;
  // Older versions stored a fingerprint only. Its key can still be resolved.
  if (!saved.request_key && "key" in saved) {
    return { ...saved, request_key: String(saved.key) } as PendingCheckout;
  }
  return saved;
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
    if (!pending.items || !pending.outlet_id)
      throw new Error("Checkout lama perlu diperiksa dan ditutup terlebih dahulu.");
    const order = await createOrder(pending, token);
    // Keep the request until the tracking screen acknowledges the order.
    return order;
  });
}

export async function resolvePendingCheckout(userId: string, token: string): Promise<OrderApiItem | null> {
  return exclusive(userId, async () => {
    const pending = await getPendingCheckout(userId);
    if (!pending) return null;
    const order = await resolveCheckoutRequest(pending.request_key, token);
    if (!order) await AsyncStorage.removeItem(storageKey(userId));
    return order;
  });
}

export async function acknowledgeCheckout(userId: string, requestKey: string) {
  return exclusive(userId, async () => {
    const pending = await getPendingCheckout(userId);
    if (pending?.request_key === requestKey) await AsyncStorage.removeItem(storageKey(userId));
  });
}
