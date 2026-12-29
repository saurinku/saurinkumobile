import { Pressable, StyleSheet, Text, View } from "react-native";

import { theme } from "@/constants/theme";

/** Brand colours for each Nigerian network, matching the web cards. */
export const NETWORK_BRANDS: Record<
  string,
  { name: string; color: string; text: string; mark: string }
> = {
  MTN: { name: "MTN", color: "#FFCB05", text: "#000000", mark: "MTN" },
  AIRTEL: { name: "Airtel", color: "#E40000", text: "#FFFFFF", mark: "A" },
  GLO: { name: "Glo", color: "#00A651", text: "#FFFFFF", mark: "glo" },
  "9MOBILE": { name: "9mobile", color: "#006F51", text: "#FFFFFF", mark: "9" },
};

export function networkBrand(code?: string | null) {
  return NETWORK_BRANDS[String(code ?? "").toUpperCase()] ?? null;
}

interface NetworkOption {
  code: string;
  name: string;
}

/**
 * One row of brand-colored network cards. The selected card fills with the
 * network brand color, with the logo and name on top.
 */
export function NetworkCards({
  networks,
  selected,
  onSelect,
}: {
  networks: NetworkOption[];
  selected: string | null;
  onSelect: (code: string) => void;
}) {
  return (
    <View style={styles.row}>
      {networks.map((n) => {
        const brand = networkBrand(n.code);
        const active = selected === n.code;
        const brandColor = brand?.color ?? "#64748B";
        const brandText = brand?.text ?? "#FFFFFF";
        return (
          <Pressable
            key={n.code}
            onPress={() => onSelect(n.code)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              styles.card,
              active && brand ? { backgroundColor: brand.color, borderColor: brand.color } : null,
            ]}
          >
            <View
              style={[
                styles.logo,
                {
                  backgroundColor: active
                    ? brandText === "#000000"
                      ? "rgba(0,0,0,0.12)"
                      : "rgba(255,255,255,0.22)"
                    : brandColor,
                },
              ]}
            >
              <Text style={[styles.logoText, { color: brandText }]} numberOfLines={1}>
                {brand?.mark ?? (n.name || "?").slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <Text
              style={[styles.name, active && brand ? { color: brand.text } : null]}
              numberOfLines={1}
            >
              {n.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 6,
  },
  card: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  logo: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: {
    fontSize: 9,
    fontWeight: "800",
  },
  name: {
    color: theme.colors.text,
    fontSize: 11,
    fontWeight: "700",
  },
});
