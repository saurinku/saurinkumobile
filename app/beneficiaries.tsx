import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Users, ChevronLeft, Plus, Trash2 } from "lucide-react-native";

import { Screen, Button, EmptyState } from "@/components/ui";
import { api, getApiError } from "@/lib/api";
import {
  useBeneficiaries,
  useAirtimeNetworks,
  useCableProviders,
  useDiscos,
  type Beneficiary,
} from "@/lib/queries";
import { theme } from "@/constants/theme";
import { normalizePhoneNumber } from "@/lib/utils";

const TYPES = ["AIRTIME", "DATA", "CABLE", "ELECTRICITY"] as const;
type BeneficiaryType = (typeof TYPES)[number];

const TYPE_LABELS: Record<string, string> = {
  AIRTIME: "Airtime",
  DATA: "Data",
  CABLE: "Cable TV",
  ELECTRICITY: "Electricity",
};

const FILTERS = ["ALL", ...TYPES] as const;

export default function BeneficiariesScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<string>("ALL");
  const [formType, setFormType] = useState<BeneficiaryType>("AIRTIME");
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [networkCode, setNetworkCode] = useState<string | null>(null);
  const [providerCode, setProviderCode] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(null);

  const beneficiaries = useBeneficiaries(filter === "ALL" ? undefined : filter);
  const networks = useAirtimeNetworks();
  const cableProviders = useCableProviders();
  const discos = useDiscos();

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["beneficiaries"] });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error("Name is required");
      if (!identifier.trim()) throw new Error("Enter a phone number, smartcard or meter number");
      if ((formType === "AIRTIME" || formType === "DATA") && !networkCode)
        throw new Error("Select a network");
      if (
        (formType === "AIRTIME" || formType === "DATA") &&
        !/^\+234\d{10}$/.test(normalizePhoneNumber(identifier))
      )
        throw new Error("Enter a valid Nigerian phone number");
      if (formType === "CABLE" && !providerCode) throw new Error("Select a provider");
      if (formType === "ELECTRICITY" && !providerCode) throw new Error("Select a disco");

      return api.post("/beneficiaries", {
        type: formType,
        name: name.trim(),
        identifier: identifier.trim(),
        ...(networkCode ? { networkCode } : {}),
        ...(providerCode ? { providerCode } : {}),
      });
    },
    onSuccess: () => {
      setName("");
      setIdentifier("");
      setNetworkCode(null);
      setProviderCode(null);
      setFormError(null);
      setFormMessage("Beneficiary saved");
      invalidate();
    },
    onError: (err) => {
      setFormMessage(null);
      setFormError(getApiError(err));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/beneficiaries/${id}`),
    onSuccess: invalidate,
    onError: (err) => {
      Alert.alert("Couldn't remove beneficiary", getApiError(err));
    },
  });

  function confirmDelete(b: Beneficiary) {
    Alert.alert("Remove beneficiary", `Remove ${b.name} from your saved beneficiaries?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => deleteMutation.mutate(b.id),
      },
    ]);
  }

  function selectFormType(t: BeneficiaryType) {
    setFormType(t);
    setNetworkCode(null);
    setProviderCode(null);
    setFormError(null);
    setFormMessage(null);
  }

  const identifierLabel =
    formType === "CABLE"
      ? "Smartcard number"
      : formType === "ELECTRICITY"
        ? "Meter number"
        : "Phone number";
  const identifierPlaceholder =
    formType === "CABLE"
      ? "e.g. 1234567890"
      : formType === "ELECTRICITY"
        ? "e.g. 12345678901"
        : "e.g. +2348012345678";

  const optionList =
    formType === "CABLE"
      ? cableProviders.data
      : formType === "ELECTRICITY"
        ? discos.data
        : networks.data;

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 32,
          paddingHorizontal: 20,
          gap: 14,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={8} style={styles.backButton}>
            <ChevronLeft color={theme.colors.text} size={24} />
          </Pressable>
          <View style={[styles.headerIcon, { backgroundColor: "rgba(52, 211, 153, 0.12)" }]}>
            <Users color={theme.colors.primary} size={20} />
          </View>
          <View>
            <Text style={styles.title}>Beneficiaries</Text>
            <Text style={styles.subtitle}>Save frequent recipients for quick purchases</Text>
          </View>
        </View>

        {/* Add beneficiary */}
        <View style={styles.formCard}>
          <View style={styles.formHeader}>
            <Plus size={16} color={theme.colors.primary} />
            <Text style={styles.formTitle}>Add beneficiary</Text>
          </View>

          <Text style={styles.label}>Type</Text>
          <View style={styles.chipRow}>
            {TYPES.map((t) => (
              <Pressable
                key={t}
                onPress={() => selectFormType(t)}
                style={[styles.chip, formType === t && styles.chipActive]}
              >
                <Text style={[styles.chipText, formType === t && styles.chipTextActive]}>
                  {TYPE_LABELS[t]}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Mum"
            placeholderTextColor="#475569"
            value={name}
            onChangeText={setName}
          />

          {(formType === "AIRTIME" || formType === "DATA") && (
            <>
              <Text style={styles.label}>Network</Text>
              <View style={styles.chipRow}>
                {networks.isLoading ? (
                  <ActivityIndicator color={theme.colors.primary} />
                ) : (
                  optionList?.map((n) => (
                    <Pressable
                      key={n.code}
                      onPress={() =>
                        setNetworkCode((prev) => (prev === n.code ? null : n.code))
                      }
                      style={[styles.chipSmall, networkCode === n.code && styles.chipActive]}
                    >
                      <Text
                        style={[styles.chipText, networkCode === n.code && styles.chipTextActive]}
                      >
                        {n.name}
                      </Text>
                    </Pressable>
                  ))
                )}
              </View>
            </>
          )}

          {(formType === "CABLE" || formType === "ELECTRICITY") && (
            <>
              <Text style={styles.label}>{formType === "CABLE" ? "Provider" : "Disco"}</Text>
              <View style={styles.chipRow}>
                {formType === "CABLE"
                  ? cableProviders.isLoading
                    ? null
                    : optionList?.map((p) => (
                        <Pressable
                          key={p.code}
                          onPress={() =>
                            setProviderCode((prev) => (prev === p.code ? null : p.code))
                          }
                          style={[styles.chipSmall, providerCode === p.code && styles.chipActive]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              providerCode === p.code && styles.chipTextActive,
                            ]}
                          >
                            {p.name}
                          </Text>
                        </Pressable>
                      ))
                  : discos.isLoading
                    ? null
                    : optionList?.map((d) => (
                        <Pressable
                          key={d.code}
                          onPress={() =>
                            setProviderCode((prev) => (prev === d.code ? null : d.code))
                          }
                          style={[styles.chipSmall, providerCode === d.code && styles.chipActive]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              providerCode === d.code && styles.chipTextActive,
                            ]}
                          >
                            {d.name}
                          </Text>
                        </Pressable>
                      ))}
              </View>
            </>
          )}

          <Text style={styles.label}>{identifierLabel}</Text>
          <TextInput
            style={styles.input}
            placeholder={identifierPlaceholder}
            placeholderTextColor="#475569"
            value={identifier}
            onChangeText={setIdentifier}
          />

          {formMessage ? <Text style={styles.successText}>{formMessage}</Text> : null}
          {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

          <Button
            title="Save Beneficiary"
            onPress={() => {
              setFormError(null);
              setFormMessage(null);
              createMutation.mutate();
            }}
            loading={createMutation.isPending}
            style={{ marginTop: 8 }}
          />
        </View>

        {/* Filter chips */}
        <View style={styles.chipRow}>
          {FILTERS.map((f) => (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[styles.chipSmall, filter === f && styles.chipActive]}
            >
              <Text style={[styles.chipText, filter === f && styles.chipTextActive]}>
                {f === "ALL" ? "All" : TYPE_LABELS[f]}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* List */}
        {beneficiaries.isLoading ? (
          <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 24 }} />
        ) : (beneficiaries.data?.length ?? 0) === 0 ? (
          <EmptyState title="No beneficiaries saved" subtitle="Add one above for quicker checkouts" />
        ) : (
          <View style={styles.list}>
            {beneficiaries.data!.map((b) => (
              <View key={b.id} style={styles.row}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowName}>{b.name}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {b.identifier}
                    {b.networkCode ? ` · ${b.networkCode}` : ""}
                    {b.providerCode ? ` · ${b.providerCode}` : ""}
                  </Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{TYPE_LABELS[b.type] ?? b.type}</Text>
                </View>
                <Pressable
                  onPress={() => confirmDelete(b)}
                  hitSlop={8}
                  disabled={deleteMutation.isPending}
                >
                  <Trash2 size={18} color={theme.colors.danger} />
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: theme.colors.text,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  subtitle: {
    color: theme.colors.textMuted,
    fontSize: 13,
  },
  formCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.xl,
    padding: 16,
    gap: 4,
  },
  formHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  formTitle: {
    color: theme.colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  label: {
    color: theme.colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 8,
    marginBottom: 2,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.cardElevated,
  },
  chipSmall: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.cardElevated,
  },
  chipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  chipText: {
    color: theme.colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  chipTextActive: {
    color: "#05080d",
  },
  input: {
    backgroundColor: theme.colors.cardElevated,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    color: theme.colors.text,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  successText: {
    color: theme.colors.success,
    fontSize: 13,
    marginTop: 8,
  },
  errorText: {
    color: "#f87171",
    fontSize: 13,
    marginTop: 8,
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 14,
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  rowSub: {
    color: theme.colors.textFaint,
    fontSize: 12,
  },
  badge: {
    backgroundColor: theme.colors.cardElevated,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {
    color: theme.colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
});
