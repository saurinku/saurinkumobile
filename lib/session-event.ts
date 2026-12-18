type Listener = () => void;

/**
 * Global "session died" signal (refresh failed with an explicit rejection).
 * Multiple modules subscribe (AuthProvider routes to login, the root layout
 * clears the query cache), so listeners live in a Set — a single slot let the
 * last subscriber silently overwrite the first and broke the logout redirect.
 */
const sessionExpiredListeners = new Set<Listener>();

/**
 * Sticky "dead session" latch. Once the server has rejected a refresh token
 * we treat the session as over; React Query hooks read this so nothing fires
 * an authenticated request while the app is on (or heading to) the login
 * screen. Login clears the latch.
 */
let sessionDead = false;

export function isSessionActive(): boolean {
  return !sessionDead;
}

export function markSessionActive(): void {
  sessionDead = false;
}

export function onSessionExpired(listener: Listener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

export function emitSessionExpired(): void {
  sessionDead = true;
  // Snapshot so a listener that (un)subscribes mid-emit can't skip others.
  for (const listener of [...sessionExpiredListeners]) {
    try {
      listener();
    } catch {
      // one broken listener must not stop the rest
    }
  }
}
