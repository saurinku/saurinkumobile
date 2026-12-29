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
import { Smartphone, ChevronLeft } from "lucide-react-native";

import { Screen, Button, Card } from "@/components/ui";
import { PinModal } from "@/components/pin-modal";
import { PinRequiredNotice } from "@/components/pin-required-notice";
import { PurchaseSuccess } from "@/components/purchase-success";
import { NetworkCards } from "@/components/network-cards";
import { BeneficiaryPicker } from "@/components/beneficiary-picker";
import { api, getApiError } from "@/lib/api";
import { useServicePricing, useServiceVisible, useWallet, type ServicePricingRule } from "@/lib/queries";
import { ServiceUnavailable } from "@/components/service-unavailable";
import { isSessionActive } from "@/lib/session-event";
import { detectNigerianNetwork, generateIdempotencyKey, formatNaira, normalizePhoneNumber } from "@/lib/utils";
import { theme } from "@/constants/theme";

interface Network {
  code: string;
  name: string;
}

const QUICK_AMOUNTS = [100_00, 200_00, 500_00, 1000_00]; // kobo

export default function AirtimeScreen() {
  const visible = useServiceVisible("AIRTIME");
  if (!visible) return <ServiceUnavailable name="Airtime" />;
  return <AirtimeScreenInner />;
}

function AirtimeScreenInner() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const router = useRouter();

  const [networkCode, setNetworkCode] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [amountNaira, setAmountNaira] = useState("");
  const [pinModal, setPinModal] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const wallet = useWallet();
  const pricing = useServicePricing();

  const networks = useQuery({
    queryKey: ["airtime", "networks"],
    queryFn: async () => {
      const res = await api.get<{ data: Network[] }>("/airtime/networks");
      return res.data;
    },
    enabled: isSessionActive(),
  });

  // Auto-select the network from the phone prefix, like the web page.
  useEffect(() => {
    const detected = detectNigerianNetwork(phoneNumber);
    if (!detected) return;
    if (!networks.data?.some((n) => n.code === detected)) return;
    if (networkCode === detected) return;
    setNetworkCode(detected);
  }, [phoneNumber, networks.data, networkCode]);

  const purchase = useMutation({
    mutationFn: async (pin: string) => {
      // A delivered purchase returns HTTP 200 with status "success"; a
      // provider rejection (e.g. aggregator error) ALSO returns HTTP 200 with
      // status "failed" + a refund — so the inner status must be checked.
      return api.post<{
        data: { status: string; transaction?: { internalReference?: string; failureReason?: string | null } };
      }>(
        "/airtime/purchase",
        {
          networkCode,
          phoneNumber: normalizePhoneNumber(phoneNumber),
          amount: Math.round(parseFloat(amountNaira) * 100), // naira → kobo
          pin,
        },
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
        // Failed (refunded) or unknown/pending — surface it in an Alert
        // because pinError only renders inside the now-closed PIN modal.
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
        title="Airtime Purchase Successful!"
        message={`${formatNaira(Math.round(parseFloat(amountNaira) * 100))} airtime has been sent to ${normalizePhoneNumber(phoneNumber)}.`}
        onDone={() => {
          setSuccess(false);
          setNetworkCode(null);
          setPhoneNumber("");
          setAmountNaira("");
        }}
      />
    );
  }

  // Typed amount is the airtime face value. The provider discount gives the
  // provider cost; the markup rule is applied on that cost to get the charge.
  const amountKobo = Math.round(parseFloat(amountNaira || "0") * 100);
  const pricingRule = pricing.data?.rules?.AIRTIME;
  const providerDiscount = pricing.data?.airtimeDiscounts?.[networkCode ?? ""] ?? 0;
  const providerCostKobo = airtimeProviderCost(amountKobo, providerDiscount);
  const payableKobo = pricedTotal(providerCostKobo, pricingRule);
  const marginKobo = payableKobo - providerCostKobo;
  const availableKobo = wallet.data !== undefined ? Number(wallet.data.available ?? 0) : null;
  const insufficientBalance =
    Number.isFinite(amountKobo) &&
    amountKobo > 0 &&
    availableKobo !== null &&
    availableKobo < payableKobo;
  const canSubmit =
    !!networkCode &&
    /^\+?[1-9]\d{6,14}$/.test(normalizePhoneNumber(phoneNumber)) &&
    amountKobo > 0 &&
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
          <View style={[styles.headerIcon, { backgroundColor: "rgba(52, 211, 153, 0.12)" }]}>
            <Smartphone color="#34d399" size={20} />
          </View>
          <View>
            <Text style={styles.title}>Buy Airtime</Text>
            <Text style={styles.subtitle}>Top up any network instantly</Text>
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
            onSelect={setNetworkCode}
          />
        )}

        <Text style={styles.label}>Phone number</Text>
        <BeneficiaryPicker
          type="AIRTIME"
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

        <Text style={styles.label}>Amount (₦)</Text>
        <TextInput
          style={styles.input}
          placeholder="100"
          placeholderTextColor="#475569"
          keyboardType="decimal-pad"
          value={amountNaira}
          onChangeText={setAmountNaira}
        />
        <View style={styles.quickRow}>
          {QUICK_AMOUNTS.map((kobo) => (
            <Pressable
              key={kobo}
              style={styles.quickChip}
              onPress={() => setAmountNaira(String(kobo / 100))}
            >
              <Text style={styles.quickText}>{formatNaira(kobo).replace(".00", "")}</Text>
            </Pressable>
          ))}
        </View>

        {amountKobo > 0 && (
          <View style={styles.summary}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Provider cost</Text>
              <Text style={styles.summaryValue}>{formatNaira(providerCostKobo)}</Text>
            </View>
            {marginKobo !== 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>{marginKobo > 0 ? "Margin" : "Discount"}</Text>
                <Text style={styles.summaryValue}>
                  {marginKobo > 0 ? "+" : "−"}
                  {formatNaira(Math.abs(marginKobo))}
                </Text>
              </View>
            )}
            <View style={[styles.summaryRow, styles.summaryTotalRow]}>
              <Text style={styles.summaryLabel}>Amount to pay</Text>
              <Text style={styles.summaryTotal}>{formatNaira(payableKobo)}</Text>
            </View>
          </View>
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
        subtitle={`Pay ${formatNaira(payableKobo)} for ${formatNaira(amountKobo)} airtime to ${phoneNumber || "—"}`}
      />
    </Screen>
  );
}

