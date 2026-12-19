import * as SecureStore from "expo-secure-store";

const ACCESS_TOKEN_KEY = "accessToken";
const REFRESH_TOKEN_KEY = "refreshToken";
const USER_KEY = "user";

export interface StoredUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  role: string;
  roles?: string[];
  referralCode?: string;
}

function safeGet(key: string): string | null {
  try {
    return SecureStore.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    SecureStore.setItem(key, value);
  } catch {
    // storage unavailable (e.g. web without localStorage) — session won't persist
  }
}

function safeDelete(key: string): void {
  try {
    SecureStore.deleteItemAsync(key);
  } catch {
    // ignore
  }
}

export const tokenStorage = {
  getAccessToken: () => safeGet(ACCESS_TOKEN_KEY),
  getRefreshToken: () => safeGet(REFRESH_TOKEN_KEY),
  getUser: (): StoredUser | null => {
    const raw = safeGet(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredUser;
    } catch {
      return null;
    }
  },
  setSession: (user: StoredUser, accessToken: string, refreshToken: string) => {
    safeSet(ACCESS_TOKEN_KEY, accessToken);
    safeSet(REFRESH_TOKEN_KEY, refreshToken);
    safeSet(USER_KEY, JSON.stringify(user));
  },
  setTokens: (accessToken: string, refreshToken: string) => {
    safeSet(ACCESS_TOKEN_KEY, accessToken);
    safeSet(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear: () => {
    // Synchronous overwrite avoids a race where async deletes fired by an
    // earlier clear() land after setSession() and wipe the new tokens (seen on
    // iOS). Empty strings are treated as "no value" by the getters below.
    safeSet(ACCESS_TOKEN_KEY, "");
    safeSet(REFRESH_TOKEN_KEY, "");
    safeSet(USER_KEY, "");
  },
};
