import React, { useId, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Download,
  Droplets,
  Fuel,
  MessageCircle,
  PieChart,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Target,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModalDialog } from '../components/ModalDialog';
import { apiRequest, dispatchWhatsapp } from '../lib/api';
import {
  computeGroomingFinanceDashboard,
  type FinancePeriod,
  type ReceivableQueueItem,
} from '../../shared/financeAnalytics';
import {
  formatBrl,
  type FinancialEntry,
} from '../../shared/types';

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

const QUICK_PRESETS: Array<{
  label: string;
  type: 'receita' | 'despesa';
  category: FinancialEntry['category'];
  title: string;
  paymentMethod: FinancialEntry['paymentMethod'];
}> = [
  {
    label: '+ Shampoo / Argan',
    type: 'despesa',
    category: 'insumos_banho',
    title: 'Reposição Shampoos & Máscara de Argan',
    paymentMethod: 'pix',
  },
  {
    label: '+ Afiação Lâminas',
    type: 'despesa',
    category: 'manutencao',
    title: 'Afiação de Lâminas & Tesouras',
    paymentMethod: 'pix',
  },
  {
    label: '+ Gasolina TaxiDog',
    type: 'despesa',
    category: 'combustivel_taxidog',
    title: 'Abastecimento TaxiDog SpacePet',
    paymentMethod: 'cartao',
  },
  {
    label: '+ Comissão Equipe',
    type: 'despesa',
    category: 'comissao_equipe',
    title: 'Comissão de Bancada',
    paymentMethod: 'pix',
  },
  {
    label: '+ Energia / Água',
    type: 'despesa',
    category: 'fixo_estrutura',
    title: 'Energia / Água (Secadores & Banho)',
    paymentMethod: 'pix',
  },
  {
    label: '+ Serviço Avulso',
    type: 'receita',
    category: 'servico_avulso',
    title: 'Banho & Tosa Avulso',
    paymentMethod: 'pix',
  },
];

const TAXI_STATUS_META = {
  lucrativo: { label: 'Operação Lucrativa', cls: 'badge--mint' },
  equilibrado: { label: 'Operação Equilibrada', cls: 'badge--cyan' },
  subsidiado: { label: 'Subsidiada (revisar taxa)', cls: 'badge--amber' },
  sem_dados: { label: 'Sem corridas no período', cls: 'badge--neutral' },
} as const;

const PERIOD_OPTIONS: Array<[FinancePeriod, string]> = [
  ['hoje', 'Hoje'],
  ['7d', '7 Dias'],
  ['30d', '30 Dias (Mês)'],
  ['tudo', 'Tudo'],
];

const GOAL_STORAGE_KEY = 'spacepet_monthly_goal_cents';
const COMM_STORAGE_KEY = 'spacepet_commission_pct';

function readStoredGoalCents(): number {
  try {
    const raw = Number(localStorage.getItem(GOAL_STORAGE_KEY) || '');
    if (Number.isFinite(raw) && raw >= 100_00) return Math.round(raw);
  } catch {
    // ignore storage errors
  }
  return 1_200_000; // R$ 12.000,00
}

function readStoredCommissionPct(): number {
  try {
    const raw = Number(localStorage.getItem(COMM_STORAGE_KEY) || '');
    if (Number.isFinite(raw) && raw >= 0 && raw <= 80) return raw;
  } catch {
    // ignore storage errors
  }
  return 25;
}

