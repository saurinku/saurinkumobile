import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Pressable } from "react-native";
import { ArrowDownLeft, ArrowUpRight, Plus } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Link } from "expo-router";

import { Screen, EmptyState } from "@/components/ui";
import { api } from "@/lib/api";
import { isSessionActive } from "@/lib/session-event";
import { useWallet } from "@/lib/queries";
import { formatNaira, formatDate } from "@/lib/utils";
import { theme } from "@/constants/theme";

interface LedgerEntry {
  id: string;
  amount: number; // kobo, always positive — `direction` carries the sign
  direction: "CREDIT" | "DEBIT";
  balanceAfter: number;
  description?: string | null;
  type: string;
  createdAt: string;
}

const PAGE_SIZE = 20;

const LEDGER_TYPE_LABELS: Record<string, string> = {
  WALLET_FUNDING: "Wallet funding",
  AIRTIME_PURCHASE: "Airtime",
  DATA_PURCHASE: "Data",
  CABLE_PAYMENT: "Cable TV",
  ELECTRICITY_PAYMENT: "Electricity",
  EDUCATION_PURCHASE: "Education",
  INSURANCE_PURCHASE: "Insurance",
  REFUND: "Refund",
  REVERSAL: "Reversal",
  COMMISSION: "Commission",
  BONUS: "Bonus",
  ADJUSTMENT: "Adjustment",
};

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const wallet = useWallet();

  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const ledger = useQuery({
    queryKey: ["wallet", "ledger", page],
    queryFn: async () => {
      const res = await api.get<{
        data: LedgerEntry[];
        meta: { total: number; page: number; limit: number; hasNext: boolean };
      }>(`/wallet/ledger?page=${page}&limit=${PAGE_SIZE}`);
      // API shape: data is a plain array with pagination in meta
      return { entries: res.data, page: res.meta.page, hasNext: res.meta.hasNext };
    },
    enabled: isSessionActive(),
  });

  // Merge each fetched page into the running list (deduped by id)
  const lastMergedPage = useRef(0);
  useEffect(() => {
    if (!ledger.data || !ledger.data.page || ledger.data.page === lastMergedPage.current) return;
    lastMergedPage.current = ledger.data.page;
    const incoming = ledger.data.entries ?? [];
    setEntries((prev) => {
      if (page === 1) return incoming;
      const seen = new Set(prev.map((e) => e.id));
      return [...prev, ...incoming.filter((e) => !seen.has(e.id))];
    });
    setHasMore(ledger.data.hasNext === true);
  }, [ledger.data, page]);

  const onRefresh = useCallback(() => {
    wallet.refetch();
    lastMergedPage.current = 0;
    setPage(1);
    setEntries([]);
    setHasMore(true);
    ledger.refetch();
  }, [wallet, ledger]);

  const loadingFirst = ledger.isLoading && page === 1;

  return (
    <Screen style={styles.screen}>
      <FlatList
        data={entries}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 32,
          paddingHorizontal: 20,
          gap: 10,
        }}
        ListHeaderComponent={
          <>
            <Text style={styles.title}>Wallet</Text>
            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>Available balance</Text>
              {wallet.isLoading ? (
                <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 10 }} />
              ) : (
                <Text style={styles.balance}>{formatNaira(wallet.data?.available ?? 0)}</Text>
              )}
              <Text style={styles.ledgerLabel}>
                Ledger balance {wallet.data ? formatNaira(wallet.data.ledger) : ""}
              </Text>
              <Link href="/fund-wallet" asChild>
                <Pressable style={({ pressed }) => [styles.fundButton, pressed && { opacity: 0.85 }]}>
                  <Plus size={16} color="#05080d" />
                  <Text style={styles.fundButtonText}>Fund Wallet</Text>
                </Pressable>
              </Link>
            </View>
            <Text style={styles.sectionTitle}>Ledger</Text>
          </>
        }
        renderItem={({ item }) => <LedgerRow entry={item} />}
        refreshControl={
          <RefreshControl
            refreshing={wallet.isFetching && !wallet.isLoading}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
          />
        }
        onEndReached={() => {
          if (hasMore && !ledger.isFetching) setPage((p) => p + 1);
        }}
        onEndReachedThreshold={0.3}
        ListFooterComponent={
          ledger.isFetching && !loadingFirst ? (
            <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 20 }} />
          ) : undefined
        }
        ListEmptyComponent={
          !loadingFirst ? (
            <EmptyState title="No ledger entries yet" subtitle="Funding and purchases will appear here" />
          ) : undefined
        }
      />
    </Screen>
  );
}

function LedgerRow({ entry }: { entry: LedgerEntry }) {
  const isCredit = entry.direction === "CREDIT";
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.icon,
          { backgroundColor: isCredit ? theme.colors.successBg : theme.colors.dangerBg },
        ]}
      >
        {isCredit ? (
          <ArrowDownLeft color={theme.colors.success} size={18} />
        ) : (
          <ArrowUpRight color={theme.colors.danger} size={18} />
        )}
      </View>
      <View style={styles.info}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {entry.description || (isCredit ? "Credit" : "Debit")}
        </Text>
        <Text style={styles.rowDate} numberOfLines={1}>
          {LEDGER_TYPE_LABELS[entry.type] ?? entry.type} · {formatDate(entry.createdAt)} · balance after{" "}
          {formatNaira(entry.balanceAfter)}
        </Text>
      </View>
      <Text style={[styles.amount, { color: isCredit ? theme.colors.success : theme.colors.text }]}>
        {isCredit ? "+" : "−"}
        {formatNaira(entry.amount)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background },
  title: {
    color: theme.colors.text,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginBottom: 14,
  },
  balanceCard: {
    backgroundColor: "#0d1f1a",
    borderColor: "rgba(52, 211, 153, 0.25)",
    borderWidth: 1,
    borderRadius: theme.radius.xl,
    padding: 22,
    marginBottom: 16,
  },
  balanceLabel: {
    color: theme.colors.textMuted,
    fontSize: 13,
    marginBottom: 8,
  },
  balance: {
    color: theme.colors.text,
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -1,
  },
  ledgerLabel: {
    color: theme.colors.textFaint,
    fontSize: 12,
    marginTop: 8,
  },
  fundButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    paddingVertical: 13,
    marginTop: 16,
  },
  fundButtonText: {
    color: "#05080d",
    fontSize: 14,
    fontWeight: "700",
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 14,
    gap: 12,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  info: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  rowDate: {
    color: theme.colors.textFaint,
    fontSize: 12,
  },
  amount: {
    fontSize: 14,
    fontWeight: "700",
  },
});
