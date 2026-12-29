import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { isSessionActive } from "@/lib/session-event";

/**
 * Shared `enabled` for authenticated queries: once the session has been
 * declared dead (server rejected the refresh token), no hook may fire a
 * request — otherwise the login redirect races an endless 401/refetch loop.
 */
function enabledWhenAuthenticated(...extra: (boolean | undefined)[]): boolean {
  return isSessionActive() && extra.every((v) => v !== false);
}

export interface WalletData {
  available: number;
  ledger: number;
  currency: string;
}

export interface Transaction {
  id: string;
  internalReference: string;
  serviceType: string;
  status: string;
  amount: number; // kobo
  fee: number; // kobo
  discount: number; // kobo
  totalAmount: number; // kobo, amount + fee - discount
  metadata?: Record<string, unknown> | null;
  failureReason?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

/** Normalized page — the API returns `data: Transaction[]` + `meta`. */
export interface TransactionsPage {
  items: Transaction[];
  total: number;
  page: number;
  limit: number;
  hasNext: boolean;
}

export interface TxStats {
  totalCount: number;
  successCount: number;
  pendingCount: number;
  failedCount: number;
  monthCount: number;
  totalSpendKobo: number;
}

export function useWallet() {
  return useQuery({
    queryKey: ["wallet"],
    queryFn: async () => {
      const data = await api.get<{ data: WalletData }>("/wallet");
      return data.data;
    },
    enabled: enabledWhenAuthenticated(),
  });
}

interface UseTransactionsOptions {
  page?: number;
  limit?: number;
  status?: string;
  serviceType?: string;
  search?: string;
  enabled?: boolean;
}

export function useTransactions({
  page = 1,
  limit = 20,
  status,
  serviceType,
  search,
  enabled = true,
}: UseTransactionsOptions = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status) params.set("status", status);
  if (serviceType) params.set("serviceType", serviceType);
  if (search) params.set("search", search);

  return useQuery({
    queryKey: ["transactions", { page, limit, status, serviceType, search }],
    queryFn: async (): Promise<TransactionsPage> => {
      const res = await api.get<{
        data: Transaction[];
        meta: { total: number; page: number; limit: number; hasNext: boolean };
      }>(`/transactions?${params.toString()}`);
      return {
        items: res.data,
        total: res.meta.total,
        page: res.meta.page,
        limit: res.meta.limit,
        hasNext: res.meta.hasNext,
      };
    },
    enabled: enabledWhenAuthenticated(enabled),
  });
}

export function useTransactionStats() {
  return useQuery({
    queryKey: ["transactions", "stats"],
    queryFn: async () => {
      const data = await api.get<{ data: TxStats }>("/transactions/stats");
      return data.data;
    },
    enabled: enabledWhenAuthenticated(),
  });
}

export function useTransaction(id: string | undefined) {
  return useQuery({
    queryKey: ["transaction", id],
    queryFn: async () => {
    const data = await api.get<{ data: Transaction }>(`/transactions/${id}`);
      return data.data;
    },
    enabled: enabledWhenAuthenticated(!!id),
  });
}

export function usePinStatus() {
  return useQuery({
    queryKey: ["pin-status"],
    queryFn: async () => {
      const data = await api.get<{ data: { pinSet: boolean } }>("/users/me/transaction-pin/status");
      return data.data.pinSet;
    },
    staleTime: 60_000,
    enabled: enabledWhenAuthenticated(),
  });
}

// ————— Service visibility —————

/** Which services customers can see. Missing key = shown. */
export function useServiceVisibility(): Record<string, boolean> {
  const query = useQuery({
    queryKey: ["pricing", "visibility"],
    queryFn: async () => {
      const data = await api.get<{ data: { services?: Record<string, boolean> } }>("/pricing/fees");
      return data.data?.services ?? {};
    },
    staleTime: 30_000,
    enabled: enabledWhenAuthenticated(),
  });
  return query.data ?? {};
}

