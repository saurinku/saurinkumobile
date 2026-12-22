import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Link, router, useLocalSearchParams } from "expo-router";
import { CheckCircle2, MailCheck, Zap } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, getApiError } from "@/lib/api";
import { theme } from "@/constants/theme";

interface VerificationState {
  email: string;
  status: string;
  emailVerified: boolean;
  activated: boolean;
}

interface VerificationDispatch {
  emailSent: boolean;
}

export default function VerifyScreen() {
  const params = useLocalSearchParams<{ email?: string; token?: string }>();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [state, setState] = useState<VerificationState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checkingLink, setCheckingLink] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checkedToken = useRef<string | null>(null);

  const applyState = useCallback((next: VerificationState) => {
    setState(next);
    if (next.email) setEmail(next.email);
    setError(null);
  }, []);

  // A deep link with ?token=… (saurinkudata://verify?token=…) confirms the email.
  useEffect(() => {
    const token = typeof params.token === "string" ? params.token : "";
    if (!token || checkedToken.current === token) return;
    checkedToken.current = token;
    setCheckingLink(true);
    api
      .post<{ data: VerificationState }>("/auth/verify-email", { token })
      .then((res) => applyState(res.data))
      .catch((err) => setError(getApiError(err)))
      .finally(() => setCheckingLink(false));
  }, [params.token, applyState]);

  async function resend() {
    if (!email.trim()) {
      setError("Enter the email you signed up with");
      return;
    }
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{
        message?: string;
        data?: { verification?: VerificationDispatch };
      }>("/auth/verification/resend", { email: email.trim() });
      setNotice(
        res.message || "If the account needs verification, a new link is on its way.",
      );
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setResending(false);
    }
  }

  const activated = state?.activated ?? false;

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brandRow}>
            <View style={styles.brandBadge}>
              <Zap size={22} color="#05080d" strokeWidth={2.5} />
            </View>
            <Text style={styles.brandName}>SaurinkuData</Text>
          </View>

          {activated ? (
            <View style={styles.successCard}>
              <CheckCircle2 size={44} color={theme.colors.primary} />
              <Text style={styles.successTitle}>Your account is verified</Text>
              <Text style={styles.successText}>
                You can sign in now and start using your wallet.
              </Text>
              <Pressable
                style={({ pressed }) => [styles.button, pressed && { opacity: 0.9 }]}
                onPress={() => router.replace("/(auth)/login")}
              >
                <Text style={styles.buttonText}>Sign in</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={styles.title}>Verify your email</Text>
              <Text style={styles.subtitle}>
                Open the link we emailed you. Your account becomes active as soon as you open it.
              </Text>

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}
              {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}

              <View style={styles.card}>
                <View style={styles.cardRow}>
                  <MailCheck size={20} color={theme.colors.primary} />
                  <View style={styles.cardText}>
                    <Text style={styles.cardTitle}>Email</Text>
                    {checkingLink ? (
                      <Text style={styles.cardMuted}>Checking your link...</Text>
                    ) : (
                      <Text style={styles.cardMuted}>
                        Waiting for you to open the link sent to {email || "your inbox"}.
                      </Text>
                    )}
                  </View>
                  {checkingLink ? (
                    <ActivityIndicator color={theme.colors.primary} />
                  ) : null}
                </View>

                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input}
                  placeholder="you@example.com"
                  placeholderTextColor="#475569"
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  value={email}
                  editable={!checkingLink}
                  onChangeText={(value) => {
                    setEmail(value);
                    setNotice(null);
                  }}
                />

                <Pressable
                  style={({ pressed }) => [styles.button, pressed && { opacity: 0.9 }]}
                  onPress={resend}
                  disabled={resending}
                >
                  {resending ? (
                    <ActivityIndicator color="#05080d" />
                  ) : (
                    <Text style={styles.buttonText}>Email me a new link</Text>
                  )}
                </Pressable>
              </View>

            </>
          )}

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Already verified? </Text>
            <Link href="/(auth)/login" asChild>
              <Pressable>
                <Text style={styles.footerLink}>Sign in</Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 28,
  },
  brandBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  brandName: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  title: {
    color: theme.colors.text,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  subtitle: {
    color: theme.colors.textMuted,
    fontSize: 15,
    marginBottom: 22,
  },
  errorBox: {
    backgroundColor: theme.colors.dangerBg,
    borderColor: theme.colors.dangerBorder,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
  },
  noticeText: {
    color: theme.colors.primary,
    fontSize: 14,
    marginBottom: 16,
  },
  errorText: {
    color: "#f87171",
    fontSize: 14,
  },
  card: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 16,
    marginBottom: 14,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  cardText: {
    flex: 1,
  },
  cardTitle: {
    color: theme.colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 3,
  },
  cardMuted: {
    color: theme.colors.textMuted,
    fontSize: 14,
  },
  label: {
    color: theme.colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: theme.colors.cardElevated,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    color: theme.colors.text,
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  button: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 16,
  },
  buttonText: {
    color: "#05080d",
    fontSize: 16,
    fontWeight: "700",
  },
  devBox: {
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: theme.radius.lg,
    padding: 14,
    marginBottom: 8,
  },
  devTitle: {
    color: theme.colors.text,
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 4,
  },
  devText: {
    color: theme.colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  successCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.successBorder,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 24,
    alignItems: "center",
  },
  successTitle: {
    color: theme.colors.text,
    fontSize: 21,
    fontWeight: "800",
    marginTop: 14,
    marginBottom: 6,
    textAlign: "center",
  },
  successText: {
    color: theme.colors.textMuted,
    fontSize: 15,
    textAlign: "center",
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 22,
  },
  footerText: {
    color: theme.colors.textMuted,
    fontSize: 15,
  },
  footerLink: {
    color: theme.colors.primary,
    fontSize: 15,
    fontWeight: "700",
  },
});
