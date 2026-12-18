import { Pressable, StyleSheet, Text, View, ViewStyle, StyleProp } from "react-native";
import { Loader } from "lucide-react-native";

import { theme } from "@/constants/theme";

export function Screen({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[{ flex: 1 }, style]}>{children}</View>;
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  disabled,
  loading,
  variant = "primary",
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: "primary" | "outline" | "danger";
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.buttonBase,
        variant === "primary" && styles.buttonPrimary,
        variant === "outline" && styles.buttonOutline,
        variant === "danger" && styles.buttonDanger,
        (disabled || loading) && styles.buttonDisabled,
        pressed && !disabled && !loading && { opacity: 0.9 },
        style,
      ]}
    >
      {loading ? (
        <Loader size={18} color={variant === "primary" ? "#05080d" : theme.colors.primary} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            variant !== "primary" && { color: theme.colors.primary },
            variant === "danger" && { color: theme.colors.danger },
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status?.toUpperCase();
  const isSuccess = normalized === "SUCCESSFUL" || normalized === "SUCCESS";
  const isFailed = normalized === "FAILED";
  const isPending = normalized === "PENDING";

  return (
    <View
      style={[
        styles.badge,
        isSuccess && { backgroundColor: theme.colors.successBg, borderColor: theme.colors.successBorder },
        isFailed && { backgroundColor: theme.colors.dangerBg, borderColor: theme.colors.dangerBorder },
        isPending && { backgroundColor: theme.colors.warningBg, borderColor: theme.colors.warningBorder },
      ]}
    >
      <Text
        style={[
          styles.badgeText,
          isSuccess && { color: theme.colors.success },
          isFailed && { color: theme.colors.danger },
          isPending && { color: theme.colors.warning },
        ]}
      >
        {status}
      </Text>
    </View>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <View style={[styles.errorBox, { marginBottom: 0 }]}>
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export function EmptyState({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.xl,
    padding: 18,
  },
  buttonBase: {
    borderRadius: theme.radius.lg,
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPrimary: {
    backgroundColor: theme.colors.primary,
  },
  buttonOutline: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  buttonDanger: {
    backgroundColor: theme.colors.dangerBg,
    borderWidth: 1,
    borderColor: theme.colors.dangerBorder,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#05080d",
    fontSize: 15,
    fontWeight: "700",
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    backgroundColor: theme.colors.cardElevated,
    borderColor: theme.colors.border,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: theme.colors.textMuted,
    textTransform: "uppercase",
  },
  errorBox: {
    backgroundColor: theme.colors.dangerBg,
    borderColor: theme.colors.dangerBorder,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  errorText: {
    color: "#f87171",
    fontSize: 14,
  },
  empty: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 6,
  },
  emptySubtitle: {
    color: theme.colors.textMuted,
    fontSize: 14,
    textAlign: "center",
  },
});
