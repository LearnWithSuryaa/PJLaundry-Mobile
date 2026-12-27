import * as Notifications from "expo-notifications";
import {
  Stack,
  useGlobalSearchParams,
  usePathname,
  useRouter,
  type Href,
} from "expo-router";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

import { AuthProvider, useAuth } from "../features/auth/AuthProvider";
import { registerForRemotePush } from "../features/device/notifications";
import { unregisterPushToken } from "../features/services/servicesApi";
import "../global.css";
import { COLORS } from "../theme/tokens";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const protectedRoutes = new Set([
  "order",
  "profile",
  "orders",
  "notification-reminder",
]);

export default function RootLayout() {
  return (
    <AuthProvider>
      <RouteGuard />
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="profile" options={{ headerShown: false }} />
        <Stack.Screen name="orders" options={{ headerShown: false }} />
        <Stack.Screen
          name="notification-reminder"
          options={{ headerShown: false }}
        />
        <Stack.Screen name="outlets/index" options={{ headerShown: false }} />
        <Stack.Screen
          name="order"
          options={{ headerShown: false, presentation: "modal" }}
        />
        <Stack.Screen name="services/index" options={{ headerShown: false }} />
        <Stack.Screen
          name="services/[id]"
          options={{
            title: "Detail Layanan",
            headerShown: true,
            headerStyle: { backgroundColor: COLORS.surfacePrimary },
            headerTintColor: COLORS.textPrimary,
            headerTitleStyle: { fontWeight: "700" },
            headerShadowVisible: false,
          }}
        />
      </Stack>
    </AuthProvider>
  );
}

function RouteGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const routeParams = useGlobalSearchParams<{ redirect?: string }>();
  const { redirect } = routeParams;
  const { isLoading, session } = useAuth();
  const registeredToken = useRef<{ token: string; accessToken: string } | null>(
    null,
  );
  const lastResponseKey = useRef<string | null>(null);
  const routeName = pathname.split("/")[1] ?? "";

  useEffect(() => {
    if (isLoading) return;

    const openNotificationTarget = (
      response: Notifications.NotificationResponse,
    ) => {
      const data = response.notification.request.content.data as {
        screen?: string;
        orderNumber?: string;
        orderId?: string;
        status?: string;
      };
      const key = `${response.notification.request.identifier}:${response.actionIdentifier}`;
      if (lastResponseKey.current === key) return;
      lastResponseKey.current = key;
      void Notifications.clearLastNotificationResponseAsync();

      if (data.screen === "/order/tracking" && data.orderNumber) {
        router.push({
          pathname: "/order/tracking",
          params: {
            orderNumber: String(data.orderNumber),
            ...(data.orderId ? { orderId: String(data.orderId) } : {}),
            ...(data.status ? { status: String(data.status) } : {}),
          },
        } as Href);
        return;
      }

      if (
        data.screen === "/services" ||
        data.screen === "/orders" ||
        data.screen === "/outlets" ||
        data.screen === "/notification-reminder"
      ) {
        router.push(data.screen as Href);
        return;
      }

      router.push("/services" as Href);
    };

    const receivedSubscription = Notifications.addNotificationReceivedListener(
      (notification) => {
        if (__DEV__) {
          console.log(
            "Notifikasi diterima di foreground:",
            notification.request.identifier,
            notification.request.content.data,
          );
        }
      },
    );

    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(
        openNotificationTarget,
      );
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) openNotificationTarget(response);
    });

    return () => {
      receivedSubscription.remove();
      responseSubscription.remove();
    };
  }, [isLoading, router]);

  useEffect(() => {
    if (isLoading || Platform.OS === "web") return;
    let cancelled = false;

    if (session?.access_token) {
      void registerForRemotePush(session.access_token)
        .then((token) => {
          if (!cancelled && token)
            registeredToken.current = {
              token,
              accessToken: session.access_token,
            };
        })
        .catch((error: unknown) =>
          console.warn("Registrasi push gagal:", error),
        );
    } else if (registeredToken.current) {
      const registration = registeredToken.current;
      registeredToken.current = null;
      void unregisterPushToken(
        registration.accessToken,
        registration.token,
      ).catch(() => undefined);
    }

    return () => {
      cancelled = true;
    };
  }, [isLoading, session?.access_token]);

  useEffect(() => {
    if (isLoading) return;

    if (routeName === "auth" && session) {
      router.replace((redirect || "/services") as Href);
      return;
    }

    if (routeName === "" && session) {
      router.replace("/services");
      return;
    }

    if (protectedRoutes.has(routeName) && !session) {
      const query = new URLSearchParams();
      Object.entries(routeParams).forEach(([key, value]) => {
        if (typeof value === "string") query.set(key, value);
      });
      const destination = `${pathname}${query.size ? `?${query.toString()}` : ""}`;
      router.replace({
        pathname: "/auth",
        params: { redirect: destination },
      } as Href);
    }
  }, [isLoading, pathname, redirect, routeName, routeParams, router, session]);

  return null;
}
