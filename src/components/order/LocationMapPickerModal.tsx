import * as Haptics from "expo-haptics";
import {
  Check,
  LocateFixed,
  MapPin,
  Search,
  X,
} from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  WebView,
  type WebViewMessageEvent,
  type WebViewProps,
} from "react-native-webview";

const MapWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

import {
  calculateDeliveryFee,
  calculateDistanceKm,
  type Coordinates,
  formatDistanceKm,
  FREE_DELIVERY_RADIUS_KM,
  geocodePickupAddress,
  requestCurrentLocation,
  resolveReadableAddress,
  triggerHapticImpact,
  triggerHapticNotification,
} from "../../features/device/deviceAccess";
import { formatRupiah } from "../../features/services/servicesData";
import {
  COLORS,
  LAYOUT,
  RADIUS,
  SHADOWS,
  SPACING,
  TOUCH_TARGET,
} from "../../theme/tokens";
import ScalePressable from "../common/ScalePressable";

type OutletPoint = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
};

type LocationMapPickerModalProps = {
  visible: boolean;
  initialCoords: Coordinates | null;
  selectedOutlet: OutletPoint | null;
  onClose: () => void;
  onConfirm: (result: { coords: Coordinates; address: string }) => void;
};

const DEFAULT_COORDS: Coordinates = {
  latitude: -6.241586,
  longitude: 106.800583,
};

function hasNativeWebView(): boolean {
  if (Platform.OS === "web") return false;
  try {
    return Boolean(UIManager.getViewManagerConfig?.("RNCWebView"));
  } catch {
    return true;
  }
}

function buildLeafletHtml(
  initial: Coordinates,
  outlet: OutletPoint | null,
): string {
  const outletJson = outlet
    ? JSON.stringify({
        name: outlet.name,
        lat: outlet.latitude,
        lng: outlet.longitude,
      })
    : "null";

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #EBF4FC;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .leaflet-control-attribution {
      font-size: 9px !important;
      background: rgba(255,255,255,0.75) !important;
    }
    .pj-pin {
      width: 30px;
      height: 30px;
      border-radius: 50% 50% 50% 0;
      background: #2476BC;
      border: 3px solid #FFFFFF;
      transform: rotate(-45deg);
      box-shadow: 0 4px 12px rgba(23,32,51,0.32);
    }
    .pj-pin::after {
      content: "";
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #FFFFFF;
      position: absolute;
      top: 7px;
      left: 7px;
    }
    .pj-outlet-pin {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #16845B;
      border: 3px solid #FFFFFF;
      box-shadow: 0 2px 8px rgba(23,32,51,0.28);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      var initLat = ${initial.latitude};
      var initLng = ${initial.longitude};
      var outlet = ${outletJson};

      var map = L.map("map", { zoomControl: false }).setView([initLat, initLng], 15);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap"
      }).addTo(map);

      if (outlet) {
        L.circle([outlet.lat, outlet.lng], {
          radius: ${FREE_DELIVERY_RADIUS_KM * 1000},
          color: "#2476BC",
          weight: 1.8,
          dashArray: "6 6",
          fillColor: "#3998E5",
          fillOpacity: 0.1
        }).addTo(map);

        var outletIcon = L.divIcon({
          className: "",
          html: '<div class="pj-outlet-pin"></div>',
          iconSize: [18, 18],
          iconAnchor: [9, 9]
        });
        L.marker([outlet.lat, outlet.lng], { icon: outletIcon })
          .bindTooltip(outlet.name + " (Radius gratis 5 km)", { direction: "top", offset: [0, -10] })
          .addTo(map);
      }

      var pinIcon = L.divIcon({
        className: "",
        html: '<div class="pj-pin"></div>',
        iconSize: [30, 30],
        iconAnchor: [15, 30]
      });

      var marker = L.marker([initLat, initLng], {
        draggable: true,
        icon: pinIcon
      }).addTo(map);

      function emitPoint(latlng) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: "pick",
            latitude: Number(latlng.lat.toFixed(6)),
            longitude: Number(latlng.lng.toFixed(6))
          }));
        }
      }

      marker.on("dragend", function () {
        emitPoint(marker.getLatLng());
      });

      map.on("click", function (e) {
        marker.setLatLng(e.latlng);
        emitPoint(e.latlng);
      });

      window.movePin = function (lat, lng, zoom) {
        var ll = L.latLng(lat, lng);
        marker.setLatLng(ll);
        map.setView(ll, zoom || 16, { animate: true });
      };
    })();
  </script>
