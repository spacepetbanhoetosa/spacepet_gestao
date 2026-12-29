import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  AlertTriangle,
  ArrowRight,
  CalendarHeart,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Copy,
  Gamepad2,
  Hourglass,
  MessageCircle,
  Plus,
  Sparkles,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ExecutiveBriefingWidget } from '../components/ExecutiveBriefingWidget';
import { PetAvatar } from '../components/PetAvatar';
import { apiRequest, dispatchWhatsapp } from '../lib/api';
import {
  PERFUME_LABELS,
  STATUS_META,
  formatBrl,
  type Appointment,
  type AppointmentStatus,
  type PerfumeLevel,
  type SmartSuggestion,
} from '../../shared/types';
import { buildAppointmentWhatsappMessage } from '../../shared/whatsapp';

const DOW_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function buildSevenDayStrip(anchorIso: string): Array<{ iso: string; dow: string; day: string }> {
  const [y, m, d] = (anchorIso || '2026-12-27').split('-').map(Number);
  const out: Array<{ iso: string; dow: string; day: string }> = [];
  for (let offset = -1; offset <= 5; offset++) {
    const dt = new Date(Date.UTC(y, m - 1, d + offset));
    const iso = dt.toISOString().slice(0, 10);
    out.push({
      iso,
      dow: DOW_SHORT[dt.getUTCDay()],
      day: iso.slice(8, 10),
    });
  }
  return out;
}

