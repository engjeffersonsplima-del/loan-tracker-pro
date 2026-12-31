import type { DBLoan } from '@/hooks/useLoansDB';

export const OFFLINE_KEY = 'cobracerto:offline-loans:v1';
export interface OfflineSnapshot {
  version: 1;
  userId: string;
  savedAt: string;
  loans: DBLoan[];
}

// This is a device-local copy, never an authentication session or write queue.
export function readOfflineLoans(userId?: string): OfflineSnapshot | null {
  try {
    const value = JSON.parse(localStorage.getItem(OFFLINE_KEY) || 'null');
    if (!value || value.version !== 1 || typeof value.userId !== 'string' ||
        !Number.isFinite(Date.parse(value.savedAt)) || !Array.isArray(value.loans) ||
        (userId && value.userId !== userId) ||
        value.loans.some((l: DBLoan) => l.user_id !== value.userId ||
          typeof l.id !== 'string' || typeof l.borrower_name !== 'string' ||
          typeof l.status !== 'string' || typeof l.loan_date !== 'string' ||
          !Number.isFinite(l.amount) || !Array.isArray(l.payments) ||
          l.payments.some(p => p.loan_id !== l.id || !Number.isFinite(p.amount)))) return null;
    return value;
  } catch { return null; }
}

export function saveOfflineLoans(userId: string, loans: DBLoan[]): OfflineSnapshot {
  if (loans.some(l => l.user_id !== userId)) throw new Error('Conta incompatível');
  const snapshot: OfflineSnapshot = { version: 1, userId, savedAt: new Date().toISOString(), loans };
  localStorage.setItem(OFFLINE_KEY, JSON.stringify(snapshot));
  window.dispatchEvent(new Event('offline-loans-changed'));
  return snapshot;
}

export function clearOfflineLoans() {
  try { localStorage.removeItem(OFFLINE_KEY); } catch { /* Storage unavailable */ }
  window.dispatchEvent(new Event('offline-loans-changed'));
}

export function keepOfflineAccount(userId: string) {
  const snapshot = readOfflineLoans();
  if (snapshot && snapshot.userId !== userId) clearOfflineLoans();
}