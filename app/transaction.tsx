import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, Copy, Check, Zap } from "lucide-react-native";
import * as Clipboard from "expo-clipboard";

import { Screen, Card, StatusBadge, ErrorBanner } from "@/components/ui";
import { SERVICE_META } from "@/app/(tabs)/home";
import { useTransaction } from "@/lib/queries";
import { getApiError } from "@/lib/api";
import { formatNaira, formatDate } from "@/lib/utils";
import { theme } from "@/constants/theme";

function CopyRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);

  return (
    <Pressable
      onPress={async () => {
        await Clipboard.setStringAsync(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      style={styles.detailRow}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={[styles.detailValue, mono && styles.mono]} selectable>
          {value}
        </Text>
      </View>
      {copied ? (
        <Check size={15} color={theme.colors.success} />
      ) : (
        <Copy size={15} color={theme.colors.textFaint} />
      )}
    </Pressable>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

export default function TransactionScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const tx = useTransaction(id);

  if (tx.isLoading) {
    return (
      <Screen style={styles.screen}>
        <View style={[styles.centerWrap, { paddingTop: insets.top }]}>
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      </Screen>
    );
  }

  if (tx.isError || !tx.data) {
    return (
      <Screen style={styles.screen}>
        <ScrollView
          contentContainerStyle={{
            paddingTop: insets.top + 8,
            paddingBottom: insets.bottom + 32,
            paddingHorizontal: 20,
            gap: 14,
          }}
        >
          <View style={styles.header}>
            <Pressable onPress={() => router.back()} hitSlop={8} style={styles.backButton}>
              <ChevronLeft color={theme.colors.text} size={24} />
            </Pressable>
            <Text style={styles.title}>Transaction</Text>
          </View>
          <ErrorBanner message={getApiError(tx.error)} />
        </ScrollView>
      </Screen>
    );
  }

  const t = tx.data;
  const meta = SERVICE_META[t.serviceType] ?? { label: t.serviceType, icon: Zap, color: "#94a3b8" };
  const m = (t.metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);

  const token = str(m.token);
  const units = str(m.units);
  const planName = str(m.planName) ?? str(m.plan);
  const recipient =
    str(m.phoneNumber) ?? str(m.smartcardNumber) ?? str(m.meterNumber) ?? null;

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 32,
          paddingHorizontal: 20,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={8} style={styles.backButton}>
            <ChevronLeft color={theme.colors.text} size={24} />
          </Pressable>
          <Text style={styles.title}>Transaction</Text>
        </View>

        {/* Headline */}
        <Card style={styles.headlineCard}>
          <View style={[styles.serviceIcon, { backgroundColor: `${meta.color}1a` }]}>
            <meta.icon color={meta.color} size={22} />
          </View>
          <Text style={styles.headlineService}>{meta.label}</Text>
          <Text style={[styles.headlineAmount, { color: theme.colors.text }]}>
            -{formatNaira(t.totalAmount ?? t.amount ?? 0)}
          </Text>
          <StatusBadge status={t.status} />
          {t.failureReason ? (
            <Text style={styles.failureText}>{t.failureReason}</Text>
          ) : null}
        </Card>

        {/* Prepaid token */}
        {token ? (
          <View style={styles.tokenCard}>
            <Text style={styles.tokenLabel}>PREPAID TOKEN</Text>
            <Text style={styles.tokenValue} selectable>
              {token}
            </Text>
            {units ? <Text style={styles.tokenUnits}>{units} units</Text> : null}
          </View>
        ) : null}

        {/* Details */}
        <Card style={styles.detailsCard}>
          {recipient ? <Row label="Recipient" value={recipient} /> : null}
          {planName ? <Row label="Plan" value={planName} /> : null}
          <Row label="Amount" value={formatNaira(t.amount ?? 0)} />
          {t.fee > 0 ? <Row label="Fee" value={formatNaira(t.fee)} /> : null}
          {t.discount > 0 ? <Row label="Discount" value={`-${formatNaira(t.discount)}`} /> : null}
          <Row label="Total debited" value={formatNaira(t.totalAmount ?? t.amount ?? 0)} />
          <View style={styles.divider} />
          <CopyRow label="Reference" value={t.internalReference ?? t.id} mono />
          <Row label="Date" value={formatDate(t.createdAt)} />
          {t.completedAt ? <Row label="Completed" value={formatDate(t.completedAt)} /> : null}
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background },
  centerWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    color: theme.colors.textMuted,
    fontSize: 14,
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
  title: {
    color: theme.colors.text,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  headlineCard: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 24,
  },
  serviceIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  headlineService: {
    color: theme.colors.textMuted,
    fontSize: 14,
    fontWeight: "600",
  },
  headlineAmount: {
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -1,
  },
  failureText: {
    color: theme.colors.warning,
    fontSize: 13,
    textAlign: "center",
    marginTop: 4,
  },
  tokenCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.primary,
    borderWidth: 1,
    borderRadius: theme.radius.xl,
    padding: 18,
    alignItems: "center",
    gap: 4,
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
  detailsCard: {
    padding: 4,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  detailLabel: {
    color: theme.colors.textFaint,
    fontSize: 12,
    marginBottom: 2,
  },
  detailValue: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: "600",
    flexShrink: 1,
  },
  mono: {
    fontFamily: "monospace",
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginHorizontal: 14,
    marginVertical: 2,
  },
});