/** True when customers can see the service, including while it is loading. */
export function useServiceVisible(service: string): boolean {
  const visible = useServiceVisibility();
  return visible[service] !== false;
}

export interface ServicePricingRule {
  /** Percentage added on cost; negative is a discount (-2 = 2% off). */
  markupPercent: number;
  /** Flat fee in kobo; negative is a rebate. */
  feeKobo: number;
  /** Rounding step in kobo (100 = whole naira). */
  roundUpKobo: number;
}

interface ServicePricingData {
  rules?: Record<string, ServicePricingRule>;
  /** Per-network airtime provider discount in percent. */
  airtimeDiscounts?: Record<string, number>;
}

/** Effective pricing rules and airtime provider discounts. */
export function useServicePricing() {
  return useQuery({
    queryKey: ["pricing", "rules"],
    queryFn: async () => {
      const data = await api.get<{ data: ServicePricingData }>("/pricing/fees");
      return data.data ?? {};
    },
    staleTime: 0,
    enabled: enabledWhenAuthenticated(),
  });
}

// ————— Shared service-option lists (networks / providers / discos) —————

export interface ServiceOption {
  code: string;
  name: string;
}

export function useAirtimeNetworks() {
  return useQuery({
    queryKey: ["airtime", "networks"],
    queryFn: async () => {
      const data = await api.get<{ data: ServiceOption[] }>("/airtime/networks");
      return data.data;
    },
    enabled: enabledWhenAuthenticated(),
  });
}

export function useCableProviders() {
  return useQuery({
    queryKey: ["cable", "providers"],
    queryFn: async () => {
      const data = await api.get<{ data: ServiceOption[] }>("/cable/providers");
      return data.data;
    },
    enabled: enabledWhenAuthenticated(),
  });
}

export function useDiscos() {
  return useQuery({
    queryKey: ["electricity", "discos"],
    queryFn: async () => {
      const data = await api.get<{ data: ServiceOption[] }>("/electricity/discos");
      return data.data;
    },
    enabled: enabledWhenAuthenticated(),
  });
}

// ————— Cable plans —————

export interface CablePlan {
  id: string;
  name: string;
  sellingPrice: number; // kobo
  validity: string;
}

export function useCablePlans(providerCode: string | null) {
  return useQuery({
    queryKey: ["cable", "plans", providerCode],
    queryFn: async () => {
      const data = await api.get<{ data: CablePlan[] }>(
        `/cable/plans?providerCode=${encodeURIComponent(providerCode ?? "")}`,
      );
      return data.data;
    },
    enabled: enabledWhenAuthenticated(!!providerCode),
  });
}

// ————— Beneficiaries —————

export interface Beneficiary {
  id: string;
  type: "AIRTIME" | "DATA" | "CABLE" | "ELECTRICITY" | string;
  name: string;
  identifier: string;
  networkCode?: string | null;
  providerCode?: string | null;
}

export function useBeneficiaries(type?: string) {
  return useQuery({
    queryKey: ["beneficiaries", type ?? "all"],
    queryFn: async () => {
      const qs = type ? `?type=${encodeURIComponent(type)}` : "";
      const data = await api.get<{ data: Beneficiary[] }>(`/beneficiaries${qs}`);
      return data.data;
    },
    enabled: enabledWhenAuthenticated(),
  });
}

// ————— Announcements —————

export interface ActiveAnnouncement {
  id: string;
  title: string;
  body: string;
  tone: string; // PROMO | INFO | WARNING | OUTAGE
  displayType?: string; // BANNER | OVERLAY | SIDE
  imageUrl?: string | null;
  videoUrl?: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  hideAfterDismiss: boolean;
}

export function useActiveAnnouncement() {
  return useQuery({
    queryKey: ["announcements", "active"],
    queryFn: async () => {
      const data = await api.get<{ data: ActiveAnnouncement | null }>("/announcements/active");
      return data.data;
    },
    staleTime: 60_000,
    enabled: enabledWhenAuthenticated(),
  });
}

