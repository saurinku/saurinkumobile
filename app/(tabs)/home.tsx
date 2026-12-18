import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Link, useRouter } from "expo-router";
import {
  Smartphone,
  Wifi,
  Tv,
  Zap,
  GraduationCap,
  Car,
  Plus,
  ArrowUpRight,
  TrendingUp,
  Receipt,
  Megaphone,
  AlertTriangle,
  X,
} from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Screen, Card, StatusBadge, EmptyState } from "@/components/ui";
import { useAuth } from "@/providers/auth-provider";
import {
  useWallet,
  useTransactionStats,
  useTransactions,
  useActiveAnnouncement,
  useServiceVisibility,
  dismissAnnouncement,
  type Transaction,
} from "@/lib/queries";
import { formatNaira, formatDate, initials } from "@/lib/utils";
import { theme } from "@/constants/theme";

  const QUICK_ACTIONS: Array<{
    href: string;
    label: string;
    icon: typeof Plus;
    color: string;
    service?: string;
  }> = [
    { href: "/fund-wallet", label: "Fund", icon: Plus, color: "#10b981" },
    { href: "/airtime", label: "Airtime", icon: Smartphone, color: "#34d399", service: "AIRTIME" },
    { href: "/data", label: "Data", icon: Wifi, color: "#a78bfa", service: "DATA" },
    { href: "/cable", label: "TV", icon: Tv, color: "#f59e0b", service: "CABLE" },
    { href: "/electricity", label: "Power", icon: Zap, color: "#22d3ee", service: "ELECTRICITY" },
  ];
  const MORE_ACTIONS: Array<{
    href: string;
    label: string;
    icon: typeof Plus;
    color: string;
    service?: string;
  }> = [
    { href: "/education", label: "WAEC PIN", icon: GraduationCap, color: "#8b5cf6", service: "EDUCATION" },
    { href: "/insurance", label: "Insurance", icon: Car, color: "#fb923c", service: "INSURANCE" },
  ];

const ANNOUNCEMENT_TONES: Record<
  string,
  { bg: string; border: string; accent: string; Icon: typeof Megaphone }
> = {
  PROMO: {
    bg: "rgba(16, 185, 129, 0.10)",
    border: "rgba(52, 211, 153, 0.30)",
    accent: theme.colors.primary,
    Icon: Megaphone,
  },
  INFO: {
    bg: "rgba(34, 211, 238, 0.10)",
    border: "rgba(34, 211, 238, 0.30)",
    accent: theme.colors.secondary,
    Icon: Megaphone,
  },
  WARNING: {
    bg: theme.colors.warningBg,
    border: theme.colors.warningBorder,
    accent: theme.colors.warning,
    Icon: AlertTriangle,
  },
  OUTAGE: {
    bg: theme.colors.dangerBg,
    border: theme.colors.dangerBorder,
    accent: theme.colors.danger,
    Icon: AlertTriangle,
  },
};

