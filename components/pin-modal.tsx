import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { X, ShieldAlert } from "lucide-react-native";

import { theme } from "@/constants/theme";

interface PinModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (pin: string) => void;
  title?: string;
  subtitle?: string;
  submitting?: boolean;
  error?: string | null;
}

/** 4-digit transaction PIN entry modal with auto-advance and haptic-like feedback. */
export function PinModal({
  visible,
  onClose,
  onSubmit,
  title = "Enter Transaction PIN",
  subtitle = "Enter your 4-digit PIN to authorize this payment",
  submitting = false,
  error = null,
}: PinModalProps) {
  const [pin, setPin] = useState("");
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (visible) {
      setPin("");
      // slight delay so the modal finishes animating in before focus
      const t = setTimeout(() => inputRef.current?.focus(), 300);
      return () => clearTimeout(t);
    }
  }, [visible]);

  function handleChange(text: string) {
    const digits = text.replace(/\D/g, "").slice(0, 4);
    setPin(digits);
    if (digits.length === 4 && !submitting) {
      onSubmit(digits);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} disabled={submitting}>
              <X size={20} color={theme.colors.textMuted} />
            </Pressable>
          </View>
          <Text style={styles.subtitle}>{subtitle}</Text>

          <Pressable onPress={() => inputRef.current?.focus()}>
            <TextInput
              ref={inputRef}
              style={styles.hiddenInput}
              value={pin}
              onChangeText={handleChange}
              keyboardType="number-pad"
              maxLength={4}
              secureTextEntry
              textContentType="oneTimeCode"
              editable={!submitting}
            />
            <View style={styles.dotsRow}>
              {[0, 1, 2, 3].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.dot,
                    pin.length > i && styles.dotFilled,
                    error ? styles.dotError : null,
                  ]}
                />
              ))}
            </View>
          </Pressable>

          {error ? (
            <View style={styles.errorBox}>
              <ShieldAlert size={15} color="#f87171" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {submitting ? (
            <Text style={styles.processing}>Processing payment…</Text>
          ) : (
            <Text style={styles.hint}>PIN never leaves your device unencrypted — 5 wrong attempts locks it for 15 minutes.</Text>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(2, 6, 12, 0.75)",
  },
  sheet: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 40,
    backgroundColor: theme.colors.cardElevated,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.xl,
    padding: 22,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  title: {
    color: theme.colors.text,
    fontSize: 17,
    fontWeight: "800",
  },
  subtitle: {
    color: theme.colors.textMuted,
    fontSize: 13,
    marginBottom: 22,
  },
  hiddenInput: {
    position: "absolute",
    width: "100%",
    height: "100%",
    opacity: 0,
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 10,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  dotFilled: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  dotError: {
    backgroundColor: theme.colors.danger,
    borderColor: theme.colors.danger,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.colors.dangerBg,
    borderColor: theme.colors.dangerBorder,
    borderWidth: 1,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 14,
  },
  errorText: {
    color: "#f87171",
    fontSize: 13,
    flex: 1,
  },
  processing: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 16,
  },
  hint: {
    color: theme.colors.textFaint,
    fontSize: 11,
    textAlign: "center",
    marginTop: 16,
  },
});
