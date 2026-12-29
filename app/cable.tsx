import { useState } from "react";
import {
  ActivityIndicator,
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
import { Tv, ChevronLeft, Check, UserCheck, AlertTriangle } from "lucide-react-native";

import { Screen, Button } from "@/components/ui";
import { PinModal } from "@/components/pin-modal";
import { PinRequiredNotice } from "@/components/pin-required-notice";
import { PurchaseSuccess } from "@/components/purchase-success";
import { BeneficiaryPicker } from "@/components/beneficiary-picker";
import { api, getApiError } from "@/lib/api";
import { useCableProviders, useCablePlans, useServiceVisible, useWallet } from "@/lib/queries";
import { ServiceUnavailable } from "@/components/service-unavailable";
import { generateIdempotencyKey, formatNaira } from "@/lib/utils";
import { theme } from "@/constants/theme";

interface VerificationResult {
  valid: boolean;
  customerName?: string;
  customerAddress?: string;
  error?: string;
}

export default function CableScreen() {
  const visible = useServiceVisible("CABLE");
  if (!visible) return <ServiceUnavailable name="Cable TV" />;
  return <CableScreenInner />;
}

function CableScreenInner() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [providerCode, setProviderCode] = useState<string | null>(null);
  const [smartcard, setSmartcard] = useState("");
  const [planId, setPlanId] = useState<string | null>(null);
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [pinModal, setPinModal] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const wallet = useWallet();
  const providers = useCableProviders();
  const plans = useCablePlans(providerCode);
  const selectedPlan = plans.data?.find((p) => p.id === planId);

  const subscribe = useMutation({
    mutationFn: async (pin: string) => {
      return api.post<{
        data: { status: string; transaction?: { failureReason?: string | null } };
      }>(
        "/cable/subscribe",
        { providerCode, smartcardNumber: smartcard.trim(), planId, pin },
        { "idempotency-key": generateIdempotencyKey() },
      );
    },
    onSuccess: (res) => {
      const status = res?.data?.status;
      if (status === "success" || status === "existing") {
        setPinModal(false);
        setSuccess(true);
      } else if (status === "failed") {
        // Keep the PIN modal open so the user actually sees the error
        // (pinError only renders inside it).
        setPinError(
          res.data?.transaction?.failureReason ||
            "Subscription failed — your wallet has been refunded.",
        );
      } else {
        setPinError(
          "Payment is pending. We couldn't confirm the outcome — you won't be double-charged.",
        );
      }
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: (err) => {
      setPinError(getApiError(err));
    },
  });

  async function verifySmartcard() {
    if (!providerCode || !smartcard.trim()) return;
    setVerifying(true);
    setVerification(null);
    setVerifyError(null);
    try {
      const res = await api.post<{ data: VerificationResult }>("/cable/verify", {
        providerCode,
        smartcardNumber: smartcard.trim(),
      });
      setVerification(res.data);
    } catch (err) {
      setVerifyError(getApiError(err));
    } finally {
      setVerifying(false);
    }
  }

  if (success) {
    return (
      <PurchaseSuccess
        title="Subscription Successful!"
        message={`${selectedPlan?.name ?? "Your plan"} has been activated on ${smartcard}.`}
        onDone={() => {
          setSuccess(false);
          setProviderCode(null);
          setSmartcard("");
          setPlanId(null);
          setVerification(null);
        }}
      />
    );
  }

  const planPriceKobo = Number(selectedPlan?.sellingPrice ?? 0);
  const availableKobo = wallet.data !== undefined ? Number(wallet.data.available ?? 0) : null;
  const insufficientBalance =
    Number.isFinite(planPriceKobo) &&
    planPriceKobo > 0 &&
    availableKobo !== null &&
    availableKobo < planPriceKobo;

  const canSubmit = !!providerCode && !!planId && smartcard.trim().length > 0 && !insufficientBalance;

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
          <View style={[styles.headerIcon, { backgroundColor: "rgba(245, 158, 11, 0.12)" }]}>
            <Tv color={theme.colors.warning} size={20} />
          </View>
          <View>
            <Text style={styles.title}>Cable TV</Text>
            <Text style={styles.subtitle}>DStv, GOtv & Startimes subscriptions</Text>
          </View>
        </View>

        <PinRequiredNotice />

        <Text style={styles.label}>Provider</Text>
        {providers.isLoading ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (
          <View style={styles.chipRow}>
            {providers.data?.map((p) => (
              <Pressable
                key={p.code}
                onPress={() => {
                  setProviderCode(p.code);
                  setPlanId(null);
                  setVerification(null);
                }}
                style={[styles.chip, providerCode === p.code && styles.chipActive]}
              >
                {providerCode === p.code && <Check size={14} color="#05080d" />}
                <Text style={[styles.chipText, providerCode === p.code && styles.chipTextActive]}>
                  {p.name}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Text style={styles.label}>Smartcard number</Text>
        <BeneficiaryPicker
          type="CABLE"
          selectedIdentifier={smartcard}
          onSelect={(b) => {
            setSmartcard(b.identifier);
            if (b.providerCode) {
              setProviderCode(b.providerCode);
              setPlanId(null);
              setVerification(null);
            }
          }}
        />
        <View style={styles.verifyRow}>
          <TextInput
            style={[styles.input, styles.verifyInput]}
            placeholder="e.g. 1234567890"
            placeholderTextColor="#475569"
            keyboardType="number-pad"
            value={smartcard}
            onChangeText={(v) => {
              setSmartcard(v);
              setVerification(null);
            }}
          />
          <Button
            title="Verify"
            variant="outline"
            onPress={verifySmartcard}
            disabled={verifying || !providerCode || !smartcard.trim()}
            loading={verifying}
            style={styles.verifyButton}
          />
        </View>

        {verifyError ? <Text style={styles.errorText}>{verifyError}</Text> : null}
        {verification ? (
          verification.valid ? (
            <View style={styles.verifyCard}>
              <UserCheck size={16} color={theme.colors.success} />
              <View style={{ flex: 1 }}>
                <Text style={styles.verifyName}>{verification.customerName}</Text>
                {verification.customerAddress ? (
                  <Text style={styles.verifySub}>{verification.customerAddress}</Text>
                ) : null}
              </View>
            </View>
          ) : (
            <View style={styles.verifyCardFail}>
              <AlertTriangle size={16} color={theme.colors.warning} />
              <Text style={styles.verifySub}>
                {verification.error || "Could not verify this smartcard. Check the number and try again."}
              </Text>
            </View>
          )
        ) : null}

        <Text style={styles.label}>Plan</Text>
        {!providerCode ? (
          <Text style={styles.hint}>Select a provider to see available plans</Text>
        ) : plans.isLoading ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (
          <View style={styles.planList}>
            {plans.data?.map((plan) => (
              <Pressable
                key={plan.id}
                onPress={() => setPlanId(plan.id)}
                style={[styles.planCard, planId === plan.id && styles.planCardActive]}
              >
                <View style={styles.planInfo}>
                  <Text style={styles.planName}>{plan.name}</Text>
                </View>
                <Text style={styles.planPrice}>{formatNaira(plan.sellingPrice ?? 0)}</Text>
              </Pressable>
            ))}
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
          title="Subscribe"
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
          subscribe.mutate(pin);
        }}
        submitting={subscribe.isPending}
        error={pinError}
        subtitle={
          selectedPlan
            ? `Pay ${formatNaira(selectedPlan.sellingPrice ?? 0)} for ${selectedPlan.name}`
            : "Confirm your subscription"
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
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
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
  chipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  chipText: {
    color: theme.colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  chipTextActive: {
    color: "#05080d",
  },
  verifyRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  verifyInput: {
    flex: 1,
  },
  verifyButton: {
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  verifyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: theme.colors.successBg,
    borderColor: theme.colors.successBorder,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 12,
  },
  verifyCardFail: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: theme.colors.warningBg,
    borderColor: theme.colors.warningBorder,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 12,
  },
  verifyName: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  verifySub: {
    color: theme.colors.textMuted,
    fontSize: 13,
    flexShrink: 1,
  },
  errorText: {
    color: "#f87171",
    fontSize: 13,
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
  planPrice: {
    color: theme.colors.primary,
    fontSize: 14,
    fontWeight: "700",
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
