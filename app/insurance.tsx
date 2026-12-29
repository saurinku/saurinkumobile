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
import { Car, FileBadge, ArrowLeft } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Screen, Card } from "@/components/ui";
import { api, getApiError } from "@/lib/api";
import { useServiceVisible, useWallet } from "@/lib/queries";
import { ServiceUnavailable } from "@/components/service-unavailable";
import { generateIdempotencyKey, formatNaira } from "@/lib/utils";
import { theme } from "@/constants/theme";

interface InsuranceOption {
  id: string;
  productCode: string;
  variationCode: string;
  name: string;
  sellingPrice: number; // kobo
}

interface CodeOption {
  code: string;
  name: string;
}

interface VehicleOptions {
  colors: CodeOption[];
  engineCapacities: CodeOption[];
  states: CodeOption[];
  lgas: CodeOption[];
  brands: CodeOption[];
  models: CodeOption[];
}

const EMPTY_OPTIONS: VehicleOptions = { colors: [], engineCapacities: [], states: [], lgas: [], brands: [], models: [] };

export default function InsuranceScreen() {
  const visible = useServiceVisible("INSURANCE");
  if (!visible) return <ServiceUnavailable name="Insurance" />;
  return <InsuranceScreenInner />;
}

function InsuranceScreenInner() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const wallet = useWallet();

  const [options, setOptions] = useState<InsuranceOption[] | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [selected, setSelected] = useState<InsuranceOption | null>(null);
  const [vehicle, setVehicle] = useState<VehicleOptions>(EMPTY_OPTIONS);
  const [stateCode, setStateCode] = useState("");
  const [form, setForm] = useState({
    plateNumber: "",
    insuredName: "",
    chassisNumber: "",
    engineCapacity: "",
    vehicleMake: "",
    vehicleModel: "",
    vehicleColor: "",
    yearOfMake: "",
    lgaCode: "",
    phoneNumber: "",
    pin: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ reference: string; certUrl?: string | null } | null>(null);

  const set = (key: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [key]: v }));

  // Insurance options + vehicle reference lists
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [optData, vehData] = await Promise.all([
          api.get<{ data: InsuranceOption[] }>("/insurance/options"),
          api.get<{ data: VehicleOptions }>("/insurance/vehicle-options"),
        ]);
        if (!alive) return;
        setOptions(optData.data);
        setVehicle(vehData.data);
      } catch (e) {
        if (alive) setOptionsError(getApiError(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // LGAs depend on the selected state — fetch on demand
  useEffect(() => {
    if (!stateCode) return;
    let alive = true;
    (async () => {
      try {
        const res = await api.get<{ data: VehicleOptions }>(
          `/insurance/vehicle-options?stateCode=${encodeURIComponent(stateCode)}`
        );
        if (alive && res.data?.lgas) setVehicle((v) => ({ ...v, lgas: res.data.lgas }));
      } catch {
        // LGAs are optional UX sugar — silently continue
      }
    })();
    return () => {
      alive = false;
    };
  }, [stateCode]);

  const total = selected?.sellingPrice ?? 0;
  const availableKobo = wallet.data !== undefined ? Number(wallet.data.available ?? 0) : null;
  const insufficientBalance =
    Number.isFinite(total) &&
    total > 0 &&
    availableKobo !== null &&
    availableKobo < total;
  const canSubmit = useMemo(
    () =>
      !!selected &&
      form.plateNumber.length >= 2 &&
      form.insuredName.length >= 2 &&
      form.chassisNumber.length >= 5 &&
      !!form.engineCapacity &&
      !!form.vehicleMake &&
      !!form.vehicleModel &&
      !!form.vehicleColor &&
      /^\d{4}$/.test(form.yearOfMake) &&
      !!stateCode &&
      !!form.lgaCode &&
      form.phoneNumber.trim().length >= 10 &&
      form.pin.length === 4 &&
      !insufficientBalance,
    [selected, form, stateCode, insufficientBalance]
  );

  async function submit() {
    if (!selected || !canSubmit) return;
    setError(null);
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        productCode: selected.productCode,
        variationCode: selected.variationCode,
        plateNumber: form.plateNumber.trim().toUpperCase(),
        insuredName: form.insuredName.trim(),
        chassisNumber: form.chassisNumber.trim(),
        engineCapacity: form.engineCapacity,
        vehicleMake: form.vehicleMake,
        vehicleModel: form.vehicleModel,
        vehicleColor: form.vehicleColor,
        yearOfMake: form.yearOfMake,
        stateCode: stateCode,
        lgaCode: form.lgaCode,
        phoneNumber: form.phoneNumber.trim(),
        pin: form.pin,
      };
      const res = await api.post<{ success: boolean; data?: { status?: string; transaction?: { internalReference?: string; failureReason?: string | null; metadata?: { certUrl?: string } } } }>(
        "/insurance/purchase",
        body,
        generateIdempotencyKey()
      );
      const status = res.data?.status;
      if (status === "success" || status === "existing") {
        setSuccess({
          reference: res.data?.transaction?.internalReference ?? "",
          certUrl: res.data?.transaction?.metadata?.certUrl,
        });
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

  if (success) {
    return (
      <Screen style={styles.screen}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.successWrap}>
            <View style={styles.successIcon}>
              <Car color={theme.colors.primary} size={40} />
            </View>
            <Text style={styles.successTitle}>Insurance Purchased!</Text>
            <Text style={styles.successSub}>Your third-party motor insurance is active.</Text>
          </View>
          <Card style={{ padding: 16, gap: 10 }}>
            {success.certUrl ? (
              <Pressable style={styles.certButton} onPress={() => router.replace("/(tabs)/home")}>
                <FileBadge color={theme.colors.primary} size={18} />
                <Text style={styles.certButtonText}>Certificate ready — check transaction details</Text>
              </Pressable>
            ) : null}
            <Text style={styles.refText}>Ref: {success.reference}</Text>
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
            <Car color="#fb923c" size={22} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Insurance</Text>
            <Text style={styles.subtitle}>Third-party motor insurance</Text>
          </View>
        </View>

        {optionsError ? <Text style={styles.errorText}>{optionsError}</Text> : null}
        {!options && !optionsError ? <ActivityIndicator color={theme.colors.primary} /> : null}

        {options?.map((o) => {
          const active = selected?.id === o.id;
          return (
            <Pressable
              key={o.id}
              onPress={() => setSelected(o)}
              style={[styles.productRow, active && styles.productRowActive]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.productName}>{o.name}</Text>
                <Text style={styles.productPrice}>{formatNaira(o.sellingPrice)}</Text>
              </View>
              <View style={[styles.radio, active && styles.radioActive]} />
            </Pressable>
          );
        })}

        <Text style={styles.label}>Plate number</Text>
        <TextInput
          style={[styles.input, { textTransform: "uppercase" }]}
          placeholder="e.g. ABC123XY"
          placeholderTextColor={theme.colors.textFaint}
          autoCapitalize="characters"
          value={form.plateNumber}
          onChangeText={set("plateNumber")}
        />

        <Text style={styles.label}>Owner's full name</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. John Okafor"
          placeholderTextColor={theme.colors.textFaint}
          value={form.insuredName}
          onChangeText={set("insuredName")}
        />

        <Text style={styles.label}>Chassis number</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. JH4KA7561PC008269"
          placeholderTextColor={theme.colors.textFaint}
          autoCapitalize="characters"
          value={form.chassisNumber}
          onChangeText={set("chassisNumber")}
        />

        <Text style={styles.label}>Year of make</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 2019"
          placeholderTextColor={theme.colors.textFaint}
          keyboardType="number-pad"
          maxLength={4}
          value={form.yearOfMake}
          onChangeText={set("yearOfMake")}
        />

        <Text style={styles.label}>Engine capacity</Text>
        <View style={styles.chipRow}>
          {vehicle.engineCapacities.map((c) => (
            <Pressable
              key={c.code}
              onPress={() => set("engineCapacity")(c.code)}
              style={[styles.chip, form.engineCapacity === c.code && styles.chipActive]}
            >
              <Text style={[styles.chipText, form.engineCapacity === c.code && styles.chipTextActive]}>{c.name}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Vehicle color</Text>
        <View style={styles.chipRow}>
          {vehicle.colors.map((c) => (
            <Pressable
              key={c.code}
              onPress={() => set("vehicleColor")(c.code)}
              style={[styles.chip, form.vehicleColor === c.code && styles.chipActive]}
            >
              <Text style={[styles.chipText, form.vehicleColor === c.code && styles.chipTextActive]}>{c.name}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Vehicle make</Text>
        <View style={styles.chipRow}>
          {vehicle.brands.map((c) => (
            <Pressable
              key={c.code}
              onPress={() => set("vehicleMake")(c.code)}
              style={[styles.chip, form.vehicleMake === c.code && styles.chipActive]}
            >
              <Text style={[styles.chipText, form.vehicleMake === c.code && styles.chipTextActive]}>{c.name}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Model</Text>
        <View style={styles.chipRow}>
          {vehicle.models.map((c) => (
            <Pressable
              key={c.code}
              onPress={() => set("vehicleModel")(c.code)}
              style={[styles.chip, form.vehicleModel === c.code && styles.chipActive]}
            >
              <Text style={[styles.chipText, form.vehicleModel === c.code && styles.chipTextActive]}>{c.name}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>State</Text>
        <View style={styles.chipRow}>
          {vehicle.states.map((c) => (
            <Pressable
              key={c.code}
              onPress={() => {
                setStateCode(c.code);
                set("lgaCode")("");
              }}
              style={[styles.chip, stateCode === c.code && styles.chipActive]}
            >
              <Text style={[styles.chipText, stateCode === c.code && styles.chipTextActive]}>{c.name}</Text>
            </Pressable>
          ))}
        </View>

        {stateCode ? (
          <>
            <Text style={styles.label}>LGA</Text>
            <View style={styles.chipRow}>
              {vehicle.lgas.map((c) => (
                <Pressable
                  key={c.code}
                  onPress={() => set("lgaCode")(c.code)}
                  style={[styles.chip, form.lgaCode === c.code && styles.chipActive]}
                >
                  <Text style={[styles.chipText, form.lgaCode === c.code && styles.chipTextActive]}>{c.name}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        <Text style={styles.label}>Phone number</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 08012345678"
          placeholderTextColor={theme.colors.textFaint}
          keyboardType="phone-pad"
          value={form.phoneNumber}
          onChangeText={set("phoneNumber")}
        />

        <Text style={styles.label}>Transaction PIN</Text>
        <TextInput
          style={styles.input}
          placeholder="••••"
          placeholderTextColor={theme.colors.textFaint}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={4}
          value={form.pin}
          onChangeText={(t) => set("pin")(t.replace(/[^0-9]/g, ""))}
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
          style={[styles.primaryButton, (!canSubmit || submitting) && styles.primaryButtonDisabled]}
          onPress={submit}
          disabled={!canSubmit || submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#04140f" />
          ) : (
            <Text style={styles.primaryButtonText}>
              Buy Insurance {total > 0 ? `— ${formatNaira(total)}` : ""}
            </Text>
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
    backgroundColor: "rgba(251, 146, 60, 0.12)",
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
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: theme.colors.border },
  radioActive: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primary },
  label: { color: theme.colors.textMuted, fontSize: 13, marginTop: 6 },
  input: {
    backgroundColor: theme.colors.card, borderColor: theme.colors.border, borderWidth: 1,
    borderRadius: theme.radius.md, paddingHorizontal: 14, paddingVertical: 12,
    color: theme.colors.text, fontSize: 15,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderColor: theme.colors.border, borderWidth: 1, borderRadius: 999,
    paddingHorizontal: 12, paddingVertical: 6, backgroundColor: theme.colors.card,
  },
  chipActive: { borderColor: theme.colors.primary, backgroundColor: "rgba(52, 211, 153, 0.12)" },
  chipText: { color: theme.colors.text, fontSize: 12 },
  chipTextActive: { color: theme.colors.primary, fontWeight: "700" },
  errorText: { color: theme.colors.warning, fontSize: 13 },
  primaryButton: {
    backgroundColor: theme.colors.primary, borderRadius: theme.radius.lg,
    paddingVertical: 15, alignItems: "center", justifyContent: "center", marginTop: 10,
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
  certButton: {
    flexDirection: "row", alignItems: "center", gap: 8,
    borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, padding: 12,
  },
  certButtonText: { color: theme.colors.text, fontSize: 13, flex: 1 },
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