</body>
</html>`;
}

export default function LocationMapPickerModal({
  visible,
  initialCoords,
  selectedOutlet,
  onClose,
  onConfirm,
}: LocationMapPickerModalProps) {
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebView | null>(null);
  const webViewSupported = useMemo(() => hasNativeWebView(), []);

  const startingPoint = useMemo<Coordinates>(() => {
    if (initialCoords) return initialCoords;
    if (selectedOutlet) {
      return {
        latitude: selectedOutlet.latitude,
        longitude: selectedOutlet.longitude,
      };
    }
    return DEFAULT_COORDS;
  }, [initialCoords, selectedOutlet]);

  const [pickedCoords, setPickedCoords] = useState<Coordinates>(startingPoint);
  const [resolvedAddress, setResolvedAddress] = useState<string>("");
  const [isResolvingAddress, setIsResolvingAddress] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  const mapHtml = useMemo(
    () => buildLeafletHtml(startingPoint, selectedOutlet),
    [startingPoint, selectedOutlet],
  );

  useEffect(() => {
    if (!visible) return;
    setPickedCoords(startingPoint);
    setSearchError(null);
  }, [visible, startingPoint]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setIsResolvingAddress(true);
    const timer = setTimeout(() => {
      void resolveReadableAddress(pickedCoords)
        .then((addr) => {
          if (!cancelled) setResolvedAddress(addr);
        })
        .finally(() => {
          if (!cancelled) setIsResolvingAddress(false);
        });
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pickedCoords, visible]);

  const distanceKm = useMemo(() => {
    if (!selectedOutlet) return null;
    return Number(
      calculateDistanceKm(pickedCoords, {
        latitude: selectedOutlet.latitude,
        longitude: selectedOutlet.longitude,
      }).toFixed(2),
    );
  }, [pickedCoords, selectedOutlet]);

  const estimatedDeliveryFee = useMemo(
    () => calculateDeliveryFee(distanceKm),
    [distanceKm],
  );

  const moveMapPin = (coords: Coordinates) => {
    setPickedCoords(coords);
    webViewRef.current?.injectJavaScript(
      `window.movePin && window.movePin(${coords.latitude}, ${coords.longitude}, 16); true;`,
    );
  };

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        latitude?: number;
        longitude?: number;
      };
      if (
        payload.type === "pick" &&
        typeof payload.latitude === "number" &&
        typeof payload.longitude === "number"
      ) {
        void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
        setPickedCoords({
          latitude: payload.latitude,
          longitude: payload.longitude,
        });
      }
    } catch {
      // Ignore malformed messages.
    }
  };

  const handleSearchAddress = async () => {
    const q = searchQuery.trim();
    if (q.length < 3) {
      setSearchError("Ketik minimal 3 huruf nama jalan, perumahan, atau area.");
      return;
    }
    setSearchError(null);
    setIsSearching(true);
    try {
      const coords = await geocodePickupAddress(q);
      if (!coords) {
        setSearchError("Lokasi tidak ditemukan. Coba ketik nama jalan atau kecamatan.");
        return;
      }
      moveMapPin(coords);
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
    } finally {
      setIsSearching(false);
    }
  };

  const handleLocateMe = async () => {
    setIsLocating(true);
    setSearchError(null);
    try {
      const res = await requestCurrentLocation();
      if (!res.ok) {
        setSearchError(res.message);
        return;
      }
      moveMapPin(res.coords);
      void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
    } finally {
      setIsLocating(false);
    }
  };

  const handleConfirmPress = () => {
    const finalAddress =
      resolvedAddress.trim() ||
      `Koordinat (${pickedCoords.latitude.toFixed(5)}, ${pickedCoords.longitude.toFixed(5)})`;
    onConfirm({ coords: pickedCoords, address: finalAddress });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {/* Header Bar */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 16) }]}>
          <View style={styles.headerRow}>
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel="Tutup peta pemilih lokasi"
              onPress={onClose}
              style={styles.closeTouch}
            >
              <View style={styles.closeSurface}>
                <X size={19} color={COLORS.textPrimary} />
              </View>
            </ScalePressable>

            <View style={styles.headerTitleBox}>
              <Text style={styles.headerTitle}>Pilih Titik Penjemputan</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                Ketuk atau geser pin biru pada peta
              </Text>
            </View>

            <View style={styles.headerSpacer} />
          </View>

          {/* Search Row */}
          <View style={styles.searchRow}>
            <View style={styles.searchInputWrap}>
              <Search size={16} color={COLORS.textSecondary} />
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={(text) => {
                  setSearchQuery(text);
                  if (searchError) setSearchError(null);
                }}
                placeholder="Cari jalan, perumahan, kecamatan..."
                placeholderTextColor={COLORS.textSecondary}
                returnKeyType="search"
                onSubmitEditing={() => void handleSearchAddress()}
              />
            </View>
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel="Cari alamat pada peta"
              disabled={isSearching}
              onPress={() => void handleSearchAddress()}
            >
              <View style={styles.searchBtnSurface}>
                {isSearching ? (
                  <ActivityIndicator size="small" color={COLORS.textOnAccent} />
                ) : (
                  <Text style={styles.searchBtnText}>Cari</Text>
                )}
              </View>
            </ScalePressable>
          </View>

          {searchError ? (
            <Text style={styles.searchErrorText}>{searchError}</Text>
          ) : null}
        </View>

        {/* Map Canvas */}
        <View style={styles.mapWrap}>
          {webViewSupported ? (
            <MapWebView
              ref={webViewRef}
              source={{ html: mapHtml }}
              onMessage={handleMessage}
              javaScriptEnabled
              domStorageEnabled
              originWhitelist={["*"]}
              style={styles.webView}
            />
          ) : (
            <View style={styles.fallbackBox}>
              <MapPin size={32} color={COLORS.brandBlueDark} />
              <Text style={styles.fallbackTitle}>
                Peta interaktif siap setelah build APK baru
              </Text>
              <Text style={styles.fallbackSubtitle}>
                Build Development Client saat ini belum menyertakan modul native
                WebView. Gunakan kolom Cari di atas atau tombol Lokasi Saya
                untuk menetapkan titik koordinat secara akurat.
              </Text>
            </View>
          )}

          {/* Floating Locate Me Button */}
          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel="Pindahkan pin ke lokasi GPS saya saat ini"
            disabled={isLocating}
            onPress={() => void handleLocateMe()}
            style={styles.locateFab}
          >
            <View style={styles.locateFabSurface}>
              {isLocating ? (
                <ActivityIndicator size="small" color={COLORS.brandBlueDark} />
              ) : (
                <LocateFixed size={20} color={COLORS.brandBlueDark} />
              )}
            </View>
          </ScalePressable>
        </View>

        {/* Bottom Confirmation Sheet */}
        <View
          style={[
            styles.bottomSheet,
            { paddingBottom: Math.max(insets.bottom + 14, 22) },
          ]}
        >
          <View style={styles.addressRow}>
            <View style={styles.addressIconBadge}>
              <MapPin size={18} color={COLORS.brandBlueDark} />
            </View>
            <View style={styles.addressTextCol}>
              <Text style={styles.addressLabel}>Alamat titik terpilih</Text>
              {isResolvingAddress ? (
                <Text style={styles.addressValueMuted}>
                  Membaca nama jalan dari koordinat...
                </Text>
              ) : (
                <Text style={styles.addressValue} numberOfLines={2}>
                  {resolvedAddress || "Pilih titik pada peta"}
                </Text>
              )}
              <Text style={styles.coordsCaption}>
                {pickedCoords.latitude.toFixed(5)},{" "}
                {pickedCoords.longitude.toFixed(5)}
              </Text>
            </View>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricPill}>
              <Text style={styles.metricLabel}>Jarak ke outlet</Text>
              <Text style={styles.metricValue}>
                {distanceKm !== null ? formatDistanceKm(distanceKm) : "-"}
              </Text>
            </View>
            <View
              style={[
                styles.metricPill,
                estimatedDeliveryFee === 0
                  ? styles.metricPillFree
                  : styles.metricPillPaid,
              ]}
            >
              <Text style={styles.metricLabel}>Estimasi ongkir</Text>
              <Text
                style={[
                  styles.metricValue,
                  estimatedDeliveryFee === 0
                    ? styles.metricValueFree
                    : styles.metricValuePaid,
                ]}
              >
                {estimatedDeliveryFee === 0
                  ? "Gratis (<= 5 km)"
                  : formatRupiah(estimatedDeliveryFee)}
              </Text>
            </View>
          </View>

          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel="Konfirmasi titik penjemputan terpilih"
            haptic="medium"
            scaleTo={0.98}
            onPress={handleConfirmPress}
          >
            <View style={styles.confirmSurface}>
              <Check size={18} color={COLORS.textOnAccent} strokeWidth={2.5} />
              <Text style={styles.confirmText}>Gunakan Titik Ini</Text>
            </View>
          </ScalePressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  header: {
    backgroundColor: COLORS.surfacePrimary,
    paddingHorizontal: LAYOUT.screenPadding,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderDefault,
    gap: 10,
    zIndex: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  closeTouch: {
    minWidth: TOUCH_TARGET.min,
    minHeight: TOUCH_TARGET.min,
    alignItems: "center",
    justifyContent: "center",
  },
  closeSurface: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitleBox: {
    flex: 1,
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  headerSpacer: {
    width: TOUCH_TARGET.min,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInputWrap: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    backgroundColor: "#F8FBFF",
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    paddingVertical: 8,
  },
  searchBtnSurface: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.brandBlueDark,
    alignItems: "center",
    justifyContent: "center",
  },
  searchBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.textOnAccent,
  },
  searchErrorText: {
    fontSize: 12,
    color: COLORS.error,
    fontWeight: "500",
  },
  mapWrap: {
    flex: 1,
    position: "relative",
    backgroundColor: COLORS.bgPrimary,
  },
  webView: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  fallbackBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 10,
  },
  fallbackTitle: {
    fontSize: 15.5,
    fontWeight: "700",
    color: COLORS.textPrimary,
    textAlign: "center",
  },
  fallbackSubtitle: {
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textSecondary,
    textAlign: "center",
  },
  locateFab: {
    position: "absolute",
    right: 16,
    bottom: 16,
  },
  locateFabSurface: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: COLORS.surfacePrimary,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    alignItems: "center",
    justifyContent: "center",
    ...SHADOWS.card,
  },
  bottomSheet: {
    backgroundColor: COLORS.surfacePrimary,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderDefault,
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: 16,
    gap: 12,
    ...SHADOWS.modal,
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  addressIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.brandBlueSoft,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  addressTextCol: {
    flex: 1,
    gap: 2,
  },
  addressLabel: {
    fontSize: 11.5,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  addressValue: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  addressValueMuted: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  coordsCaption: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  metricsRow: {
    flexDirection: "row",
    gap: 10,
  },
  metricPill: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceSecondary,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 2,
  },
  metricPillFree: {
    backgroundColor: COLORS.successSurface,
  },
  metricPillPaid: {
    backgroundColor: COLORS.brandOrangeSoft,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  metricValue: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.textPrimary,
    fontVariant: ["tabular-nums"],
  },
  metricValueFree: {
    color: COLORS.success,
  },
  metricValuePaid: {
    color: COLORS.textOnWarm,
  },
  confirmSurface: {
    width: "100%",
    height: LAYOUT.controlHeight,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.brandBlueDark,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...SHADOWS.card,
  },
  confirmText: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textOnAccent,
  },
});
