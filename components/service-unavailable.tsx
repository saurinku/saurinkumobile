import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";

import { Screen, Card, Button } from "@/components/ui";
import { theme } from "@/constants/theme";

/** Shown when an admin has hidden this service from customers. */
export function ServiceUnavailable({ name }: { name: string }) {
  const router = useRouter();
  return (
    <Screen style={{ backgroundColor: theme.colors.background }}>
      <View style={styles.wrap}>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ChevronLeft size={20} color={theme.colors.textMuted} />
          <Text style={styles.backText}>Back</Text>
        </Pressable>
        <Card style={styles.card}>
          <Text style={styles.title}>{name} is not available</Text>
          <Text style={styles.body}>This service is hidden right now. Please check back later.</Text>
          <Button
            title="Go home"
            onPress={() => router.replace("/(tabs)/home")}
            style={styles.button}
          />
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 20, gap: 16 },
  backRow: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" },
  backText: { color: theme.colors.textMuted, fontSize: 14, fontWeight: "600" },
  card: { alignItems: "center", gap: 10, paddingVertical: 28 },
  title: { color: theme.colors.text, fontSize: 18, fontWeight: "800", textAlign: "center" },
  body: { color: theme.colors.textMuted, fontSize: 14, textAlign: "center" },
  button: { alignSelf: "stretch", marginTop: 8 },
});