export function FinanceiroPage() {
  const { data, refresh, notifyToast } = useWorkspace();
  const chartTitleId = useId();
  const chartDescId = useId();

  const [period, setPeriod] = useState<FinancePeriod>('30d');
  const [filter, setFilter] = useState<'todos' | 'receita' | 'despesa' | 'pendente'>('todos');
  const [categoryFilter, setCategoryFilter] = useState<'todas' | FinancialEntry['category']>('todas');
  const [searchQuery, setSearchQuery] = useState('');

  const [monthlyGoalCents, setMonthlyGoalCents] = useState<number>(readStoredGoalCents);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInputBrl, setGoalInputBrl] = useState(() => (readStoredGoalCents() / 100).toFixed(0));
  const [commissionPct, setCommissionPct] = useState<number>(readStoredCommissionPct);

  const [modalOpen, setModalOpen] = useState(false);
  const [type, setType] = useState<'receita' | 'despesa'>('receita');
  const [category, setCategory] = useState<FinancialEntry['category']>('servico_avulso');
  const [title, setTitle] = useState('');
  const [amountBrl, setAmountBrl] = useState('');
  const [entryDate, setEntryDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<'pago' | 'pendente'>('pago');
  const [paymentMethod, setPaymentMethod] = useState<FinancialEntry['paymentMethod']>('pix');
  const [tutorName, setTutorName] = useState('');
  const [notes, setNotes] = useState('');

  const entries = data?.financialEntries || [];
  const appointmentsForAnalytics = data?.financeAppointments || data?.appointments || [];
  const todayIso = data?.todayIso || new Date().toISOString().slice(0, 10);

  const dashboard = useMemo(
    () =>
      computeGroomingFinanceDashboard({
        todayIso,
        period,
        entries,
        appointments: appointmentsForAnalytics,
        subscriptions: data?.subscriptions || [],
        plans: data?.plans || [],
        catalog: data?.catalog || [],
        groomers: data?.settings.groomers || ['Valéria'],
        monthlyGoalCents,
        commissionRatePercent: commissionPct,
      }),
    [
      todayIso,
      period,
      entries,
      appointmentsForAnalytics,
      data?.subscriptions,
      data?.plans,
      data?.catalog,
      data?.settings.groomers,
      monthlyGoalCents,
      commissionPct,
    ]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter === 'receita' && e.type !== 'receita') return false;
      if (filter === 'despesa' && e.type !== 'despesa') return false;
      if (filter === 'pendente' && e.status !== 'pendente') return false;
      if (categoryFilter !== 'todas' && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        (e.tutorName || '').toLowerCase().includes(q) ||
        (e.notes || '').toLowerCase().includes(q) ||
        (CATEGORY_LABELS[e.category] || '').toLowerCase().includes(q)
      );
    });
  }, [entries, filter, categoryFilter, searchQuery]);

  const donutGradient = useMemo(() => {
    if (dashboard.revenueMixTotalCents <= 0) {
      return 'conic-gradient(var(--bg-subtle) 0 100%)';
    }
    let acc = 0;
    const stops: string[] = [];
    for (const slice of dashboard.revenueStreams) {
      if (slice.percent <= 0) continue;
      const start = acc;
      acc += slice.percent;
      stops.push(`${slice.color} ${start}% ${Math.min(100, acc)}%`);
    }
    if (stops.length === 0) return 'conic-gradient(var(--bg-subtle) 0 100%)';
    return `conic-gradient(${stops.join(', ')})`;
  }, [dashboard.revenueMixTotalCents, dashboard.revenueStreams]);

  const chartMaxCents = useMemo(() => {
    let maxVal = 100_00;
    for (const b of dashboard.cashflowSeries) {
      maxVal = Math.max(maxVal, b.paidInCents, b.pendingInCents, b.outCents);
    }
    return maxVal;
  }, [dashboard.cashflowSeries]);

  const confirmedGoalPct = Math.min(
    100,
    Math.round((dashboard.goal.confirmedCents / Math.max(1, dashboard.goal.targetCents)) * 100)
  );
  const scheduledGoalPct = Math.min(
    100 - confirmedGoalPct,
    Math.round((dashboard.goal.scheduledCents / Math.max(1, dashboard.goal.targetCents)) * 100)
  );

  const openModal = (opts: {
    type: 'receita' | 'despesa';
    category?: FinancialEntry['category'];
    title?: string;
    amountBrl?: string;
    paymentMethod?: FinancialEntry['paymentMethod'];
    status?: 'pago' | 'pendente';
    notes?: string;
  }) => {
    setType(opts.type);
    setCategory(opts.category || (opts.type === 'receita' ? 'servico_avulso' : 'insumos_banho'));
    setTitle(opts.title || '');
    setAmountBrl(opts.amountBrl || '');
    setEntryDate(todayIso);
    setDueDate(todayIso);
    setStatus(opts.status || 'pago');
    setPaymentMethod(opts.paymentMethod || 'pix');
    setTutorName('');
    setNotes(opts.notes || '');
    setModalOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(goalInputBrl.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric < 100) {
      notifyToast('Informe uma meta mensal válida (mín. R$ 100).');
      return;
    }
    const cents = Math.round(numeric * 100);
    setMonthlyGoalCents(cents);
    try {
      localStorage.setItem(GOAL_STORAGE_KEY, String(cents));
    } catch {
      // ignore storage errors
    }
    setEditingGoal(false);
    notifyToast(`Meta mensal atualizada para ${formatBrl(cents)}!`);
  };

  const handleCommissionChange = (nextPct: number) => {
    const safe = Math.min(80, Math.max(0, Number.isFinite(nextPct) ? nextPct : 0));
    setCommissionPct(safe);
    try {
      localStorage.setItem(COMM_STORAGE_KEY, String(safe));
    } catch {
      // ignore storage errors
    }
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
        entryDate: entryDate || todayIso,
        dueDate: dueDate || entryDate || todayIso,
        status,
        paymentMethod,
        tutorName: tutorName.trim() || null,
        notes: notes.trim(),
      });
      setModalOpen(false);
      await refresh(true);
      notifyToast('Lançamento registrado no caixa!');
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleSettle = async (entry: FinancialEntry) => {
    try {
      await apiRequest('PATCH', `/api/finance/${entry.id}`, { status: 'pago' });
      await refresh(true);
      notifyToast(`Baixa confirmada: ${entry.title}`);
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleSettleReceivable = async (item: ReceivableQueueItem) => {
    try {
      if (item.source === 'caixa' && item.entryId) {
        await apiRequest('PATCH', `/api/finance/${item.entryId}`, { status: 'pago' });
      } else if (item.source === 'agenda' && item.appointmentId) {
        await apiRequest('PATCH', `/api/appointments/${item.appointmentId}/status`, {
          status: item.appointmentStatus || 'pronto',
          markPaid: true,
        });
      }
      await refresh(true);
      notifyToast(`Recebimento confirmado: ${item.title}`);
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleCollectPixWhatsapp = async (item: ReceivableQueueItem) => {
    const phone =
      item.tutorPhone ||
      (item.tutorName
        ? data?.tutors.find((t) => t.name === item.tutorName)?.phone
        : undefined);
    if (!phone) {
      notifyToast('Tutor sem WhatsApp cadastrado para envio rápido.');
      return;
    }
    const first = (item.tutorName || 'Tutor(a)').split(' ')[0];
    const dueBr = item.dueDate.split('-').reverse().join('/');
    const pixKey = data?.settings.pixKey || '';
    const msg =
      `Oi, ${first}! Tudo bem? 💙\n\n` +
      `Passando para facilitar o acerto referente a *${item.title}* (${dueBr}) no valor de *${formatBrl(item.amountCents)}*.` +
      `${pixKey ? `\n\n🔑 *Chave PIX SpacePet:* ${pixKey}` : ''}\n\n` +
      `Assim que fizer o envio, pode mandar o comprovante por aqui. Muito obrigado!`;
    await dispatchWhatsapp({
      phone,
      messageText: msg,
      templateKind: 'cobranca_gentil',
      appointmentId: item.appointmentId,
    });
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest('DELETE', `/api/finance/${id}`);
      await refresh(true);
      notifyToast('Lançamento excluído.');
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'data_lancamento',
      'vencimento',
      'tipo',
      'categoria',
      'descricao',
      'cliente',
      'forma_pagamento',
      'status',
      'valor_brl',
      'observacoes',
    ].join(';');
    const esc = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;
    const rows = filtered.map((item) =>
      [
        item.entryDate,
        item.dueDate,
        item.type,
        esc(CATEGORY_LABELS[item.category] || item.category),
        esc(item.title),
        esc(item.tutorName || ''),
        item.paymentMethod,
        item.status,
        ((item.type === 'despesa' ? -item.amountCents : item.amountCents) / 100)
          .toFixed(2)
          .replace('.', ','),
        esc(item.notes || ''),
      ].join(';')
    );
    const blob = new Blob([`\uFEFF${[header, ...rows].join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `financeiro-spacepet-${todayIso}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notifyToast(`Exportados ${filtered.length} lançamento(s) para CSV!`);
  };

  const taxiStatusMeta = TAXI_STATUS_META[dashboard.taxiDog.status];
  const monthLabel = dashboard.goal.monthKey.split('-').reverse().join('/');

  return (
    <div>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <div>
          <h1 tabIndex={-1} style={{ fontSize: '1.65rem', marginBottom: 4 }}>
            Caixa &amp; Inteligência Banho &amp; Tosa
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.93rem' }}>
            Rentabilidade por bancada, upsell de Spa, recorrência do Clube Órbita, balanço do
            TaxiDog e comissões da equipe em tempo real.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--secondary" onClick={handleExportCsv}>
            <Download size={16} />
            Exportar CSV
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => openModal({ type: 'despesa' })}
          >
            Lançar Despesa
          </button>
          <button
            type="button"
            id="btn-new-finance-entry"
            className="btn btn--primary"
            onClick={() => openModal({ type: 'receita' })}
          >
            <Plus size={17} />
            Nova Receita
          </button>
        </div>
      </div>

      {/* Period Filter + 1-Tap Grooming Quick Presets */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          marginBottom: 18,
        }}
      >
        <div
          className="chip-scroll"
          role="group"
          aria-label="Período de análise financeira"
        >
          {PERIOD_OPTIONS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`filter-chip ${period === key ? 'filter-chip--active' : ''}`}
              aria-pressed={period === key}
              onClick={() => setPeriod(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="chip-scroll" aria-label="Atalhos rápidos de lançamento">
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="btn btn--soft btn--sm"
              style={{ flex: 'none' }}
              onClick={() =>
                openModal({
                  type: preset.type,
                  category: preset.category,
                  title: preset.title,
                  paymentMethod: preset.paymentMethod,
                })
              }
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Monthly Revenue Goal Banner */}
      <section className="finance-goal-banner" aria-label="Meta mensal da estação">
        <div className="finance-goal-banner__top">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Target size={18} color="#67e8f9" />
              <span
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: '#bae6fd',
                }}
              >
                Meta Mensal da Estação ({monthLabel})
              </span>
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', fontWeight: 700 }}>
              {formatBrl(dashboard.goal.totalProjectedCents)}{' '}
              <span style={{ fontSize: '0.95rem', fontWeight: 500, color: '#cbd5e1' }}>
                de {formatBrl(dashboard.goal.targetCents)} ({dashboard.goal.progressPercent}%)
              </span>
            </div>
          </div>

          {editingGoal ? (
            <form onSubmit={handleSaveGoal} className="finance-goal-edit">
              <label htmlFor="goal-input" className="visually-hidden">
                Nova meta mensal em reais
              </label>
              <input
                id="goal-input"
                type="number"
                min="100"
                step="50"
                value={goalInputBrl}
                onChange={(e) => setGoalInputBrl(e.target.value)}
                autoFocus
              />
              <button type="submit" className="btn btn--primary btn--sm">
                Salvar
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                style={{ color: '#e2e8f0' }}
                onClick={() => setEditingGoal(false)}
              >
                Cancelar
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              style={{
                background: 'rgba(255,255,255,0.12)',
                color: '#fff',
                borderColor: 'rgba(255,255,255,0.25)',
              }}
              onClick={() => {
                setGoalInputBrl(String(Math.round(monthlyGoalCents / 100)));
                setEditingGoal(true);
              }}
            >
              Ajustar Meta
            </button>
          )}
        </div>

        <div
          className="finance-goal-banner__track"
          role="progressbar"
          aria-valuenow={dashboard.goal.progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso da meta mensal"
        >
          <div
            className="finance-goal-banner__fill"
            style={{ width: `${confirmedGoalPct}%` }}
          />
          {scheduledGoalPct > 0 ? (
            <div
              className="finance-goal-banner__fill--scheduled"
              style={{
                left: `${confirmedGoalPct}%`,
                width: `${scheduledGoalPct}%`,
              }}
            />
          ) : null}
        </div>

        <div className="finance-goal-banner__meta">
          <span className="tabular">
            Confirmado: <strong style={{ color: '#6ee7b7' }}>{formatBrl(dashboard.goal.confirmedCents)}</strong>{' '}
            · Previsto/Agenda:{' '}
            <strong style={{ color: '#fde68a' }}>{formatBrl(dashboard.goal.scheduledCents)}</strong>
          </span>
          <span>
            {dashboard.goal.remainingCents > 0 ? (
              <>
                Faltam <strong>{formatBrl(dashboard.goal.remainingCents)}</strong> (~
                <strong>{dashboard.goal.remainingBathsEstimate}</strong> banho(s)/tosa(s) no ticket
                médio atual)
              </>
            ) : (
              <strong style={{ color: '#6ee7b7' }}>
                🚀 Meta mensal alcançada! Parabéns, equipe SpacePet!
              </strong>
            )}
          </span>
        </div>
      </section>

      {/* 6 Grooming-Specific KPI Cards */}
      <div className="finance-kpi-grid">
        <div className="kpi-card">
          <div className="kpi-card__label">Receita Confirmada</div>
          <div className="kpi-card__value" style={{ color: 'var(--brand-mint)' }}>
            {formatBrl(dashboard.paidRevenueCents)}
          </div>
          <div className="kpi-card__sub tabular">
            {dashboard.pixSharePercent}% recebido via PIX (taxa zero)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card__label">Agenda &amp; A Receber</div>
          <div className="kpi-card__value" style={{ color: 'var(--brand-amber)' }}>
            {formatBrl(dashboard.totalReceivableCents)}
          </div>
          <div className="kpi-card__sub tabular">
            Caixa: {formatBrl(dashboard.pendingLedgerRevenueCents)} · Agenda:{' '}
            {formatBrl(dashboard.pendingAgendaRevenueCents)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card__label">Saldo Líquido &amp; Margem</div>
          <div
            className="kpi-card__value"
            style={{
              color:
                dashboard.netCashCents >= 0 ? 'var(--ink-primary)' : 'var(--brand-coral)',
            }}
          >
            {formatBrl(dashboard.netCashCents)}
          </div>
          <div className="kpi-card__sub tabular">
            Margem real: <strong>{dashboard.netMarginPercent}%</strong> · Projetado:{' '}
            {formatBrl(dashboard.projectedNetCents)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card__label">Ticket Médio &amp; Bancada</div>
          <div className="kpi-card__value" style={{ color: 'var(--brand-primary)' }}>
            {formatBrl(dashboard.bench.avgTicketCents)}
          </div>
          <div className="kpi-card__sub tabular">
            <strong>{formatBrl(dashboard.bench.revenuePerBenchHourCents)}/h</strong> de mesa ·{' '}
            {dashboard.bench.petsServedCount} pet(s)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card__label">Clube Órbita (Recorrência)</div>
          <div className="kpi-card__value" style={{ color: 'var(--brand-club)' }}>
            {formatBrl(dashboard.club.mrrCents)}
          </div>
          <div className="kpi-card__sub tabular">
            {dashboard.club.remainingCredits} banho(s) pré-pago(s) ·{' '}
            {dashboard.club.renewalsDueCount} renovação(ões) próxima(s)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-card__label">Upsell Spa &amp; Hidratação</div>
          <div className="kpi-card__value" style={{ color: 'var(--brand-cyan)' }}>
            {dashboard.bench.spaUpsellRatePercent}%
          </div>
          <div className="kpi-card__sub tabular">
            {dashboard.bench.spaUpsellCount} pet(s) com extra · potencial +
            {formatBrl(dashboard.bench.potentialMonthlyUpsellCents)}
          </div>
        </div>
      </div>

      {/* Cash-Flow & Bench Forecast SVG Chart */}
      <section className="surface-card" style={{ marginBottom: 18 }}>
        <div className="finance-section-title">
          <h2>
            <BarChart3 size={19} color="var(--brand-primary)" />
            Fluxo de Caixa &amp; Previsão da Bancada
          </h2>
          <span className="badge badge--neutral">
            {period === 'hoje' || period === '7d' ? 'Visão diária (7 dias)' : 'Blocos de 6 dias'}
          </span>
        </div>

        <div className="cashflow-chart" tabIndex={0} role="region" aria-labelledby={chartTitleId}>
          <svg
            viewBox="0 0 680 220"
            role="img"
            aria-labelledby={`${chartTitleId} ${chartDescId}`}
          >
            <title id={chartTitleId}>Gráfico de fluxo de caixa e previsão da agenda</title>
            <desc id={chartDescId}>
              Comparativo por período entre valores recebidos, previstos na agenda/recebíveis e
              despesas registradas.
            </desc>

            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = 178 - ratio * 148;
              return (
                <g key={ratio}>
                  <line
                    x1="56"
                    y1={y}
                    x2="664"
                    y2={y}
                    stroke="var(--border-subtle)"
                    strokeDasharray={ratio === 0 ? undefined : '4 4'}
                  />
                  <text
                    x="48"
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--ink-muted)"
                    fontWeight="600"
                  >
                    {Math.round((chartMaxCents * ratio) / 100)}
                  </text>
                </g>
              );
            })}

            {/* Grouped Bars */}
            {dashboard.cashflowSeries.map((bucket, idx) => {
              const count = dashboard.cashflowSeries.length;
              const groupW = 600 / Math.max(1, count);
              const gx = 60 + idx * groupW;
              const barW = Math.min(20, Math.max(10, groupW * 0.22));
              const center = gx + groupW / 2;

              const hPaid = (bucket.paidInCents / chartMaxCents) * 148;
              const hPending = (bucket.pendingInCents / chartMaxCents) * 148;
              const hOut = (bucket.outCents / chartMaxCents) * 148;

              return (
                <g key={bucket.startIso}>
                  <rect
                    x={center - barW * 1.6}
                    y={178 - hPaid}
                    width={barW}
                    height={Math.max(bucket.paidInCents > 0 ? 3 : 0, hPaid)}
                    rx="4"
                    fill="var(--brand-mint)"
                  >
                    <title>{`${bucket.label} · Recebido: ${formatBrl(bucket.paidInCents)}`}</title>
                  </rect>
                  <rect
                    x={center - barW * 0.5}
                    y={178 - hPending}
                    width={barW}
                    height={Math.max(bucket.pendingInCents > 0 ? 3 : 0, hPending)}
                    rx="4"
                    fill="var(--brand-amber)"
                  >
                    <title>{`${bucket.label} · Previsto/Agenda: ${formatBrl(bucket.pendingInCents)}`}</title>
                  </rect>
                  <rect
                    x={center + barW * 0.6}
                    y={178 - hOut}
                    width={barW}
                    height={Math.max(bucket.outCents > 0 ? 3 : 0, hOut)}
                    rx="4"
                    fill="var(--brand-coral)"
                  >
                    <title>{`${bucket.label} · Despesas: ${formatBrl(bucket.outCents)}`}</title>
                  </rect>
                  <text
                    x={center}
                    y="198"
                    textAnchor="middle"
                    fontSize="11"
                    fill="var(--ink-secondary)"
                    fontWeight="700"
                  >
                    {bucket.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="cashflow-legend">
          <span className="cashflow-legend__item">
            <span className="color-swatch" style={{ background: 'var(--brand-mint)' }} />
            Recebido (Caixa)
          </span>
          <span className="cashflow-legend__item">
            <span className="color-swatch" style={{ background: 'var(--brand-amber)' }} />
            Previsto / Agenda Aberta
          </span>
          <span className="cashflow-legend__item">
            <span className="color-swatch" style={{ background: 'var(--brand-coral)' }} />
            Despesas &amp; Custos
          </span>
          <span style={{ marginLeft: 'auto', fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
            Valores no eixo vertical em R$
          </span>
        </div>
      </section>

      {/* Section A: Revenue Mix + Cost Structure */}
      <div className="finance-dashboard-grid">
        {/* Revenue Mix Donut + Payment Methods */}
        <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="finance-section-title" style={{ marginBottom: 0 }}>
            <h2>
              <PieChart size={19} color="var(--brand-primary)" />
              Mix de Receitas do Banho &amp; Tosa
            </h2>
            <span className="badge badge--primary">4 frentes</span>
          </div>

          <div className="donut-layout">
            <div
              className="donut-ring"
              style={{ background: donutGradient }}
              aria-hidden="true"
            >
              <div className="donut-ring__hole">
                <span>Total Mix</span>
                <strong>{formatBrl(dashboard.revenueMixTotalCents)}</strong>
              </div>
            </div>

            <dl className="donut-legend">
              {dashboard.revenueStreams.map((slice) => (
                <div key={slice.key} className="donut-legend__row">
                  <dt>
                    <span className="color-swatch" style={{ background: slice.color }} />
                    <span>{slice.label}</span>
                  </dt>
                  <dd>
                    <span>{formatBrl(slice.amountCents)}</span>
                    <span className="badge badge--neutral">{slice.percent}%</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div
            style={{
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: 12,
            }}
          >
            <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: 8 }}>
              Meios de Pagamento Recebidos
            </strong>
            <div className="meter-list">
              {dashboard.paymentMix.map((pm) => (
                <div key={pm.method} className="meter-row">
                  <div className="meter-row__head">
                    <span>{pm.label}</span>
                    <span className="tabular">
                      <strong>{formatBrl(pm.amountCents)}</strong> ({pm.percent}%)
                    </span>
                  </div>
                  <div className="meter-track">
                    <div
                      className="meter-fill"
                      style={{
                        width: `${pm.percent}%`,
                        background:
                          pm.method === 'pix'
                            ? 'var(--brand-mint)'
                            : pm.method === 'cartao'
                              ? 'var(--brand-primary)'
                              : 'var(--brand-amber)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Expense Breakdown & Supply Cost per Pet */}
        <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="finance-section-title" style={{ marginBottom: 0 }}>
            <h2>
              <Droplets size={19} color="var(--brand-coral)" />
              Estrutura de Custos da Loja
            </h2>
            <span className="badge badge--coral">
              {formatBrl(dashboard.totalExpenseCents)} total
            </span>
          </div>

          <div className="meter-list">
            {dashboard.expenseBreakdown.map((exp) => (
              <div key={exp.category} className="meter-row">
                <div className="meter-row__head">
                  <span style={{ fontWeight: 700 }}>{exp.label}</span>
                  <span className="tabular">
                    <strong>{formatBrl(exp.amountCents)}</strong>{' '}
                    <span style={{ color: 'var(--ink-muted)', fontSize: '0.78rem' }}>
                      ({exp.shareOfRevenuePercent}% da receita)
                    </span>
                  </span>
                </div>
                <div className="meter-track">
                  <div
                    className="meter-fill"
                    style={{
                      width: `${exp.shareOfExpensesPercent}%`,
                      background: exp.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: 'auto',
              background: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: 13,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <strong style={{ fontSize: '0.86rem', display: 'block' }}>
                Custo médio de insumos &amp; afiação por pet
              </strong>
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                Calculado sobre {dashboard.bench.petsServedCount} atendimento(s) no período
              </span>
            </div>
            <strong
              className="tabular"
              style={{ fontSize: '1.25rem', color: 'var(--brand-primary)' }}
            >
              {formatBrl(dashboard.bench.supplyCostPerPetCents)}
            </strong>
          </div>
        </section>
      </div>

      {/* Section B: TaxiDog P&L + Groomer Productivity & Commission Simulator */}
      <div className="finance-dashboard-grid">
        {/* TaxiDog Balance */}
        <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="finance-section-title" style={{ marginBottom: 0 }}>
            <h2>
              <Truck size={19} color="var(--brand-cyan)" />
              Balanço Econômico do TaxiDog
            </h2>
            <span className={`badge ${taxiStatusMeta.cls}`}>{taxiStatusMeta.label}</span>
          </div>

          <div className="taxidog-stat-grid">
            <div className="taxidog-stat-tile">
              <span>Taxas Diretas + Cota VIP</span>
              <strong style={{ color: 'var(--brand-mint)' }}>
                {formatBrl(dashboard.taxiDog.totalRevenueCents)}
              </strong>
            </div>
            <div className="taxidog-stat-tile">
              <span>Combustível Registrado</span>
              <strong style={{ color: 'var(--brand-coral)' }}>
                {formatBrl(dashboard.taxiDog.fuelExpenseCents)}
              </strong>
            </div>
            <div className="taxidog-stat-tile">
              <span>Saldo do Transporte</span>
              <strong
                style={{
                  color:
                    dashboard.taxiDog.netCents >= 0
                      ? 'var(--brand-mint)'
                      : 'var(--brand-amber)',
                }}
              >
                {dashboard.taxiDog.netCents >= 0 ? '+' : ''}
                {formatBrl(dashboard.taxiDog.netCents)}
              </strong>
            </div>
            <div className="taxidog-stat-tile">
              <span>Corridas no Período</span>
              <strong>{dashboard.taxiDog.ridesCount} viagem(ns)</strong>
            </div>
          </div>

          <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
            Taxas diretas: <strong>{formatBrl(dashboard.taxiDog.directFeeCents)}</strong> · Cota
            rateada de pacotes VIP com leva &amp; traz:{' '}
            <strong>{formatBrl(dashboard.taxiDog.vipPackageAllocationCents)}</strong>.
          </p>

          <div style={{ marginTop: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to="/rotas" className="btn btn--soft btn--sm">
              <Fuel size={14} /> Otimizar Rotas TaxiDog
            </Link>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() =>
                openModal({
                  type: 'despesa',
                  category: 'combustivel_taxidog',
                  title: 'Abastecimento TaxiDog SpacePet',
                  paymentMethod: 'cartao',
                })
              }
            >
              + Lançar Gasolina
            </button>
          </div>
        </section>

        {/* Groomer Productivity & Commission Simulator */}
        <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="finance-section-title" style={{ marginBottom: 0 }}>
            <h2>
              <Scissors size={19} color="var(--brand-primary)" />
              Bancada &amp; Comissão da Equipe
            </h2>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.82rem',
                fontWeight: 700,
              }}
            >
              Comissão %
              <input
                type="number"
                min="0"
                max="80"
                step="1"
                className="input"
                style={{ width: 70, height: 34, minHeight: 34, padding: '4px 8px' }}
                value={commissionPct}
                onChange={(e) => handleCommissionChange(Number(e.target.value))}
              />
            </label>
          </div>

          <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: -6 }}>
            Base de cálculo usa apenas serviços (inclui créditos de pacote rateados) e{' '}
            <strong>exclui taxas de TaxiDog</strong>.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {dashboard.groomerStats.length === 0 ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
                Nenhum atendimento registrado neste período.
              </p>
            ) : (
              dashboard.groomerStats.map((g) => (
                <div key={g.groomerName} className="groomer-row">
                  <div className="groomer-row__top">
                    <div>
                      <strong>{g.groomerName}</strong>{' '}
                      <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        · {g.petsCount} pet(s) · {(g.benchMinutes / 60).toFixed(1)}h ·{' '}
                        {g.spaCount} Spa
                      </span>
                    </div>
                    <strong className="tabular" style={{ color: 'var(--brand-primary)' }}>
                      {formatBrl(g.revenuePerHourCents)}/h
                    </strong>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                      fontSize: '0.82rem',
                    }}
                  >
                    <span className="tabular" style={{ color: 'var(--ink-secondary)' }}>
                      Produção: <strong>{formatBrl(g.serviceRevenueCents)}</strong> · Comissão ({commissionPct}%):{' '}
                      <strong style={{ color: 'var(--brand-mint)' }}>
                        {formatBrl(g.commissionCents)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      disabled={g.commissionCents <= 0}
                      onClick={() =>
                        openModal({
                          type: 'despesa',
                          category: 'comissao_equipe',
                          title: `Comissão ${g.groomerName} (${commissionPct}%)`,
                          amountBrl: (g.commissionCents / 100).toFixed(2).replace('.', ','),
                          paymentMethod: 'pix',
                          notes: `Base de serviços: ${formatBrl(g.serviceRevenueCents)} (${g.petsCount} pets)`,
                        })
                      }
                    >
                      Lançar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Central de Recebíveis & Cobrança PIX Gentil */}
      <section className="surface-card" style={{ marginBottom: 18 }}>
        <div className="finance-section-title">
          <h2>
            <Sparkles size={19} color="var(--brand-amber)" />
            Central de Recebíveis &amp; Cobrança PIX Gentil
          </h2>
          <span className="badge badge--amber">
            {dashboard.receivables.length} pendência(s) ·{' '}
            {formatBrl(
              dashboard.receivables.reduce((acc, r) => acc + r.amountCents, 0)
            )}
          </span>
        </div>

        {dashboard.receivables.length === 0 ? (
          <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
            Tudo quitado por aqui! Nenhum pagamento em aberto no caixa ou na agenda.
          </p>
        ) : (
          <div className="receivable-list">
            {dashboard.receivables.map((item) => (
              <article key={item.id} className="receivable-item">
                <div className="receivable-item__head">
                  <div style={{ minWidth: 0 }}>
                    <span
                      className={`badge ${
                        item.source === 'agenda' ? 'badge--cyan' : 'badge--amber'
                      }`}
                      style={{ marginBottom: 4 }}
                    >
                      {item.source === 'agenda' ? 'Agenda' : 'Caixa'} ·{' '}
                      {item.dueDate.split('-').reverse().join('/')}
                    </span>
                    <strong style={{ display: 'block', fontSize: '0.92rem' }}>
                      {item.title}
                    </strong>
                    <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                      {item.subtitle}
                    </span>
                  </div>
                  <strong
                    className="tabular"
                    style={{ fontSize: '1.05rem', color: 'var(--brand-amber)', whiteSpace: 'nowrap' }}
                  >
                    {formatBrl(item.amountCents)}
                  </strong>
                </div>

                <div className="receivable-item__actions">
                  <button
                    type="button"
                    className="btn btn--whatsapp btn--sm"
                    onClick={() => void handleCollectPixWhatsapp(item)}
                  >
                    <MessageCircle size={14} /> Cobrar PIX
                  </button>
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={() => void handleSettleReceivable(item)}
                  >
                    <CheckCircle2 size={14} /> Confirmar Baixa
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Full Ledger Header & Filters */}
      <div className="finance-section-title" style={{ marginTop: 8 }}>
        <h2>
          <Wallet size={19} color="var(--brand-primary)" />
          Extrato Completo de Lançamentos ({filtered.length})
        </h2>
      </div>

      <div className="finance-toolbar">
        <div className="chip-scroll" style={{ flex: '1 1 320px' }}>
          {(
            [
              ['todos', `Todos (${entries.length})`],
              ['receita', 'Entradas'],
              ['despesa', 'Saídas'],
              ['pendente', 'Pendentes'],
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

        <search className="finance-toolbar__search">
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--ink-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="search"
            className="input"
            style={{ paddingLeft: 36 }}
            placeholder="Buscar descrição, tutor ou nota..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </search>

        <select
          aria-label="Filtrar por categoria"
          className="select finance-toolbar__category"
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as 'todas' | FinancialEntry['category'])
          }
        >
          <option value="todas">Todas categorias</option>
          {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Responsive Ledger Table */}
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
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--ink-muted)' }}>
                  Nenhum lançamento encontrado neste filtro.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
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
                        {item.notes ? (
                          <div style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--ink-muted)' }}>
                            {item.notes}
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
                      {item.status === 'pago' ? 'Quitado' : 'Pendente'} (
                      {item.paymentMethod.toUpperCase()})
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
                          onClick={() => void handleSettle(item)}
                        >
                          <CheckCircle2 size={14} />
                          Dar Baixa
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        aria-label={`Excluir ${item.title}`}
                        onClick={() => void handleDelete(item.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Finance Entry Modal */}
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
            <span className="field__label">Descrição *</span>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Ex.: Abastecimento van TaxiDog ou Banho + Tosa Luna"
            />
          </label>

          <div className="field--full form-grid--3">
            <label className="field">
              <span className="field__label">Valor (R$) *</span>
              <input
                className="input"
                value={amountBrl}
                onChange={(e) => setAmountBrl(e.target.value)}
                required
                placeholder="88,00"
              />
            </label>

            <label className="field">
              <span className="field__label">Data Lançamento</span>
              <input
                type="date"
                className="input"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span className="field__label">Vencimento</span>
              <input
                type="date"
                className="input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />
            </label>
          </div>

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
              onChange={(e) =>
                setPaymentMethod(e.target.value as FinancialEntry['paymentMethod'])
              }
            >
              <option value="pix">PIX</option>
              <option value="cartao">Cartão</option>
              <option value="dinheiro">Dinheiro</option>
            </select>
          </label>

          <label className="field field--full">
            <span className="field__label">Cliente / Fornecedor (opcional)</span>
            <input
              className="input"
              value={tutorName}
              onChange={(e) => setTutorName(e.target.value)}
              placeholder="Ex.: Mariana Costa ou Hydra Pet Society"
            />
          </label>

          <label className="field field--full">
            <span className="field__label">Observações (opcional)</span>
            <textarea
              className="textarea"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Nota fiscal, detalhes de comissão ou período referente..."
            />
          </label>
        </form>
      </ModalDialog>
    </div>
  );
}
