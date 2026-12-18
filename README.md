# SaurinkuData Mobile (React Native / Expo Go)

Companion mobile app for the SaurinkuData platform. Built with Expo and React Native.

## Setup

Install packages in this folder:

```bash
npm install
```

Copy `.env.example` to `.env` only if you need to set `EXPO_PUBLIC_API_URL`.

## Run

```bash
npm start        # alias: npm run dev
```

Scan the QR code with **Expo Go** (Android) or the Camera app (iOS).

The API is expected on **port 3000** (`/api/v1`). The app picks its API host
automatically: the machine running the Expo bundler (works for real phones on
the same Wi-Fi and simulators), `10.0.2.2` on Android emulators, or override
with `EXPO_PUBLIC_API_URL`.

### Pointing the app at your API

The client auto-picks a base URL:

| Environment | Base URL |
| --- | --- |
| Expo Go on a real phone (same Wi-Fi) | `http://<PC-LAN-IP>:3000/api/v1` — resolved automatically |
| Android emulator | `http://10.0.2.2:3000/api/v1` (host loopback) |
| iOS simulator | `http://localhost:3000/api/v1` |

Override via env before starting:

```bash
EXPO_PUBLIC_API_URL=http://192.168.1.20:3000/api/v1 npm run start
```

For real devices the fastest path is usually:

```bash
EXPO_PUBLIC_API_URL=http://$(ipconfig | grep -Eo '192\.168\.[0-9]+\.[0-9]+' | head -1):3000/api/v1 npm run start
```

## Features

- Email/password auth with JWT refresh-token rotation (SecureStore-backed)
- Home: wallet balance, quick actions, monthly stats, recent transactions
- Wallet: balance + paginated ledger with load-more
- **Fund Wallet**: Paystack hosted checkout with settlement polling; a dev
  simulation mode (no/invalid Paystack key + `FUNDING_SIMULATION=true`) lets you
  test the full flow without a real gateway
- Transactions: history with status/service-type filters
- Airtime & Data purchases with 4-digit PIN modal, success screen
- Cable TV subscriptions (DStv/GOtv/Startimes) with smartcard verification and plan picker
- Electricity bill payments with meter verification and prepaid token display
- Beneficiaries: save/manage frequent recipients per service type, with one-tap
  autofill chips inside every purchase flow
- Transaction detail screen (tap any row) with receipt metadata and copyable
  reference / prepaid token
- Notifications: unread highlighting, tap-to-read, mark all read
- Referrals: stats, tap-to-copy referral code, bonus history
- Push notifications (expo-notifications): device tokens registered on login,
  purchase status pushes from the API, tap a push to open the transaction.
  **Requires a development build** — Android Expo Go removed remote push in
  SDK 53, so in Expo Go the app silently skips push registration (everything
  else works); iOS Expo Go still receives pushes.
- PIN-required notice that deep-links to profile when no PIN is set
- Profile: account info, set/change transaction PIN, change password, logout

## Notes

- Money is handled in **kobo** end-to-end; `formatNaira` converts for display.
- Purchases send an `idempotency-key` header (UUID v4) to make retries safe.
- Wrong PIN / wrong password returns **403** (not 401) from the API, so it never triggers the refresh/logout path — the app surfaces the server message instead.
- PIN lockout (5 wrong attempts → 15 min) applies to customers; error text comes from the API.
