import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import {
  Gift,
  ChevronLeft,
  Copy,
  Check,
  Users,
  Wallet,
  Award,
  TrendingUp,
  Share2,
} from "lucide-react-native";

import { Screen, Card, EmptyState, ErrorBanner } from "@/components/ui";
import { getApiError } from "@/lib/api";
import { useReferralStats } from "@/lib/queries";
import { formatNaira, formatDate } from "@/lib/utils";
import { theme } from "@/constants/theme";

const SERVICE_LABELS: Record<string, string> = {
  AIRTIME: "Airtime",
  DATA: "Data",
  CABLE: "Cable TV",
  ELECTRICITY: "Electricity",
  EDUCATION: "Education",
  INSURANCE: "Insurance",
};

export default function ReferralsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [copied, setCopied] = useState<"link" | "code" | null>(null);

  const referrals = useReferralStats();

  const handle = referrals.data?.username ?? referrals.data?.referralCode ?? null;
  const referralLink = referrals.data?.referralLink ?? null;

  async function copyText(value: string | null, kind: "link" | "code") {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    setCopied(kind);
    setTimeout(() => setCopied(null), 2000);
  }

  async function shareLink() {
    if (!referralLink) return;
    try {
      await Share.share({
        message: `Join SaurinkuData with my referral link: ${referralLink}`,
        url: referralLink,
      });
    } catch {
      // The user closed the share sheet — nothing to do.
    }
  }

  const awards = referrals.data?.recentAwards ?? [];
  const commissions = referrals.data?.recentCommissions ?? [];
  const referredUsers = referrals.data?.referredUsers ?? [];
  const program = referrals.data?.commissionProgram;
  const activeServices = program?.services ?? [];
  const code = handle ?? "—";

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
          <View style={[styles.headerIcon, { backgroundColor: "rgba(34, 211, 238, 0.12)" }]}>
            <Gift color={theme.colors.secondary} size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Referrals</Text>
            <Text style={styles.subtitle} numberOfLines={2}>
              Earn bonuses when people you refer join. Keep earning commission when they keep buying.
            </Text>
          </View>
        </View>

        {referrals.isError ? (
          <ErrorBanner message={getApiError(referrals.error)} />
        ) : null}

        {/* Stats */}
        <View style={styles.statsRow}>
          <Card style={styles.statCard}>
            <Wallet size={16} color={theme.colors.primary} />
            <Text style={styles.statValue}>
              {referrals.isLoading ? "…" : formatNaira(referrals.data?.totalEarnedKobo ?? 0)}
            </Text>
            <Text style={styles.statLabel}>Total earned</Text>
          </Card>
          <Card style={styles.statCard}>
            <TrendingUp size={16} color={theme.colors.secondary} />
            <Text style={styles.statValue}>
              {referrals.isLoading
                ? "…"
                : formatNaira(referrals.data?.totalCommissionKobo ?? 0)}
            </Text>
            <Text style={styles.statLabel}>Commission</Text>
          </Card>
          <Card style={styles.statCard}>
            <Users size={16} color={theme.colors.secondary} />
            <Text style={styles.statValue}>
              {referrals.isLoading ? "…" : String(referrals.data?.referredCount ?? 0)}
            </Text>
            <Text style={styles.statLabel}>Referred</Text>
          </Card>
          <Card style={styles.statCard}>
            <Award size={16} color={theme.colors.warning} />
            <Text style={styles.statValue}>
              {referrals.isLoading ? "…" : String(awards.length)}
            </Text>
            <Text style={styles.statLabel}>Bonuses</Text>
          </Card>
        </View>

        {/* Referral link */}
        <View style={styles.codeCard}>
          <Text style={styles.codeLabel}>YOUR REFERRAL LINK</Text>
          <Pressable onPress={() => copyText(referralLink, "link")} style={styles.linkBox}>
            <Text style={styles.linkValue} numberOfLines={2}>
              {referrals.isLoading ? "…" : referralLink ?? "—"}
            </Text>
            {copied === "link" ? (
              <Check size={18} color={theme.colors.primary} />
            ) : (
              <Copy size={18} color={theme.colors.primary} />
            )}
          </Pressable>
          <View style={styles.linkActions}>
            <Pressable
              onPress={shareLink}
              disabled={!referralLink}
              style={({ pressed }) => [styles.shareButton, pressed && { opacity: 0.9 }]}
            >
              <Share2 size={16} color="#05080d" />
              <Text style={styles.shareText}>Share link</Text>
            </Pressable>
            <Pressable onPress={() => copyText(handle, "code")} style={styles.codeChip}>
              <Text style={styles.codeChipText}>
                {copied === "code" ? "Username copied" : `Copy username: ${code}`}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.codeHint}>
            Send this link to a friend. It opens sign-up with your username filled in, so the
            referral is counted and your bonus lands in your wallet after they verify their
            account.
          </Text>
        </View>

        {/* People you referred */}
        <Text style={styles.sectionTitle}>People you referred</Text>
        {referredUsers.length === 0 ? (
          <EmptyState
            title="No referrals yet"
            subtitle="Share your username to get your first one"
          />
        ) : (
          <View style={styles.list}>
            {referredUsers.map((u) => (
              <View key={u.id} style={styles.row}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.rowTitle}>{u.username}</Text>
                  <Text style={styles.rowDate}>Joined {formatDate(u.joinedAt)}</Text>
                </View>
                <View
                  style={[
                    styles.badge,
                    u.status === "ACTIVE" ? styles.badgeCredited : styles.badgePending,
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      u.status === "ACTIVE" ? styles.badgeTextCredited : styles.badgeTextPending,
                    ]}
                  >
                    {u.status === "ACTIVE" ? "Active" : "Pending"}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Commission */}
        <Text style={styles.sectionTitle}>Commission</Text>
        <View style={styles.commissionCard}>
          {program?.enabled ? (
            <>
              <Text style={styles.commissionText}>
                You earn a percentage of the margin when people you referred buy the following
                services as listed below
              </Text>
              <View style={styles.rateRow}>
                {activeServices.length === 0 ? (
                  <Text style={styles.commissionMuted}>No service is active yet.</Text>
                ) : (
                  activeServices.map((service) => (
                    <Text key={service} style={styles.rateChip}>
                      {SERVICE_LABELS[service] ?? service}
                    </Text>
                  ))
                )}
              </View>
              <Text style={styles.commissionMuted}>
                {program.duration === "UNTIL_DATE" && program.endDate
                  ? `Runs until ${program.endDate} (inclusive).`
                  : "Runs for life."}
                {program.monthlyCapKobo > 0
                  ? ` Monthly cap ${formatNaira(program.monthlyCapKobo)}.`
                  : ""}
              </Text>
            </>
          ) : (
            <Text style={styles.commissionMuted}>
              Ongoing commission is not active right now. Your username still works for bonuses.
            </Text>
          )}
        </View>

        {commissions.length === 0 ? (
          <EmptyState title="No commission yet" subtitle="It starts when your referrals buy" />
        ) : (
          <View style={styles.list}>
            {commissions.map((c) => (
              <View key={c.id} style={styles.row}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.rowTitle}>
                    {SERVICE_LABELS[c.serviceType] ?? c.serviceType}
                  </Text>
                  <Text style={styles.rowDate}>
                    {formatDate(c.creditedAt ?? c.createdAt)}
                  </Text>
                </View>
                <Text style={styles.rowAmount}>{formatNaira(c.amountKobo)}</Text>
                <View
                  style={[
                    styles.badge,
                    c.status === "CREDITED" ? styles.badgeCredited : styles.badgePending,
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      c.status === "CREDITED" ? styles.badgeTextCredited : styles.badgeTextPending,
                    ]}
                  >
                    {c.status === "CREDITED" ? "Credited" : c.status === "REVERSED" ? "Reversed" : "Pending"}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
        <Text style={styles.commissionMuted}>
          Commission rates and terms can change at any time. We will update this page when they do.
          Changes apply to new purchases only.
        </Text>

        {/* Bonus history */}
        <Text style={styles.sectionTitle}>Bonus history</Text>
        {referrals.isLoading ? (
          <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 24 }} />
        ) : awards.length === 0 ? (
          <EmptyState title="No referral bonuses yet" subtitle="Share your code to start earning" />
        ) : (
          <View style={styles.list}>
            {awards.map((a) => {
              const credited = !!a.creditedAt;
              return (
                <View key={a.id} style={styles.row}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.rowTitle}>
                      {a.trigger === "FIRST_PURCHASE" ? "First purchase" : "Verified sign-up"}
                    </Text>
                    <Text style={styles.rowDate}>
                      {formatDate(a.creditedAt ?? a.createdAt)}
                    </Text>
                  </View>
                  <Text style={styles.rowAmount}>{formatNaira(a.amount)}</Text>
                  <View
                    style={[
                      styles.badge,
                      credited ? styles.badgeCredited : styles.badgePending,
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        credited ? styles.badgeTextCredited : styles.badgeTextPending,
                      ]}
                    >
                      {credited ? "Credited" : "Pending"}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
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
  statsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statCard: {
    flexBasis: "47%",
    flexGrow: 1,
    alignItems: "flex-start",
    gap: 6,
    padding: 14,
  },
  statValue: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  statLabel: {
    color: theme.colors.textFaint,
    fontSize: 11,
    fontWeight: "600",
  },
  codeCard: {
    backgroundColor: "#0d1f1a",
    borderColor: "rgba(52, 211, 153, 0.3)",
    borderWidth: 1,
    borderRadius: theme.radius.xl,
    padding: 18,
    gap: 10,
  },
  codeLabel: {
    color: theme.colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  linkBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: "rgba(52, 211, 153, 0.1)",
    borderColor: "rgba(52, 211, 153, 0.3)",
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  linkValue: {
    flex: 1,
    color: theme.colors.text,
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "monospace",
  },
  linkActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  shareButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  shareText: {
    color: "#05080d",
    fontSize: 13,
    fontWeight: "700",
  },
  codeChip: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  codeChipText: {
    color: theme.colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  codeHint: {
    color: theme.colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 6,
  },
  commissionCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 14,
    gap: 10,
  },
  commissionText: {
    color: theme.colors.text,
    fontSize: 13,
    lineHeight: 19,
  },
  commissionMuted: {
    color: theme.colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
  },
  rateRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  rateChip: {
    color: theme.colors.secondary,
    backgroundColor: "rgba(34, 211, 238, 0.12)",
    borderRadius: theme.radius.full,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 10,
    fontWeight: "700",
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 14,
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
  rowAmount: {
    color: theme.colors.success,
    fontSize: 14,
    fontWeight: "700",
  },
  badge: {
    borderRadius: theme.radius.full,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeCredited: {
    backgroundColor: theme.colors.successBg,
    borderColor: theme.colors.successBorder,
  },
  badgePending: {
    backgroundColor: theme.colors.warningBg,
    borderColor: theme.colors.warningBorder,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  badgeTextCredited: {
    color: theme.colors.success,
  },
  badgeTextPending: {
    color: theme.colors.warning,
  },
});
