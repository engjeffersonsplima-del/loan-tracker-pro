import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from 'sonner';
import { computeLoansStats } from '@/lib/loanCalculations';
import { readOfflineLoans, saveOfflineLoans } from '@/lib/offlineLoans';

export interface DBLoan {
  id: string;
  user_id: string;
  customer_id: string | null;
  borrower_name: string;
  amount: number;
  loan_date: string;
  due_date: string | null;
  payment_method: string;
  notes: string | null;
  installments: number;
  status: string;
  interest_rate: number;
  late_interest_rate: number;
  interest_type?: string;
  indefinite_term?: boolean;
  loan_type?: string;
  cycle_period?: 'mensal' | 'semanal' | string;
  interest_paid_this_month?: boolean;
  payments: DBPayment[];
}

export interface DBPayment {
  id: string;
  loan_id: string;
  amount: number;
  date: string;
}

function computeStatus(amount: number, totalPaid: number, dueDate: string | null): string {
  if (totalPaid >= amount) return 'pago';
  const now = new Date();
  if (!dueDate) {
    return totalPaid > 0 ? 'parcial' : 'em_dia';
  }
  const due = new Date(dueDate);
  if (totalPaid > 0 && totalPaid < amount) {
    return now > due ? 'atrasado' : 'parcial';
  }
  return now > due ? 'atrasado' : 'em_dia';
}

/**
 * Resolve o status exibido preservando escolhas manuais do usuário
 * (ex.: marcou como "atrasado" via Select). Só recalcula automaticamente
 * quando o valor salvo é "em_dia" — nesse caso detecta atraso pelo vencimento.
 */
function resolveDisplayStatus(dbStatus: string, amount: number, totalPaid: number, dueDate: string | null): string {
  if (totalPaid >= amount) return 'pago';
  // Respeita status definido manualmente pelo usuário
  if (dbStatus === 'pago' || dbStatus === 'atrasado' || dbStatus === 'parcial') {
    return dbStatus;
  }
  // Apenas quando está "em_dia" (padrão) computamos automaticamente
  return computeStatus(amount, totalPaid, dueDate);
}

