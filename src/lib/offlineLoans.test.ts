import { beforeEach, describe, expect, it } from 'vitest';
import { clearOfflineLoans, keepOfflineAccount, OFFLINE_KEY, readOfflineLoans, saveOfflineLoans } from './offlineLoans';
import type { DBLoan } from '@/hooks/useLoansDB';
import { isPreviewHost } from './offlineHost';

const loan = { id: 'loan-1', user_id: 'account-1', borrower_name: 'Cliente de teste', status: 'em_dia', loan_date: '2026-12-01', amount: 1500, payments: [{ id: 'payment-1', loan_id: 'loan-1', amount: 100, date: '2026-12-01' }] } as DBLoan;
beforeEach(() => localStorage.clear());
describe('Cópia offline somente leitura', () => {
  it('preserva IDs, valores e pagamentos na cópia salva', () => {
    saveOfflineLoans('account-1', [loan]);
    expect(readOfflineLoans('account-1')?.loans).toEqual([loan]);
  });
  it('não entrega a cópia para outra conta', () => {
    saveOfflineLoans('account-1', [loan]);
    expect(readOfflineLoans('account-2')).toBeNull();
  });
  it('apaga a cópia quando a conta muda', () => {
    saveOfflineLoans('account-1', [loan]); keepOfflineAccount('account-2');
    expect(readOfflineLoans()).toBeNull();
  });
  it('apaga a cópia ao sair', () => {
    saveOfflineLoans('account-1', [loan]); clearOfflineLoans();
    expect(readOfflineLoans()).toBeNull();
  });
  it('não grava registros de outra conta', () => {
    expect(() => saveOfflineLoans('account-2', [loan])).toThrow();
    expect(readOfflineLoans()).toBeNull();
  });
  it('trata cópia corrompida como indisponível', () => {
    localStorage.setItem(OFFLINE_KEY, '{'); expect(readOfflineLoans()).toBeNull();
  });
  it('preserva uma lista vazia legítima', () => {
    saveOfflineLoans('account-1', []); expect(readOfflineLoans()?.loans).toEqual([]);
  });
});
it('recusa hosts de prévia sem bloquear domínio publicado', () => {
  expect(isPreviewHost('id-preview--example.lovable.app')).toBe(true);
  expect(isPreviewHost('preview-2--example.gpt-eng.com')).toBe(true);
  expect(isPreviewHost('project--example-dev.lovable.app')).toBe(true);
  expect(isPreviewHost('example.lovableproject.com')).toBe(true);
  expect(isPreviewHost('friendly-loan-log.lovable.app')).toBe(false);
  expect(isPreviewHost('preview-v2--shop.example.com')).toBe(false);
});