export function AgendaPage() {
  const navigate = useNavigate();
  const {
    data,
    loading,
    selectedDate,
    setSelectedDate,
    openNewMission,
    openMissionDetail,
    refresh,
    notifyToast,
  } = useWorkspace();

  const [stageFilter, setStageFilter] = useState<'todos' | 'em_curso' | 'prontos' | 'taxidog'>(
    'todos'
  );
  const [groomerFilter, setGroomerFilter] = useState<string>('todos');

  const appointments = useMemo(
    () => (data?.appointments || []).filter((a) => a.status !== 'cancelado'),
    [data?.appointments]
  );

  const dateStrip = useMemo(
    () => buildSevenDayStrip(data?.todayIso || selectedDate),
    [data?.todayIso, selectedDate]
  );

  const stats = useMemo(() => {
    const sorted = appointments
      .slice()
      .sort((a, b) => (a.scheduledTime || '').localeCompare(b.scheduledTime || ''));
    const remaining = sorted.filter((a) => ['agendado', 'embarque'].includes(a.status));
    const activeInShop = sorted.filter((a) =>
      ['checkin', 'banho', 'secagem'].includes(a.status)
    ).length;
    const readyCount = sorted.filter((a) => a.status === 'pronto').length;
    const deliveredCount = sorted.filter((a) => a.status === 'entregue').length;
    const taxiAppts = sorted.filter((a) => a.taxiMode !== 'nenhum');
    const pendingTaxiStops = taxiAppts.filter((a) => a.status !== 'entregue').length;
    const revenueDay = sorted.reduce((acc, a) => acc + a.totalCents, 0);
    const paidCents = sorted
      .filter((a) => a.paymentStatus === 'pago' || a.paymentStatus === 'pacote')
      .reduce((acc, a) => acc + a.totalCents, 0);
    const pendingCents = sorted
      .filter((a) => a.paymentStatus === 'pendente')
      .reduce((acc, a) => acc + a.totalCents, 0);
    const avgTicketCents = sorted.length > 0 ? Math.round(revenueDay / sorted.length) : 0;
    const completionPct =
      sorted.length > 0 ? Math.round(((readyCount + deliveredCount) / sorted.length) * 100) : 0;
    const openAppts = sorted.filter((a) => a.status !== 'entregue');
    const finishPool = openAppts.length > 0 ? openAppts : sorted;
    const estimatedFinishTime =
      finishPool
        .map((a) => (a.estimatedEndTime || '').trim())
        .filter((t) => /^\d{2}:\d{2}$/.test(t))
        .sort()
        .pop() || null;
    const unreadCount = sorted.reduce((acc, a) => acc + (a.unreadTutorMessages || 0), 0);
    const criticalAlertsCount = sorted.filter(
      (a) => a.perfumeLevel === 0 || (a.petHealthAlerts && a.petHealthAlerts.length > 0)
    ).length;
    const activeGroomers = Array.from(
      new Set(sorted.map((a) => (a.groomerName || '').trim()).filter(Boolean))
    );

    return {
      total: sorted.length,
      remainingCount: remaining.length,
      activeInShop,
      readyCount,
      deliveredCount,
      taxiCount: taxiAppts.length,
      pendingTaxiStops,
      revenueDay,
      paidCents,
      pendingCents,
      avgTicketCents,
      completionPct,
      nextMission: remaining[0] || null,
      estimatedFinishTime,
      unreadCount,
      criticalAlertsCount,
      activeGroomers,
    };
  }, [appointments]);

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (groomerFilter !== 'todos' && a.groomerName !== groomerFilter) return false;
      if (stageFilter === 'em_curso') {
        return ['agendado', 'embarque', 'checkin', 'banho', 'secagem'].includes(a.status);
      }
      if (stageFilter === 'prontos') {
        return a.status === 'pronto' || a.status === 'entregue';
      }
      if (stageFilter === 'taxidog') {
        return a.taxiMode !== 'nenhum';
      }
      return true;
    });
  }, [appointments, groomerFilter, stageFilter]);

  const handleQuickAdvance = async (appt: Appointment) => {
    const next = STATUS_META[appt.status].next;
    if (!next) return;
    try {
      const { queuedOffline } = await apiRequest(
        'PATCH',
        `/api/appointments/${appt.id}/status`,
        { status: next as AppointmentStatus },
        { allowOfflineQueue: true }
      );
      await refresh(true);
      notifyToast(
        queuedOffline
          ? `Avanço salvo offline (${STATUS_META[next].shortLabel}).`
          : `${appt.petName} → ${STATUS_META[next].shortLabel}!`
      );
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleQuickWhatsappReady = async (appt: Appointment) => {
    if (!appt.tutorPhone) return;
    const kind =
      appt.status === 'pronto' || appt.status === 'entregue'
        ? 'pet_pronto_boletim'
        : appt.status === 'embarque'
          ? 'taxidog_saindo'
          : 'confirmacao';
    const trackingUrl = appt.trackingToken
      ? `${window.location.origin}/espera/${appt.trackingToken}`
      : undefined;
    const msg = buildAppointmentWhatsappMessage(kind, appt, {
      pixKey: data?.settings.pixKey,
      etaMinutes: 15,
      trackingUrl,
    });
    await dispatchWhatsapp({
      phone: appt.tutorPhone,
      messageText: msg,
      templateKind: kind,
      tutorId: appt.tutorId,
      petId: appt.petId,
      appointmentId: appt.id,
    });
  };

  const handleCopyWaitingLink = async (appt: Appointment) => {
    if (!appt.trackingToken) return;
    const url = `${window.location.origin}/espera/${appt.trackingToken}`;
    try {
      await navigator.clipboard.writeText(url);
      notifyToast('Link da Sala de Espera copiado!');
    } catch {
      notifyToast(`Link da Sala de Espera: ${url}`);
    }
  };

  const handleApplySuggestion = async (sug: SmartSuggestion) => {
    if (sug.whatsappMessage && sug.tutorPhone) {
      await dispatchWhatsapp({
        phone: sug.tutorPhone,
        messageText: sug.whatsappMessage,
        templateKind: sug.kind,
        tutorId: sug.tutorId,
        petId: sug.petId,
      });
    } else if (sug.petId) {
      openNewMission({
        petId: sug.petId,
        scheduledDate: sug.suggestedDate || selectedDate,
        scheduledTime: sug.suggestedTime || '13:30',
        taxiMode: sug.kind === 'vizinhanca_rota' ? 'leva_e_traz' : 'nenhum',
      });
    }
  };

  return (
    <div>
      {/* Hero Mission Control Banner */}
      <section className="hero-banner" aria-labelledby="agenda-page-heading">
        <div className="hero-banner__main">
          <div className="hero-banner__eyebrow">
            <span className="hero-pill hero-pill--live">
              <span className="hero-pill--live-dot" aria-hidden="true" />
              {selectedDate === data?.todayIso
                ? 'Operação Ao Vivo · Hoje'
                : `Agenda · ${selectedDate.slice(8, 10)}/${selectedDate.slice(5, 7)}`}
            </span>
            {stats.estimatedFinishTime ? (
              <span className="hero-pill">
                <Clock size={12} /> Término previsto ~{stats.estimatedFinishTime}
              </span>
            ) : null}
            {stats.activeGroomers.length > 0 ? (
              <span className="hero-pill">
                <Users size={12} /> Equipe: {stats.activeGroomers.join(', ')}
              </span>
            ) : null}
            {stats.unreadCount > 0 ? (
              <span className="hero-pill hero-pill--coral">
                <MessageCircle size={12} /> {stats.unreadCount} recado{stats.unreadCount === 1 ? '' : 's'}
              </span>
            ) : null}
            {stats.criticalAlertsCount > 0 ? (
              <span className="hero-pill hero-pill--amber">
                <AlertTriangle size={12} /> {stats.criticalAlertsCount} cuidado{stats.criticalAlertsCount === 1 ? '' : 's'} especial{stats.criticalAlertsCount === 1 ? '' : 'is'}
              </span>
            ) : null}
          </div>

          <div>
            <h1 id="agenda-page-heading" tabIndex={-1} className="hero-banner__title">
              Controle de Missões · Banho &amp; Tosa
            </h1>
            <p className="hero-banner__lead">
              Acompanhe cada pet em tempo real da coleta no TaxiDog até o perfume final, envie o
              Boletim Espacial em 1 toque e preencha horários ociosos com inteligência.
            </p>
          </div>

          <div className="hero-progress">
            <div className="hero-progress__meta">
              <span>
                Fluxo do dia: {stats.completionPct}% concluído ({stats.readyCount + stats.deliveredCount}/
                {stats.total})
              </span>
              <span>
                {stats.nextMission
                  ? `Próximo: ${stats.nextMission.scheduledTime} · ${stats.nextMission.petName}`
                  : stats.total > 0
                    ? 'Sem fila pendente de início'
                    : 'Agenda aberta para encaixes'}
              </span>
            </div>
            <div className="hero-progress__track" aria-hidden="true">
              <div className="hero-progress__fill" style={{ width: `${stats.completionPct}%` }} />
            </div>
          </div>

          <div className="hero-banner__actions">
            <button
              type="button"
              className="hero-btn hero-btn--primary"
              onClick={() => openNewMission({ scheduledDate: selectedDate })}
            >
              <Plus size={14} strokeWidth={2.6} /> Lançar Missão
            </button>
            <button
              type="button"
              className="hero-btn"
              onClick={() => openNewMission({ rawQuickText: ' ' })}
            >
              <Sparkles size={14} /> Encaixe Zap / Voz
            </button>
            <button
              type="button"
              className="hero-btn"
              onClick={() => navigate('/rotas')}
            >
              <Truck size={14} /> Órbita TaxiDog
            </button>
            <a
              href="/espera"
              target="_blank"
              rel="noopener noreferrer"
              className="hero-btn"
            >
              <Gamepad2 size={14} /> Sala de Espera
            </a>
          </div>

          <div className="hero-banner__metrics--grid">
            <button
              type="button"
              className="hero-stat hero-stat--interactive"
              onClick={() => setStageFilter('todos')}
            >
              <span className="hero-stat__head">
                <span>Missões no dia</span>
                <CalendarHeart size={13} />
              </span>
              <span className="hero-stat__value">{stats.total}</span>
              <span className="hero-stat__sub">{stats.deliveredCount} entregues</span>
            </button>

            <button
              type="button"
              className="hero-stat hero-stat--interactive"
              onClick={() => setStageFilter('em_curso')}
            >
              <span className="hero-stat__head">
                <span>Fila a iniciar</span>
                <Hourglass size={13} />
              </span>
              <span className="hero-stat__value">{stats.remainingCount}</span>
              <span className="hero-stat__sub">
                {stats.nextMission
                  ? `Próx.: ${stats.nextMission.scheduledTime} ${stats.nextMission.petName}`
                  : 'Sem fila'}
              </span>
            </button>

            <button
              type="button"
              className="hero-stat hero-stat--interactive"
              onClick={() => setStageFilter('em_curso')}
            >
              <span className="hero-stat__head">
                <span>Em banho / tosa</span>
                <Sparkles size={13} />
              </span>
              <span className="hero-stat__value">{stats.activeInShop}</span>
              <span className="hero-stat__sub">Na bancada agora</span>
            </button>

            <button
              type="button"
              className={`hero-stat hero-stat--interactive ${stats.readyCount > 0 ? 'hero-stat--highlight-amber' : ''}`}
              onClick={() => setStageFilter('prontos')}
            >
              <span className="hero-stat__head">
                <span>Prontos p/ pouso</span>
                <CheckCircle2 size={13} />
              </span>
              <span className="hero-stat__value">{stats.readyCount}</span>
              <span className="hero-stat__sub">
                {stats.readyCount > 0 ? 'Aguardando retirada/van' : 'Nenhum aguardando'}
              </span>
            </button>

            <button
              type="button"
              className="hero-stat hero-stat--interactive"
              onClick={() => setStageFilter('taxidog')}
            >
              <span className="hero-stat__head">
                <span>Com TaxiDog</span>
                <Truck size={13} />
              </span>
              <span className="hero-stat__value">{stats.taxiCount}</span>
              <span className="hero-stat__sub">{stats.pendingTaxiStops} em aberto</span>
            </button>

            <button
              type="button"
              className="hero-stat hero-stat--interactive hero-stat--highlight-mint"
              onClick={() => navigate('/financeiro')}
            >
              <span className="hero-stat__head">
                <span>Receita do dia</span>
                <Wallet size={13} />
              </span>
              <span className="hero-stat__value">{formatBrl(stats.revenueDay)}</span>
              <span className="hero-stat__sub">{formatBrl(stats.pendingCents)} a receber</span>
            </button>
          </div>
        </div>

        <div className="hero-banner__art-wrap">
          <div className="hero-banner__showcase">
            <img
              src="/brand/hero-bath.webp"
              alt="Pets astronautas tomando banho de espuma na banheira espacial"
              className="hero-banner__art"
            />
            <div className="hero-banner__showcase-badge">
              <span>Ticket médio</span>
              <strong>{formatBrl(stats.avgTicketCents)}</strong>
            </div>
          </div>
        </div>
      </section>

      {/* Real-Time Executive Summary & Hands-Free Voice Briefing */}
      <ExecutiveBriefingWidget onFilterStage={(stage) => setStageFilter(stage)} />

      {/* 7-Day Tactile Date Strip */}
      <div className="date-strip" role="tablist" aria-label="Selecionar dia da agenda">
        {dateStrip.map((d) => {
          const active = d.iso === selectedDate;
          const cnt =
            d.iso === selectedDate ? stats.total : (data?.weekCounts?.[d.iso] ?? 0);
          return (
            <button
              key={d.iso}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedDate(d.iso)}
              className={`date-pill ${active ? 'date-pill--active' : ''}`}
            >
              <span className="date-pill__dow">
                {d.iso === data?.todayIso ? 'Hoje' : d.dow}
              </span>
              <span className="date-pill__day">{d.day}</span>
              <span className="date-pill__count">{cnt} pets</span>
            </button>
          );
        })}
      </div>

      {/* Filters Toolbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <div className="chip-scroll">
          {(
            [
              ['todos', `Todas (${appointments.length})`],
              ['em_curso', 'Em andamento'],
              ['prontos', 'Prontos / Entregues'],
              ['taxidog', `TaxiDog (${stats.taxiCount})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStageFilter(key)}
              className={`filter-chip ${stageFilter === key ? 'filter-chip--active' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <select
            aria-label="Filtrar por profissional"
            className="select"
            style={{ minHeight: 40, width: 'auto' }}
            value={groomerFilter}
            onChange={(e) => setGroomerFilter(e.target.value)}
          >
            <option value="todos">Equipe completa</option>
            {(data?.settings.groomers || ['Bia', 'Lucas', 'Dani']).map((g) => (
              <option key={g} value={g}>
                Banhista: {g}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Escolher outra data"
            className="input"
            style={{ minHeight: 40, width: 'auto' }}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>
      </div>

      {/* Two-Column Operational Grid: Flight Board + Smart Radar */}
      <div className="mission-grid">
        <section aria-label="Fila de missões do dia">
          {loading && !data ? (
            <div className="surface-card">Carregando missões da estação...</div>
          ) : filteredAppointments.length === 0 ? (
            <div className="surface-card empty-state">
              <img
                src="/brand/empty-pug.webp"
                alt="Pug astronauta flutuando com escova de banho"
                className="empty-state__img"
              />
              <h2>Órbita livre neste filtro</h2>
              <p style={{ color: 'var(--ink-secondary)', maxWidth: '40ch' }}>
                Nenhuma missão encontrada para os filtros selecionados. Lance um novo atendimento
                ou cole uma mensagem recebida no WhatsApp.
              </p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => openNewMission()}
              >
                <CalendarPlus size={17} />
                Agendar Missão Agora
              </button>
            </div>
          ) : (
            <div className="mission-list">
              {filteredAppointments.map((appt) => {
                const meta = STATUS_META[appt.status];
                const stepNum = meta.step;
                const perfumeMeta = PERFUME_LABELS[appt.perfumeLevel as PerfumeLevel];

                return (
                  <article key={appt.id} className="mission-card">
                    <div className="mission-card__top">
                      <div
                        className="mission-card__identity"
                        onClick={() => openMissionDetail(appt.id)}
                      >
                        <PetAvatar
                          name={appt.petName || 'Pet'}
                          photoUrl={appt.petPhotoUrl}
                          avatarColor={appt.petAvatarColor}
                          avatarConfig={appt.petAvatarConfig}
                          size={48}
                        />
                        <div>
                          <div className="mission-card__title">
                            <span>{appt.petName}</span>
                            <span className="badge badge--neutral">{appt.petBreed}</span>
                            {appt.subscriptionId ? (
                              <span className="badge badge--club">Clube Pacote</span>
                            ) : null}
                            {(appt.unreadTutorMessages ?? 0) > 0 ? (
                              <span className="unread-badge">
                                <MessageCircle size={11} />
                                {appt.unreadTutorMessages} recado(s)
                              </span>
                            ) : null}
                          </div>
                          <div className="mission-card__sub">
                            <Clock
                              size={13}
                              style={{ verticalAlign: '-2px', marginRight: 4 }}
                            />
                            <strong className="tabular">
                              {appt.scheduledTime} – {appt.estimatedEndTime}
                            </strong>{' '}
                            · Tutor: {appt.tutorName} ({appt.tutorNeighborhood}) · Equipe:{' '}
                            <strong>{appt.groomerName}</strong>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`badge ${
                          appt.status === 'pronto' || appt.status === 'entregue'
                            ? 'badge--mint'
                            : appt.status === 'banho' || appt.status === 'secagem'
                              ? 'badge--amber'
                              : 'badge--primary'
                        }`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        {['embarque', 'checkin', 'banho', 'secagem'].includes(appt.status) ? (
                          <span className="pulse-dot" aria-hidden="true" />
                        ) : null}
                        {meta.shortLabel}
                      </span>
                    </div>

                    {/* Visual 6-segment progress bar */}
                    <div className="stage-track" aria-hidden="true">
                      {[1, 2, 3, 4, 5, 6].map((idx) => (
                        <div
                          key={idx}
                          className={`stage-seg ${
                            stepNum >= 6
                              ? 'stage-seg--ready'
                              : stepNum >= idx
                                ? 'stage-seg--done'
                                : ''
                          }`}
                        />
                      ))}
                    </div>

                    {/* Service & Preference Chips */}
                    <div className="mission-card__tags">
                      {appt.services.map((s) => (
                        <span key={s.serviceId} className="badge badge--primary">
                          {s.name}
                        </span>
                      ))}
                      <span
                        className={`badge ${
                          appt.perfumeLevel === 0 ? 'badge--coral' : 'badge--neutral'
                        }`}
                      >
                        {'💧'.repeat(appt.perfumeLevel) || '🛡️'} {perfumeMeta?.short}
                      </span>
                      {appt.taxiMode !== 'nenhum' ? (
                        <span className="badge badge--cyan">
                          <Truck size={12} />
                          {appt.taxiMode === 'leva_e_traz'
                            ? 'TaxiDog Leva & Traz'
                            : appt.taxiMode === 'buscar'
                              ? 'TaxiDog Buscar'
                              : 'TaxiDog Entregar'}
                        </span>
                      ) : null}
                    </div>

                    {/* Special Care Callout */}
                    {appt.careNotes ? (
                      <div
                        className={`care-callout ${
                          appt.perfumeLevel === 0 ? 'care-callout--critical' : ''
                        }`}
                      >
                        <AlertTriangle size={15} />
                        <span>{appt.careNotes}</span>
                      </div>
                    ) : null}

                    {/* Thumb-Friendly Action Row */}
                    <div className="mission-card__footer">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong className="tabular" style={{ fontSize: '0.95rem' }}>
                          {appt.paymentStatus === 'pacote'
                            ? 'Pacote Ativo'
                            : formatBrl(appt.totalCents)}
                        </strong>
                        {appt.paymentStatus === 'pendente' && appt.totalCents > 0 ? (
                          <span className="badge badge--amber">A receber</span>
                        ) : (
                          <span className="badge badge--mint">Quitado</span>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {appt.trackingToken ? (
                          <button
                            type="button"
                            className="btn btn--soft btn--sm"
                            onClick={() => void handleCopyWaitingLink(appt)}
                            title="Copiar link da Sala de Espera para o tutor"
                          >
                            <Copy size={14} />
                            Sala Espera
                          </button>
                        ) : null}

                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() => openMissionDetail(appt.id)}
                        >
                          Boletim &amp; Ficha
                        </button>

                        <button
                          type="button"
                          className="btn btn--whatsapp btn--sm"
                          onClick={() => handleQuickWhatsappReady(appt)}
                          title="Enviar atualização no WhatsApp"
                        >
                          <MessageCircle size={15} />
                          WhatsApp
                        </button>

                        {meta.next ? (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => handleQuickAdvance(appt)}
                          >
                            <CheckCircle2 size={15} />
                            {meta.nextActionLabel}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Radar Estelar (Smart Suggestions Engine) */}
        <aside className="surface-card" aria-label="Radar Estelar de Sugestões Inteligentes">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={19} color="var(--brand-primary)" />
              <h2 style={{ fontSize: '1.08rem' }}>Radar Estelar</h2>
            </div>
            <span className="badge badge--primary">Inteligência Ativa</span>
          </div>

          <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
            Oportunidades reais calculadas sobre ciclos de retorno, rotas do TaxiDog por bairro e
            vencimento de pacotes:
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {(data?.smartSuggestions || []).map((sug) => (
              <div
                key={sug.id}
                style={{
                  padding: 14,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                  }}
                >
                  <span
                    className={`badge ${
                      sug.priority === 'alta'
                        ? 'badge--coral'
                        : sug.priority === 'media'
                          ? 'badge--amber'
                          : 'badge--mint'
                    }`}
                  >
                    {sug.kind === 'vizinhanca_rota'
                      ? 'Rota Vizinha'
                      : sug.kind === 'renovacao_pacote'
                        ? 'Renovação'
                        : sug.kind === 'cuidado_pelagem'
                          ? 'Spa / Pelagem'
                          : 'Ciclo de Banho'}
                  </span>
                  <span
                    className="tabular"
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color: 'var(--brand-mint)',
                    }}
                  >
                    {sug.impactLabel}
                  </span>
                </div>

                <strong style={{ fontSize: '0.91rem', lineHeight: 1.3 }}>{sug.title}</strong>
                <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                  {sug.description}
                </p>

                <div style={{ display: 'flex', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
                  {sug.whatsappMessage && sug.tutorPhone ? (
                    <button
                      type="button"
                      className="btn btn--whatsapp btn--sm"
                      onClick={() => handleApplySuggestion(sug)}
                    >
                      <MessageCircle size={14} />
                      Convidar no WhatsApp
                    </button>
                  ) : null}
                  {sug.petId ? (
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() =>
                        openNewMission({
                          petId: sug.petId,
                          scheduledDate: sug.suggestedDate || selectedDate,
                          scheduledTime: sug.suggestedTime || '13:30',
                          taxiMode: sug.kind === 'vizinhanca_rota' ? 'leva_e_traz' : 'nenhum',
                        })
                      }
                    >
                      Encaixar
                      <ArrowRight size={14} />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
