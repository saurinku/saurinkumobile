import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Screen, StatusBadge, EmptyState } from "@/components/ui";
import { TransactionRow, SERVICE_META } from "@/app/(tabs)/home";
import { api, getApiError } from "@/lib/api";
import { isSessionActive } from "@/lib/session-event";
import { theme } from "@/constants/theme";
import type { Transaction, TransactionsPage } from "@/lib/queries";

const STATUS_FILTERS = [
  { label: "All", value: "" },
  { label: "Success", value: "SUCCESSFUL" },
  { label: "Pending", value: "PENDING" },
  { label: "Failed", value: "FAILED" },
];

const TYPE_FILTERS = [
  { label: "All types", value: "" },
  ...Object.entries(SERVICE_META).map(([value, meta]) => ({ label: meta.label, value })),
];

const PAGE_SIZE = 20;

export default function TransactionsScreen() {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<Transaction[]>([]);
  const [hasMore, setHasMore] = useState(true);

  const listQuery = useQuery({
    queryKey: ["transactions", "list", { status, serviceType, page }],
    queryFn: async (): Promise<TransactionsPage> => {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (status) params.set("status", status);
      if (serviceType) params.set("serviceType", serviceType);
      const res = await api.get<{
        data: Transaction[];
        meta: { total: number; page: number; limit: number; hasNext: boolean };
      }>(`/transactions?${params.toString()}`);
      // API shape: data is a plain array with pagination in meta
      return {
        items: res.data,
        total: res.meta.total,
        page: res.meta.page,
        limit: res.meta.limit,
        hasNext: res.meta.hasNext,
      };
    },
    enabled: isSessionActive(),
  });

  const lastMergedPage = useRef(0);
  useEffect(() => {
    if (!listQuery.data || listQuery.data.page === lastMergedPage.current) return;
    lastMergedPage.current = listQuery.data.page;
    const incoming = listQuery.data.items ?? [];
    setItems((prev) => {
      if (page === 1) return incoming;
      const seen = new Set(prev.map((t) => t.id));
      return [...prev, ...incoming.filter((t) => !seen.has(t.id))];
    });
    setHasMore(listQuery.data.hasNext === true);
  }, [listQuery.data, page]);

  // Reset pagination when filters change
  useEffect(() => {
    setPage(1);
    setItems([]);
    setHasMore(true);
    lastMergedPage.current = 0;
  }, [status, serviceType]);

  const onRefresh = useCallback(() => {
    lastMergedPage.current = 0;
    setPage(1);
    setItems([]);
    setHasMore(true);
    listQuery.refetch();
  }, [listQuery]);

  const loadingFirst = listQuery.isLoading;

  return (
    <Screen style={styles.screen}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 32,
          paddingHorizontal: 20,
          gap: 10,
        }}
        ListHeaderComponent={
          <>
            <Text style={styles.title}>Transactions</Text>
            <Text style={styles.subtitle}>Your purchase history</Text>
            <View style={styles.filtersBlock}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {STATUS_FILTERS.map((f) => (
                  <FilterChip
                    key={f.label}
                    label={f.label}
                    active={status === f.value}
                    onPress={() => setStatus(f.value)}
                  />
                ))}
              </ScrollView>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, marginTop: 8 }}
              >
                {TYPE_FILTERS.map((f) => (
                  <FilterChip
                    key={f.label}
                    label={f.label}
                    active={serviceType === f.value}
                    onPress={() => setServiceType(f.value)}
                  />
                ))}
              </ScrollView>
            </View>
            {listQuery.isError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{getApiError(listQuery.error)}</Text>
              </View>
            ) : null}
          </>
        }
        renderItem={({ item }) => <TransactionRow tx={item} />}
        refreshControl={
          <RefreshControl
            refreshing={listQuery.isFetching && !loadingFirst}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
          />
        }
        onEndReached={() => {
          if (hasMore && !listQuery.isFetching) setPage((p) => p + 1);
        }}
        onEndReachedThreshold={0.3}
        ListFooterComponent={
          listQuery.isFetching && !loadingFirst ? (
            <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 20 }} />
          ) : undefined
        }
        ListEmptyComponent={
          !loadingFirst && !listQuery.isError ? (
            <EmptyState title="No transactions found" subtitle="Try adjusting your filters" />
          ) : undefined
        }
      />
    </Screen>
  );
}

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        active && { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
      ]}
    >
      <Text style={[styles.chipText, active && { color: "#05080d" }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background },
  title: {
    color: theme.colors.text,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  subtitle: {
    color: theme.colors.textMuted,
    fontSize: 14,
    marginTop: 2,
    marginBottom: 14,
  },
  filtersBlock: { marginBottom: 4 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  chipText: {
    color: theme.colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
  },
  errorBox: {
    backgroundColor: theme.colors.dangerBg,
    borderColor: theme.colors.dangerBorder,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 8,
  },
  errorText: {
    color: "#f87171",
    fontSize: 14,
  },
});
