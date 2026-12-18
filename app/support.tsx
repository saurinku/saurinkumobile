import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ChevronLeft, LifeBuoy, MessageCircle, Plus, Send } from "lucide-react-native";

import { Screen, Card, Button, EmptyState } from "@/components/ui";
import { api, getApiError } from "@/lib/api";
import { isSessionActive } from "@/lib/session-event";
import { canManageSupport, formatDate } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import { theme } from "@/constants/theme";

const CATEGORIES = [
  { value: "TRANSACTION", label: "Transaction" },
  { value: "WALLET", label: "Wallet" },
  { value: "ACCOUNT", label: "Account" },
  { value: "AIRTIME", label: "Airtime" },
  { value: "DATA", label: "Data" },
  { value: "CABLE", label: "Cable TV" },
  { value: "ELECTRICITY", label: "Electricity" },
  { value: "EDUCATION", label: "Education" },
  { value: "INSURANCE", label: "Insurance" },
  { value: "OTHER", label: "Other" },
];

const STATUS_LABELS: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  WAITING_FOR_USER: "Waiting for you",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

interface Ticket {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  status: string;
  lastMessageAt: string;
  createdAt: string;
}

interface TicketMessage {
  id: string;
  authorRole: "CUSTOMER" | "SUPPORT";
  body: string;
  createdAt: string;
}

interface TicketThread {
  ticket: Ticket;
  messages: TicketMessage[];
}

interface SupportContact {
  whatsappNumber: string | null;
  whatsappNumbers: { id: string; label: string; number: string }[];
  directDelivery: boolean;
}

interface WhatsAppHandoff {
  delivered: boolean;
  link: string;
  line: { id: string; label: string; number: string };
}

type Mode = "list" | "new" | "whatsapp" | "ticket";