export function useLoansDB(onCustomerCreated?: () => void) {
  const { user } = useAuth();
  const [loans, setLoans] = useState<DBLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [snapshot, setSnapshot] = useState(() => readOfflineLoans(user?.id));
  const [cacheError, setCacheError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const requestId = useRef(0);

  const fetchLoans = useCallback(async () => {
    if (!user) return;
    const request = ++requestId.current;
    setLoading(true);
    try {
    if (!navigator.onLine) throw new Error('Offline');
    const loansData = [];
    for (let offset = 0; ; ) {
    const { data, error } = await supabase
      .from('loans')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .order('id')
      .range(offset, offset + 499)
      .abortSignal(AbortSignal.timeout(8000));
    if (error) throw error;
    if (!data?.length) break;
    loansData.push(...data); offset += data.length;
    }
    const paymentsData = [];
    for (let offset = 0; ; ) {
    const { data, error } = await supabase
      .from('payments')
      .select('*')
      .eq('user_id', user.id)
      .order('date', { ascending: true })
      .order('id')
      .range(offset, offset + 499)
      .abortSignal(AbortSignal.timeout(8000));
    if (error) throw error;
    if (!data?.length) break;
    paymentsData.push(...data); offset += data.length;
    }
    if (request !== requestId.current) return;

    const paymentsByLoan = new Map<string, DBPayment[]>();
    (paymentsData || []).forEach(p => {
      const list = paymentsByLoan.get(p.loan_id) || [];
      list.push({ id: p.id, loan_id: p.loan_id, amount: p.amount, date: p.date });
      paymentsByLoan.set(p.loan_id, list);
    });

    const enriched: DBLoan[] = (loansData || []).map(l => {
      const loanPayments = paymentsByLoan.get(l.id) || [];
      const totalPaid = loanPayments.reduce((sum, payment) => sum + payment.amount, 0);

      return {
        ...l,
        payments: loanPayments,
        status: resolveDisplayStatus(l.status, l.amount, totalPaid, l.due_date),
      };
    });

    setLoans(enriched);
    setOffline(false);
    setLoaded(true);
    if (readOfflineLoans(user.id)) {
      try { setSnapshot(saveOfflineLoans(user.id, enriched)); setCacheError(false); }
      catch { setCacheError(true); }
    }
    setLoading(false);

    // Backfill: ensure every borrower_name in loans exists in customers table
    const { data: existingCustomers, error: customerError } = await supabase
      .from('customers')
      .select('id, name')
      .eq('user_id', user.id);
    if (customerError || request !== requestId.current || !navigator.onLine) return;

    const existingNames = new Set(
      (existingCustomers || []).map(c => c.name.trim().toLowerCase())
    );
    const loanNames = new Set(
      (loansData || []).map(l => l.borrower_name.trim()).filter(Boolean)
    );
    const missingNames = Array.from(loanNames).filter(
      n => !existingNames.has(n.toLowerCase())
    );

    if (missingNames.length > 0) {
      const toInsert = missingNames.map(name => ({ user_id: user.id, name }));
      const { error: insertErr } = await supabase.from('customers').insert(toInsert);
      if (!insertErr) {
        onCustomerCreated?.();
      }
    }
    } catch {
      if (request !== requestId.current) return;
      const saved = readOfflineLoans(user.id);
      setSnapshot(saved);
      setLoans(saved?.loans || []);
      setOffline(true);
      setLoading(false);
    }
  }, [user, onCustomerCreated]);

  useEffect(() => {
    setLoans([]);
    setSnapshot(user ? readOfflineLoans(user.id) : null);
    setLoaded(false);
    fetchLoans();
    const reconnect = () => { fetchLoans(); };
    const disconnect = () => setOffline(true);
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', disconnect);
    return () => { ++requestId.current; window.removeEventListener('online', reconnect); window.removeEventListener('offline', disconnect); };
  }, [fetchLoans]);

  const readOnly = offline || loading || !navigator.onLine;
  const denyOfflineWrite = () => {
    if (!readOnly) return false;
    toast.error('Conecte-se ao Lovable Cloud antes de fazer alterações.');
    return true;
  };
  const saveForOffline = () => {
    if (!user || readOnly || !loaded) return;
    try { setSnapshot(saveOfflineLoans(user.id, loans)); setCacheError(false); toast.success('Cópia salva neste dispositivo.'); }
    catch { setCacheError(true); toast.error('Não foi possível salvar no dispositivo.'); }
  };

  const addLoan = useCallback(async (data: {
    borrowerName: string;
    amount: number;
    loanDate: string;
    dueDate: string | null;
    paymentMethod: string;
    notes: string;
    installments: number;
    customerId?: string;
    interestRate?: number;
    lateInterestRate?: number;
    interestType?: 'simples' | 'composto';
    indefiniteTerm?: boolean;
    loanType?: 'juros_mensal' | 'parcelas_fixas';
    cyclePeriod?: 'mensal' | 'semanal';
  }) => {
    if (!user || denyOfflineWrite()) return;
    // Auto-create customer if name doesn't match an existing one
    let customerId = data.customerId || null;
    if (!customerId) {
      const { data: existing } = await supabase
        .from('customers')
        .select('id')
        .eq('user_id', user.id)
        .ilike('name', data.borrowerName.trim())
        .maybeSingle();
      if (existing) {
        customerId = existing.id;
      } else {
        const { data: created } = await supabase
          .from('customers')
          .insert({ user_id: user.id, name: data.borrowerName.trim() })
          .select('id')
          .maybeSingle();
        if (created) {
          customerId = created.id;
          onCustomerCreated?.();
        }
      }
    }

    const { error } = await supabase.from('loans').insert({
      user_id: user.id,
      customer_id: customerId,
      borrower_name: data.borrowerName,
      amount: data.amount,
      loan_date: data.loanDate,
      due_date: data.dueDate,
      payment_method: data.paymentMethod,
      notes: data.notes,
      installments: data.installments,
      status: 'em_dia',
      interest_rate: data.interestRate || 0,
      late_interest_rate: data.lateInterestRate || 0,
      interest_type: data.interestType || 'simples',
      indefinite_term: data.indefiniteTerm || false,
      loan_type: data.loanType || 'parcelas_fixas',
      cycle_period: data.cyclePeriod || 'mensal',
    });
    if (error) {
      toast.error('Erro ao salvar empréstimo');
      console.error(error);
    } else {
      toast.success('Empréstimo salvo!');
      await fetchLoans();
    }
  }, [readOnly, user, fetchLoans, onCustomerCreated]);

  const deleteLoan = useCallback(async (id: string) => {
    if (!user || denyOfflineWrite()) return;
    const { error } = await supabase.from('loans').delete().eq('id', id);
    if (error) {
      toast.error('Erro ao excluir empréstimo');
    } else {
      toast.success('Empréstimo excluído!');
      await fetchLoans();
    }
  }, [readOnly, user, fetchLoans]);

  const addPayment = useCallback(async (loanId: string, amount: number) => {
    if (!user || denyOfflineWrite()) return;
    const { error } = await supabase.from('payments').insert({
      loan_id: loanId,
      user_id: user.id,
      amount,
      date: new Date().toISOString().split('T')[0],
    });
    if (error) {
      toast.error('Erro ao registrar pagamento');
      console.error(error);
      return;
    }

    // Update loan status
    const loan = loans.find(l => l.id === loanId);
    if (loan) {
      const totalPaid = loan.payments.reduce((s, p) => s + p.amount, 0) + amount;
      const newStatus = computeStatus(loan.amount, totalPaid, loan.due_date);
      await supabase.from('loans').update({ status: newStatus }).eq('id', loanId);
    }

    toast.success('Pagamento registrado!');
    await fetchLoans();
  }, [readOnly, user, loans, fetchLoans]);

  const markAsPaid = useCallback(async (loanId: string) => {
    if (!user || denyOfflineWrite()) return;
    const loan = loans.find(l => l.id === loanId);
    if (!loan) return;

    const totalPaid = loan.payments.reduce((s, p) => s + p.amount, 0);
    const remaining = loan.amount - totalPaid;

    if (remaining > 0) {
      await supabase.from('payments').insert({
        loan_id: loanId,
        user_id: user.id,
        amount: remaining,
        date: new Date().toISOString().split('T')[0],
      });
    }

    await supabase.from('loans').update({ status: 'pago' }).eq('id', loanId);
    toast.success('Empréstimo marcado como pago!');
    await fetchLoans();
  }, [readOnly, user, loans, fetchLoans]);

  const stats = useMemo(() => {
    return computeLoansStats(loans);
  }, [loans]);

  const updateLoan = useCallback(async (id: string, data: {
    borrowerName: string;
    amount: number;
    loanDate: string;
    dueDate: string | null;
    paymentMethod: string;
    notes: string;
    installments: number;
    interestRate?: number;
    lateInterestRate?: number;
    interestType?: 'simples' | 'composto';
    indefiniteTerm?: boolean;
    loanType?: 'juros_mensal' | 'parcelas_fixas';
    cyclePeriod?: 'mensal' | 'semanal';
  }) => {
    if (!user || denyOfflineWrite()) return;
    const { error } = await supabase.from('loans').update({
      borrower_name: data.borrowerName,
      amount: data.amount,
      loan_date: data.loanDate,
      due_date: data.dueDate,
      payment_method: data.paymentMethod,
      notes: data.notes,
      installments: data.installments,
      interest_rate: data.interestRate || 0,
      late_interest_rate: data.lateInterestRate || 0,
      interest_type: data.interestType || 'simples',
      indefinite_term: data.indefiniteTerm || false,
      loan_type: data.loanType || 'parcelas_fixas',
      cycle_period: data.cyclePeriod || 'mensal',
    }).eq('id', id);
    if (error) {
      toast.error('Erro ao atualizar empréstimo');
      console.error(error);
    } else {
      toast.success('Empréstimo atualizado!');
      await fetchLoans();
    }
  }, [readOnly, user, fetchLoans]);

  const updateStatus = useCallback(async (id: string, status: string) => {
    if (!user || denyOfflineWrite()) return;
    const { error } = await supabase.from('loans').update({ status }).eq('id', id);
    if (error) {
      toast.error('Erro ao alterar status');
      console.error(error);
    } else {
      toast.success('Status atualizado!');
      await fetchLoans();
    }
  }, [readOnly, user, fetchLoans]);

  const updateLoanDate = useCallback(async (id: string, loanDate: string) => {
    if (!user || denyOfflineWrite()) return;
    const { error } = await supabase.from('loans').update({ loan_date: loanDate }).eq('id', id);
    if (error) {
      toast.error('Erro ao alterar data de solicitação');
      console.error(error);
    } else {
      toast.success('Data de solicitação atualizada!');
      await fetchLoans();
    }
  }, [readOnly, user, fetchLoans]);

  const updatePayment = useCallback(async (paymentId: string, data: { amount?: number; date?: string }) => {
    if (!user || denyOfflineWrite()) return;
    const { error } = await supabase.from('payments').update(data).eq('id', paymentId);
    if (error) {
      toast.error('Erro ao atualizar pagamento');
      console.error(error);
    } else {
      toast.success('Pagamento atualizado!');
      await fetchLoans();
    }
  }, [readOnly, user, fetchLoans]);

  const deletePayment = useCallback(async (paymentId: string) => {
    if (!user || denyOfflineWrite()) return;
    const { error } = await supabase.from('payments').delete().eq('id', paymentId);
    if (error) {
      toast.error('Erro ao excluir pagamento');
      console.error(error);
    } else {
      toast.success('Pagamento excluído!');
      await fetchLoans();
    }
  }, [readOnly, user, fetchLoans]);

  return { loans, loading, offline, snapshot, cacheError, loaded, saveForOffline, stats, addLoan, updateLoan, deleteLoan, addPayment, markAsPaid, updateStatus, updateLoanDate, updatePayment, deletePayment, refetch: fetchLoans };
}
