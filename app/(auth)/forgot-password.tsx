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
import { Link, router } from "expo-router";
import { MailCheck, Zap } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, getApiError } from "@/lib/api";
import { theme } from "@/constants/theme";

export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    if (!email.trim()) {
      setError("Enter the email you signed up with");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.post("/auth/forgot-password", {
        email: email.trim(),
      });
      setSent(true);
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

          {sent ? (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <MailCheck size={40} color={theme.colors.primary} />
                <Text style={styles.cardTitle}>Check your email</Text>
                <Text style={styles.cardMuted}>
                  If an account uses {email.trim()}, a reset link is on its way. The link works once
                  and expires in 30 minutes.
                </Text>
              </View>

              <Text style={styles.hint}>
                Open the link on this phone, or copy it and paste it on the next screen.
              </Text>

              <Pressable
                style={({ pressed }) => [styles.button, pressed && { opacity: 0.9 }]}
                onPress={() => router.push("/(auth)/reset-password")}
              >
                <Text style={styles.buttonText}>I have the link</Text>
              </Pressable>

            </View>
          ) : (
            <>
              <Text style={styles.title}>Forgot your password?</Text>
              <Text style={styles.subtitle}>
                Enter your email address and we will send you a link to choose a new password.
              </Text>

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                placeholder="you@example.com"
                placeholderTextColor="#475569"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={onSubmit}
              />

              <Pressable
                style={({ pressed }) => [styles.button, pressed && { opacity: 0.9 }]}
                onPress={onSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#05080d" />
                ) : (
                  <Text style={styles.buttonText}>Send reset link</Text>
                )}
              </Pressable>
            </>
          )}

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Remembered it? </Text>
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
  errorText: {
    color: "#f87171",
    fontSize: 14,
  },
  label: {
    color: theme.colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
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
  card: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 20,
  },
  cardHeader: {
    alignItems: "center",
  },
  cardTitle: {
    color: theme.colors.text,
    fontSize: 20,
    fontWeight: "800",
    marginTop: 12,
    marginBottom: 6,
    textAlign: "center",
  },
  cardMuted: {
    color: theme.colors.textMuted,
    fontSize: 14,
    textAlign: "center",
  },
  hint: {
    color: theme.colors.textMuted,
    fontSize: 13,
    marginTop: 14,
  },
  devBox: {
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: theme.radius.lg,
    padding: 14,
    marginTop: 8,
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
