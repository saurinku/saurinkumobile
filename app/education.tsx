import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { GraduationCap, KeyRound, ArrowLeft } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Screen, Card } from "@/components/ui";
import { api, getApiError } from "@/lib/api";
import { useServiceVisible, useWallet } from "@/lib/queries";
import { ServiceUnavailable } from "@/components/service-unavailable";
import { generateIdempotencyKey } from "@/lib/utils";
import { formatNaira } from "@/lib/utils";
import { theme } from "@/constants/theme";

interface EducationProduct {
  id: string;
  productCode: string;
  variationCode: string;
  name: string;
  sellingPrice: number; // kobo
}

interface PurchaseResult {
  success: boolean;
  data?: {
    status?: string;
    transaction?: {
      internalReference?: string;
      failureReason?: string | null;
      metadata?: {
        cards?: Array<{ serial?: string | null; pin?: string | null }>;
        pin?: string | null;
        purchasedCode?: string | null;
      };
    };
  };
}

export default function EducationScreen() {
  const visible = useServiceVisible("EDUCATION");
  if (!visible) return <ServiceUnavailable name="Education (WAEC)" />;
  return <EducationScreenInner />;
}

function EducationScreenInner() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const wallet = useWallet();

  const [products, setProducts] = useState<EducationProduct[] | null>(null);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [selected, setSelected] = useState<EducationProduct | null>(null);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<NonNullable<PurchaseResult["data"]> | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await api.get<{ data: EducationProduct[] }>("/education/products");
        if (alive) setProducts(data.data);
      } catch (e) {
        if (alive) setProductsError(getApiError(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const total = useMemo(
    () => (selected ? selected.sellingPrice * Math.max(1, parseInt(quantity || "1", 10)) : 0),
    [selected, quantity]
  );
  const availableKobo = wallet.data !== undefined ? Number(wallet.data.available ?? 0) : null;
  const insufficientBalance =
    Number.isFinite(total) &&
    total > 0 &&
    availableKobo !== null &&
    availableKobo < total;

  async function submit() {
    if (!selected) return;
    setError(null);
    if (pin.length !== 4) {
      setError("Enter your 4-digit transaction PIN");
      return;
    }
    if (phoneNumber.trim().length < 10) {
      setError("Enter the recipient's phone number");
      return;
    }
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        productCode: selected.productCode,
        variationCode: selected.variationCode,
        phoneNumber: phoneNumber.trim(),
        pin,
      };
      const q = parseInt(quantity || "1", 10);
      if (q > 1) body.quantity = q;

      const res = await api.post<PurchaseResult>(
        "/education/purchase",
        body,
        generateIdempotencyKey()
      );
      const status = res.data?.status;
      if (status === "success" || status === "existing") {
        setResult(res.data ?? null);
      } else if (status === "failed") {
        setError(
          res.data?.transaction?.failureReason ||
            "The provider rejected this purchase. Your wallet has been refunded."
        );
      } else {
        setError("We couldn't confirm the outcome. It will be resolved shortly — you won't be double-charged.");
      }
    } catch (e) {
      setError(getApiError(e));
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    const meta = result.transaction?.metadata ?? {};
    const cards = meta.cards ?? [];
    return (
      <Screen style={styles.screen}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.successWrap}>
            <View style={styles.successIcon}>
              <GraduationCap color={theme.colors.primary} size={40} />
            </View>
            <Text style={styles.successTitle}>Purchase Successful!</Text>
            <Text style={styles.successSub}>Keep these PIN(s) safe.</Text>
          </View>
          <Card style={{ padding: 16, gap: 10 }}>
            {cards.length > 0 ? (
              cards.map((c, i) => (
                <View key={i} style={styles.pinCard}>
                  {c.serial ? <Text style={styles.pinSerial}>Serial: {c.serial}</Text> : null}
                  <Text style={styles.pinLabel}>PIN</Text>
                  <Text style={styles.pinValue}>{c.pin}</Text>
                </View>
              ))
            ) : meta.pin ? (
              <View style={styles.pinCard}>
                <Text style={styles.pinLabel}>PIN</Text>
                <Text style={styles.pinValue}>{meta.pin}</Text>
              </View>
            ) : meta.purchasedCode ? (
              <Text style={styles.pinValue}>{String(meta.purchasedCode)}</Text>
            ) : null}
            <Text style={styles.refText}>Ref: {result.transaction?.internalReference}</Text>
          </Card>
          <Pressable style={styles.primaryButton} onPress={() => router.replace("/(tabs)/home")}>
            <Text style={styles.primaryButtonText}>Done</Text>
          </Pressable>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft color={theme.colors.text} size={22} />
          </Pressable>
          <View style={styles.headerIcon}>
            <GraduationCap color="#a78bfa" size={22} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Education</Text>
            <Text style={styles.subtitle}>WAEC result checker PINs</Text>
          </View>
        </View>

        {productsError ? <Text style={styles.errorText}>{productsError}</Text> : null}
        {!products && !productsError ? <ActivityIndicator color={theme.colors.primary} /> : null}

        {products?.map((p) => {
          const active = selected?.id === p.id;
          return (
            <Pressable
              key={p.id}
              onPress={() => setSelected(p)}
              style={[styles.productRow, active && styles.productRowActive]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.productName}>{p.name}</Text>
                <Text style={styles.productPrice}>{formatNaira(p.sellingPrice)}</Text>
              </View>
              <View style={[styles.radio, active && styles.radioActive]} />
            </Pressable>
          );
        })}

        <Text style={styles.label}>Recipient phone number</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 08012345678"
          placeholderTextColor={theme.colors.textFaint}
          keyboardType="phone-pad"
          value={phoneNumber}
          onChangeText={setPhoneNumber}
        />

        <Text style={styles.label}>Quantity</Text>
        <TextInput
          style={styles.input}
          placeholder="1"
          placeholderTextColor={theme.colors.textFaint}
          keyboardType="number-pad"
          value={quantity}
          onChangeText={(t) => setQuantity(t.replace(/[^0-9]/g, ""))}
          maxLength={2}
        />

        <Text style={styles.label}>Transaction PIN</Text>
        <TextInput
          style={styles.input}
          placeholder="••••"
          placeholderTextColor={theme.colors.textFaint}
          keyboardType="number-pad"
          secureTextEntry
          value={pin}
          onChangeText={(t) => setPin(t.replace(/[^0-9]/g, ""))}
          maxLength={4}
        />

        {insufficientBalance && (
          <Text style={styles.lowBalance}>
            Low balance ({formatNaira(availableKobo ?? 0)}).{" "}
            <Text style={styles.addMoney} onPress={() => router.push("/fund-wallet")}>
              Add money
            </Text>
          </Text>
        )}

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <Pressable
          style={[styles.primaryButton, (!selected || submitting || insufficientBalance) && styles.primaryButtonDisabled]}
          onPress={submit}
          disabled={!selected || submitting || insufficientBalance}
        >
          {submitting ? (
            <ActivityIndicator color="#04140f" />
          ) : (
            <>
              <KeyRound color="#04140f" size={18} />
              <Text style={styles.primaryButtonText}>
                Buy {total > 0 ? formatNaira(total) : "PIN"}
              </Text>
            </>
          )}
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background },
  content: { paddingHorizontal: 20, gap: 12 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 },
  backButton: {
    width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center",
    backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border,
  },
  headerIcon: {
    width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(167, 139, 250, 0.12)",
  },
  title: { color: theme.colors.text, fontSize: 20, fontWeight: "800" },
  subtitle: { color: theme.colors.textMuted, fontSize: 13 },
  productRow: {
    flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.card,
    borderColor: theme.colors.border, borderWidth: 1, borderRadius: theme.radius.lg,
    padding: 14, gap: 12,
  },
  productRowActive: { borderColor: theme.colors.primary, borderWidth: 2 },
  productName: { color: theme.colors.text, fontSize: 14, fontWeight: "600" },
  productPrice: { color: theme.colors.textMuted, fontSize: 13, marginTop: 2 },
  radio: {
    width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: theme.colors.border,
  },
  radioActive: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primary },
  label: { color: theme.colors.textMuted, fontSize: 13, marginTop: 6 },
  input: {
    backgroundColor: theme.colors.card, borderColor: theme.colors.border, borderWidth: 1,
    borderRadius: theme.radius.md, paddingHorizontal: 14, paddingVertical: 12,
    color: theme.colors.text, fontSize: 15,
  },
  errorText: { color: theme.colors.warning, fontSize: 13 },
  primaryButton: {
    backgroundColor: theme.colors.primary, borderRadius: theme.radius.lg,
    paddingVertical: 15, alignItems: "center", justifyContent: "center",
    flexDirection: "row", gap: 8, marginTop: 10,
  },
  primaryButtonDisabled: { opacity: 0.5 },
  primaryButtonText: { color: "#04140f", fontSize: 15, fontWeight: "800" },
  successWrap: { alignItems: "center", marginVertical: 18, gap: 6 },
  successIcon: {
    width: 80, height: 80, borderRadius: 28, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(52, 211, 153, 0.12)",
  },
  successTitle: { color: theme.colors.text, fontSize: 22, fontWeight: "800" },
  successSub: { color: theme.colors.textMuted, fontSize: 14 },
  pinCard: {
    borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, padding: 12,
  },
  pinSerial: { color: theme.colors.textMuted, fontSize: 12 },
  pinLabel: { color: theme.colors.textFaint, fontSize: 11, fontWeight: "700", letterSpacing: 1, marginTop: 4 },
  pinValue: { color: theme.colors.text, fontSize: 18, fontWeight: "800", fontFamily: "monospace" },
  refText: { color: theme.colors.textMuted, fontSize: 12 },
  lowBalance: {
    color: theme.colors.danger,
    fontSize: 13,
    fontWeight: "600",
  },
  addMoney: {
    textDecorationLine: "underline",
  },
});
