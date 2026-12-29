import { useEffect, useState } from "react";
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
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Wifi, ChevronLeft, Check } from "lucide-react-native";

import { Screen, Button } from "@/components/ui";
import { PinModal } from "@/components/pin-modal";
import { PinRequiredNotice } from "@/components/pin-required-notice";
import { PurchaseSuccess } from "@/components/purchase-success";
import { NetworkCards } from "@/components/network-cards";
import { BeneficiaryPicker } from "@/components/beneficiary-picker";
import { api, getApiError } from "@/lib/api";
import { useServiceVisible, useWallet } from "@/lib/queries";
import { ServiceUnavailable } from "@/components/service-unavailable";
import { isSessionActive } from "@/lib/session-event";
import { detectNigerianNetwork, generateIdempotencyKey, formatNaira, normalizePhoneNumber } from "@/lib/utils";
import { theme } from "@/constants/theme";

interface Network {
  code: string;
  name: string;
}

interface Plan {
  id: string;
  name: string;
  price: number; // kobo
  validity: string;
  planType?: string;
}

/** Normalise a plan's validity text ("30 days", "1 Month", "2 weeks", "365 days") to days. */
function validityInDays(validity?: string | null): number | null {
  const match = String(validity ?? "")
    .toLowerCase()
    .match(/(\d+)\s*(day|days|week|weeks|month|months|year|years)/);
  if (!match) return null;
  const value = Number(match[1]);
  if (match[2].startsWith("week")) return value * 7;
  if (match[2].startsWith("month")) return value * 30;
  if (match[2].startsWith("year")) return value * 365;
  return value;
}

