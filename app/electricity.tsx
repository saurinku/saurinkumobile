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
import { Zap, ChevronLeft, Check, UserCheck, AlertTriangle } from "lucide-react-native";

import { Screen, Button } from "@/components/ui";
import { PinModal } from "@/components/pin-modal";
import { PinRequiredNotice } from "@/components/pin-required-notice";
import { BeneficiaryPicker } from "@/components/beneficiary-picker";
import { api, getApiError } from "@/lib/api";
import { useServiceVisible, useWallet } from "@/lib/queries";
import { ServiceUnavailable } from "@/components/service-unavailable";
import { useDiscos } from "@/lib/queries";
import { generateIdempotencyKey, formatNaira } from "@/lib/utils";
import { theme } from "@/constants/theme";

interface VerificationResult {
  valid: boolean;
  customerName?: string;
  customerAddress?: string;
  meterType?: string;
  error?: string;
}

interface PayResult {
  data: {
    status: string;
    transaction?: {
      internalReference?: string;
      failureReason?: string | null;
      metadata?: { token?: string; units?: string };
    };
  };
}

const QUICK_AMOUNTS = [500_00, 1000_00, 2000_00, 5000_00]; // kobo

interface SuccessInfo {
  reference?: string;
  token?: string;
  units?: string;
}

export default function ElectricityScreen() {
  const visible = useServiceVisible("ELECTRICITY");
  if (!visible) return <ServiceUnavailable name="Electricity" />;
  return <ElectricityScreenInner />;
}

