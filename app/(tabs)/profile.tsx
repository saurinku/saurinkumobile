import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import {
  ShieldCheck,
  KeyRound,
  LogOut,
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  Bell,
  Users,
  Gift,
  LifeBuoy,
} from "lucide-react-native";

import { Screen, Card, Button } from "@/components/ui";
import { PinModal } from "@/components/pin-modal";
import { useAuth } from "@/providers/auth-provider";
import { usePinStatus } from "@/lib/queries";
import { api, getApiError } from "@/lib/api";
import { canManageSupport, initials } from "@/lib/utils";
import { theme } from "@/constants/theme";

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const managesSupport = canManageSupport(user);
  const router = useRouter();
  const pinStatus = usePinStatus();
  const queryClient = useQueryClient();

  const [pinSectionOpen, setPinSectionOpen] = useState(false);
  const [passwordSectionOpen, setPasswordSectionOpen] = useState(false);

  // PIN state
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [setupPassword, setSetupPassword] = useState("");
  const [pinModal, setPinModal] = useState(false);
  const [pinModalError, setPinModalError] = useState<string | null>(null);
  const [pinMessage, setPinMessage] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);

  // Password state
  const [currentPasswordCp, setCurrentPasswordCp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const setPinMutation = useMutation({
    mutationFn: async () => {
      if (newPin !== confirmPin) throw new Error("PINs do not match");
      if (!/^\d{4}$/.test(newPin)) throw new Error("PIN must be exactly 4 digits");
      if (!setupPassword) throw new Error("Enter your account password to confirm");
      const res = await api.post("/users/me/transaction-pin", {
        pin: newPin,
        confirmPin: newPin,
        currentPassword: setupPassword,
      });
      return res;
    },
    onSuccess: () => {
      setSetupPassword("");
      setNewPin("");
      setConfirmPin("");
      setPinMessage("Transaction PIN set successfully");
      setPinError(null);
      setPinSectionOpen(false);
      queryClient.invalidateQueries({ queryKey: ["pin-status"] });
    },
    onError: (err) => {
      setPinError(getApiError(err));
    },
  });

  const changePinMutation = useMutation({
    mutationFn: async (currentPin: string) => {
      if (newPin !== confirmPin) throw new Error("PINs do not match");
      if (!/^\d{4}$/.test(newPin)) throw new Error("PIN must be exactly 4 digits");
      const res = await api.post("/users/me/transaction-pin/change", {
        currentPin,
        newPin,
      });
      return res;
    },
    onSuccess: () => {
      setPinModal(false);
      setNewPin("");
      setConfirmPin("");
      setPinMessage("Transaction PIN changed successfully");
      setPinError(null);
    },
    onError: (err) => {
      setPinModalError(getApiError(err));
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: async () => {
      if (newPassword.length < 8) throw new Error("New password must be at least 8 characters");
      if (newPassword !== confirmNewPassword) throw new Error("New passwords do not match");
      const res = await api.post("/auth/change-password", {
        currentPassword: currentPasswordCp,
        newPassword,
      });
      return res;
    },
    onSuccess: () => {
      setCurrentPasswordCp("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPasswordMessage("Password changed successfully");
      setPasswordError(null);
      setPasswordSectionOpen(false);
    },
    onError: (err) => {
      setPasswordError(getApiError(err));
    },
  });

  async function onLogout() {
    Alert.alert("Log out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: () => void logout() },
    ]);
  }

  const pinBusy = setPinMutation.isPending || changePinMutation.isPending;

  return (
    <Screen style={styles.screen}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 32,
          paddingHorizontal: 20,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Profile</Text>

        {/* Account card */}
        <Card style={styles.accountCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(user?.firstName, user?.lastName)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.accountName}>
              {user?.firstName} {user?.lastName}
            </Text>
            <Text style={styles.accountEmail}>{user?.email}</Text>
          </View>
        </Card>

        {/* More section */}
        <Text style={styles.sectionTitle}>More</Text>

        <Card style={styles.sectionCard}>
          <Pressable style={styles.linkRow} onPress={() => router.push("/notifications")}>
            <View style={[styles.sectionIcon, { backgroundColor: "rgba(52, 211, 153, 0.12)" }]}>
              <Bell size={18} color={theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLabel}>Notifications</Text>
              <Text style={styles.sectionSubtext}>Transaction and account updates</Text>
            </View>
            <ChevronRight size={18} color={theme.colors.textMuted} />
          </Pressable>
          <View style={styles.linkDivider} />
          <Pressable style={styles.linkRow} onPress={() => router.push("/beneficiaries")}>
            <View style={[styles.sectionIcon, { backgroundColor: "rgba(167, 139, 250, 0.12)" }]}>
              <Users size={18} color="#a78bfa" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLabel}>Beneficiaries</Text>
              <Text style={styles.sectionSubtext}>Saved numbers, smartcards and meters</Text>
            </View>
            <ChevronRight size={18} color={theme.colors.textMuted} />
          </Pressable>
          <View style={styles.linkDivider} />
          <Pressable style={styles.linkRow} onPress={() => router.push("/referrals")}>
            <View style={[styles.sectionIcon, { backgroundColor: "rgba(34, 211, 238, 0.12)" }]}>
              <Gift size={18} color={theme.colors.secondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLabel}>Referrals</Text>
              <Text style={styles.sectionSubtext}>Share your code and earn bonuses</Text>
            </View>
            <ChevronRight size={18} color={theme.colors.textMuted} />
          </Pressable>
          {!managesSupport && (
            <>
              <View style={styles.linkDivider} />
              <Pressable style={styles.linkRow} onPress={() => router.push("/support")}>
                <View style={[styles.sectionIcon, { backgroundColor: "rgba(52, 211, 153, 0.12)" }]}>
                  <LifeBuoy size={18} color={theme.colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionLabel}>Support</Text>
                  <Text style={styles.sectionSubtext}>Open a request or chat on WhatsApp</Text>
                </View>
                <ChevronRight size={18} color={theme.colors.textMuted} />
              </Pressable>
            </>
          )}
        </Card>

        {/* Security section */}
        <Text style={styles.sectionTitle}>Security</Text>

        <Card style={styles.sectionCard}>
          <Pressable
            style={styles.sectionHeader}
            onPress={() => setPinSectionOpen((v) => !v)}
          >
            <View style={[styles.sectionIcon, { backgroundColor: theme.colors.successBg }]}>
              <ShieldCheck size={18} color={theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLabel}>
                {pinStatus.data === false ? "Set Transaction PIN" : "Change Transaction PIN"}
              </Text>
              <Text style={styles.sectionSubtext}>
                {pinStatus.isLoading
                  ? "Checking…"
                  : pinStatus.data === false
                    ? "Required before making payments"
                    : "4-digit PIN for authorizing payments"}
              </Text>
            </View>
            {pinSectionOpen ? (
              <ChevronDown size={18} color={theme.colors.textMuted} />
            ) : (
              <ChevronRight size={18} color={theme.colors.textMuted} />
            )}
          </Pressable>

          {pinSectionOpen ? (
            <View style={styles.sectionBody}>
              {pinMessage ? <Text style={styles.successText}>{pinMessage}</Text> : null}
              {pinError ? <Text style={styles.errorText}>{pinError}</Text> : null}

              <Text style={styles.label}>New PIN</Text>
              <TextInput
                style={styles.input}
                placeholder="••••"
                placeholderTextColor="#475569"
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                value={newPin}
                onChangeText={(v) => setNewPin(v.replace(/\D/g, "").slice(0, 4))}
              />
              <Text style={styles.label}>Confirm new PIN</Text>
              <TextInput
                style={styles.input}
                placeholder="••••"
                placeholderTextColor="#475569"
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                value={confirmPin}
                onChangeText={(v) => setConfirmPin(v.replace(/\D/g, "").slice(0, 4))}
              />

              {pinStatus.data === false ? (
                <>
                  <Text style={styles.label}>Account password (for confirmation)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Your login password"
                    placeholderTextColor="#475569"
                    secureTextEntry
                    autoCapitalize="none"
                    value={setupPassword}
                    onChangeText={setSetupPassword}
                  />
                </>
              ) : null}

              <Button
                title={pinStatus.data === false ? "Set PIN" : "Change PIN"}
                loading={pinBusy}
                onPress={() => {
                  setPinMessage(null);
                  setPinError(null);
                  setPinModalError(null);
                  if (newPin !== confirmPin) {
                    setPinError("PINs do not match");
                    return;
                  }
                  if (!/^\d{4}$/.test(newPin)) {
                    setPinError("PIN must be exactly 4 digits");
                    return;
                  }
                  if (pinStatus.data === false) {
                    // First-time setup confirms with the account password inline
                    setPinMutation.mutate();
                  } else {
                    // Change confirms with the current PIN via the modal
                    setPinModal(true);
                  }
                }}
              />
              {pinStatus.data === false ? (
                <Text style={styles.hintText}>
                  Setting your PIN requires your account password for confirmation.
                </Text>
              ) : (
                <Text style={styles.hintText}>
                  Changing your PIN requires your current PIN. 5 wrong attempts locks it for 15 minutes.
                </Text>
              )}
            </View>
          ) : null}
        </Card>

        <Card style={styles.sectionCard}>
          <Pressable
            style={styles.sectionHeader}
            onPress={() => setPasswordSectionOpen((v) => !v)}
          >
            <View style={[styles.sectionIcon, { backgroundColor: "rgba(34, 211, 238, 0.12)" }]}>
              <KeyRound size={18} color={theme.colors.secondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLabel}>Change Password</Text>
              <Text style={styles.sectionSubtext}>Update your account password</Text>
            </View>
            {passwordSectionOpen ? (
              <ChevronDown size={18} color={theme.colors.textMuted} />
            ) : (
              <ChevronRight size={18} color={theme.colors.textMuted} />
            )}
          </Pressable>

          {passwordSectionOpen ? (
            <View style={styles.sectionBody}>
              {passwordMessage ? <Text style={styles.successText}>{passwordMessage}</Text> : null}
              {passwordError ? <Text style={styles.errorText}>{passwordError}</Text> : null}

              <Text style={styles.label}>Current password</Text>
              <TextInput
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor="#475569"
                secureTextEntry
                autoCapitalize="none"
                value={currentPasswordCp}
                onChangeText={setCurrentPasswordCp}
              />
              <Text style={styles.label}>New password</Text>
              <TextInput
                style={styles.input}
                placeholder="At least 8 characters"
                placeholderTextColor="#475569"
                secureTextEntry
                autoCapitalize="none"
                value={newPassword}
                onChangeText={setNewPassword}
              />
              <Text style={styles.label}>Confirm new password</Text>
              <TextInput
                style={styles.input}
                placeholder="Re-enter new password"
                placeholderTextColor="#475569"
                secureTextEntry
                autoCapitalize="none"
                value={confirmNewPassword}
                onChangeText={setConfirmNewPassword}
              />
              <Button
                title="Update password"
                loading={changePasswordMutation.isPending}
                onPress={() => {
                  setPasswordMessage(null);
                  setPasswordError(null);
                  changePasswordMutation.mutate();
                }}
              />
            </View>
          ) : null}
        </Card>

        <Button
          title="Log out"
          variant="danger"
          onPress={onLogout}
          style={{ marginTop: 8 }}
        />
      </ScrollView>

      <PinModal
        visible={pinModal}
        onClose={() => {
          setPinModal(false);
          setPinModalError(null);
        }}
        onSubmit={(value) => {
          setPinModalError(null);
          changePinMutation.mutate(value);
        }}
        submitting={changePinMutation.isPending}
        error={pinModalError}
        title="Enter Current PIN"
        subtitle="Enter your current 4-digit PIN to authorize the change"
      />
    </Screen>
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
  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: theme.colors.cardElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: theme.colors.primary,
    fontWeight: "800",
    fontSize: 18,
  },
  accountName: {
    color: theme.colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  accountEmail: {
    color: theme.colors.textMuted,
    fontSize: 13,
    marginTop: 2,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 8,
  },
  sectionCard: {
    padding: 0,
    overflow: "hidden",
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
  },
  linkDivider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginLeft: 64,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
  },
  sectionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionLabel: {
    color: theme.colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  sectionSubtext: {
    color: theme.colors.textFaint,
    fontSize: 12,
    marginTop: 1,
  },
  sectionBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 4,
  },
  label: {
    color: theme.colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: theme.colors.cardElevated,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.lg,
    color: theme.colors.text,
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 13,
    marginBottom: 10,
  },
  successText: {
    color: theme.colors.success,
    fontSize: 13,
    marginBottom: 6,
  },
  errorText: {
    color: "#f87171",
    fontSize: 13,
    marginBottom: 6,
  },
  hintText: {
    color: theme.colors.textFaint,
    fontSize: 12,
    marginTop: 8,
  },
});
