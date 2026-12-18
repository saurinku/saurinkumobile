import { useState } from "react";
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
import { CheckCircle2, Zap } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, getApiError } from "@/lib/api";
import { theme } from "@/constants/theme";

/** Takes the token out of a pasted reset link, or the token on its own. */
function extractToken(raw: string): string {
  const match = raw.match(/[?&]token=([^&#\s]+)/);
  return match ? decodeURIComponent(match[1]) : raw.trim();
}

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const insets = useSafeAreaInsets();
  const [token, setToken] = useState(typeof params.token === "string" ? params.token : "");
  const [pastedLink, setPastedLink] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    if (password.length < 8) {
      setError("Use at least 8 characters for your password");
      return;
    }
    if (password !== confirmPassword) {
      setError("The two passwords do not match");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.post("/auth/reset-password", { token, password });
      setDone(true);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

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

          {done ? (
            <View style={styles.card}>
              <CheckCircle2 size={44} color={theme.colors.primary} />
              <Text style={styles.cardTitle}>Password changed</Text>
              <Text style={styles.cardMuted}>
                Sign in with your new password. Every other device has been signed out.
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
              <Text style={styles.title}>Choose a new password</Text>
              <Text style={styles.subtitle}>
                Use at least 8 characters. This signs you out on every other device.
              </Text>

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              {token ? null : (
                <>
                  <Text style={styles.label}>Paste the link from your email</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Paste the reset link or code"
                    placeholderTextColor="#475569"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={pastedLink}
                    onChangeText={setPastedLink}
                  />
                  <Pressable
                    style={({ pressed }) => [
                      styles.secondaryButton,
                      pressed && { opacity: 0.9 },
                    ]}
                    onPress={() => {
                      const next = extractToken(pastedLink);
                      if (!next) {
                        setError("Paste the reset link from your email first");
                        return;
                      }
                      setToken(next);
                      setError(null);
                    }}
                  >
                    <Text style={styles.secondaryButtonText}>Use this link</Text>
                  </Pressable>
                </>
              )}

              <Text style={styles.label}>New password</Text>
              <TextInput
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor="#475569"
                secureTextEntry
                autoCapitalize="none"
                value={password}
                onChangeText={setPassword}
              />

              <Text style={styles.label}>Confirm password</Text>
              <TextInput
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor="#475569"
                secureTextEntry
                autoCapitalize="none"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                onSubmitEditing={onSubmit}
              />

              <Pressable
                style={({ pressed }) => [styles.button, pressed && { opacity: 0.9 }]}
                onPress={onSubmit}
                disabled={submitting || !token}
              >
                {submitting ? (
                  <ActivityIndicator color="#05080d" />
                ) : (
                  <Text style={styles.buttonText}>Set new password</Text>
                )}
              </Pressable>
            </>
          )}

          <View style={styles.footerRow}>
            <Link href="/(auth)/login" asChild>
              <Pressable>
                <Text style={styles.footerLink}>Back to sign in</Text>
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
  errorText: {
    color: "#f87171",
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
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    color: theme.colors.text,
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginTop: 8,
  },
  button: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 22,
  },
  buttonText: {
    color: "#05080d",
    fontSize: 16,
    fontWeight: "700",
  },
  secondaryButton: {
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 10,
  },
  secondaryButtonText: {
    color: theme.colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  card: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.successBorder,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 24,
    alignItems: "center",
  },
  cardTitle: {
    color: theme.colors.text,
    fontSize: 21,
    fontWeight: "800",
    marginTop: 14,
    marginBottom: 6,
    textAlign: "center",
  },
  cardMuted: {
    color: theme.colors.textMuted,
    fontSize: 15,
    textAlign: "center",
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 22,
  },
  footerLink: {
    color: theme.colors.primary,
    fontSize: 15,
    fontWeight: "700",
  },
});
