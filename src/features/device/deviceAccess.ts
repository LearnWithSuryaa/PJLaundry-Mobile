import * as Haptics from "expo-haptics";
import * as FileSystem from "expo-file-system/legacy";
import * as Location from "expo-location";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export type LocationAccessResult =
  | {
      ok: true;
      coords: Coordinates;
    }
  | {
      ok: false;
      reason: "services-disabled" | "permission-denied" | "unavailable";
      message: string;
      canOpenSettings: boolean;
    };

export interface OrderReceiptPayload {
  orderNumber: string;
  statusLabel: string;
  serviceName: string;
  quantity: string;
  slotName: string;
  slotHours: string;
  detergentName: string;
  address: string;
  paymentMethod: string;
  grandTotalFormatted: string;
  printedAt: string;
}

/**
 * Trigger tactile impact feedback safely across platforms.
 */
export async function triggerHapticImpact(
  style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light,
): Promise<void> {
  try {
    if (Platform.OS === "android") {
      const androidType =
        style === Haptics.ImpactFeedbackStyle.Light
          ? Haptics.AndroidHaptics.Keyboard_Tap
          : style === Haptics.ImpactFeedbackStyle.Medium
            ? Haptics.AndroidHaptics.Context_Click
            : style === Haptics.ImpactFeedbackStyle.Heavy
              ? Haptics.AndroidHaptics.Long_Press
              : Haptics.AndroidHaptics.Context_Click;

      await Haptics.performAndroidHapticsAsync(androidType);
      return;
    }

    await Haptics.impactAsync(style);
  } catch (error) {
    console.warn("Haptic impact is unavailable:", error);
  }
}

/**
 * Trigger tactile notification feedback for action outcomes.
 */
export async function triggerHapticNotification(
  type: Haptics.NotificationFeedbackType = Haptics.NotificationFeedbackType.Success,
): Promise<void> {
  try {
    if (Platform.OS === "android") {
      const androidType =
        type === Haptics.NotificationFeedbackType.Success
          ? Haptics.AndroidHaptics.Confirm
          : type === Haptics.NotificationFeedbackType.Error
            ? Haptics.AndroidHaptics.Reject
            : Haptics.AndroidHaptics.Context_Click;

      await Haptics.performAndroidHapticsAsync(androidType);
      return;
    }

    await Haptics.notificationAsync(type);
  } catch (error) {
    console.warn("Haptic notification is unavailable:", error);
  }
}

/**
 * Request foreground location permission and read current device coordinates.
 */
export async function requestCurrentLocation(): Promise<LocationAccessResult> {
  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return {
        ok: false,
        reason: "services-disabled",
        message: "Layanan lokasi (GPS) perangkat sedang nonaktif. Aktifkan GPS terlebih dahulu.",
        canOpenSettings: Platform.OS !== "web",
      };
    }

    let permission = await Location.getForegroundPermissionsAsync();
    if (permission.status !== "granted") {
      permission = await Location.requestForegroundPermissionsAsync();
    }

    if (permission.status !== "granted") {
      return {
        ok: false,
        reason: "permission-denied",
        message: permission.canAskAgain
          ? "Izin lokasi ditolak. Berikan izin lokasi agar fitur ini dapat digunakan."
          : "Izin lokasi ditolak permanen. Aktifkan izin lokasi melalui Pengaturan perangkat.",
        canOpenSettings: !permission.canAskAgain && Platform.OS !== "web",
      };
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    return {
      ok: true,
      coords: {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      },
    };
  } catch (error) {
    return {
      ok: false,
      reason: "unavailable",
      message:
        error instanceof Error
          ? error.message
          : "Lokasi saat ini belum dapat diambil dari perangkat.",
      canOpenSettings: false,
    };
  }
}

/**
 * Convert device coordinates into a readable pickup address string.
 */
