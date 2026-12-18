import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Bell, ChevronLeft, CheckCheck } from "lucide-react-native";

import { Screen, Button, EmptyState, ErrorBanner } from "@/components/ui";
import { api, getApiError } from "@/lib/api";
import { useNotifications, type AppNotification } from "@/lib/queries";
import { formatDate } from "@/lib/utils";
import { theme } from "@/constants/theme";

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const notifications = useNotifications();

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });

  const markAll = useMutation({
    mutationFn: async () => api.post("/notifications/read-all"),
    onSuccess: invalidate,
    onError: (err) => {
      Alert.alert("Couldn't mark as read", getApiError(err));
    },
  });

  const markOne = useMutation({
    mutationFn: async (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: invalidate,
  });

  const items = notifications.data?.data ?? [];
  const unread = notifications.data?.meta?.unread ?? 0;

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
          <View style={[styles.headerIcon, { backgroundColor: "rgba(52, 211, 153, 0.12)" }]}>
            <Bell color={theme.colors.primary} size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Notifications</Text>
            <Text style={styles.subtitle}>
              {notifications.isLoading
                ? "Loading…"
                : unread > 0
                  ? `${unread} unread`
                  : "You're all caught up"}
            </Text>
          </View>
          {unread > 0 ? (
            <Button
              title="Mark all read"
              variant="outline"
              onPress={() => markAll.mutate()}
              loading={markAll.isPending}
              style={styles.markAllButton}
            />
          ) : null}
        </View>

        {notifications.isError ? (
          <ErrorBanner message={getApiError(notifications.error)} />
        ) : null}

        {notifications.isLoading ? null : items.length === 0 ? (
          <EmptyState title="No notifications yet" subtitle="Updates about your transactions will appear here" />
        ) : (
          <View style={styles.list}>
            {items.map((n: AppNotification) => {
              const isUnread = !n.readAt;
              return (
                <Pressable
                  key={n.id}
                  onPress={() => {
                    if (isUnread) markOne.mutate(n.id);
                  }}
                  style={[styles.row, isUnread && styles.rowUnread]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={[styles.rowTitle, isUnread && styles.rowTitleUnread]}>
                      {n.title}
                    </Text>
                    <Text style={styles.rowBody}>{n.body}</Text>
                    <Text style={styles.rowDate}>{formatDate(n.createdAt)}</Text>
                  </View>
                  {isUnread ? <View style={styles.dot} /> : null}
                </Pressable>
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
  markAllButton: {
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 14,
  },
  rowUnread: {
    backgroundColor: theme.colors.cardElevated,
    borderColor: theme.colors.successBorder,
  },
  rowTitle: {
    color: theme.colors.textMuted,
    fontSize: 14,
    fontWeight: "500",
  },
  rowTitleUnread: {
    color: theme.colors.text,
    fontWeight: "700",
  },
  rowBody: {
    color: theme.colors.textMuted,
    fontSize: 13,
  },
  rowDate: {
    color: theme.colors.textFaint,
    fontSize: 11,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.primary,
    marginTop: 5,
  },
});
