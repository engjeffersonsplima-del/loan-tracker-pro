import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { OfflineSnapshot, clearOfflineLoans } from '@/lib/offlineLoans';
import type { DBLoan } from '@/hooks/useLoansDB';

const money = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const date = (s: string) => s?.slice(0, 10).split('-').reverse().join('/') || 'Sem vencimento';

export function OfflineLoans({ snapshot, onRetry, onClear }: {
  snapshot: OfflineSnapshot | null;
  onRetry: () => void;
  onClear?: () => void;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<DBLoan | null>(null);
  const [hidden, setHidden] = useState(true);
  const display = (value: number) => hidden ? '••••••' : money(value);
  return <main className="max-w-lg mx-auto min-h-screen bg-background px-4 py-6 space-y-4">
    <h1 className="text-xl font-bold">Empréstimos offline</h1>
    <div role="status" className="rounded-xl border border-border bg-muted p-4 space-y-2 text-sm">
      <p className="font-semibold">Somente consulta • cópia deste dispositivo</p>
      <p>Não é possível criar, editar, excluir ou registrar pagamentos neste modo.</p>
      {snapshot && <p>Última atualização: {new Date(snapshot.savedAt).toLocaleString('pt-BR')} · {snapshot.loans.length} empréstimos</p>}
      <p>Os valores e status são os da última atualização, não a situação atual do Lovable Cloud.</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={onRetry}>Tentar conectar</Button>
      <Button variant="outline" onClick={() => setHidden(!hidden)}>{hidden ? 'Mostrar valores' : 'Ocultar valores'}</Button>
      {snapshot && <Button variant="outline" onClick={() => { clearOfflineLoans(); setSelected(null); onClear?.(); }}>Apagar cópia local</Button>}
    </div>
    {!snapshot ? <p>Nenhum empréstimo salvo neste dispositivo. Conecte-se à sua conta e salve uma cópia para consulta offline.</p> : selected ? <>
      <Button variant="ghost" onClick={() => setSelected(null)}>Voltar aos empréstimos</Button>
      <Card><CardContent className="p-4 space-y-3">
        <h2 className="text-lg font-semibold">{selected.borrower_name}</h2>
        <p>Valor emprestado: {display(selected.amount)}</p>
        <p>Solicitado em: {date(selected.loan_date)}</p>
        <p>Vencimento: {date(selected.due_date)}</p>
        <p>Status salvo: {selected.status.replace('_', ' ')}</p>
        <p>Taxa de juros: {hidden ? '••••••' : `${selected.interest_rate}%`}</p>
        <p>Parcelas: {selected.installments}</p>
        {selected.notes && <p className="whitespace-pre-wrap">Observações: {selected.notes}</p>}
        <h3 className="font-semibold">Pagamentos salvos</h3>
        {selected.payments.length === 0 ? <p>Nenhum pagamento salvo.</p> : selected.payments.map(p =>
          <p key={p.id}>{date(p.date)} — {display(p.amount)}</p>)}
        <p>Total recebido registrado: {display(selected.payments.reduce((sum, p) => sum + p.amount, 0))}</p>
      </CardContent></Card>
    </> : <>
      <Input aria-label="Buscar empréstimo offline" placeholder="Buscar por nome..." value={search} onChange={e => setSearch(e.target.value)} />
      {snapshot.loans.filter(l => l.borrower_name.toLowerCase().includes(search.toLowerCase())).map(l =>
        <button key={l.id} onClick={() => setSelected(l)} className="w-full text-left rounded-xl border border-border bg-card p-4 space-y-1">
          <span className="block font-semibold">{l.borrower_name}</span>
          <span className="block text-sm">{display(l.amount)} · {l.status.replace('_', ' ')}</span>
          <span className="block text-xs text-muted-foreground">Solicitado em: {date(l.loan_date)}</span>
        </button>)}
      {snapshot.loans.filter(l => l.borrower_name.toLowerCase().includes(search.toLowerCase())).length === 0 && <p>Nenhum empréstimo encontrado.</p>}
    </>}
  </main>;
}