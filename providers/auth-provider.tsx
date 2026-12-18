import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { router } from "expo-router";

import { api, ApiError } from "@/lib/api";
import { markSessionActive, onSessionExpired } from "@/lib/session-event";
import { tokenStorage, type StoredUser } from "@/lib/storage";

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface LoginPayload {
  email: string;
  password: string;
}

interface RegisterPayload {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  phone: string;
  password: string;
  referralCode?: string;
}

interface AuthContextType {
  user: StoredUser | null;
  isAuthenticated: boolean;
  isHydrating: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  /** The API emails a verification link; no session until the link is opened. */
  register: (payload: RegisterPayload) => Promise<{ verificationRequired: boolean }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [isHydrating, setIsHydrating] = useState(true);

  // Hydrate session from SecureStore on mount
  useEffect(() => {
    (async () => {
      try {
        const storedUser = tokenStorage.getUser();
        const accessToken = await tokenStorage.getAccessToken();
        if (storedUser && accessToken) {
          setUser(storedUser);
          markSessionActive();
        } else if (storedUser && !accessToken) {
          // user record without a token is stale — drop it
          tokenStorage.clear();
          setUser(null);
        }
      } finally {
        setIsHydrating(false);
      }
    })();
  }, []);

  // Session died mid-flight (refresh failed) — reset state and route to login
  useEffect(() => {
    return onSessionExpired(() => {
      setUser(null);
      router.replace("/(auth)/login");
    });
  }, []);

  const applySession = useCallback((userData: StoredUser, tokens: AuthTokens) => {
    tokenStorage.setSession(userData, tokens.accessToken, tokens.refreshToken);
    markSessionActive(); // a fresh login revives queries after an expired session
    setUser(userData);
  }, []);

  const login = useCallback(
    async ({ email, password }: LoginPayload) => {
      tokenStorage.clear(); // clear any stale session before logging in
      try {
        const data = await api.post<{ data: { user: StoredUser; tokens: AuthTokens } }>(
          "/auth/login",
          { email, password },
        );
        applySession(data.data.user, data.data.tokens);
      } catch (error) {
        throw new ApiError(getApiErrorMessage(error), error instanceof ApiError ? error.status : 0);
      }
    },
    [applySession],
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      tokenStorage.clear();
      try {
        const data = await api.post<{ data: { user: StoredUser; tokens?: AuthTokens } }>(
          "/auth/register",
          payload,
        );
        // The account is not active until the emailed link is opened, so a full
        // session is only possible after verification.
        if (data.data.tokens) {
          applySession(data.data.user, data.data.tokens);
          return { verificationRequired: false };
        }
        return { verificationRequired: true };
      } catch (error) {
        throw new ApiError(getApiErrorMessage(error), error instanceof ApiError ? error.status : 0);
      }
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout", undefined, {
        Authorization: `Bearer ${tokenStorage.getAccessToken() ?? ""}`.trim(),
      });
    } catch {
      // best-effort server revoke; always clear locally
    } finally {
      tokenStorage.clear();
      setUser(null);
      router.replace("/(auth)/login");
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: !!user,
      isHydrating,
      login,
      register,
      logout,
    }),
    [user, isHydrating, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

function getApiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred";
}
