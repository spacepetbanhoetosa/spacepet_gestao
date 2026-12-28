import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModalDialog } from '../components/ModalDialog';
import { apiRequest } from '../lib/api';
import { formatBrl, type FinancialEntry } from '../../shared/types';

const CATEGORY_LABELS: Record<FinancialEntry['category'], string> = {
  servico_avulso: 'Banho & Tosa Avulso',
  pacote_assinatura: 'Clube / Pacote Fixo',
  taxidog: 'Taxa TaxiDog',
  insumos_banho: 'Shampoos & Cosméticos',
  combustivel_taxidog: 'Combustível TaxiDog',
  comissao_equipe: 'Comissão Equipe',
  manutencao: 'Afiação & Manutenção',
  fixo_estrutura: 'Estrutura & Energia',
};

export function FinanceiroPage() {
  const { data, refresh, notifyToast } = useWorkspace();

  const [filter, setFilter] = useState<'todos' | 'receita' | 'despesa' | 'pendente'>('todos');
  const [modalOpen, setModalOpen] = useState(false);

  const [type, setType] = useState<'receita' | 'despesa'>('receita');
  const [category, setCategory] = useState<FinancialEntry['category']>('servico_avulso');
  const [title, setTitle] = useState('');
  const [amountBrl, setAmountBrl] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<'pago' | 'pendente'>('pago');
  const [paymentMethod, setPaymentMethod] = useState<FinancialEntry['paymentMethod']>('pix');

  const entries = data?.financialEntries || [];

  const summary = useMemo(() => {
    let paidRevenue = 0;
    let pendingRevenue = 0;
    let paidExpense = 0;
    let pendingExpense = 0;
    let fuelExpense = 0;

    for (const e of entries) {
      if (e.type === 'receita') {
        if (e.status === 'pago') paidRevenue += e.amountCents;
        else pendingRevenue += e.amountCents;
      } else {
        if (e.status === 'pago') paidExpense += e.amountCents;
        else pendingExpense += e.amountCents;
        if (e.category === 'combustivel_taxidog') fuelExpense += e.amountCents;
      }
    }

    return {
      paidRevenue,
      pendingRevenue,
      totalExpense: paidExpense + pendingExpense,
      netBalance: paidRevenue - paidExpense,
      fuelExpense,
    };
  }, [entries]);

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (filter === 'receita') return e.type === 'receita';
      if (filter === 'despesa') return e.type === 'despesa';
      if (filter === 'pendente') return e.status === 'pendente';
      return true;
    });
  }, [entries, filter]);

  const handleOpenCreate = (initialType: 'receita' | 'despesa') => {
    setType(initialType);
    setCategory(initialType === 'receita' ? 'servico_avulso' : 'insumos_banho');
    setTitle('');
    setAmountBrl('');
    setDueDate(data?.todayIso || '');
    setStatus('pago');
    setModalOpen(true);
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountBrl.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      notifyToast('Informe um valor válido em reais.');
      return;
    }
    try {
      await apiRequest('POST', '/api/finance', {
        type,
        category,
        title,
        amountCents: Math.round(numeric * 100),
        entryDate: data?.todayIso,
        dueDate: dueDate || data?.todayIso,
        status,
        paymentMethod,
      });
      setModalOpen(false);
      await refresh(true);
      notifyToast('Lançamento registrado no caixa!');
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleSettle = async (entry: FinancialEntry) => {
    await apiRequest('PATCH', `/api/finance/${entry.id}`, { status: 'pago' });
    await refresh(true);
    notifyToast(`Baixa confirmada: ${entry.title}`);
  };

  const handleDelete = async (id: string) => {
    await apiRequest('DELETE', `/api/finance/${id}`);
    await refresh(true);
    notifyToast('Lançamento excluído.');
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 20,
        }}
      >
        <div>
          <h1 tabIndex={-1} style={{ fontSize: '1.65rem', marginBottom: 4 }}>
            Caixa &amp; Controle Financeiro
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.93rem' }}>
            Receitas de serviços e pacotes, contas a receber, custos de cosméticos, manutenção e
            combustível do TaxiDog.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => handleOpenCreate('despesa')}
          >
            Lançar Despesa
          </button>
          <button
            type="button"
            id="btn-new-finance-entry"
            className="btn btn--primary"
            onClick={() => handleOpenCreate('receita')}
          >
            <Plus size={17} />
            Nova Receita
          </button>
        </div>
      </div>

      {/* Executive KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-card__label">Receita Confirmada</div>
          <div className="kpi-card__value" style={{ color: 'var(--brand-mint)' }}>
            {formatBrl(summary.paidRevenue)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card__label">A Receber (Pendente)</div>
          <div className="kpi-card__value" style={{ color: 'var(--brand-amber)' }}>
            {formatBrl(summary.pendingRevenue)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card__label">Despesas &amp; Insumos</div>
          <div className="kpi-card__value" style={{ color: 'var(--brand-coral)' }}>
            {formatBrl(summary.totalExpense)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card__label">Saldo Líquido em Caixa</div>
          <div className="kpi-card__value">{formatBrl(summary.netBalance)}</div>
        </div>
      </div>

      {/* Filter Strip */}
      <div className="chip-scroll" style={{ marginBottom: 16 }}>
        {(
          [
            ['todos', `Todos (${entries.length})`],
            ['receita', 'Entradas / Receitas'],
            ['despesa', 'Saídas / Despesas'],
            ['pendente', 'Pendentes / Vencimentos'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`filter-chip ${filter === k ? 'filter-chip--active' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Ledger Table / Cards */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Extrato financeiro e lançamentos"
        className="table-wrapper"
      >
        <table className="responsive-table tabular">
          <thead>
            <tr>
              <th>Lançamento</th>
              <th>Categoria</th>
              <th>Vencimento</th>
              <th>Status</th>
              <th>Valor</th>
              <th style={{ textAlign: 'right' }}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.id}>
                <th>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {item.type === 'receita' ? (
                      <ArrowUpRight size={17} color="var(--brand-mint)" style={{ flexShrink: 0 }} />
                    ) : (
                      <ArrowDownRight size={17} color="var(--brand-coral)" style={{ flexShrink: 0 }} />
                    )}
                    <div>
                      <strong>{item.title}</strong>
                      {item.tutorName ? (
                        <div style={{ fontSize: '0.78rem', fontWeight: 400, color: 'var(--ink-muted)' }}>
                          Cliente: {item.tutorName}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </th>
                <td data-label="Categoria">
                  <span className="badge badge--neutral">
                    {CATEGORY_LABELS[item.category] || item.category}
                  </span>
                </td>
                <td data-label="Vencimento">{item.dueDate.split('-').reverse().join('/')}</td>
                <td data-label="Status">
                  <span
                    className={`badge ${
                      item.status === 'pago' ? 'badge--mint' : 'badge--amber'
                    }`}
                  >
                    {item.status === 'pago' ? 'Quitado' : 'Pendente'} ({item.paymentMethod.toUpperCase()})
                  </span>
                </td>
                <td
                  data-label="Valor"
                  style={{
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    color:
                      item.type === 'receita' ? 'var(--brand-mint)' : 'var(--brand-coral)',
                  }}
                >
                  {item.type === 'despesa' ? '- ' : '+ '}
                  {formatBrl(item.amountCents)}
                </td>
                <td data-label="Ações" style={{ textAlign: 'right' }}>
                  <div style={{ display: 'inline-flex', gap: 6 }}>
                    {item.status === 'pendente' ? (
                      <button
                        type="button"
                        className="btn btn--soft btn--sm"
                        onClick={() => handleSettle(item)}
                      >
                        <CheckCircle2 size={14} />
                        Dar Baixa
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      aria-label={`Excluir ${item.title}`}
                      onClick={() => handleDelete(item.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={type === 'receita' ? 'Registrar Nova Receita' : 'Registrar Nova Despesa'}
        footer={
          <>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </button>
            <button type="submit" form="finance-form" className="btn btn--primary">
              Salvar Lançamento
            </button>
          </>
        }
      >
        <form id="finance-form" onSubmit={handleCreateEntry} className="form-grid">
          <label className="field">
            <span className="field__label">Tipo</span>
            <select
              className="select"
              value={type}
              onChange={(e) => {
                const next = e.target.value as 'receita' | 'despesa';
                setType(next);
                setCategory(next === 'receita' ? 'servico_avulso' : 'insumos_banho');
              }}
            >
              <option value="receita">Entrada (Receita)</option>
              <option value="despesa">Saída (Despesa)</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">Categoria</span>
            <select
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value as FinancialEntry['category'])}
            >
              {type === 'receita' ? (
                <>
                  <option value="servico_avulso">Banho &amp; Tosa Avulso</option>
                  <option value="pacote_assinatura">Venda de Pacote</option>
                  <option value="taxidog">Taxa TaxiDog</option>
                </>
              ) : (
                <>
                  <option value="insumos_banho">Shampoos &amp; Cosméticos</option>
                  <option value="combustivel_taxidog">Combustível TaxiDog</option>
                  <option value="comissao_equipe">Comissão de Equipe</option>
                  <option value="manutencao">Afiação &amp; Manutenção</option>
                  <option value="fixo_estrutura">Estrutura &amp; Contas Fixas</option>
                </>
              )}
            </select>
          </label>

          <label className="field field--full">
            <span className="field__label">Descrição</span>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Ex.: Abastecimento van TaxiDog ou Banho + Tosa Luna"
            />
          </label>

          <label className="field">
            <span className="field__label">Valor (R$)</span>
            <input
              className="input"
              value={amountBrl}
              onChange={(e) => setAmountBrl(e.target.value)}
              required
              placeholder="88,00"
            />
          </label>

          <label className="field">
            <span className="field__label">Data / Vencimento</span>
            <input
              type="date"
              className="input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />
          </label>

          <label className="field">
            <span className="field__label">Situação</span>
            <select
              className="select"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'pago' | 'pendente')}
            >
              <option value="pago">Quitado / Pago</option>
              <option value="pendente">Pendente (a pagar / a receber)</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">Forma de Pagamento</span>
            <select
              className="select"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as FinancialEntry['paymentMethod'])}
            >
              <option value="pix">PIX</option>
              <option value="cartao">Cartão</option>
              <option value="dinheiro">Dinheiro</option>
            </select>
          </label>
        </form>
      </ModalDialog>
    </div>
  );
}
