import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * Resolve the API base URL for the current runtime. The API runs on
 * http://localhost:3000 (port 3000 is always preserved — only the host changes).
 *
 * Resolution order:
 * 1. EXPO_PUBLIC_API_URL env var (set before `expo start` for full control).
 * 2. In dev, Expo Go tells us the host running the bundler (hostUri, e.g.
 *    "192.168.1.20:8081"). Using that host works for real phones on the same
 *    Wi-Fi AND simulators — no config needed.
 * 3. Android emulator fallback: 10.0.2.2 (the host machine's loopback).
 * 4. Plain localhost:3000 (iOS simulator, device builds via app.json extra).
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv;

  const hostUri = Constants.expoConfig?.hostUri as string | undefined;
  if (hostUri && __DEV__) {
    // hostUri = "<bundler-host>:<bundler-port>" — swap the port for the API's
    const host = hostUri.split(":")[0];
    if (host) return `http://${host}:3000/api/v1`;
  }

  if (Platform.OS === "android") {
    // Android emulator cannot reach the host via localhost
    return "http://10.0.2.2:3000/api/v1";
  }
  return "http://localhost:3000/api/v1";
}

export const API_BASE_URL = resolveApiUrl();
