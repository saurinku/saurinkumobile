import { StyleSheet, Text, View } from "react-native";
import { CheckCircle2 } from "lucide-react-native";

import { Button } from "@/components/ui";
import { theme } from "@/constants/theme";

export function PurchaseSuccess({
  title,
  message,
  detail,
  onDone,
}: {
  title: string;
  message: string;
  detail?: string;
  onDone: () => void;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.badgeWrap}>
        <View style={styles.badgeRing}>
          <CheckCircle2 size={54} color={theme.colors.success} />
        </View>
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      <Button title="Done" onPress={onDone} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    backgroundColor: theme.colors.background,
  },
  badgeWrap: { marginBottom: 22 },
  badgeRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: theme.colors.successBg,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 8,
    textAlign: "center",
  },
  message: {
    color: theme.colors.textMuted,
    fontSize: 15,
    textAlign: "center",
    marginBottom: 6,
  },
  detail: {
    color: theme.colors.textFaint,
    fontSize: 13,
    textAlign: "center",
  },
  button: {
    alignSelf: "stretch",
    marginTop: 28,
  },
});