export default function SupportScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const managesSupport = canManageSupport(user);

  const [mode, setMode] = useState<Mode>("list");
  const [activeId, setActiveId] = useState<string | null>(null);

  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("TRANSACTION");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");

  const [whatsappCategory, setWhatsappCategory] = useState("TRANSACTION");
  const [whatsappMessage, setWhatsappMessage] = useState("");
  const [whatsappResult, setWhatsappResult] = useState<WhatsAppHandoff | null>(null);

  const { data: contact } = useQuery({
    queryKey: ["support", "contact"],
    queryFn: async () => {
      const res = await api.get<{ data: SupportContact }>("/support/contact");
      return res.data;
    },
    enabled: isSessionActive(),
  });

  const tickets = useQuery({
    queryKey: ["support", "tickets"],
    queryFn: async () => {
      const res = await api.get<{ data: Ticket[] }>("/support/tickets");
      return res.data;
    },
    enabled: isSessionActive(),
  });

  const thread = useQuery({
    queryKey: ["support", "ticket", activeId],
    queryFn: async () => {
      const res = await api.get<{ data: TicketThread }>(`/support/tickets/${activeId}`);
      return res.data;
    },
    enabled: isSessionActive() && mode === "ticket" && !!activeId,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["support"] });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<{ data: TicketThread }>("/support/tickets", {
        subject: subject.trim(),
        message: message.trim(),
        category,
      });
      return res.data;
    },
    onSuccess: (created) => {
      setSubject("");
      setMessage("");
      setCategory("TRANSACTION");
      setActiveId(created.ticket.id);
      setMode("ticket");
      invalidate();
    },
    onError: (err) => Alert.alert("Could not send request", getApiError(err)),
  });

  const replyMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/support/tickets/${activeId}/messages`, { message: reply.trim() });
    },
    onSuccess: () => {
      setReply("");
      invalidate();
    },
    onError: (err) => Alert.alert("Could not send reply", getApiError(err)),
  });

  const closeMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/support/tickets/${activeId}/close`);
    },
    onSuccess: () => {
      invalidate();
      Alert.alert("Request closed");
    },
    onError: (err) => Alert.alert("Could not close request", getApiError(err)),
  });

  const whatsappMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<{ data: WhatsAppHandoff }>("/support/whatsapp", {
        category: whatsappCategory,
        message: whatsappMessage.trim(),
      });
      return res.data;
    },
    onSuccess: (result) => {
      setWhatsappResult(result);
      if (!result.delivered) {
        void Linking.openURL(result.link).catch(() => {});
      }
    },
    onError: (err) => Alert.alert("Could not send on WhatsApp", getApiError(err)),
  });

  const openTicket = thread.data?.ticket;
  const whatsappLines = contact?.whatsappNumbers ?? [];

  const goBack = () => {
    if (mode === "list") {
      router.back();
      return;
    }
    setMode("list");
    setActiveId(null);
    setWhatsappResult(null);
  };

  const categoryLabel = (value: string) =>
    CATEGORIES.find((c) => c.value === value)?.label ?? value;

  if (managesSupport) {
    return (
      <Screen style={styles.screen}>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerRow}>
            <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backButton}>
              <ChevronLeft size={22} color={theme.colors.textMuted} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Support</Text>
            </View>
          </View>
          <Card style={styles.formCard}>
            <Text style={styles.formTitle}>Support desk</Text>
            <Text style={styles.mutedText}>
              Support staff and admins manage requests from the support desk on the web. You cannot
              send customer requests.
            </Text>
            <Button title="Go back" variant="outline" onPress={() => router.back()} />
          </Card>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <Pressable onPress={goBack} hitSlop={10} style={styles.backButton}>
            <ChevronLeft size={22} color={theme.colors.textMuted} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Support</Text>
            <Text style={styles.subtitle}>Send us a request and follow the reply</Text>
          </View>
        </View>

        {/* ── Ticket list ─────────────────────────────────────────── */}
        {mode === "list" ? (
          <>
            <Button
              title="New request"
              onPress={() => {
                setMode("new");
              }}
            />

            {whatsappLines.length > 0 ? (
              <Card style={styles.whatsappCard}>
                <View style={styles.whatsappHeader}>
                  <MessageCircle size={20} color="#25D366" />
                  <Text style={styles.whatsappTitle}>Chat with us on WhatsApp</Text>
                </View>
                <Text style={styles.mutedText}>
                  We reply faster on WhatsApp. Describe what went wrong and we send it to an
                  available line.
                </Text>
                <Button
                  title="WhatsApp support"
                  onPress={() => {
                    setWhatsappResult(null);
                    setMode("whatsapp");
                  }}
                />
              </Card>
            ) : null}

            <Text style={styles.sectionTitle}>My requests</Text>
            {tickets.isLoading ? (
              <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 24 }} />
            ) : tickets.isError ? (
              <Text style={styles.errorText}>{getApiError(tickets.error)}</Text>
            ) : (tickets.data?.length ?? 0) === 0 ? (
              <EmptyState
                title="No requests yet"
                subtitle="Open a request and our team will pick it up."
              />
            ) : (
              <View style={styles.list}>
                {tickets.data!.map((ticket) => (
                  <Pressable
                    key={ticket.id}
                    onPress={() => {
                      setActiveId(ticket.id);
                      setMode("ticket");
                    }}
                    style={({ pressed }) => [styles.ticketRow, pressed && { opacity: 0.75 }]}
                  >
                    <View style={styles.ticketTop}>
                      <Text style={styles.ticketSubject} numberOfLines={1}>
                        {ticket.subject}
                      </Text>
                      <Text style={styles.ticketStatus}>
                        {STATUS_LABELS[ticket.status] ?? ticket.status}
                      </Text>
                    </View>
                    <Text style={styles.ticketMeta} numberOfLines={1}>
                      {ticket.ticketNumber} · {categoryLabel(ticket.category)} · Updated{" "}
                      {formatDate(ticket.lastMessageAt)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        ) : null}

        {/* ── New request ─────────────────────────────────────────── */}
        {mode === "new" ? (
          <Card style={styles.formCard}>
            <Text style={styles.formTitle}>New support request</Text>
            <Text style={styles.mutedText}>
              Tell us what went wrong. Include any reference number you have.
            </Text>

            <Text style={styles.label}>Subject</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Data bundle not delivered"
              placeholderTextColor="#475569"
              maxLength={160}
              value={subject}
              onChangeText={setSubject}
            />
            <Text style={styles.hint}>
              At least 5 characters. You have typed {subject.trim().length}.
            </Text>

            <Text style={styles.label}>Category</Text>
            <View style={styles.chips}>
              {CATEGORIES.map((c) => (
                <Pressable
                  key={c.value}
                  onPress={() => setCategory(c.value)}
                  style={[styles.chip, category === c.value && styles.chipActive]}
                >
                  <Text style={[styles.chipText, category === c.value && styles.chipTextActive]}>
                    {c.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>What happened?</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="The more detail you give, the faster we can help."
              placeholderTextColor="#475569"
              multiline
              maxLength={4000}
              value={message}
              onChangeText={setMessage}
            />
            <Text style={styles.hint}>
              At least 10 characters. You have typed {message.trim().length}.
            </Text>

            <Button
              title="Send request"
              loading={createMutation.isPending}
              disabled={subject.trim().length < 5 || message.trim().length < 10}
              onPress={() => createMutation.mutate()}
            />
          </Card>
        ) : null}

        {/* ── WhatsApp hand-off ────────────────────────────────────── */}
        {mode === "whatsapp" ? (
          <Card style={styles.formCard}>
            <Text style={styles.formTitle}>WhatsApp support</Text>
            <Text style={styles.mutedText}>
              We send your request to the line that can answer fastest.
            </Text>

            <Text style={styles.label}>Category</Text>
            <View style={styles.chips}>
              {CATEGORIES.map((c) => (
                <Pressable
                  key={c.value}
                  onPress={() => setWhatsappCategory(c.value)}
                  style={[styles.chip, whatsappCategory === c.value && styles.chipActive]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      whatsappCategory === c.value && styles.chipTextActive,
                    ]}
                  >
                    {c.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>What happened?</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Describe the problem. Include your phone number or transaction reference if you have one."
              placeholderTextColor="#475569"
              multiline
              maxLength={2000}
              value={whatsappMessage}
              onChangeText={setWhatsappMessage}
            />
            <Text style={styles.hint}>
              At least 10 characters. You have typed {whatsappMessage.trim().length}.
            </Text>

            {whatsappResult ? (
              whatsappResult.delivered ? (
                <Text style={styles.successText}>
                  Your request was sent to +{whatsappResult.line.number}. Reply there and our team
                  takes it from here.
                </Text>
              ) : (
                <View style={styles.resultBox}>
                  <Text style={styles.mutedText}>
                    WhatsApp opened with your message ready. Press send there to reach +
                    {whatsappResult.line.number}.
                  </Text>
                  <Button
                    title="Open WhatsApp again"
                    variant="outline"
                    onPress={() => {
                      void Linking.openURL(whatsappResult.link).catch(() => {});
                    }}
                  />
                </View>
              )
            ) : (
              <Button
                title="Send on WhatsApp"
                loading={whatsappMutation.isPending}
                disabled={whatsappMessage.trim().length < 10}
                onPress={() => whatsappMutation.mutate()}
              />
            )}
          </Card>
        ) : null}

        {/* ── Ticket thread ────────────────────────────────────────── */}
        {mode === "ticket" ? (
          <>
            <Card style={styles.threadCard}>
              <Text style={styles.formTitle}>{openTicket?.subject ?? "Support request"}</Text>
              {openTicket ? (
                <Text style={styles.ticketMeta}>
                  {openTicket.ticketNumber} · {categoryLabel(openTicket.category)} ·{" "}
                  {STATUS_LABELS[openTicket.status] ?? openTicket.status}
                </Text>
              ) : null}

              {thread.isLoading ? (
                <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 24 }} />
              ) : thread.isError ? (
                <Text style={styles.errorText}>{getApiError(thread.error)}</Text>
              ) : (
                <View style={styles.messages}>
                  {thread.data?.messages.map((entry) => {
                    const mine = entry.authorRole === "CUSTOMER";
                    return (
                      <View
                        key={entry.id}
                        style={[styles.messageBubble, mine ? styles.myBubble : styles.theirBubble]}
                      >
                        <Text style={styles.messageMeta}>
                          {mine ? "You" : "Support"} · {formatDate(entry.createdAt)}
                        </Text>
                        <Text style={styles.messageBody}>{entry.body}</Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </Card>

            {openTicket?.status === "CLOSED" ? (
              <Text style={styles.mutedText}>
                This request is closed. Start a new request if you still need help.
              </Text>
            ) : openTicket ? (
              <Card style={styles.formCard}>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Add a reply…"
                  placeholderTextColor="#475569"
                  multiline
                  maxLength={4000}
                  value={reply}
                  onChangeText={setReply}
                />
                {!reply.trim() ? (
                  <Text style={styles.hint}>Type a reply to turn on the Reply button.</Text>
                ) : null}
                <Button
                  title="Reply"
                  loading={replyMutation.isPending}
                  disabled={!reply.trim()}
                  onPress={() => replyMutation.mutate()}
                />
                <Button
                  title="Close request"
                  variant="outline"
                  loading={closeMutation.isPending}
                  onPress={() => closeMutation.mutate()}
                />
              </Card>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background },
  content: { paddingHorizontal: 20, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  title: { color: theme.colors.text, fontSize: 22, fontWeight: "800" },
  subtitle: { color: theme.colors.textMuted, fontSize: 13 },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 8,
  },
  mutedText: { color: theme.colors.textMuted, fontSize: 13, lineHeight: 19 },
  successText: { color: theme.colors.primary, fontSize: 14, lineHeight: 20 },
  errorText: { color: theme.colors.danger, fontSize: 14 },
  whatsappCard: {
    borderColor: "rgba(37, 211, 102, 0.4)",
    backgroundColor: "rgba(37, 211, 102, 0.08)",
    gap: 10,
  },
  whatsappHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  whatsappTitle: { color: theme.colors.text, fontSize: 15, fontWeight: "700" },
  list: { gap: 10 },
  ticketRow: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    padding: 14,
    gap: 4,
  },
  ticketTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  ticketSubject: { flex: 1, color: theme.colors.text, fontSize: 14, fontWeight: "600" },
  ticketStatus: { color: theme.colors.primary, fontSize: 11, fontWeight: "700" },
  ticketMeta: { color: theme.colors.textFaint, fontSize: 12 },
  formCard: { gap: 10 },
  formTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "700" },
  label: { color: theme.colors.textMuted, fontSize: 12, fontWeight: "600", marginTop: 4 },
  hint: { color: theme.colors.textFaint, fontSize: 11 },
  input: {
    backgroundColor: theme.colors.cardElevated,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: theme.colors.text,
    fontSize: 14,
  },
  textArea: { minHeight: 96, textAlignVertical: "top" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: theme.colors.cardElevated,
  },
  chipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { color: theme.colors.textMuted, fontSize: 12, fontWeight: "600" },
  chipTextActive: { color: "#05080d" },
  resultBox: { gap: 10 },
  threadCard: { gap: 10 },
  messages: { gap: 10, marginTop: 4 },
  messageBubble: {
    maxWidth: "88%",
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
  },
  myBubble: { alignSelf: "flex-end", backgroundColor: "rgba(52, 211, 153, 0.16)" },
  theirBubble: {
    alignSelf: "flex-start",
    backgroundColor: theme.colors.cardElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  messageMeta: { color: theme.colors.textFaint, fontSize: 11, fontWeight: "600" },
  messageBody: { color: theme.colors.text, fontSize: 14, lineHeight: 20 },
});