export async function dismissAnnouncement(id: string): Promise<void> {
  await api.post(`/announcements/${id}/dismiss`);
}

// ————— Notifications —————

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  readAt: boolean; // the API stores a read flag, not a timestamp
  createdAt: string;
}

export function useNotifications() {
  return useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const data = await api.get<{ data: AppNotification[]; meta: { unread: number } }>(
        "/notifications",
      );
      return data;
    },
    enabled: enabledWhenAuthenticated(),
  });
}

// ————— Wallet funding —————

export interface FundingInitResult {
  reference: string;
  amount: number;
  feeKobo?: number;
  creditedAmount?: number;
  status: string;
  paymentUrl: string | null;
  simulated: boolean;
}

export async function initializeFunding(amountKobo: number): Promise<FundingInitResult> {
  const data = await api.post<{ data: FundingInitResult }>('/wallet/funding/initialize', {
    amount: amountKobo,
  });
  return data.data;
}

export async function simulateFundingPayment(reference: string): Promise<void> {
  await api.post('/wallet/funding/simulate-pay', { reference });
}

export interface FundingPayment {
  id: string;
  reference: string;
  amount: number;
  status: string;
  gateway: string | null;
  metadata?: { creditedAmountKobo?: number; feeKobo?: number } | null;
  createdAt: string;
  verifiedAt: string | null;
}

export async function fetchMyPayments(): Promise<FundingPayment[]> {
  const data = await api.get<{ data: FundingPayment[] }>('/wallet/funding/payments');
  return data.data;
}

export function useMyFundingPayments() {
  return useQuery({
    queryKey: ['funding', 'payments'],
    queryFn: fetchMyPayments,
    enabled: enabledWhenAuthenticated(),
  });
}

export interface FundingAccountInfo {
  provider: string;
  simulated: boolean;
  bankTransfer: boolean;
  account: {
    accountNumber: string;
    bankName: string;
    accountName: string;
    reference: string;
    provider: string;
    createdAt: string;
  } | null;
  accounts?: Array<{
    accountNumber: string;
    bankName: string;
    accountName: string;
    reference: string;
    provider: string;
    createdAt: string;
  }>;
  kyc: {
    tier: number;
    identityVerified: boolean;
    required: boolean;
    missing: string[];
  };
  limits: {
    maxBalanceKobo: number | null;
    dailyOutflowKobo: number;
    identityRequirement: string;
  };
  identityCheck: {
    available: boolean;
    simulated: boolean;
  };
  instructions: string[];
  methods?: {
    bankTransfer: boolean;
    dynamicAccount: boolean;
    coupon: boolean;
    online: boolean;
  };
  fee?: { enabled: boolean; amountKobo: number };
  feeNote: string;
}

export async function fetchFundingAccount(): Promise<FundingAccountInfo> {
  const data = await api.get<{ data: FundingAccountInfo }>('/wallet/funding/account');
  return data.data;
}

export function useFundingAccount() {
  return useQuery({
    queryKey: ['funding', 'account'],
    queryFn: fetchFundingAccount,
    enabled: enabledWhenAuthenticated(),
    refetchInterval: 20000,
  });
}

export interface IdentityVerificationResult {
  kycTier: number;
  bvnVerified: boolean;
  ninVerified: boolean;
  failed: string[];
  message: string;
}

export async function verifyIdentity(input?: {
  identityType?: 'bvn' | 'nin';
  identityNumber?: string;
  dateOfBirth?: string;
  fullName?: string;
}): Promise<IdentityVerificationResult> {
  const data = await api.post<{ message?: string; data: IdentityVerificationResult }>(
    '/wallet/funding/verify-identity',
    input ?? {},
  );
  return { ...data.data, message: data.message ?? data.data?.message ?? 'Your identity is verified.' };
}

