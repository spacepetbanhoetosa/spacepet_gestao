import React, { useState } from 'react';
import { CheckCircle2, MessageCircle, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModalDialog } from '../components/ModalDialog';
import { apiRequest, dispatchWhatsapp } from '../lib/api';
import { formatBrl, type Subscription, type TaxiMode } from '../../shared/types';
import { buildSubscriptionRenewalWhatsapp } from '../../shared/whatsapp';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export function PacotesPage() {
  const { data, refresh, notifyToast } = useWorkspace();

  const [newOpen, setNewOpen] = useState(false);
  const [petId, setPetId] = useState('');
  const [planId, setPlanId] = useState('');
  const [weekday, setWeekday] = useState(3);
  const [time, setTime] = useState('09:00');
  const [taxiMode, setTaxiMode] = useState<TaxiMode>('nenhum');
  const [firstDate, setFirstDate] = useState('');
  const [generateSchedule, setGenerateSchedule] = useState(true);
  const [paymentStatus, setPaymentStatus] = useState<'pago' | 'pendente'>('pago');
  const [submitting, setSubmitting] = useState(false);

  const plans = data?.plans || [];
  const subs = data?.subscriptions || [];
  const pets = data?.pets || [];

  const openCreateModal = (chosenPlanId?: string) => {
    const targetPlan = plans.find((p) => p.id === chosenPlanId) || plans[0];
    setPetId(pets[0]?.id || '');
    setPlanId(targetPlan?.id || '');
    setTaxiMode(targetPlan?.includesTaxi ? 'leva_e_traz' : 'nenhum');
    setFirstDate(data?.todayIso || '');
    setGenerateSchedule(true);
    setPaymentStatus('pago');
    setNewOpen(true);
  };

  const handleCreateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('POST', '/api/subscriptions', {
        petId,
        planId,
        preferredWeekday: weekday,
        preferredTime: time,
        taxiMode,
        firstSessionDate: firstDate,
        generateSchedule,
        paymentStatus,
      });
      setNewOpen(false);
      await refresh(true);
      notifyToast(
        generateSchedule
          ? 'Pacote ativado e sessões recorrentes lançadas na agenda!'
          : 'Pacote ativado com sucesso!'
      );
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenew = async (sub: Subscription) => {
    try {
      await apiRequest('POST', `/api/subscriptions/${sub.id}/renew`);
      await refresh(true);
      notifyToast(`Pacote de ${sub.petName} renovado por mais um ciclo (+35 dias)!`);
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleWhatsappRenewal = async (sub: Subscription) => {
    if (!sub.tutorPhone) return;
    const msg = buildSubscriptionRenewalWhatsapp(sub, data?.settings.pixKey);
    await dispatchWhatsapp({
      phone: sub.tutorPhone,
      messageText: msg,
      templateKind: 'renovacao_pacote',
      tutorId: sub.tutorId,
      petId: sub.petId,
    });
  };

  const activeMrr = subs
    .filter((s) => s.status !== 'encerrado')
    .reduce((acc, s) => acc + s.priceCents, 0);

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
            Clube Órbita · Pacotes, Assinaturas &amp; Vencimentos
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.93rem' }}>
            Controle de créditos consumidos, datas de vencimento, horários fixos garantidos e
            geração automática de recorrência na agenda.
          </p>
        </div>

        <button
          type="button"
          id="btn-new-subscription"
          className="btn btn--primary"
          onClick={() => openCreateModal()}
        >
          <Plus size={17} />
          Ativar Novo Pacote
        </button>
      </div>

      {/* KPI Summary */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-card__label">Assinaturas em Órbita</div>
          <div className="kpi-card__value">{subs.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card__label">Receita Recorrente de Pacotes</div>
          <div className="kpi-card__value" style={{ color: 'var(--brand-mint)' }}>
            {formatBrl(activeMrr)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card__label">Em Janela de Renovação</div>
          <div className="kpi-card__value" style={{ color: 'var(--brand-amber)' }}>
            {
              subs.filter(
                (s) => s.status === 'vencendo' || s.status === 'vencido' || s.totalCredits - s.usedCredits <= 1
              ).length
            }
          </div>
        </div>
      </div>

      {/* Plan Catalog */}
      <h2 style={{ fontSize: '1.12rem', marginBottom: 12 }}>Planos SpacePet Disponíveis</h2>
      <div className="cards-grid" style={{ marginBottom: 24 }}>
        {plans.map((plan) => (
          <div
            key={plan.id}
            className="surface-card"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge badge--club">
                <Sparkles size={12} /> Economiza {plan.savingsPercent}%
              </span>
              <strong className="tabular" style={{ fontSize: '1.22rem' }}>
                {formatBrl(plan.priceCents)}
              </strong>
            </div>
            <h3 style={{ fontSize: '1.06rem' }}>{plan.name}</h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>{plan.description}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {plan.includedExtras.map((ex) => (
                <span key={ex} className="badge badge--neutral">
                  {ex}
                </span>
              ))}
            </div>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              style={{ marginTop: 'auto', alignSelf: 'flex-start' }}
              onClick={() => openCreateModal(plan.id)}
            >
              Vender este plano
            </button>
          </div>
        ))}
      </div>

      {/* Active Subscriptions */}
      <h2 style={{ fontSize: '1.12rem', marginBottom: 12 }}>Assinantes &amp; Controle de Créditos</h2>
      <div className="cards-grid">
        {subs.map((sub) => {
          const remaining = Math.max(0, sub.totalCredits - sub.usedCredits);
          const dueBr = sub.dueDate.split('-').reverse().join('/');
          return (
            <article
              key={sub.id}
              className="surface-card"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <h3 style={{ fontSize: '1.08rem' }}>
                    {sub.petName}{' '}
                    <span style={{ fontWeight: 500, fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
                      ({sub.petBreed})
                    </span>
                  </h3>
                  <div style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)' }}>
                    {sub.planName} · Tutor: {sub.tutorName}
                  </div>
                </div>

                <span
                  className={`badge ${
                    sub.status === 'vencido'
                      ? 'badge--coral'
                      : sub.status === 'vencendo' || remaining <= 1
                        ? 'badge--amber'
                        : 'badge--mint'
                  }`}
                >
                  {sub.status === 'vencido'
                    ? 'Vencido'
                    : remaining <= 1
                      ? 'Renovar em breve'
                      : 'Ativo'}
                </span>
              </div>

              {/* Visual Credit Pills */}
              <div>
                <div
                  className="tabular"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    marginBottom: 6,
                  }}
                >
                  <span>
                    Créditos: {sub.usedCredits} usados · {remaining} disponível(is)
                  </span>
                  <span>Vence: {dueBr}</span>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${sub.totalCredits}, 1fr)`,
                    gap: 6,
                  }}
                >
                  {Array.from({ length: sub.totalCredits }).map((_, idx) => {
                    const consumed = idx < sub.usedCredits;
                    return (
                      <div
                        key={idx}
                        style={{
                          height: 10,
                          borderRadius: 99,
                          background: consumed ? 'var(--brand-primary)' : 'var(--brand-mint-soft)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <span className="badge badge--neutral">
                  Horário fixo: {WEEKDAYS[sub.preferredWeekday]} às {sub.preferredTime}
                </span>
                <span
                  className={`badge ${
                    sub.paymentStatus === 'pago' ? 'badge--mint' : 'badge--amber'
                  }`}
                >
                  {sub.paymentStatus === 'pago' ? 'Ciclo Pago' : 'PIX Pendente'} ·{' '}
                  {formatBrl(sub.priceCents)}
                </span>
              </div>

              {sub.notes ? (
                <p style={{ fontSize: '0.81rem', color: 'var(--ink-secondary)' }}>{sub.notes}</p>
              ) : null}

              <div
                style={{
                  marginTop: 'auto',
                  paddingTop: 10,
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <button
                  type="button"
                  className="btn btn--whatsapp btn--sm"
                  onClick={() => handleWhatsappRenewal(sub)}
                >
                  <MessageCircle size={14} />
                  Lembrete WhatsApp
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => handleRenew(sub)}
                >
                  <RefreshCw size={14} />
                  Renovar Ciclo
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Create Subscription Modal */}
      <ModalDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Ativar Novo Pacote & Agenda Fixa"
        footer={
          <>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setNewOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="sub-form"
              className="btn btn--primary"
              disabled={submitting}
            >
              <CheckCircle2 size={16} />
              {submitting ? 'Ativando...' : 'Ativar Pacote'}
            </button>
          </>
        }
      >
        <form id="sub-form" onSubmit={handleCreateSubscription} className="form-grid">
          <label className="field field--full">
            <span className="field__label">Pet Assinante</span>
            <select
              className="select"
              value={petId}
              onChange={(e) => setPetId(e.target.value)}
              required
            >
              {pets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.breed}) — Tutor: {p.tutorName}
                </option>
              ))}
            </select>
          </label>

          <label className="field field--full">
            <span className="field__label">Plano Escolhido</span>
            <select
              className="select"
              value={planId}
              onChange={(e) => {
                setPlanId(e.target.value);
                const pl = plans.find((x) => x.id === e.target.value);
                if (pl) setTaxiMode(pl.includesTaxi ? 'leva_e_traz' : 'nenhum');
              }}
              required
            >
              {plans.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.name} — {formatBrl(pl.priceCents)} ({pl.includedBaths} sessões)
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">Data da 1ª Sessão</span>
            <input
              type="date"
              className="input"
              value={firstDate}
              onChange={(e) => setFirstDate(e.target.value)}
              required
            />
          </label>

          <label className="field">
            <span className="field__label">Horário Fixo Garantido</span>
            <input
              type="time"
              className="input"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required
            />
          </label>

          <label className="field">
            <span className="field__label">Dia Preferencial</span>
            <select
              className="select"
              value={weekday}
              onChange={(e) => setWeekday(Number(e.target.value))}
            >
              {WEEKDAYS.map((w, idx) => (
                <option key={w} value={idx}>
                  {w}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">Status do Pagamento</span>
            <select
              className="select"
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as 'pago' | 'pendente')}
            >
              <option value="pago">Já recebido (PIX / Cartão)</option>
              <option value="pendente">Aguardando pagamento</option>
            </select>
          </label>

          <label
            className="field--full"
            style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700 }}
          >
            <input
              type="checkbox"
              checked={generateSchedule}
              onChange={(e) => setGenerateSchedule(e.target.checked)}
            />
            <span>Gerar automaticamente todas as sessões deste ciclo na agenda</span>
          </label>
        </form>
      </ModalDialog>
    </div>
  );
}
