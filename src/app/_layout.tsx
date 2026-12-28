import * as Notifications from "expo-notifications";
import {
  Stack,
  useGlobalSearchParams,
  usePathname,
  useRouter,
  type Href,
} from "expo-router";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

import { AuthProvider, useAuth } from "../features/auth/AuthProvider";
import { appendNotificationHistory } from "../features/device/notificationHistory";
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
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.bgPrimary },
        }}
      >
        <Stack.Screen
          name="index"
          options={{ headerShown: false, animation: "fade", animationDuration: 220 }}
        />
        <Stack.Screen
          name="auth"
          options={{ headerShown: false, animation: "fade", animationDuration: 220 }}
        />
        <Stack.Screen
          name="services/index"
          options={{ headerShown: false, animation: "fade", animationDuration: 180 }}
        />
        <Stack.Screen
          name="orders"
          options={{ headerShown: false, animation: "fade", animationDuration: 180 }}
        />
        <Stack.Screen
          name="outlets/index"
          options={{ headerShown: false, animation: "fade", animationDuration: 180 }}
        />
        <Stack.Screen
          name="profile"
          options={{ headerShown: false, animation: "fade", animationDuration: 180 }}
        />
        <Stack.Screen
          name="services/[id]"
          options={{
            headerShown: false,
            animation: "slide_from_right",
            animationDuration: 280,
          }}
        />
        <Stack.Screen
          name="notification-reminder"
          options={{
            headerShown: false,
            animation: "slide_from_right",
            animationDuration: 280,
          }}
        />
        <Stack.Screen
          name="order"
          options={{
            headerShown: false,
            presentation: "modal",
            animation: "slide_from_bottom",
            animationDuration: 300,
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
        const content = notification.request.content;
        const data = (content.data ?? {}) as {
          screen?: string;
          orderNumber?: string;
          orderId?: string;
          status?: string;
        };
        void appendNotificationHistory({
          id: notification.request.identifier,
          title: content.title ?? "Pembaruan PJLaundry",
          body: content.body ?? "",
          orderNumber:
            typeof data.orderNumber === "string" ? data.orderNumber : undefined,
          orderId: typeof data.orderId === "string" ? data.orderId : undefined,
          status: typeof data.status === "string" ? data.status : undefined,
          screen: typeof data.screen === "string" ? data.screen : undefined,
        }).catch(() => undefined);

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
    let running = false;
    let registered = false;
    let attempts = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const accessToken = session?.access_token;

    const register = async () => {
      if (!accessToken || cancelled || running || registered) return;
      running = true;
      try {
        const token = await registerForRemotePush(accessToken);
        if (cancelled) return;
        if (token) {
          registered = true;
          registeredToken.current = { token, accessToken };
        }
      } catch (error) {
        if (!cancelled) {
          console.warn("Pendaftaran notifikasi gagal.", error);
          if (attempts < 4) {
            const delay = Math.min(30000, 2000 * 2 ** attempts++);
            retry = setTimeout(() => {
              if (AppState.currentState === "active") void register();
            }, delay);
          }
        }
      } finally {
        running = false;
      }
    };

    if (accessToken) {
      void register();
    } else if (registeredToken.current) {
      const registration = registeredToken.current;
      registeredToken.current = null;
      void unregisterPushToken(
        registration.accessToken,
        registration.token,
      ).catch(() => undefined);
    }

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && !registered) {
        if (retry) clearTimeout(retry);
        attempts = 0;
        void register();
      }
    });
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      subscription.remove();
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