/** Provider cost of a face-value airtime amount after the provider discount. */
function airtimeProviderCost(faceValueKobo: number, discountPercent: number): number {
  if (!Number.isFinite(faceValueKobo) || faceValueKobo <= 0) return 0;
  if (!Number.isFinite(discountPercent) || discountPercent <= 0) return faceValueKobo;
  return Math.max(1, Math.round(faceValueKobo * (1 - discountPercent / 100)));
}

/** Customer price on a cost amount, matching the API pricing rule. */
function pricedTotal(amountKobo: number, rule: ServicePricingRule | null | undefined): number {
  if (!Number.isFinite(amountKobo) || amountKobo <= 0) return 0;
  if (!rule) return amountKobo;
  const step = Number.isFinite(rule.roundUpKobo) && rule.roundUpKobo > 0 ? rule.roundUpKobo : 100;
  const markup = Number.isFinite(rule.markupPercent) ? rule.markupPercent : 0;
  const fee = Number.isFinite(rule.feeKobo) ? rule.feeKobo : 0;
  const marked = amountKobo * (1 + markup / 100);
  const priced =
    markup > 0
      ? Math.max(Math.ceil(marked / step) * step, amountKobo + 1)
      : markup < 0
        ? Math.max(1, Math.floor(marked / step) * step)
        : amountKobo;
  return Math.max(0, priced + fee);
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
  quickRow: {
    flexDirection: "row",
    gap: 8,
  },
  quickChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 9,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  quickText: {
    color: theme.colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
  },
  summary: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  summaryLabel: {
    color: theme.colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  summaryValue: {
    color: theme.colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  summaryTotalRow: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: 6,
  },
  summaryTotal: {
    color: theme.colors.primary,
    fontSize: 15,
    fontWeight: "800",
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