function ElectricityScreenInner() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [discoCode, setDiscoCode] = useState<string | null>(null);
  const [meterType, setMeterType] = useState<"PREPAID" | "POSTPAID" | null>(null);
  const [meterNumber, setMeterNumber] = useState("");
  const [amountNaira, setAmountNaira] = useState("");
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [pinModal, setPinModal] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [successInfo, setSuccessInfo] = useState<SuccessInfo | null>(null);

  const wallet = useWallet();
  const discos = useDiscos();

  const pay = useMutation({
    mutationFn: async (pin: string) => {
      return api.post<PayResult>(
        "/electricity/pay",
        {
          providerCode: discoCode,
          meterNumber: meterNumber.trim(),
          meterType,
          amount: Math.round(parseFloat(amountNaira) * 100), // naira → kobo
          pin,
        },
        { "idempotency-key": generateIdempotencyKey() },
      );
    },
    onSuccess: (res) => {
      const status = res?.data?.status;
      if (status === "success" || status === "existing") {
        setSuccessInfo({
          reference: res.data?.transaction?.internalReference,
          token: res.data?.transaction?.metadata?.token,
          units: res.data?.transaction?.metadata?.units,
        });
        setSuccess(true);
        setPinModal(false);
      } else if (status === "failed") {
        // Keep the PIN modal open so the user actually sees the error
        // (pinError only renders inside it).
        setPinError(
          res.data?.transaction?.failureReason ||
            "Payment failed — your wallet has been refunded.",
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

  async function verifyMeter() {
    if (!discoCode || !meterType || !meterNumber.trim()) return;
    setVerifying(true);
    setVerification(null);
    setVerifyError(null);
    try {
      const res = await api.post<{ data: VerificationResult }>("/electricity/verify", {
        providerCode: discoCode,
        meterNumber: meterNumber.trim(),
        meterType,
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
      <View style={styles.successWrap}>
        <Text style={styles.successTitle}>Payment Successful!</Text>
        <Text style={styles.successMessage}>
          {formatNaira(Math.round(parseFloat(amountNaira || "0") * 100))} has been paid to your
          electricity provider.
        </Text>
        {successInfo?.token ? (
          <View style={styles.tokenCard}>
            <Text style={styles.tokenLabel}>PREPAID TOKEN</Text>
            <Text style={styles.tokenValue}>{successInfo.token}</Text>
            {successInfo.units ? (
              <Text style={styles.tokenUnits}>{successInfo.units} units</Text>
            ) : null}
            {successInfo.reference ? (
              <Text style={styles.tokenRef}>Ref: {successInfo.reference}</Text>
            ) : null}
          </View>
        ) : null}
        {successInfo?.reference && !successInfo?.token ? (
          <Text style={styles.successRef}>Ref: {successInfo.reference}</Text>
        ) : null}
        <Pressable
          onPress={() => {
            setSuccess(false);
            setSuccessInfo(null);
            setDiscoCode(null);
            setMeterType(null);
            setMeterNumber("");
            setAmountNaira("");
            setVerification(null);
          }}
          style={styles.doneButton}
        >
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>
    );
  }

  const amountKobo = Math.round(parseFloat(amountNaira || "0") * 100);
  const availableKobo = wallet.data !== undefined ? Number(wallet.data.available ?? 0) : null;
  const insufficientBalance =
    Number.isFinite(amountKobo) &&
    amountKobo > 0 &&
    availableKobo !== null &&
    availableKobo < amountKobo;
  const canSubmit =
    !!discoCode &&
    !!meterType &&
    meterNumber.trim().length > 0 &&
    amountKobo >= 1000_00 &&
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
          <View style={[styles.headerIcon, { backgroundColor: "rgba(34, 211, 238, 0.12)" }]}>
            <Zap color={theme.colors.secondary} size={20} />
          </View>
          <View>
            <Text style={styles.title}>Electricity</Text>
            <Text style={styles.subtitle}>Prepaid & postpaid bills for all Discos</Text>
          </View>
        </View>

        <PinRequiredNotice />

        <Text style={styles.label}>Disco (Provider)</Text>
        {discos.isLoading ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (
          <View style={styles.chipRow}>
            {discos.data?.map((d) => (
              <Pressable
                key={d.code}
                onPress={() => {
                  setDiscoCode(d.code);
                  setVerification(null);
                }}
                style={[styles.chip, discoCode === d.code && styles.chipActive]}
              >
                {discoCode === d.code && <Check size={14} color="#05080d" />}
                <Text style={[styles.chipText, discoCode === d.code && styles.chipTextActive]}>
                  {d.name}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Text style={styles.label}>Meter type</Text>
        <View style={styles.chipRow}>
          {(["PREPAID", "POSTPAID"] as const).map((t) => (
            <Pressable
              key={t}
              onPress={() => {
                setMeterType(t);
                setVerification(null);
              }}
              style={[styles.chip, meterType === t && styles.chipActive]}
            >
              {meterType === t && <Check size={14} color="#05080d" />}
              <Text style={[styles.chipText, meterType === t && styles.chipTextActive]}>
                {t === "PREPAID" ? "Prepaid" : "Postpaid"}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Meter number</Text>
        <BeneficiaryPicker
          type="ELECTRICITY"
          selectedIdentifier={meterNumber}
          onSelect={(b) => {
            setMeterNumber(b.identifier);
            if (b.providerCode) {
              setDiscoCode(b.providerCode);
              setVerification(null);
            }
          }}
        />
        <View style={styles.verifyRow}>
          <TextInput
            style={[styles.input, styles.verifyInput]}
            placeholder="e.g. 12345678901"
            placeholderTextColor="#475569"
            keyboardType="number-pad"
            value={meterNumber}
            onChangeText={(v) => {
              setMeterNumber(v);
              setVerification(null);
            }}
          />
          <Button
            title="Verify"
            variant="outline"
            onPress={verifyMeter}
            disabled={verifying || !discoCode || !meterType || !meterNumber.trim()}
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
                {verification.error || "Could not verify this meter. Check the number and try again."}
              </Text>
            </View>
          )
        ) : null}

        <Text style={styles.label}>Amount (₦)</Text>
        <TextInput
          style={styles.input}
          placeholder="1000"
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
        <Text style={styles.hint}>Minimum purchase is ₦1,000.</Text>

        {insufficientBalance && (
          <Text style={styles.lowBalance}>
            Low balance ({formatNaira(availableKobo ?? 0)}).{" "}
            <Text style={styles.addMoney} onPress={() => router.push("/fund-wallet")}>
              Add money
            </Text>
          </Text>
        )}

        <Button
          title="Pay Bill"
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
          pay.mutate(pin);
        }}
        submitting={pay.isPending}
        error={pinError}
        subtitle={`Pay ${formatNaira(amountKobo)} to ${meterNumber || "—"}`}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background },
  successWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    backgroundColor: theme.colors.background,
  },
  successTitle: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 8,
    textAlign: "center",
  },
  successMessage: {
    color: theme.colors.textMuted,
    fontSize: 15,
    textAlign: "center",
  },
  tokenCard: {
    alignSelf: "stretch",
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.primary,
    borderWidth: 1,
    borderRadius: theme.radius.xl,
    padding: 18,
    alignItems: "center",
    gap: 4,
    marginTop: 20,
  },
  tokenLabel: {
    color: theme.colors.textFaint,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  tokenValue: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: "800",
    fontFamily: "monospace",
  },
  tokenUnits: {
    color: theme.colors.textMuted,
    fontSize: 13,
  },
  tokenRef: {
    color: theme.colors.textFaint,
    fontSize: 12,
  },
  successRef: {
    color: theme.colors.textFaint,
    fontSize: 12,
    marginTop: 12,
  },
  doneButton: {
    alignSelf: "stretch",
    marginTop: 28,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    paddingVertical: 15,
    alignItems: "center",
  },
  doneText: {
    color: "#05080d",
    fontSize: 15,
    fontWeight: "700",
  },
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
  hint: {
    color: theme.colors.textFaint,
    fontSize: 12,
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
