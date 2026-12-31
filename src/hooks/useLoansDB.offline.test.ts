import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useLoansDB, DBLoan } from './useLoansDB';
import { readOfflineLoans, saveOfflineLoans } from '@/lib/offlineLoans';

const mocks = vi.hoisted(() => ({ from: vi.fn(), error: vi.fn(), user: { id: 'owner' } }));
vi.mock('./useAuth', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from } }));
vi.mock('sonner', () => ({ toast: { error: mocks.error, success: vi.fn() } }));
const saved = { id: 'loan', user_id: 'owner', borrower_name: 'Teste offline', amount: 1000, loan_date: '2026-01-01', due_date: null, status: 'em_dia', interest_rate: 0, late_interest_rate: 0, payments: [{ id: 'payment', loan_id: 'loan', amount: 100, date: '2026-01-02' }] } as DBLoan;
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); });
function failedQuery() {
  const query = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(), abortSignal: vi.fn() };
  for (const key of ['select', 'eq', 'order', 'range'] as const) query[key].mockReturnValue(query);
  query.abortSignal.mockResolvedValue({ data: null, error: new Error('Cloud indisponível') });
  return query;
}
it('usa a cópia e bloqueia todos os comandos de alteração quando o Cloud falha', async () => {
  saveOfflineLoans('owner', [saved]); mocks.from.mockReturnValue(failedQuery());
  const { result } = renderHook(() => useLoansDB());
  await waitFor(() => expect(result.current.offline).toBe(true));
  expect(result.current.loans).toEqual([saved]);
  mocks.from.mockClear();
  await act(async () => {
    await result.current.deleteLoan('loan'); await result.current.addPayment('loan', 50);
    await result.current.markAsPaid('loan'); await result.current.updateStatus('loan', 'pago');
    await result.current.updateLoanDate('loan', '2026-01-10');
    await result.current.updatePayment('payment', { amount: 200 }); await result.current.deletePayment('payment');
    await result.current.addLoan({ borrowerName: 'X', amount: 10, loanDate: '2026-01-01', dueDate: null, paymentMethod: 'pix', notes: '', installments: 1 });
    await result.current.updateLoan('loan', { borrowerName: 'X', amount: 10, loanDate: '2026-01-01', dueDate: null, paymentMethod: 'pix', notes: '', installments: 1 });
  });
  expect(mocks.from).not.toHaveBeenCalled();
  expect(mocks.error).toHaveBeenCalledTimes(9);
  expect(readOfflineLoans()?.loans).toEqual([saved]);
});
it('não tenta acessar o Cloud quando o dispositivo está sem internet', async () => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
  saveOfflineLoans('owner', [saved]);
  const { result } = renderHook(() => useLoansDB());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.loans).toEqual([saved]); expect(mocks.from).not.toHaveBeenCalled();
});
it('não sobrescreve pagamentos salvos se somente a leitura de pagamentos falhar', async () => {
  saveOfflineLoans('owner', [saved]);
  const query = failedQuery();
  query.abortSignal.mockResolvedValueOnce({ data: [{ ...saved, payments: undefined }], error: null }).mockResolvedValueOnce({ data: [], error: null });
  mocks.from.mockImplementation(table => table === 'loans' ? query : failedQuery());
  const { result } = renderHook(() => useLoansDB());
  await waitFor(() => expect(result.current.offline).toBe(true));
  expect(readOfflineLoans()?.loans[0].payments).toEqual(saved.payments);
});