export async function resolveReadableAddress(coords: Coordinates): Promise<string> {
  const fallback = `Koordinat (${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)})`;

  try {
    const places = await Location.reverseGeocodeAsync(coords);
    const primary = places[0];
    if (!primary) return fallback;

    const parts = [
      [primary.street, primary.streetNumber].filter(Boolean).join(" ").trim(),
      primary.district,
      primary.subregion || primary.city,
      primary.region,
      primary.postalCode,
    ].filter((part): part is string => Boolean(part && part.trim().length > 0));

    return parts.length > 0 ? parts.join(", ") : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Forward-geocode a typed pickup address into coordinates so delivery distance
 * and fee update automatically even when the user edits the address manually.
 */
export async function geocodePickupAddress(
  address: string,
): Promise<Coordinates | null> {
  const trimmed = address.trim();
  if (trimmed.length < 5) return null;

  if (Platform.OS !== "web") {
    try {
      const results = await Location.geocodeAsync(trimmed);
      const first = results[0];
      if (
        first &&
        Number.isFinite(first.latitude) &&
        Number.isFinite(first.longitude)
      ) {
        return { latitude: first.latitude, longitude: first.longitude };
      }
    } catch {
      // Fall through to Nominatim fallback below.
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=id&q=${encodeURIComponent(trimmed)}`;
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "PJLaundryMobile/1.0" },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const rows = (await response.json()) as Array<{ lat?: string; lon?: string }>;
    const lat = Number(rows[0]?.lat);
    const lon = Number(rows[0]?.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return { latitude: lat, longitude: lon };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Compute great-circle distance in kilometers using the Haversine formula.
 */
export function calculateDistanceKm(from: Coordinates, to: Coordinates): number {
  const toRadians = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

export const FREE_DELIVERY_RADIUS_KM = 5;
export const DELIVERY_FEE_PER_EXTRA_KM = 2000;

export function calculateDeliveryFee(distanceKm: number | null): number {
  if (
    distanceKm === null ||
    !Number.isFinite(distanceKm) ||
    distanceKm <= FREE_DELIVERY_RADIUS_KM
  ) {
    return 0;
  }
  return (
    Math.ceil(distanceKm - FREE_DELIVERY_RADIUS_KM) * DELIVERY_FEE_PER_EXTRA_KM
  );
}

export function formatDistanceKm(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Build branded HTML receipt for expo-print PDF generation.
 */
export function buildOrderReceiptHtml(receipt: OrderReceiptPayload): string {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #172033;
      margin: 0;
      padding: 28px;
      background: #ffffff;
    }
    .receipt {
      max-width: 540px;
      margin: 0 auto;
      border: 1px solid #E2E8F0;
      border-radius: 14px;
      padding: 24px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #EAF5FF;
      padding-bottom: 16px;
      margin-bottom: 18px;
    }
    .brand {
      font-size: 20px;
      font-weight: 800;
      color: #2476BC;
      margin: 0;
    }
    .tagline {
      font-size: 12px;
      color: #64748B;
      margin-top: 4px;
    }
    .badge {
      background: #EAF5FF;
      color: #2476BC;
      font-size: 11px;
      font-weight: 700;
      padding: 6px 10px;
      border-radius: 999px;
    }
    .ref-box {
      background: #F7F9FC;
      border: 1px solid #E2E8F0;
      border-radius: 10px;
      padding: 12px 14px;
      margin-bottom: 18px;
    }
    .ref-label {
      font-size: 11px;
      color: #64748B;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .ref-value {
      font-size: 16px;
      font-weight: 700;
      color: #172033;
      margin-top: 2px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    td {
      padding: 8px 0;
      font-size: 13px;
      vertical-align: top;
      border-bottom: 1px solid #F1F5F9;
    }
    td.label {
      color: #64748B;
      width: 40%;
    }
    td.value {
      color: #172033;
      font-weight: 600;
      text-align: right;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 16px;
      padding-top: 14px;
      border-top: 2px solid #E2E8F0;
    }
    .total-label {
      font-size: 14px;
      font-weight: 700;
      color: #172033;
    }
    .total-value {
      font-size: 18px;
      font-weight: 800;
      color: #2476BC;
    }
    .footer {
      margin-top: 20px;
      font-size: 11px;
      color: #64748B;
      text-align: center;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="header">
      <div>
        <p class="brand">PJLaundry</p>
        <div class="tagline">Struk Resmi Pesanan Laundry</div>
      </div>
      <div class="badge">${escapeHtml(receipt.statusLabel)}</div>
    </div>

    <div class="ref-box">
      <div class="ref-label">Nomor Referensi Pesanan</div>
      <div class="ref-value">${escapeHtml(receipt.orderNumber)}</div>
    </div>

    <table>
      <tr>
        <td class="label">Layanan</td>
        <td class="value">${escapeHtml(receipt.serviceName)} (${escapeHtml(receipt.quantity)})</td>
      </tr>
      <tr>
        <td class="label">Slot Penjemputan</td>
        <td class="value">${escapeHtml(receipt.slotName)} (${escapeHtml(receipt.slotHours)})</td>
      </tr>
      <tr>
        <td class="label">Formula Pewangi</td>
        <td class="value">${escapeHtml(receipt.detergentName)}</td>
      </tr>
      <tr>
        <td class="label">Alamat Jemput</td>
        <td class="value">${escapeHtml(receipt.address)}</td>
      </tr>
      <tr>
        <td class="label">Metode Pembayaran</td>
        <td class="value">${escapeHtml(receipt.paymentMethod)}</td>
      </tr>
      <tr>
        <td class="label">Waktu Cetak</td>
        <td class="value">${escapeHtml(receipt.printedAt)}</td>
      </tr>
    </table>

    <div class="total-row">
      <span class="total-label">Total Pembayaran</span>
      <span class="total-value">${escapeHtml(receipt.grandTotalFormatted)}</span>
    </div>

    <div class="footer">
      Terima kasih telah mempercayakan perawatan pakaian Anda kepada PJLaundry.<br />
      Simpan struk digital ini sebagai bukti transaksi yang sah.
    </div>
  </div>
</body>
</html>`;
}

/**
 * Open native print dialog for the order receipt.
 */
export async function printOrderReceipt(receipt: OrderReceiptPayload): Promise<void> {
  const html = buildOrderReceiptHtml(receipt);
  await Print.printAsync({ html });
}

/**
 * Generate a local PDF file for the order receipt and share it via native share sheet.
 */
export async function shareOrderReceiptPdf(
  receipt: OrderReceiptPayload,
): Promise<{ uri: string; shared: boolean }> {
  const html = buildOrderReceiptHtml(receipt);
  const { uri, base64 } = await Print.printToFileAsync({
    html,
    base64: Platform.OS === "android",
  });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    return { uri, shared: false };
  }

  let shareUri = uri;
  if (Platform.OS === "android") {
    const cacheDirectory = FileSystem.cacheDirectory;
    if (!cacheDirectory || !base64) {
      throw new Error("PDF struk tidak dapat disiapkan untuk dibagikan.");
    }

    const fileName = uri.split("/").pop();
    if (!fileName) {
      throw new Error("Nama file PDF struk tidak valid.");
    }

    shareUri = `${cacheDirectory}${fileName}`;
    await FileSystem.writeAsStringAsync(shareUri, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  }

  await Sharing.shareAsync(shareUri, {
    UTI: "com.adobe.pdf",
    mimeType: "application/pdf",
    dialogTitle: `Bagikan Struk ${receipt.orderNumber}`,
  });

  return { uri: shareUri, shared: true };
}
