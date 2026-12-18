import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StatusBar } from "expo-status-bar";
import { Stack, useRouter, useSegments } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "@/providers/auth-provider";
import { ApiError } from "@/lib/api";
import { onSessionExpired } from "@/lib/session-event";
import { useQueryClient } from "@tanstack/react-query";
import {
  registerForPushNotifications,
  addPushTapListener,
  addForegroundListener,
  setPushNavigator,
} from "@/lib/push";

export const unstable_settings = {
  // The anchor must name a route in this layout. "login" lives inside (auth).
  anchor: "(auth)",
};

/** Routes user to the right area whenever auth state or route group changes. */
function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isHydrating } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const inAuthGroup = segments[0] === "(auth)";

  useEffect(() => {
    if (isHydrating) return;
    if (!isAuthenticated && !inAuthGroup) {
      router.replace("/(auth)/login");
    } else if (isAuthenticated && inAuthGroup) {
      router.replace("/(tabs)/home");
    }
  }, [isAuthenticated, isHydrating, inAuthGroup, router]);

  if (isHydrating) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#05080d" }}>
        <ActivityIndicator color="#34d399" size="large" />
      </View>
    );
  }

  return <>{children}</>;
}

function RootNavigator() {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  // Register/unregister push by auth state
  useEffect(() => {
    if (isAuthenticated) {
      void registerForPushNotifications();
    }
  }, [isAuthenticated]);

  // A push arriving in the foreground means wallet/transactions just changed —
  // refresh balances and history without waiting for pull-to-refresh.
  useEffect(() => {
    if (!isAuthenticated) return;
    const unsubscribe = addForegroundListener(() => {
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    });
    return unsubscribe;
  }, [isAuthenticated, queryClient]);

  // Notification taps → deep-link via the router
  useEffect(() => {
    setPushNavigator((path) => router.push(path as never));
    const unsubscribe = addPushTapListener();
    return () => {
      setPushNavigator(null);
      unsubscribe();
    };
  }, [router]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "#05080d" },
        animation: "slide_from_right",
      }}
    >
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="airtime" />
      <Stack.Screen name="data" />
      <Stack.Screen name="cable" />
      <Stack.Screen name="electricity" />
      <Stack.Screen name="education" />
      <Stack.Screen name="insurance" />
      <Stack.Screen name="beneficiaries" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="referrals" />
      <Stack.Screen name="support" />
      <Stack.Screen name="transaction" />
      <Stack.Screen name="fund-wallet" />
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            // Never retry client errors — retrying a dead session (401) is
            // exactly what caused the endless load loop on expiry. Network
            // blips and 5xx still get one retry.
            retry: (failureCount, error) => {
              if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
                return false;
              }
              return failureCount < 1;
            },
          },
        },
      }),
  );

  useEffect(() => {
    // Session died mid-flight (refresh failed): drop cached queries so the
    // next login starts fresh.
    return onSessionExpired(() => {
      queryClient.clear();
    });
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SafeAreaProvider>
          <AuthGate>
            <RootNavigator />
          </AuthGate>
          <StatusBar style="light" />
        </SafeAreaProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
