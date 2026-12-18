import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Users } from "lucide-react-native";

import { theme } from "@/constants/theme";
import { useBeneficiaries, type Beneficiary } from "@/lib/queries";

/** Maps a purchase-flow service to its beneficiary type */
export function beneficiaryTypeFor(
  service: "AIRTIME" | "DATA" | "CABLE" | "ELECTRICITY",
): string {
  return service;
}

/**
 * Horizontal chip rail of saved beneficiaries for the given service type.
 * Tap a chip to autofill the form; tap the active chip to clear it.
 */
export function BeneficiaryPicker({
  type,
  selectedIdentifier,
  onSelect,
}: {
  type: "AIRTIME" | "DATA" | "CABLE" | "ELECTRICITY";
  selectedIdentifier: string | null;
  onSelect: (b: Beneficiary) => void;
}) {
  const all = useBeneficiaries();
  const list = (all.data ?? []).filter((b) => beneficiaryTypeFor(b.type as never) === type);

  if (list.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Users size={13} color={theme.colors.primary} />
        <Text style={styles.headerText}>SAVED</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {list.map((b) => {
          const active = selectedIdentifier === b.identifier;
          return (
            <Pressable
              key={b.id}
              onPress={() => onSelect(b)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <View style={{ flexShrink: 1 }}>
                <Text style={[styles.name, active && styles.textActive]} numberOfLines={1}>
                  {b.name}
                </Text>
                <Text style={[styles.identifier, active && styles.textActive]} numberOfLines={1}>
                  {b.identifier}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  headerText: {
    color: theme.colors.textFaint,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  chip: {
    maxWidth: 200,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.cardElevated,
  },
  chipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  name: {
    color: theme.colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  identifier: {
    color: theme.colors.textFaint,
    fontSize: 11,
  },
  textActive: {
    color: "#05080d",
  },
});