export async function createKycAccount(input: {
  identityType: 'bvn' | 'nin';
  identityNumber: string;
  dateOfBirth?: string;
  fullName?: string;
}): Promise<FundingAccountInfo> {
  const data = await api.post<{ data: FundingAccountInfo }>('/wallet/funding/kyc', input);
  return data.data;
}

export interface DynamicAccountResult {
  reference: string;
  amount: number;
  feeKobo: number;
  creditedAmount: number;
  accountNumber: string;
  accountName: string;
  bankName: string;
  bankCode: string | null;
  ussdPayment: string | null;
  expiresOn: string | null;
  expiresInSeconds: number | null;
  transactionReference: string;
}

export async function createDynamicAccount(amountKobo: number): Promise<DynamicAccountResult> {
  const data = await api.post<{ data: DynamicAccountResult }>('/wallet/funding/dynamic-account', {
    amount: amountKobo,
  });
  return data.data;
}

export interface FundingRequeryResult {
  status: 'credited' | 'already-completed' | 'still-pending' | 'failed' | 'no-transaction' | 'not-monnify';
  reference: string;
  providerStatus: string | null;
  amountPaidKobo?: number;
  message: string;
  at: string;
}

export async function requeryFundingPayment(
  reference: string,
): Promise<FundingRequeryResult> {
  const res = await api.post<{ message?: string; data: FundingRequeryResult }>(
    `/wallet/funding/payments/${encodeURIComponent(reference)}/requery`,
  );
  return { ...res.data, message: res.message ?? res.data?.message ?? '' };
}

export interface FundingAccountRequerySummary {
  accountsChecked: number;
  transactionsSeen: number;
  credited: number;
  alreadyCredited: number;
  pendingChecked: number;
  stillPending: number;
  held: number;
  errors: string[];
}

export async function requeryFundingAccount(): Promise<{
  message: string;
  summary: FundingAccountRequerySummary;
}> {
  const res = await api.post<{ message?: string; data: FundingAccountRequerySummary }>(
    '/wallet/funding/account/requery',
  );
  return { message: res.message ?? '', summary: res.data };
}

export async function redeemCoupon(code: string): Promise<{ message: string; amountKobo?: number }> {
  const res = await api.post<{ message?: string; data?: { amountKobo?: number } }>(
    '/wallet/funding/coupon/redeem',
    { code },
  );
  return { message: res.message ?? 'Your wallet has been credited.', amountKobo: res.data?.amountKobo };
}

// ————— Referrals —————

export interface ReferralAward {
  id: string;
  trigger: string; // FIRST_PURCHASE | SIGNUP
  amount: number; // kobo
  creditedAt: string | null;
  createdAt: string;
}

export interface ReferralCommissionEntry {
  id: string;
  serviceType: string;
  amountKobo: number;
  status: string;
  creditedAt: string | null;
  createdAt: string;
}

export interface ReferralCommissionProgram {
  enabled: boolean;
  duration: "LIFETIME" | "UNTIL_DATE";
  endDate: string | null;
  services: string[];
  monthlyCapKobo: number;
}

export interface ReferralReferredUser {
  id: string;
  username: string;
  joinedAt: string;
  status: string;
}

export interface ReferralStats {
  username: string | null;
  referralCode: string | null;
  referralLink: string | null;
  referredUsers: ReferralReferredUser[];
  referredCount: number;
  totalEarnedKobo: number;
  totalBonusKobo: number;
  totalCommissionKobo: number;
  recentAwards: ReferralAward[];
  recentCommissions: ReferralCommissionEntry[];
  commissionProgram: ReferralCommissionProgram;
}

export function useReferralStats() {
  return useQuery({
    queryKey: ["referrals", "stats"],
    queryFn: async () => {
      const data = await api.get<{ data: ReferralStats }>("/referrals/stats");
      return data.data;
    },
    enabled: enabledWhenAuthenticated(),
  });
}
