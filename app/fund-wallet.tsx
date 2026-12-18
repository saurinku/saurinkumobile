import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Linking,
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
import * as Clipboard from "expo-clipboard";
import { Plus, ChevronLeft, ChevronDown, ChevronUp, Copy, Check } from "lucide-react-native";

import { Screen, Button } from "@/components/ui";
import {
  initializeFunding,
  simulateFundingPayment,
  fetchMyPayments,
  useFundingAccount,
  createDynamicAccount,
  requeryFundingPayment,
  requeryFundingAccount,
  redeemCoupon,
  type FundingInitResult,
  type DynamicAccountResult,
  type FundingRequeryResult,
} from "@/lib/queries";
import { formatNaira } from "@/lib/utils";
import { theme } from "@/constants/theme";

const QUICK_AMOUNTS = [500_00, 1000_00, 2000_00, 5000_00]; // kobo
const AUTO_CHECK_INTERVAL_MS = 15_000;
const AUTO_CHECK_MAX_MS = 5 * 60 * 1000;

type MethodId = "bank" | "dynamic" | "coupon" | "online";

export default function FundWalletScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const fundingQuery = useFundingAccount();
  const funding = fundingQuery.data;

  const [amountNaira, setAmountNaira] = useState("");
  const [dynamicAmount, setDynamicAmount] = useState("");
  const [dynamicResult, setDynamicResult] = useState<DynamicAccountResult | null>(null);
  const [bankCheckMessage, setBankCheckMessage] = useState<string | null>(null);
  const [dynamicCheck, setDynamicCheck] = useState<FundingRequeryResult | null>(null);
  const [autoChecking, setAutoChecking] = useState(false);
  const [autoCheckStartedAt, setAutoCheckStartedAt] = useState<number | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [methodOpen, setMethodOpen] = useState(true);
  const [selectedMethod, setSelectedMethod] = useState<MethodId | null>(null);
  const [pending, setPending] = useState<FundingInitResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedAtRef = useRef(Date.now());

  const invalidateWallet = () => {
    queryClient.invalidateQueries({ queryKey: ["wallet"] });
    queryClient.invalidateQueries({ queryKey: ["transactions"] });
    queryClient.invalidateQueries({ queryKey: ["funding"] });
  };

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const bankTransferReady = !!(funding?.bankTransfer && (funding.accounts?.length || funding.account));
  useEffect(() => {
    if (!bankTransferReady) return;
    const timer = setInterval(async () => {
      try {
        const payments = await fetchMyPayments();
        const fresh = payments.find(
          (p) =>
            p.status === "COMPLETED" &&
            new Date(p.verifiedAt ?? p.createdAt).getTime() >= mountedAtRef.current,
        );
        if (fresh) {
          clearInterval(timer);
          invalidateWallet();
          Alert.alert(
            "Wallet funded",
            `${formatNaira(fresh.metadata?.creditedAmountKobo ?? fresh.amount)} has been added to your wallet.`,
          );
        }
      } catch {
        // transient network error — keep polling
      }
    }, 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankTransferReady]);

  const confirmMutation = useMutation({
    mutationFn: async (init: FundingInitResult) => {
      await simulateFundingPayment(init.reference);
      return init;
    },
    onSuccess: (init) => {
      setPending(null);
      invalidateWallet();
      Alert.alert(
        "Wallet funded",
        `${formatNaira(init.creditedAmount ?? init.amount)} has been added to your wallet.`,
      );
      router.back();
    },
    onError: (err) => {
      setError(getMessage(err));
    },
  });

  const initMutation = useMutation({
    mutationFn: () =>
      initializeFunding(Math.round(parseFloat(amountNaira || "0") * 100)),
    onSuccess: (init) => {
      setError(null);
      if (init.simulated) {
        confirmMutation.mutate(init);
        return;
      }
      setPending(init);
      if (init.paymentUrl) {
        void Linking.openURL(init.paymentUrl);
      }
      startPolling(init.reference);
    },
    onError: (err) => {
      setError(getMessage(err));
    },
  });

  const dynamicMutation = useMutation({
    mutationFn: () => createDynamicAccount(Math.round(parseFloat(dynamicAmount || "0") * 100)),
    onSuccess: (res) => {
      setError(null);
      setDynamicResult(res);
      setDynamicCheck(null);
      setAutoChecking(false);
      setAutoCheckStartedAt(null);
      invalidateWallet();
    },
    onError: (err) => setError(getMessage(err)),
  });

  const checkDynamicMutation = useMutation({
    mutationFn: (reference: string) => requeryFundingPayment(reference),
    onSuccess: (result) => {
      setDynamicCheck(result);
      invalidateWallet();
      if (result.status === "credited" || result.status === "already-completed") {
        setAutoChecking(false);
        Alert.alert("Wallet funded", result.message || "Your wallet has been credited.");
      } else if (result.status === "failed") {
        setAutoChecking(false);
        Alert.alert("Payment not credited", result.message);
      }
    },
    onError: (err) => {
      setAutoChecking(false);
      Alert.alert("Could not check payment", getMessage(err));
    },
  });
  const { mutate: checkDynamic } = checkDynamicMutation;

  useEffect(() => {
    if (!autoChecking || !dynamicResult) return;
    const status = dynamicCheck?.status;
    if (status === "credited" || status === "already-completed" || status === "failed") return;
    const startedAt = autoCheckStartedAt ?? Date.now();
    let deadline = startedAt + AUTO_CHECK_MAX_MS;
    const expiresAt = dynamicResult.expiresOn ? new Date(dynamicResult.expiresOn).getTime() : NaN;
    if (Number.isFinite(expiresAt) && expiresAt < deadline) deadline = expiresAt;
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      setAutoChecking(false);
      return;
    }
    const timer = setTimeout(() => {
      if (Date.now() >= deadline) {
        setAutoChecking(false);
        return;
      }
      checkDynamic(dynamicResult.reference);
    }, Math.min(AUTO_CHECK_INTERVAL_MS, remaining));
    return () => clearTimeout(timer);
  }, [autoChecking, dynamicResult, dynamicCheck, autoCheckStartedAt, checkDynamic]);

  const checkBankMutation = useMutation({
    mutationFn: () => requeryFundingAccount(),
    onSuccess: (res) => {
      setBankCheckMessage(res.message || "Check complete.");
      invalidateWallet();
      if (res.summary?.credited > 0) {
        Alert.alert("Wallet funded", res.message || "Your wallet has been credited.");
      }
    },
    onError: (err) => {
      setBankCheckMessage(getMessage(err));
      Alert.alert("Could not check payment", getMessage(err));
    },
  });

  const couponMutation = useMutation({
    mutationFn: () => redeemCoupon(couponCode.trim().toUpperCase()),
    onSuccess: (res) => {
      setCouponError(null);
      setCouponCode("");
      invalidateWallet();
      Alert.alert("Coupon applied", res.message);
    },
    onError: (err) => setCouponError(getMessage(err)),
  });

  function startPolling(reference: string) {
    if (pollRef.current) clearInterval(pollRef.current);
    let elapsed = 0;
    pollRef.current = setInterval(async () => {
      elapsed += 3;
      if (elapsed > 300) {
        stopPolling();
        return;
      }
      try {
        const payments = await fetchMyPayments();
        const match = payments.find((p) => p.reference === reference);
        if (match?.status === "COMPLETED") {
          stopPolling();
          setPending(null);
          invalidateWallet();
          Alert.alert("Wallet funded", "Your payment was successful.");
        }
      } catch {
        // transient network error — keep polling
      }
    }, 3000);
  }

  function stopPolling() {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  async function copyValue(value: string, key: string) {
    await Clipboard.setStringAsync(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  }

  const methods = funding?.methods ?? {
    bankTransfer: !!funding?.bankTransfer,
    dynamicAccount: false,
    coupon: false,
    online: !funding?.bankTransfer,
  };
  const feeAmountKobo = funding?.fee?.amountKobo ?? 0;
  const feeEnabled = !!funding?.fee?.enabled && feeAmountKobo > 0;
  const feeChargeLabel = feeEnabled ? ` (${formatNaira(feeAmountKobo)} charge)` : "";

  const options: Array<{ id: MethodId; label: string }> = [];
  if (methods.bankTransfer) options.push({ id: "bank", label: `Automated Bank Transfer${feeChargeLabel}` });
  if (methods.dynamicAccount) options.push({ id: "dynamic", label: `Instant Transfer Account (no KYC)${feeChargeLabel}` });
  if (methods.coupon) options.push({ id: "coupon", label: "Fund with coupon" });
  if (methods.online) options.push({ id: "online", label: funding?.simulated ? "Simulated payment" : "Pay with card" });

  const activeMethod: MethodId | null =
    selectedMethod && options.some((o) => o.id === selectedMethod)
      ? selectedMethod
      : options[0]?.id ?? null;

  const amountKobo = Math.round(parseFloat(amountNaira || "0") * 100);
  const dynamicKobo = Math.round(parseFloat(dynamicAmount || "0") * 100);
  const dynamicFeeKobo = feeEnabled ? Math.min(dynamicKobo, feeAmountKobo) : 0;
  const dynamicNetKobo = Math.max(0, dynamicKobo - dynamicFeeKobo);
  const busy = initMutation.isPending || confirmMutation.isPending;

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
            <Plus color={theme.colors.primary} size={20} />
          </View>
          <View>
            <Text style={styles.title}>Fund Wallet</Text>
            <Text style={styles.subtitle}>Add money to your wallet</Text>
          </View>
        </View>

        {fundingQuery.isLoading ? (
          <Text style={styles.mutedText}>Loading your funding details…</Text>
        ) : fundingQuery.error ? (
          <Text style={styles.errorText}>{getMessage(fundingQuery.error)}</Text>
        ) : null}

        {funding ? (
          <>
            <Pressable
              onPress={() => setMethodOpen((v) => !v)}
              style={styles.dropdownHeader}
            >
              <Text style={styles.dropdownTitle}>Fund Wallet</Text>
              {methodOpen ? (
                <ChevronUp color={theme.colors.textMuted} size={20} />
              ) : (
                <ChevronDown color={theme.colors.textMuted} size={20} />
              )}
            </Pressable>

            {methodOpen ? (
              <>
                <View style={styles.optionsList}>
                  {options.map((opt) => {
                    const active = activeMethod === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setSelectedMethod(opt.id)}
                        style={[styles.optionRow, active && styles.optionRowActive]}
                      >
                        <Text style={[styles.optionText, active && styles.optionTextActive]}>
                          • {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                  {options.length === 0 ? (
                    <Text style={styles.mutedText}>
                      No funding method is available right now. Please contact support.
                    </Text>
                  ) : null}
                </View>

                {activeMethod === "bank" ? (
                  <>
                    {funding.bankTransfer && (funding.accounts?.length || funding.account) ? (
                      <>
                        {(funding.accounts?.length
                          ? funding.accounts
                          : funding.account
                            ? [funding.account]
                            : []
                        ).map((acct) => (
                          <View key={acct.accountNumber} style={styles.accountCard}>
                            <View style={styles.accountHeader}>
                              <View>
                                <Text style={styles.label}>Bank</Text>
                                <Text style={styles.accountBank}>{acct.bankName}</Text>
                              </View>
                              <View style={styles.providerBadge}>
                                <Text style={styles.providerBadgeText}>
                                  {funding.provider === "monnify" ? "Monnify" : funding.provider}
                                </Text>
                              </View>
                            </View>
                            <View>
                              <Text style={styles.label}>Account number</Text>
                              <View style={styles.accountNumberRow}>
                                <Text style={styles.accountNumber}>{acct.accountNumber}</Text>
                                <Pressable
                                  onPress={() => copyValue(acct.accountNumber, acct.accountNumber)}
                                  style={styles.copyButton}
                                  hitSlop={8}
                                >
                                  {copied === acct.accountNumber ? (
                                    <Check color={theme.colors.primary} size={16} />
                                  ) : (
                                    <Copy color={theme.colors.primary} size={16} />
                                  )}
                                  <Text style={styles.copyText}>
                                    {copied === acct.accountNumber ? "Copied" : "Copy"}
                                  </Text>
                                </Pressable>
                              </View>
                            </View>
                            <View>
                              <Text style={styles.label}>Account name</Text>
                              <Text style={styles.accountName}>{acct.accountName}</Text>
                            </View>
                            {feeEnabled ? (
                              <View style={styles.feeRow}>
                                <Text style={styles.feeLabel}>Platform fee (deducted from funding)</Text>
                                <Text style={styles.feeValue}>{formatNaira(feeAmountKobo)}</Text>
                              </View>
                            ) : null}
                          </View>
                        ))}
                        <View style={styles.instructionBox}>
                          {funding.instructions.map((line, index) => (
                            <Text key={index} style={styles.instructionText}>
                              • {line}
                            </Text>
                          ))}
                        </View>
                        <Text style={styles.hint}>{funding.feeNote}</Text>
                        {bankCheckMessage ? (
                          <Text style={styles.hint}>{bankCheckMessage}</Text>
                        ) : null}
                        <Button
                          title={
                            checkBankMutation.isPending
                              ? "Checking payment..."
                              : "I have sent the money"
                          }
                          onPress={() => {
                            setBankCheckMessage(null);
                            checkBankMutation.mutate();
                            invalidateWallet();
                          }}
                          disabled={checkBankMutation.isPending}
                          loading={checkBankMutation.isPending}
                          variant="outline"
                        />
                      </>
                    ) : (
                      <View style={styles.kycCard}>
                        <Text style={styles.kycTitle}>Verify to generate account</Text>
                        <Text style={styles.kycText}>
                          You do not have a reserved account yet. Verify your identity through KYC to generate your static account.
                        </Text>
                        <Button title="Go to KYC tab" onPress={() => router.push("/(tabs)/kyc" as any)} />
                      </View>
                    )}
                  </>
                ) : null}

                {activeMethod === "dynamic" ? (
                  <>
                    {dynamicResult ? (
                      <View style={styles.accountCard}>
                        <View style={styles.accountHeader}>
                          <View>
                            <Text style={styles.label}>Bank</Text>
                            <Text style={styles.accountBank}>{dynamicResult.bankName}</Text>
                          </View>
                          <View style={styles.providerBadge}>
                            <Text style={styles.providerBadgeText}>Monnify</Text>
                          </View>
                        </View>
                        <View>
                          <Text style={styles.label}>Account number</Text>
                          <View style={styles.accountNumberRow}>
                            <Text style={styles.accountNumber}>{dynamicResult.accountNumber}</Text>
                            <Pressable
                              onPress={() => copyValue(dynamicResult.accountNumber, "dynamic-account")}
                              style={styles.copyButton}
                              hitSlop={8}
                            >
                              {copied === "dynamic-account" ? (
                                <Check color={theme.colors.primary} size={16} />
                              ) : (
                                <Copy color={theme.colors.primary} size={16} />
                              )}
                              <Text style={styles.copyText}>
                                {copied === "dynamic-account" ? "Copied" : "Copy"}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                        <View>
                          <Text style={styles.label}>Account name</Text>
                          <Text style={styles.accountName}>{dynamicResult.accountName}</Text>
                        </View>
                        <View style={styles.instructionBox}>
                          <Text style={styles.instructionText}>
                            Send exactly {formatNaira(dynamicResult.amount)}
                          </Text>
                          <Text style={styles.instructionText}>
                            Wallet gets {formatNaira(dynamicResult.creditedAmount)}
                            {dynamicResult.feeKobo > 0
                              ? ` (fee ${formatNaira(dynamicResult.feeKobo)})`
                              : ""}
                          </Text>
                          {dynamicResult.expiresOn ? (
                            <Text style={styles.instructionText}>
                              Expires at{" "}
                              {new Date(dynamicResult.expiresOn).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </Text>
                          ) : null}
                        </View>
                        {dynamicCheck ? (
                          <Text
                            style={{
                              fontSize: 13,
                              color:
                                dynamicCheck.status === "credited"
                                  ? theme.colors.success
                                  : dynamicCheck.status === "failed"
                                    ? theme.colors.danger
                                    : theme.colors.textMuted,
                            }}
                          >
                            {dynamicCheck.message}
                          </Text>
                        ) : null}
                        <Button
                          title={
                            checkDynamicMutation.isPending
                              ? "Checking payment..."
                              : "I have sent the money"
                          }
                          onPress={() => {
                            if (!dynamicResult) return;
                            setAutoChecking(true);
                            setAutoCheckStartedAt(Date.now());
                            checkDynamic(dynamicResult.reference);
                            invalidateWallet();
                          }}
                          disabled={checkDynamicMutation.isPending}
                          loading={checkDynamicMutation.isPending}
                          variant="outline"
                        />
                        <Button
                          title="Generate another"
                          onPress={() => {
                            setDynamicResult(null);
                            setDynamicCheck(null);
                            setAutoChecking(false);
                            setAutoCheckStartedAt(null);
                            setDynamicAmount("");
                          }}
                          variant="outline"
                        />
                      </View>
                    ) : (
                      <>
                        <Text style={styles.label}>Amount to send (₦)</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="1000"
                          placeholderTextColor="#475569"
                          keyboardType="decimal-pad"
                          value={dynamicAmount}
                          onChangeText={setDynamicAmount}
                        />
                        <View style={styles.quickRow}>
                          {QUICK_AMOUNTS.map((kobo) => (
                            <Pressable
                              key={kobo}
                              style={styles.quickChip}
                              onPress={() => setDynamicAmount(String(kobo / 100))}
                            >
                              <Text style={styles.quickText}>{formatNaira(kobo).replace(".00", "")}</Text>
                            </Pressable>
                          ))}
                        </View>
                        {dynamicKobo > 0 ? (
                          <Text style={styles.hint}>
                            You send {formatNaira(dynamicKobo)}
                            {feeEnabled ? ` · Fee ${formatNaira(dynamicFeeKobo)}` : ""} · Wallet gets{" "}
                            {formatNaira(dynamicNetKobo)}
                          </Text>
                        ) : null}
                        {error ? <Text style={styles.errorText}>{error}</Text> : null}
                        <Button
                          title="Generate account number"
                          onPress={() => {
                            setError(null);
                            dynamicMutation.mutate();
                          }}
                          disabled={
                            dynamicMutation.isPending ||
                            dynamicKobo < 100_00 ||
                            (feeEnabled && dynamicNetKobo <= 0)
                          }
                          loading={dynamicMutation.isPending}
                        />
                        <Text style={styles.hint}>{funding.feeNote}</Text>
                      </>
                    )}
                  </>
                ) : null}

                {activeMethod === "coupon" ? (
                  <>
                    <Text style={styles.label}>Coupon code</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="SRK-XXXX-XXXX"
                      placeholderTextColor="#475569"
                      autoCapitalize="characters"
                      value={couponCode}
                      onChangeText={(v) => setCouponCode(v.toUpperCase())}
                    />
                    <Text style={styles.hint}>
                      Enter a coupon code created for you by an admin. Only active coupons work.
                    </Text>
                    {couponError ? <Text style={styles.errorText}>{couponError}</Text> : null}
                    <Button
                      title="Apply coupon"
                      onPress={() => {
                        setCouponError(null);
                        couponMutation.mutate();
                      }}
                      disabled={couponMutation.isPending || couponCode.trim().length < 4}
                      loading={couponMutation.isPending}
                    />
                  </>
                ) : null}

                {activeMethod === "online" ? (
                  <>
                    {pending ? (
                      <View style={styles.pendingCard}>
                        <Text style={styles.pendingTitle}>Waiting for payment…</Text>
                        <Text style={styles.pendingText}>
                          Complete the payment in the Paystack window. Your balance updates automatically
                          once it goes through.
                        </Text>
                        <Button
                          title="I've completed the payment"
                          onPress={() => invalidateWallet()}
                          variant="outline"
                          style={{ marginTop: 10 }}
                        />
                      </View>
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

                    {error ? <Text style={styles.errorText}>{error}</Text> : null}

                    <Button
                      title={funding.simulated ? "Simulate payment" : "Fund Wallet"}
                      onPress={() => {
                        setError(null);
                        initMutation.mutate();
                      }}
                      disabled={amountKobo < 100_00 || busy}
                      loading={busy}
                      style={{ marginTop: 10 }}
                    />
                    <Text style={styles.hint}>
                      Minimum {formatNaira(100_00)}. {funding.feeNote}
                    </Text>
                  </>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function getMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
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
  dropdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  dropdownTitle: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  optionsList: {
    gap: 8,
  },
  optionRow: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.card,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  optionRowActive: {
    borderColor: theme.colors.primary,
    backgroundColor: "rgba(52,211,153,0.12)",
  },
  optionText: {
    color: theme.colors.textMuted,
    fontSize: 14,
    fontWeight: "600",
  },
  optionTextActive: {
    color: theme.colors.text,
  },
  label: {
    color: theme.colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 6,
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
  pendingCard: {
    backgroundColor: theme.colors.warningBg,
    borderColor: theme.colors.warningBorder,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 16,
    gap: 6,
  },
  pendingTitle: {
    color: theme.colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  pendingText: {
    color: theme.colors.textMuted,
    fontSize: 13,
  },
  accountCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 16,
    gap: 10,
  },
  accountHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  accountBank: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  providerBadge: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  providerBadgeText: {
    color: theme.colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  accountNumberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  accountNumber: {
    color: theme.colors.text,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  copyButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  copyText: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  accountName: {
    color: theme.colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  feeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.35)",
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  feeLabel: {
    color: "#fbbf24",
    fontSize: 12,
    fontWeight: "600",
  },
  feeValue: {
    color: "#fbbf24",
    fontSize: 12,
    fontWeight: "800",
  },
  instructionBox: {
    backgroundColor: "rgba(148, 163, 184, 0.08)",
    borderRadius: theme.radius.md,
    padding: 12,
    gap: 4,
  },
  instructionText: {
    color: theme.colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  mutedText: {
    color: theme.colors.textMuted,
    fontSize: 13,
  },
  kycCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 16,
    gap: 8,
  },
  kycTitle: {
    color: theme.colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  kycText: {
    color: theme.colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  errorText: {
    color: "#f87171",
    fontSize: 13,
  },
  hint: {
    color: theme.colors.textFaint,
    fontSize: 12,
  },
});