export default function HomeScreen() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const router = useRouter();
  const wallet = useWallet();
  const stats = useTransactionStats();
  const recent = useTransactions({ page: 1, limit: 5 });
  const serviceVisibility = useServiceVisibility();
  const quickActions = QUICK_ACTIONS.filter(
    (action) => !action.service || serviceVisibility[action.service] !== false,
  );
  const moreActions = MORE_ACTIONS.filter(
    (action) => !action.service || serviceVisibility[action.service] !== false,
  );

  // Closing hides the banner for this view; the server decides whether it
  // returns on the next load (hideAfterDismiss) or while it stays live.
  const announcement = useActiveAnnouncement();
  const [dismissedAnnouncementId, setDismissedAnnouncementId] = useState<string | null>(null);
  const activeAnnouncement =
    announcement.data && announcement.data.id !== dismissedAnnouncementId
      ? announcement.data
      : null;
  const announcementTone = activeAnnouncement
    ? (ANNOUNCEMENT_TONES[activeAnnouncement.tone] ?? ANNOUNCEMENT_TONES.INFO)
    : null;

  const refreshing =
    wallet.isFetching || stats.isFetching || recent.isFetching;

  const onRefresh = useCallback(() => {
    wallet.refetch();
    stats.refetch();
    recent.refetch();
  }, [wallet, stats, recent]);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  }, []);

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>{greeting},</Text>
            <Text style={styles.name}>{user?.firstName} {user?.lastName}</Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(user?.firstName, user?.lastName)}</Text>
          </View>
        </View>

        {/* Admin announcement */}
        {activeAnnouncement && announcementTone ? (
          <View
            style={[
              styles.announcement,
              {
                backgroundColor: announcementTone.bg,
                borderColor: announcementTone.border,
              },
            ]}
          >
            <View style={styles.announcementHeader}>
              <announcementTone.Icon color={announcementTone.accent} size={18} />
              <Text style={styles.announcementTitle}>{activeAnnouncement.title}</Text>
              <Pressable
                hitSlop={10}
                accessibilityLabel="Close announcement"
                onPress={() => {
                  setDismissedAnnouncementId(activeAnnouncement.id);
                  void dismissAnnouncement(activeAnnouncement.id).catch(() => {});
                }}
              >
                <X color={theme.colors.textMuted} size={16} />
              </Pressable>
            </View>
            <Text style={styles.announcementBody}>{activeAnnouncement.body}</Text>
            {activeAnnouncement.imageUrl ? (
              <Image
                source={{ uri: activeAnnouncement.imageUrl }}
                style={styles.announcementMedia}
                resizeMode="cover"
                accessibilityIgnoresInvertColors
              />
            ) : null}
            {!activeAnnouncement.imageUrl && activeAnnouncement.videoUrl ? (
              <Pressable
                onPress={() => {
                  const url = activeAnnouncement.videoUrl;
                  if (url) void Linking.openURL(url);
                }}
                style={({ pressed }) => [styles.announcementVideo, { opacity: pressed ? 0.7 : 1 }]}
              >
                <ArrowUpRight color={announcementTone.accent} size={14} />
                <Text style={[styles.announcementVideoText, { color: announcementTone.accent }]}>
                  Watch the video
                </Text>
              </Pressable>
            ) : null}
            {activeAnnouncement.ctaUrl && activeAnnouncement.ctaLabel ? (
              <Pressable
                onPress={() => {
                  const url = activeAnnouncement.ctaUrl as string;
                  if (/^https?:\/\//i.test(url)) void Linking.openURL(url);
                  else router.push(url as never);
                }}
                style={({ pressed }) => [
                  styles.announcementCta,
                  {
                    backgroundColor: announcementTone.accent,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text style={styles.announcementCtaText}>{activeAnnouncement.ctaLabel}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Balance card */}
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Available balance</Text>
          {wallet.isLoading ? (
            <ActivityIndicator color={theme.colors.primary} style={styles.balanceLoader} />
          ) : (
            <Text style={styles.balance}>{formatNaira(wallet.data?.available ?? 0)}</Text>
          )}
          {wallet.isError ? (
            <Text style={styles.balanceError}>Couldn&apos;t load balance — pull to refresh</Text>
          ) : null}
        </View>

        {/* Quick actions */}
        <Text style={styles.sectionTitle}>Quick actions</Text>
        <View style={styles.actionsRow}>
          {quickActions.map((action) => (
            <Link key={action.href} href={action.href as never} asChild>
              <Pressable style={({ pressed }) => [styles.actionTile, pressed && { opacity: 0.8 }]}>
                <View style={[styles.actionIcon, { backgroundColor: `${action.color}1a` }]}>
                  <action.icon color={action.color} size={22} />
                </View>
                <Text style={styles.actionLabel}>{action.label}</Text>
              </Pressable>
            </Link>
          ))}
        </View>
        {moreActions.length > 0 ? (
          <View style={styles.actionsRow}>
            {moreActions.map((action) => (
              <Link key={action.href} href={action.href as never} asChild>
                <Pressable style={({ pressed }) => [styles.actionTile, pressed && { opacity: 0.8 }]}>
                  <View style={[styles.actionIcon, { backgroundColor: `${action.color}1a` }]}>
                    <action.icon color={action.color} size={22} />
                  </View>
                  <Text style={styles.actionLabel}>{action.label}</Text>
                </Pressable>
              </Link>
            ))}
          </View>
        ) : null}

        {/* This month */}
        <Text style={styles.sectionTitle}>This month</Text>
        <Card style={styles.statsCard}>
          <View style={styles.statRow}>
            <View style={styles.statItem}>
              <View style={styles.statHeader}>
                <TrendingUp size={14} color={theme.colors.primary} />
                <Text style={styles.statLabel}>TRANSACTIONS</Text>
              </View>
              <Text style={styles.statValue}>{stats.data?.monthCount ?? "—"}</Text>
            </View>
            <View style={[styles.statItem, styles.statDivider]}>
              <View style={styles.statHeader}>
                <Receipt size={14} color={theme.colors.secondary} />
                <Text style={styles.statLabel}>TOTAL SPEND</Text>
              </View>
              <Text style={styles.statValue}>
                {stats.data ? formatNaira(stats.data.totalSpendKobo) : "—"}
              </Text>
            </View>
          </View>
        </Card>

        {/* Recent transactions */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent transactions</Text>
          <Link href="/(tabs)/transactions" asChild>
            <Pressable>
              <Text style={styles.seeAll}>See all</Text>
            </Pressable>
          </Link>
        </View>
        {recent.isLoading ? (
          <ActivityIndicator color={theme.colors.primary} style={styles.listLoader} />
        ) : (recent.data?.items?.length ?? 0) === 0 ? (
          <EmptyState
            title="No transactions yet"
            subtitle="Your airtime, data and bill payments will appear here"
          />
        ) : (
          <View style={styles.txList}>
            {recent.data!.items.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} />
            ))}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

export function TransactionRow({ tx }: { tx: Transaction }) {
  const router = useRouter();
  const meta = SERVICE_META[tx.serviceType] ?? { label: tx.serviceType, icon: Receipt, color: "#94a3b8" };
  // Every transaction row is a purchase: wallet debits are the norm.
  // Wallet credits arrive as ledger entries (funding/refunds), not here.
  const m = (tx.metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const title = str(m.planName) ?? str(m.phoneNumber) ?? str(m.smartcardNumber) ?? str(m.meterNumber) ?? meta.label;

  return (
    <Pressable
      onPress={() => router.push(`/transaction?id=${tx.id}` as never)}
      style={({ pressed }) => [styles.txRow, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.txIcon, { backgroundColor: `${meta.color}1a` }]}>
        <meta.icon color={meta.color} size={18} />
      </View>
      <View style={styles.txInfo}>
 <Text style={styles.txTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.txDate}>{formatDate(tx.createdAt)}</Text>
      </View>
      <View style={styles.txRight}>
        <Text style={[styles.txAmount, { color: theme.colors.text }]}>
          -{formatNaira(tx.totalAmount ?? tx.amount ?? 0)}
        </Text>
        <StatusBadge status={tx.status} />
      </View>
    </Pressable>
  );
}

export const SERVICE_META: Record<string, { label: string; icon: typeof Receipt; color: string }> = {
  AIRTIME: { label: "Airtime", icon: Smartphone, color: "#34d399" },
  DATA: { label: "Data", icon: Wifi, color: "#a78bfa" },
  CABLE: { label: "TV Cable", icon: Tv, color: "#f59e0b" },
  ELECTRICITY: { label: "Electricity", icon: Zap, color: "#22d3ee" },
  WALLET_FUNDING: { label: "Wallet funding", icon: ArrowUpRight, color: "#10b981" },
  REFUND: { label: "Refund", icon: ArrowUpRight, color: "#10b981" },
  COMMISSION: { label: "Commission", icon: ArrowUpRight, color: "#10b981" },
  BONUS: { label: "Bonus", icon: ArrowUpRight, color: "#10b981" },
};

// ————— shared imports used above —————
const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background },
  content: {
    paddingHorizontal: 20,
    gap: 14,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  greeting: {
    color: theme.colors.textMuted,
    fontSize: 14,
  },
  name: {
    color: theme.colors.text,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.colors.cardElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: theme.colors.primary,
    fontWeight: "800",
    fontSize: 15,
  },
  announcement: {
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 16,
    gap: 8,
  },
  announcementHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  announcementTitle: {
    flex: 1,
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  announcementBody: {
    color: theme.colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  announcementMedia: {
    width: "100%",
    height: 160,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.cardElevated,
  },
  announcementVideo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  announcementVideoText: {
    fontSize: 13,
    fontWeight: "700",
  },
  announcementCta: {
    alignSelf: "flex-start",
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginTop: 2,
  },
  announcementCtaText: {
    color: "#05080d",
    fontSize: 13,
    fontWeight: "700",
  },
  balanceCard: {
    backgroundColor: "#0d1f1a",
    borderColor: "rgba(52, 211, 153, 0.25)",
    borderWidth: 1,
    borderRadius: theme.radius.xl,
    padding: 22,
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
  balanceLoader: {
    marginVertical: 10,
    alignItems: "flex-start",
  },
  balanceError: {
    color: theme.colors.warning,
    fontSize: 13,
    marginTop: 8,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 10,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  actionTile: {
    flex: 1,
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    paddingVertical: 14,
    alignItems: "center",
    gap: 8,
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: {
    color: theme.colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  statsCard: {
    paddingVertical: 16,
  },
  statRow: {
    flexDirection: "row",
  },
  statItem: {
    flex: 1,
  },
  statDivider: {
    borderLeftWidth: 1,
    borderLeftColor: theme.colors.border,
    paddingLeft: 16,
  },
  statHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  statLabel: {
    color: theme.colors.textFaint,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  statValue: {
    color: theme.colors.text,
    fontSize: 20,
    fontWeight: "800",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
  },
  seeAll: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: "600",
  },
  listLoader: {
    marginVertical: 24,
  },
  txList: {
    gap: 10,
  },
  txRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 14,
    gap: 12,
  },
  txIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  txInfo: {
    flex: 1,
    gap: 2,
  },
  txTitle: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  txDate: {
    color: theme.colors.textFaint,
    fontSize: 12,
  },
  txRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: "700",
  },
});