/** Human label for a validity day count. */
function validityLabel(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

export default function DataScreen() {
  const visible = useServiceVisible("DATA");
  if (!visible) return <ServiceUnavailable name="Data" />;
  return <DataScreenInner />;
}

function DataScreenInner() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [networkCode, setNetworkCode] = useState<string | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [validity, setValidity] = useState<number | null>(null);
  const [planType, setPlanType] = useState<string>('');
  const [phoneNumber, setPhoneNumber] = useState("");
  const [pinModal, setPinModal] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const wallet = useWallet();

  const networks = useQuery({
    queryKey: ["data", "networks"],
    queryFn: async () => {
      const res = await api.get<{ data: Network[] }>("/data/networks");
      return res.data;
    },
    enabled: isSessionActive(),
  });

  const plans = useQuery({
    queryKey: ["data", "plans", networkCode],
    queryFn: async () => {
      const res = await api.get<{ data: Plan[] }>(`/data/plans?network=${networkCode}`);
      return res.data;
    },
    enabled: isSessionActive() && !!networkCode,
  });

  const allPlans = plans.data ?? [];
  const planTypes = Array.from(
    new Set(allPlans.map((p) => p.planType).filter((t): t is string => Boolean(t))),
  );
  const validityOptions = Array.from(
    new Set(
      allPlans
        .map((p) => validityInDays(p.validity))
        .filter((days): days is number => days !== null && days > 0),
    ),
  ).sort((a, b) => a - b);
  // Auto-select the network from the phone prefix, like the web page.
  useEffect(() => {
    const detected = detectNigerianNetwork(phoneNumber);
    if (!detected) return;
    if (!networks.data?.some((n) => n.code === detected)) return;
    if (networkCode === detected) return;
    setNetworkCode(detected);
    setPlanId(null);
    setValidity(null);
    setPlanType('');
  }, [phoneNumber, networks.data, networkCode]);

  // Reset plan filters whenever the network changes, so a stale validity or
  // plan type filter from the previous network cannot hide all plans.
  useEffect(() => {
    setPlanId(null);
    setValidity(null);
    setPlanType('');
  }, [networkCode]);

  const filteredPlans = allPlans.filter((p) => {
    if (planType && (p.planType ?? '') !== planType) return false;
    if (validity === null) return true;
    return validityInDays(p.validity) === validity;
  });

  const selectedPlan = filteredPlans?.find((p) => p.id === planId) || plans.data?.find((p) => p.id === planId);

  const planPriceKobo = Number(selectedPlan?.price ?? 0);
  const availableKobo = wallet.data !== undefined ? Number(wallet.data.available ?? 0) : null;
  const insufficientBalance =
    Number.isFinite(planPriceKobo) &&
    planPriceKobo > 0 &&
    availableKobo !== null &&
    availableKobo < planPriceKobo;

  const purchase = useMutation({
    mutationFn: async (pin: string) => {
      // Provider rejections return HTTP 200 with status "failed" + refund —
      // the inner status must be checked, not just the HTTP status.
      return api.post<{
        data: { status: string; transaction?: { internalReference?: string; failureReason?: string | null } };
      }>(
        "/data/purchase",
        { networkCode, phoneNumber: normalizePhoneNumber(phoneNumber), planId, pin },
        { "idempotency-key": generateIdempotencyKey() },
      );
    },
    onSuccess: (res) => {
      const status = res?.data?.status;
      if (status === "success" || status === "existing") {
        setPinModal(false);
        setSuccess(true);
      } else {
        setPinModal(false);
        Alert.alert(
          status === "failed" ? "Purchase failed" : "Purchase pending",
          status === "failed"
            ? res.data?.transaction?.failureReason ||
              "The provider rejected this purchase. Your wallet has been refunded."
            : "We couldn't confirm the outcome — you won't be double-charged. Check Transactions for updates.",
        );
      }
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: (err) => {
      setPinError(getApiError(err));
    },
  });

  if (success) {
    return (
      <PurchaseSuccess
        title="Data Purchase Successful!"
        message={`${selectedPlan?.name ?? "Data bundle"} has been activated for ${normalizePhoneNumber(phoneNumber)}.`}
        onDone={() => {
          setSuccess(false);
          setNetworkCode(null);
          setPlanId(null);
          setPhoneNumber("");
        }}
      />
    );
  }

  const canSubmit =
    !!networkCode &&
    !!planId &&
    /^\+?[1-9]\d{6,14}$/.test(normalizePhoneNumber(phoneNumber)) &&
    !insufficientBalance;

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
          <View style={[styles.headerIcon, { backgroundColor: "rgba(167, 139, 250, 0.12)" }]}>
            <Wifi color="#a78bfa" size={20} />
          </View>
          <View>
            <Text style={styles.title}>Buy Data</Text>
            <Text style={styles.subtitle}>Data bundles for any network</Text>
          </View>
        </View>

        <PinRequiredNotice />

        <Text style={styles.label}>Network</Text>
        {networks.isLoading ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (
          <NetworkCards
            networks={networks.data ?? []}
            selected={networkCode}
            onSelect={(code) => {
              setNetworkCode(code);
              setPlanId(null);
              setValidity(null);
              setPlanType('');
            }}
          />
        )}

        <Text style={styles.label}>Phone number</Text>
        <BeneficiaryPicker
          type="DATA"
          selectedIdentifier={phoneNumber}
          onSelect={(b) => setPhoneNumber(b.identifier)}
        />
        <TextInput
          style={styles.input}
          placeholder="0803… or +2348012345678"
          placeholderTextColor="#475569"
          keyboardType="phone-pad"
          value={phoneNumber}
          onChangeText={setPhoneNumber}
        />

        <Text style={styles.label}>Data plan</Text>
        {!networkCode ? (
          <Text style={styles.hint}>Select a network to see available plans</Text>
        ) : plans.isLoading ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (
          <>
            {planTypes.length > 0 && (
              <View style={styles.networkRow}>
                {['', ...planTypes].map((type) => (
                  <Pressable
                    key={type || 'all'}
                    onPress={() => {
                      setPlanType(type);
                      setPlanId(null);
                    }}
                    style={[styles.networkChip, planType === type && styles.networkChipActive]}
                  >
                    {planType === type && <Check size={14} color="#05080d" />}
                    <Text style={[styles.networkText, planType === type && styles.networkTextActive]}>
                      {type || 'All'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            <View style={styles.planList}>
              {filteredPlans.map((plan) => (
                <Pressable
                  key={plan.id}
                  onPress={() => setPlanId(plan.id)}
                  style={[styles.planCard, planId === plan.id && styles.planCardActive]}
                >
                  <View style={styles.planInfo}>
                    <Text style={styles.planName}>{plan.name}</Text>
                    <Text style={styles.planValidity}>
                      {plan.validity && plan.validity.trim() !== '' ? `Validity: ${plan.validity}` : 'Validity not stated'}
                    </Text>
                  </View>
                  <Text style={styles.planPrice}>{formatNaira(plan.price ?? 0)}</Text>
                </Pressable>
              ))}
              {filteredPlans.length === 0 && (
                <Text style={styles.hint}>No plans match these filters. Try All.</Text>
              )}
            </View>
          </>
        )}

        {networkCode && validityOptions.length > 0 && (
          <>
            <Text style={styles.label}>Validity</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              <Pressable
                onPress={() => {
                  setValidity(null);
                  setPlanId(null);
                }}
                style={[styles.validityChip, validity === null && styles.validityChipActive]}
              >
                {validity === null && <Check size={12} color="#05080d" />}
                <Text style={[styles.validityText, validity === null && styles.validityTextActive]}>All</Text>
              </Pressable>
              {validityOptions.map((days) => (
                <Pressable
                  key={days}
                  onPress={() => {
                    setValidity(days);
                    setPlanId(null);
                  }}
                  style={[styles.validityChip, validity === days && styles.validityChipActive]}
                >
                  {validity === days && <Check size={12} color="#05080d" />}
                  <Text style={[styles.validityText, validity === days && styles.validityTextActive]}>
                    {validityLabel(days)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {insufficientBalance && (
          <Text style={styles.lowBalance}>
            Low balance ({formatNaira(availableKobo ?? 0)}).{" "}
            <Text style={styles.addMoney} onPress={() => router.push("/fund-wallet")}>
              Add money
            </Text>
          </Text>
        )}

        <Button
          title="Continue"
          onPress={() => {
            setPinError(null);
            setPinModal(true);
          }}
          disabled={!canSubmit}
          style={{ marginTop: 10 }}
        />
      </ScrollView>

      <PinModal
        visible={pinModal}
        onClose={() => {
          setPinModal(false);
          setPinError(null);
        }}
        onSubmit={(pin) => {
          setPinError(null);
          purchase.mutate(pin);
        }}
        submitting={purchase.isPending}
        error={pinError}
        subtitle={
          selectedPlan
            ? `Pay ${formatNaira(selectedPlan.price ?? 0)} for ${selectedPlan.name}`
            : "Confirm your purchase"
        }
      />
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
  label: {
    color: theme.colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 6,
  },
  hint: {
    color: theme.colors.textFaint,
    fontSize: 13,
  },
  networkRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  networkChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  networkChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  networkText: {
    color: theme.colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  networkTextActive: {
    color: "#05080d",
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
  },
  planList: {
    gap: 8,
  },
  planCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 14,
  },
  planCardActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.cardElevated,
  },
  planInfo: {
    gap: 2,
  },
  planName: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  planValidity: {
    color: theme.colors.textFaint,
    fontSize: 12,
  },
  planPrice: {
    color: theme.colors.primary,
    fontSize: 14,
    fontWeight: "700",
  },
  validityChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  validityChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  validityText: {
    color: theme.colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  validityTextActive: {
    color: "#05080d",
  },
  lowBalance: {
    color: theme.colors.danger,
    fontSize: 13,
    fontWeight: "600",
  },
  addMoney: {
    textDecorationLine: "underline",
  },
});
