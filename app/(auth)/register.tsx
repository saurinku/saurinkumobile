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
import { Zap } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/providers/auth-provider";
import { getApiError } from "@/lib/api";
import { theme } from "@/constants/theme";

interface RegisterForm {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  phone: string;
  password: string;
  confirm_password: string;
  referralCode: string;
}

export default function RegisterScreen() {
  const { register } = useAuth();
  const insets = useSafeAreaInsets();
  // A shared referral link (?ref=username) fills the referrer field.
  const params = useLocalSearchParams<{ ref?: string }>();
  const initialReferrer = typeof params.ref === "string" ? params.ref.replace(/^@/, "").trim() : "";
  const [form, setForm] = useState<RegisterForm>({
    firstName: "",
    lastName: "",
    username: "",
    email: "",
    phone: "",
    password: "",
    confirm_password: "",
    referralCode: initialReferrer,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof RegisterForm>(key: K, value: RegisterForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit() {
    const required: Array<[string, string]> = [
      [form.firstName.trim(), "Enter your first name"],
      [form.lastName.trim(), "Enter your last name"],
      [form.username.trim(), "Enter a username"],
      [form.email.trim(), "Enter your email"],
      [form.phone.trim(), "Enter your phone number"],
      [form.password, "Enter a password"],
    ];
    const missing = required.find(([value]) => !value);
    if (missing) {
      setError(missing[1]);
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(form.username.trim())) {
      setError("Username must be 3-20 letters, numbers or underscores");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (form.password !== form.confirm_password) {
      setError("Passwords do not match");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        username: form.username.trim().toLowerCase(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        referralCode: form.referralCode.trim() || undefined,
      });
      if (result.verificationRequired) {
        // Verification has its own screen: code entry, resend, and the email link.
        router.replace({
          pathname: "/(auth)/verify",
          params: { email: form.email.trim() },
        });
      }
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

          <Text style={styles.title}>Create your account</Text>
          <Text style={styles.subtitle}>
            Join thousands buying data, airtime and paying bills at best rates
          </Text>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.nameRow}>
            <View style={styles.nameField}>
              <Text style={styles.label}>First name</Text>
              <TextInput
                style={styles.input}
                placeholder="Ada"
                placeholderTextColor="#475569"
                value={form.firstName}
                onChangeText={(v) => set("firstName", v)}
              />
            </View>
            <View style={styles.nameField}>
              <Text style={styles.label}>Last name</Text>
              <TextInput
                style={styles.input}
                placeholder="Obi"
                placeholderTextColor="#475569"
                value={form.lastName}
                onChangeText={(v) => set("lastName", v)}
              />
            </View>
          </View>

          <Text style={styles.label}>Username</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. adaeze"
            placeholderTextColor="#475569"
            autoCapitalize="none"
            value={form.username}
            onChangeText={(v) => set("username", v)}
          />
          <Text style={styles.hint}>
            Friends use this username to refer you. It cannot be changed later.
          </Text>

          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            placeholder="you@example.com"
            placeholderTextColor="#475569"
            autoCapitalize="none"
            keyboardType="email-address"
            value={form.email}
            onChangeText={(v) => set("email", v)}
          />

          <Text style={styles.label}>Phone number</Text>
          <TextInput
            style={styles.input}
            placeholder="+2348012345678"
            placeholderTextColor="#475569"
            keyboardType="phone-pad"
            value={form.phone}
            onChangeText={(v) => set("phone", v)}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="At least 8 characters"
            placeholderTextColor="#475569"
            secureTextEntry
            autoCapitalize="none"
            value={form.password}
            onChangeText={(v) => set("password", v)}
          />

          <Text style={styles.label}>Confirm password</Text>
          <TextInput
            style={styles.input}
            placeholder="Re-enter password"
            placeholderTextColor="#475569"
            secureTextEntry
            autoCapitalize="none"
            value={form.confirm_password}
            onChangeText={(v) => set("confirm_password", v)}
          />

          <Text style={styles.label}>Referrer username (optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter their username"
            placeholderTextColor="#475569"
            autoCapitalize="none"
            value={form.referralCode}
            onChangeText={(v) => set("referralCode", v)}
          />

          <Pressable
            style={({ pressed }) => [styles.button, pressed && { opacity: 0.9 }]}
            onPress={onSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#05080d" />
            ) : (
              <Text style={styles.buttonText}>Create Account</Text>
            )}
          </Pressable>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Already have an account? </Text>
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
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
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
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  subtitle: {
    color: theme.colors.textMuted,
    fontSize: 15,
    marginBottom: 24,
  },
  errorBox: {
    backgroundColor: theme.colors.dangerBg,
    borderColor: theme.colors.dangerBorder,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 18,
  },
  errorText: {
    color: "#f87171",
    fontSize: 14,
  },
  nameRow: {
    flexDirection: "row",
    gap: 12,
  },
  nameField: {
    flex: 1,
  },
  label: {
    color: theme.colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: 4,
  },
  hint: {
    color: theme.colors.textFaint,
    fontSize: 12,
    marginTop: -8,
    marginBottom: 16,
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
    marginBottom: 16,
  },
  button: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 12,
  },
  buttonText: {
    color: "#05080d",
    fontSize: 16,
    fontWeight: "700",
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 24,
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
