import { Pressable, StyleSheet, Text, View } from "react-native";
import { ShieldAlert, ChevronRight } from "lucide-react-native";
import { useRouter } from "expo-router";

import { usePinStatus } from "@/lib/queries";
import { theme } from "@/constants/theme";

/**
 * Amber banner shown on purchase screens when the user has no transaction PIN.
 * Mirrors the web app's PinRequiredNotice.
 */
export function PinRequiredNotice() {
  const router = useRouter();
  const pinStatus = usePinStatus();

  if (pinStatus.isLoading || pinStatus.data !== false) return null;

  return (
    <Pressable style={styles.banner} onPress={() => router.push("/(tabs)/profile")}>
      <ShieldAlert size={18} color={theme.colors.warning} />
      <View style={styles.textBox}>
        <Text style={styles.title}>Transaction PIN not set</Text>
        <Text style={styles.subtitle}>
          Set it in your profile to start making payments
        </Text>
      </View>
      <ChevronRight size={16} color={theme.colors.warning} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.colors.warningBg,
    borderColor: theme.colors.warningBorder,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  textBox: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: theme.colors.warning,
    fontSize: 14,
    fontWeight: "700",
  },
  subtitle: {
    color: theme.colors.textMuted,
    fontSize: 12,
  },
});
