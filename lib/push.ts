import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";

import { api } from "./api";

type NotificationsModule = typeof import("expo-notifications");

let notificationsPromise: Promise<NotificationsModule | null> | null = null;

/** Remote push needs a dev or production build. Expo Go, web and emulators cannot use it. */
function pushSupported(): boolean {
  if (Platform.OS === "web") return false;
  if (!Device.isDevice) return false;
  if (Constants.executionEnvironment === "storeClient" || Constants.appOwnership === "expo") {
    return false;
  }
  return true;
}

/**
 * Load expo-notifications only when push can work. The dynamic import turns a
 * missing native module (Expo Go, or a build without expo-application) into a
 * rejected promise, which we catch, so the app never crashes on startup.
 */
function loadNotifications(): Promise<NotificationsModule | null> {
  if (notificationsPromise) return notificationsPromise;
  if (!pushSupported()) {
    notificationsPromise = Promise.resolve(null);
    return notificationsPromise;
  }
  notificationsPromise = import("expo-notifications").catch(() => null);
  return notificationsPromise;
}

let handlerSet = false;

/** Foreground behaviour: show a banner + add to the notification list. */
function ensureForegroundHandler(Notifications: NotificationsModule) {
  if (handlerSet) return;
  try {
    handlerSet = true;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    handlerSet = false;
  }
}

type Navigate = (path: string) => void;

let navigateRef: Navigate | null = null;

/** Called from the root layout so notification taps can deep-link. */
export function setPushNavigator(nav: Navigate | null) {
  navigateRef = nav;
}

function routeForData(data: Record<string, unknown> | undefined): string | null {
  if (!data) return null;
  if (typeof data.transactionId === "string" && data.transactionId) {
    return `/transaction?id=${data.transactionId}`;
  }
  return null;
}

function handleTap(response: import("expo-notifications").NotificationResponse) {
  try {
    const data = response.notification.request.content.data as Record<string, unknown> | undefined;
    const path = routeForData(data);
    if (path && navigateRef) navigateRef(path);
  } catch {
    // Ignore malformed notification payloads
  }
}

/**
 * Registers the device for push notifications and uploads the Expo push token
 * to the API. Safe to call repeatedly; silently no-ops when unsupported
 * (Expo Go, web, emulators without APNs/FCM) or permission is denied.
 */
export async function registerForPushNotifications(): Promise<void> {
  try {
    const Notifications = await loadNotifications();
    if (!Notifications) return; // push unsupported in this environment
    if (!Device.isDevice) return; // push needs a physical device

    ensureForegroundHandler(Notifications);

    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== "granted") {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== "granted") return;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    // getExpoPushTokenAsync wraps FCM/APNs into an ExponentPushToken[...] which
    // is what the API and expo-server-sdk expect.
    const expoToken = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    ).catch(() => null);
    if (!expoToken?.data) return;

    await api.post("/notifications/push-tokens", {
      token: expoToken.data,
      platform: Platform.OS === "ios" ? "ios" : "android",
    });
  } catch {
    // Push registration is best-effort — never block the UI over it
  }
}

/** Subscribes to tap events; returns the unsubscribe function. */
export function addPushTapListener(): () => void {
  let subscription: { remove: () => void } | null = null;
  let cancelled = false;

  void loadNotifications().then((Notifications) => {
    if (!Notifications || cancelled) return;
    try {
      ensureForegroundHandler(Notifications);
      subscription = Notifications.addNotificationResponseReceivedListener(handleTap);
    } catch {
      // Ignore when the native listener cannot start
    }
  });

  return () => {
    cancelled = true;
    try {
      subscription?.remove();
    } catch {
      // Ignore cleanup errors
    }
  };
}

/**
 * Fires whenever a notification arrives while the app is in the foreground —
 * used to refresh balances/history the moment a purchase resolves.
 */
export function addForegroundListener(cb: () => void): () => void {
  let subscription: { remove: () => void } | null = null;
  let cancelled = false;

  void loadNotifications().then((Notifications) => {
    if (!Notifications || cancelled) return;
    try {
      ensureForegroundHandler(Notifications);
      subscription = Notifications.addNotificationReceivedListener(cb);
    } catch {
      // Ignore when the native listener cannot start
    }
  });

  return () => {
    cancelled = true;
    try {
      subscription?.remove();
    } catch {
      // Ignore cleanup errors
    }
  };
}
