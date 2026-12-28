import React, { useState } from 'react';
import {
  CheckCircle2,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModalDialog } from '../components/ModalDialog';
import { apiRequest, dispatchWhatsapp } from '../lib/api';
import {
  formatBrl,
  type PackagePlan,
  type ServiceCatalogItem,
  type Subscription,
  type TaxiMode,
} from '../../shared/types';
import { buildSubscriptionRenewalWhatsapp } from '../../shared/whatsapp';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export function PacotesPage() {
  const { data, refresh, notifyToast } = useWorkspace();

  // Subscription state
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

  // Plan CRUD state
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PackagePlan | null>(null);
  const [plName, setPlName] = useState('');
  const [plDesc, setPlDesc] = useState('');
  const [plBaths, setPlBaths] = useState('4');
  const [plPriceReais, setPlPriceReais] = useState('236.00');
  const [plValidity, setPlValidity] = useState('35');
  const [plRecurrence, setPlRecurrence] = useState('7');
  const [plSavings, setPlSavings] = useState('15');
  const [plExtrasText, setPlExtrasText] = useState('');
  const [plTaxi, setPlTaxi] = useState(false);

  // Service Catalog CRUD state
  const [srvModalOpen, setSrvModalOpen] = useState(false);
  const [editingSrv, setEditingSrv] = useState<ServiceCatalogItem | null>(null);
  const [svName, setSvName] = useState('');
  const [svCat, setSvCat] = useState<ServiceCatalogItem['category']>('banho');
  const [svPriceReais, setSvPriceReais] = useState('65.00');
  const [svMinutes, setSvMinutes] = useState('50');
  const [svDesc, setSvDesc] = useState('');

  const plans = data?.plans || [];
  const catalog = data?.catalog || [];
  const subs = data?.subscriptions || [];
  const pets = data?.pets || [];

  const openCreateModal = (chosenPlanId?: string) => {
    if (pets.length === 0) {
      notifyToast('Cadastre primeiro um pet em Tripulação antes de ativar um pacote.');
      return;
    }
    if (plans.length === 0) {
      notifyToast('Crie primeiro um plano de pacote para vender assinaturas.');
      return;
    }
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

  // Plan CRUD handlers
  const openCreatePlan = () => {
    setEditingPlan(null);
    setPlName('');
    setPlDesc('');
    setPlBaths('4');
    setPlPriceReais('240.00');
    setPlValidity('35');
    setPlRecurrence('7');
    setPlSavings('15');
    setPlExtrasText('Corte de unhas incluso');
    setPlTaxi(false);
    setPlanModalOpen(true);
  };

  const openEditPlan = (pl: PackagePlan) => {
    setEditingPlan(pl);
    setPlName(pl.name);
    setPlDesc(pl.description);
    setPlBaths(String(pl.includedBaths));
    setPlPriceReais((pl.priceCents / 100).toFixed(2));
    setPlValidity(String(pl.validityDays));
    setPlRecurrence(String(pl.recurrenceDays));
    setPlSavings(String(pl.savingsPercent));
    setPlExtrasText((pl.includedExtras || []).join(', '));
    setPlTaxi(pl.includesTaxi);
    setPlanModalOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: plName.trim(),
      description: plDesc.trim(),
      includedBaths: Math.max(1, Number(plBaths || 4)),
      priceCents: Math.round(Number(plPriceReais.replace(',', '.') || 0) * 100),
      validityDays: Math.max(7, Number(plValidity || 35)),
      recurrenceDays: Math.max(1, Number(plRecurrence || 7)),
      savingsPercent: Math.max(0, Number(plSavings || 0)),
      includedExtras: plExtrasText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      includesTaxi: plTaxi,
    };
    try {
      if (editingPlan) {
        await apiRequest('PUT', `/api/plans/${editingPlan.id}`, payload);
        notifyToast(`Plano "${plName}" atualizado!`);
      } else {
        await apiRequest('POST', '/api/plans', payload);
        notifyToast(`Plano "${plName}" criado!`);
      }
      setPlanModalOpen(false);
      await refresh(true);
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleDeletePlan = async (pl: PackagePlan) => {
    try {
      await apiRequest('DELETE', `/api/plans/${pl.id}`);
      await refresh(true);
      notifyToast(`Plano "${pl.name}" removido.`);
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  // Service Catalog CRUD handlers
  const openCreateService = () => {
    setEditingSrv(null);
    setSvName('');
    setSvCat('banho');
    setSvPriceReais('65.00');
    setSvMinutes('50');
    setSvDesc('');
    setSrvModalOpen(true);
  };

  const openEditService = (srv: ServiceCatalogItem) => {
    setEditingSrv(srv);
    setSvName(srv.name);
    setSvCat(srv.category);
    setSvPriceReais((srv.basePriceCents / 100).toFixed(2));
    setSvMinutes(String(srv.durationMinutes));
    setSvDesc(srv.description);
    setSrvModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: svName.trim(),
      category: svCat,
      basePriceCents: Math.round(Number(svPriceReais.replace(',', '.') || 0) * 100),
      durationMinutes: Math.max(10, Number(svMinutes || 50)),
      description: svDesc.trim(),
    };
    try {
      if (editingSrv) {
        await apiRequest('PUT', `/api/catalog/${editingSrv.id}`, payload);
        notifyToast(`Serviço "${svName}" atualizado!`);
      } else {
        await apiRequest('POST', '/api/catalog', payload);
        notifyToast(`Serviço "${svName}" adicionado ao catálogo!`);
      }
      setSrvModalOpen(false);
      await refresh(true);
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleDeleteService = async (srv: ServiceCatalogItem) => {
    try {
      await apiRequest('DELETE', `/api/catalog/${srv.id}`);
      await refresh(true);
      notifyToast(`Serviço "${srv.name}" removido.`);
    } catch (err) {
      notifyToast((err as Error).message);
    }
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
            Clube Órbita · Pacotes, Preços &amp; Assinaturas
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.93rem' }}>
            Gerencie seus pacotes reais, tabela de serviços, créditos consumidos e horários fixos.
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

      {/* Plan Catalog (Editable!) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          marginBottom: 12,
        }}
      >
        <h2 style={{ fontSize: '1.12rem' }}>Planos SpacePet Disponíveis</h2>
        <button
          type="button"
          id="btn-new-plan"
          className="btn btn--soft btn--sm"
          onClick={openCreatePlan}
        >
          <Plus size={14} /> Novo Plano
        </button>
      </div>

      <div className="cards-grid" style={{ marginBottom: 26 }}>
        {plans.map((plan) => (
          <div
            key={plan.id}
            className="surface-card"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="badge badge--club">
                <Sparkles size={12} /> {plan.includedBaths} banhos · {plan.savingsPercent}% off
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <strong className="tabular" style={{ fontSize: '1.18rem' }}>
                  {formatBrl(plan.priceCents)}
                </strong>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 32, height: 32 }}
                  aria-label={`Editar plano ${plan.name}`}
                  onClick={() => openEditPlan(plan)}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 32, height: 32, color: 'var(--brand-coral)' }}
                  aria-label={`Excluir plano ${plan.name}`}
                  onClick={() => void handleDeletePlan(plan)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <h3 style={{ fontSize: '1.06rem' }}>{plan.name}</h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>{plan.description}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {plan.includedExtras.map((ex) => (
                <span key={ex} className="badge badge--neutral">
                  {ex}
                </span>
              ))}
              {plan.includesTaxi ? <span className="badge badge--cyan">TaxiDog incluso</span> : null}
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

      {/* Service Catalog (Editable real pricing table!) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          marginBottom: 12,
        }}
      >
        <h2 style={{ fontSize: '1.12rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Scissors size={18} color="var(--brand-primary)" />
          Tabela de Serviços &amp; Preços Avulsos
        </h2>
        <button
          type="button"
          id="btn-new-service"
          className="btn btn--soft btn--sm"
          onClick={openCreateService}
        >
          <Plus size={14} /> Novo Serviço
        </button>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label="Tabela de preços de serviços"
        className="table-wrapper"
        style={{ marginBottom: 26 }}
      >
        <table className="responsive-table">
          <thead>
            <tr>
              <th>Serviço</th>
              <th>Categoria</th>
              <th>Duração</th>
              <th>Valor Base</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {catalog.map((srv) => (
              <tr key={srv.id}>
                <th>
                  <div>{srv.name}</div>
                  {srv.description ? (
                    <div style={{ fontWeight: 400, fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      {srv.description}
                    </div>
                  ) : null}
                </th>
                <td data-label="Categoria">
                  <span className="badge badge--neutral">{srv.category}</span>
                </td>
                <td data-label="Duração" className="tabular">
                  {srv.durationMinutes} min
                </td>
                <td data-label="Valor Base" className="tabular" style={{ fontWeight: 700 }}>
                  {formatBrl(srv.basePriceCents)}
                </td>
                <td data-label="Ações">
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => openEditService(srv)}
                      aria-label={`Editar serviço ${srv.name}`}
                    >
                      <Pencil size={13} /> Editar
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      style={{ color: 'var(--brand-coral)' }}
                      onClick={() => void handleDeleteService(srv)}
                      aria-label={`Excluir serviço ${srv.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Active Subscriptions */}
      <h2 style={{ fontSize: '1.12rem', marginBottom: 12 }}>Assinantes &amp; Controle de Créditos</h2>
      {subs.length === 0 ? (
        <div className="surface-card" style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem' }}>
          Nenhuma assinatura ativa no momento. Clique em <strong>Ativar Novo Pacote</strong> acima
          para lançar o primeiro cliente recorrente.
        </div>
      ) : (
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
      )}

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

      {/* Plan CRUD Modal */}
      <ModalDialog
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title={editingPlan ? `Editar Plano · ${editingPlan.name}` : 'Novo Plano de Pacote SpacePet'}
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setPlanModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="plan-crud-form" className="btn btn--primary">
              Salvar Plano
            </button>
          </>
        }
      >
        <form id="plan-crud-form" onSubmit={handleSavePlan} className="form-grid">
          <label className="field field--full">
            <span className="field__label">Nome do Plano *</span>
            <input
              className="input"
              value={plName}
              onChange={(e) => setPlName(e.target.value)}
              placeholder="Ex.: Mensal Banho Porte Pequeno"
              required
            />
          </label>

          <div className="field--full form-grid--3">
            <label className="field">
              <span className="field__label">Preço (R$) *</span>
              <input
                type="number"
                step="0.01"
                className="input"
                value={plPriceReais}
                onChange={(e) => setPlPriceReais(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span className="field__label">Qtd. de Banhos *</span>
              <input
                type="number"
                min="1"
                className="input"
                value={plBaths}
                onChange={(e) => setPlBaths(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span className="field__label">Validade (dias)</span>
              <input
                type="number"
                className="input"
                value={plValidity}
                onChange={(e) => setPlValidity(e.target.value)}
              />
            </label>
          </div>

          <label className="field">
            <span className="field__label">Intervalo (7=sem., 14=quinz.)</span>
            <input
              type="number"
              className="input"
              value={plRecurrence}
              onChange={(e) => setPlRecurrence(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field__label">Economia exibida (%)</span>
            <input
              type="number"
              className="input"
              value={plSavings}
              onChange={(e) => setPlSavings(e.target.value)}
            />
          </label>

          <label className="field field--full">
            <span className="field__label">Descrição</span>
            <input
              className="input"
              value={plDesc}
              onChange={(e) => setPlDesc(e.target.value)}
              placeholder="Ex.: 4 banhos semanais com horário fixo garantido."
            />
          </label>

          <label className="field field--full">
            <span className="field__label">Extras inclusos (separar por vírgula)</span>
            <input
              className="input"
              value={plExtrasText}
              onChange={(e) => setPlExtrasText(e.target.value)}
              placeholder="Ex.: 1 Tosa Higiênica, Corte de unhas"
            />
          </label>

          <label className="field--full" style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700 }}>
            <input
              type="checkbox"
              checked={plTaxi}
              onChange={(e) => setPlTaxi(e.target.checked)}
            />
            <span>Inclui TaxiDog (leva e traz) no pacote</span>
          </label>
        </form>
      </ModalDialog>

      {/* Service Catalog CRUD Modal */}
      <ModalDialog
        open={srvModalOpen}
        onClose={() => setSrvModalOpen(false)}
        title={editingSrv ? `Editar Serviço · ${editingSrv.name}` : 'Novo Serviço no Catálogo'}
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setSrvModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="srv-crud-form" className="btn btn--primary">
              Salvar Serviço
            </button>
          </>
        }
      >
        <form id="srv-crud-form" onSubmit={handleSaveService} className="form-grid">
          <label className="field field--full">
            <span className="field__label">Nome do Serviço *</span>
            <input
              className="input"
              value={svName}
              onChange={(e) => setSvName(e.target.value)}
              placeholder="Ex.: Banho Porte Médio"
              required
            />
          </label>

          <label className="field">
            <span className="field__label">Categoria</span>
            <select
              className="select"
              value={svCat}
              onChange={(e) => setSvCat(e.target.value as ServiceCatalogItem['category'])}
            >
              <option value="banho">Banho</option>
              <option value="tosa">Tosa</option>
              <option value="spa">Spa / Hidratação</option>
              <option value="higiene">Higiene / Unhas</option>
              <option value="transporte">Transporte / TaxiDog</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">Valor Base (R$) *</span>
            <input
              type="number"
              step="0.01"
              className="input"
              value={svPriceReais}
              onChange={(e) => setSvPriceReais(e.target.value)}
              required
            />
          </label>

          <label className="field field--full">
            <span className="field__label">Duração estimada (minutos)</span>
            <input
              type="number"
              className="input"
              value={svMinutes}
              onChange={(e) => setSvMinutes(e.target.value)}
            />
          </label>

          <label className="field field--full">
            <span className="field__label">Descrição / Observação</span>
            <textarea
              className="textarea"
              rows={2}
              value={svDesc}
              onChange={(e) => setSvDesc(e.target.value)}
            />
          </label>
        </form>
      </ModalDialog>
    </div>
  );
}
