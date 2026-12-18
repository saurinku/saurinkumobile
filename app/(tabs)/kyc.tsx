import { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Pressable,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ShieldCheck } from "lucide-react-native";

import { Screen, Button } from "@/components/ui";
import {
  useFundingAccount,
  createKycAccount,
  verifyIdentity,
  type FundingAccountInfo,
} from "@/lib/queries";
import { theme } from "@/constants/theme";

export default function KycScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const fundingQuery = useFundingAccount();
  const funding = fundingQuery.data;

  const [identityType, setIdentityType] = useState<"bvn" | "nin">("bvn");
  const [identityNumber, setIdentityNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const kycMutation = useMutation({
    mutationFn: async () => {
      const input = {
        identityType,
        identityNumber: identityNumber.trim(),
        dateOfBirth: dateOfBirth.trim() || undefined,
        fullName: fullName.trim() || undefined,
      };
      if (funding?.bankTransfer) {
        return createKycAccount(input);
      }
      return verifyIdentity(input);
    },
    onSuccess: () => {
      setIdentityNumber("");
      queryClient.invalidateQueries({ queryKey: ["funding"] });
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      setError(null);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    },
  });

  const accounts =
    (kycMutation.data as FundingAccountInfo | undefined)?.accounts ??
    funding?.accounts ??
    (funding?.account ? [funding.account] : []);
  const hasAccount = accounts.length > 0;
  const isVerified = hasAccount ||
    (kycMutation.data as FundingAccountInfo | undefined)?.kyc?.identityVerified ||
    funding?.kyc?.identityVerified ||
    false;

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 32,
          paddingHorizontal: 20,
          gap: 14,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <ShieldCheck color={theme.colors.primary} size={20} />
          </View>
          <View>
            <Text style={styles.title}>KYC</Text>
            <Text style={styles.subtitle}>Verify your identity</Text>
          </View>
        </View>

        {hasAccount ? (
          <View style={styles.successCard}>
            <Text style={styles.successText}>Your account is verified.</Text>
          </View>
        ) : null}

        {!hasAccount ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Verify identity</Text>
          <Text style={styles.cardText}>
            Enter either your BVN or your NIN with your date of birth. We do not store the number.
          </Text>

          <View style={styles.row}>
            <Pressable
              style={[styles.chip, identityType === "bvn" && styles.chipActive]}
              onPress={() => setIdentityType("bvn")}
            >
              <Text style={styles.chipText}>BVN</Text>
            </Pressable>
            <Pressable
              style={[styles.chip, identityType === "nin" && styles.chipActive]}
              onPress={() => setIdentityType("nin")}
            >
              <Text style={styles.chipText}>NIN</Text>
            </Pressable>
          </View>

          <Text style={styles.label}>
            {identityType === "bvn" ? "BVN (11 digits)" : "NIN (11 digits)"}
          </Text>
          <TextInput
            style={styles.input}
            placeholder="12345678901"
            placeholderTextColor="#475569"
            keyboardType="number-pad"
            maxLength={11}
            value={identityNumber}
            onChangeText={(v) => setIdentityNumber(v.replace(/\D/g, "").slice(0, 11))}
          />

          <Text style={styles.label}>Full name as on your BVN or NIN</Text>
          <TextInput
            style={styles.input}
            placeholder="As it appears on your identity"
            placeholderTextColor="#475569"
            value={fullName}
            onChangeText={setFullName}
          />

          <Text style={styles.label}>Date of birth</Text>
          <TextInput
            style={styles.input}
            placeholder="YYYY-MM-DD"
            placeholderTextColor="#475569"
            maxLength={10}
            value={dateOfBirth}
            onChangeText={setDateOfBirth}
          />

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <Button
            title={kycMutation.isPending ? "Generating…" : "Generate static account"}
            onPress={() => {
              setError(null);
              kycMutation.mutate();
            }}
            disabled={identityNumber.length !== 11 || !dateOfBirth || fullName.trim().length < 3 || kycMutation.isPending}
            style={{ marginTop: 8 }}
          />
        </View>
        ) : null}


      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(52, 211, 153, 0.12)",
  },
  title: { color: theme.colors.text, fontSize: 20, fontWeight: "800" },
  subtitle: { color: theme.colors.textMuted, fontSize: 13 },
  card: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 16,
    gap: 8,
  },
  cardTitle: { color: theme.colors.text, fontSize: 15, fontWeight: "700" },
  cardText: { color: theme.colors.textMuted, fontSize: 12, lineHeight: 18 },
  row: { flexDirection: "row", gap: 8, marginVertical: 6 },
  chip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 9,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  chipActive: { borderColor: theme.colors.primary, backgroundColor: "rgba(52,211,153,0.12)" },
  chipText: { color: theme.colors.text, fontSize: 13, fontWeight: "600" },
  label: { color: theme.colors.textMuted, fontSize: 13, fontWeight: "600", marginTop: 6 },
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
  value: { color: theme.colors.text, fontSize: 15, fontWeight: "600" },
  errorText: { color: "#f87171", fontSize: 13 },
  successCard: {
    backgroundColor: "rgba(52,211,153,0.12)",
    borderColor: theme.colors.primary,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 16,
  },
  successText: { color: theme.colors.text, fontSize: 14, fontWeight: "600" },
});
