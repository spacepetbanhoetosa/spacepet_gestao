import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Radio,
  Send,
  Sparkles,
  Trash2,
  Truck,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { PetAvatar } from './PetAvatar';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiRequest, dispatchWhatsapp } from '../lib/api';
import {
  PERFUME_LABELS,
  STATUS_META,
  formatBrl,
  type Appointment,
  type AppointmentMessage,
  type AppointmentStatus,
  type PerfumeLevel,
} from '../../shared/types';
import {
  buildAppointmentWhatsappMessage,
  type WhatsappTemplateKind,
} from '../../shared/whatsapp';

const ORDERED_STAGES: AppointmentStatus[] = [
  'agendado',
  'embarque',
  'checkin',
  'banho',
  'secagem',
  'pronto',
  'entregue',
];

export function MissionDetailDialog() {
  const {
    data,
    activeAppointmentId,
    closeMissionDetail,
    refresh,
    notifyToast,
  } = useWorkspace();

  const appt = useMemo(
    () => (data?.appointments || []).find((a) => a.id === activeAppointmentId) || null,
    [data?.appointments, activeAppointmentId]
  );

  const [coatCondition, setCoatCondition] = useState<Appointment['coatCondition']>('otima');
  const [petMood, setPetMood] = useState<Appointment['petMood']>('feliz');
  const [reportNotes, setReportNotes] = useState('');
  const [waKind, setWaKind] = useState<WhatsappTemplateKind>('pet_pronto_boletim');
  const [waMessage, setWaMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Team Waiting Room live chat state
  const [chatMessages, setChatMessages] = useState<AppointmentMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const loadChat = useCallback(async (appointmentId: string) => {
    try {
      const { data: res } = await apiRequest<{ messages: AppointmentMessage[] }>(
        'GET',
        `/api/appointments/${appointmentId}/messages`
      );
      if (Array.isArray(res?.messages)) setChatMessages(res.messages);
    } catch {
      // Ignore transient polling failures
    }
  }, []);

  useEffect(() => {
    if (!appt) {
      setChatMessages([]);
      return;
    }
    setCoatCondition(appt.coatCondition || 'otima');
    setPetMood(appt.petMood || 'feliz');
    setReportNotes(appt.reportCardNotes || '');
    const initialKind: WhatsappTemplateKind =
      appt.status === 'pronto' || appt.status === 'entregue'
        ? 'pet_pronto_boletim'
        : appt.status === 'embarque'
          ? 'taxidog_saindo'
          : 'confirmacao';
    setWaKind(initialKind);
    void loadChat(appt.id);
    const id = window.setInterval(() => void loadChat(appt.id), 8000);
    return () => window.clearInterval(id);
  }, [appt, loadChat]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  useEffect(() => {
    if (!appt) return;
    const enriched: Appointment = {
      ...appt,
      coatCondition,
      petMood,
      reportCardNotes: reportNotes,
    };
    const trackingUrl = appt.trackingToken
      ? `${window.location.origin}/espera/${appt.trackingToken}`
      : undefined;
    setWaMessage(
      buildAppointmentWhatsappMessage(waKind, enriched, {
        pixKey: data?.settings.pixKey,
        etaMinutes: 14,
        trackingUrl,
      })
    );
  }, [appt, waKind, coatCondition, petMood, reportNotes, data?.settings.pixKey]);

  if (!appt) {
    return (
      <ModalDialog open={false} onClose={closeMissionDetail} title="Missão">
        <span />
      </ModalDialog>
    );
  }

  const meta = STATUS_META[appt.status];

  const handleSetStage = async (nextStatus: AppointmentStatus, markPaid?: boolean) => {
    setBusy(true);
    try {
      const { queuedOffline } = await apiRequest(
        'PATCH',
        `/api/appointments/${appt.id}/status`,
        {
          status: nextStatus,
          coatCondition,
          petMood,
          reportCardNotes: reportNotes,
          markPaid,
        },
        { allowOfflineQueue: true }
      );
      await refresh(true);
      notifyToast(
        queuedOffline
          ? `Estágio "${STATUS_META[nextStatus].shortLabel}" salvo offline.`
          : `${appt.petName} avançou para "${STATUS_META[nextStatus].shortLabel}"!`
      );
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveReportOnly = async () => {
    setBusy(true);
    try {
      await apiRequest('PUT', `/api/appointments/${appt.id}`, {
        coatCondition,
        petMood,
        reportCardNotes: reportNotes,
      });
      await refresh(true);
      notifyToast('Boletim Espacial atualizado!');
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendWhatsapp = async () => {
    if (!appt.tutorPhone) {
      notifyToast('Tutor sem telefone cadastrado.');
      return;
    }
    const res = await dispatchWhatsapp({
      phone: appt.tutorPhone,
      messageText: waMessage,
      templateKind: waKind,
      tutorId: appt.tutorId,
      petId: appt.petId,
      appointmentId: appt.id,
    });
    notifyToast(
      res.cloudDelivered
        ? 'Mensagem enviada automaticamente via WhatsApp Cloud API!'
        : 'Abrindo conversa pronta no WhatsApp...'
    );
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await apiRequest('DELETE', `/api/appointments/${appt.id}`);
      closeMissionDetail();
      await refresh(true);
      notifyToast('Missão removida da agenda.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    setSendingChat(true);
    try {
      const { data: res } = await apiRequest<{ message: AppointmentMessage }>(
        'POST',
        `/api/appointments/${appt.id}/messages`,
        {
          messageText: clean,
          senderName: `${appt.groomerName || 'Valéria'} · SpacePet`,
        }
      );
      if (res?.message) setChatMessages((prev) => [...prev, res.message]);
      setChatText('');
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setSendingChat(false);
    }
  };

  const trackingUrl = appt.trackingToken
    ? `${window.location.origin}/espera/${appt.trackingToken}`
    : '';

  const handleCopyWaitingLink = async () => {
    if (!trackingUrl) return;
    try {
      await navigator.clipboard.writeText(trackingUrl);
      notifyToast('Link da Sala de Espera copiado!');
    } catch {
      notifyToast(`Link: ${trackingUrl}`);
    }
  };

  return (
    <ModalDialog
      open={Boolean(activeAppointmentId)}
      onClose={closeMissionDetail}
      title={`${appt.petName} · ${appt.scheduledTime} (${meta.shortLabel})`}
      maxWidth={680}
      footer={
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            width: '100%',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={handleDelete}
            disabled={busy}
          >
            <Trash2 size={15} />
            Excluir
          </button>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {appt.paymentStatus === 'pendente' && appt.totalCents > 0 ? (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => handleSetStage(appt.status, true)}
                disabled={busy}
              >
                Confirmar Recebimento ({formatBrl(appt.totalCents)})
              </button>
            ) : null}
            {meta.next ? (
              <button
                type="button"
                id="btn-advance-mission-modal"
                className="btn btn--primary"
                onClick={() => handleSetStage(meta.next!)}
                disabled={busy}
              >
                <CheckCircle2 size={17} />
                {meta.nextActionLabel}
              </button>
            ) : null}
          </div>
        </div>
      }
    >
      {/* Pet Identity Header Strip */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <PetAvatar
          name={appt.petName || 'Pet'}
          photoUrl={appt.petPhotoUrl}
          avatarColor={appt.petAvatarColor}
          avatarConfig={appt.petAvatarConfig}
          size={52}
        />
        <div style={{ minWidth: 0, flex: 1 }}>
          <strong style={{ fontSize: '1.05rem', display: 'block' }}>
            {appt.petName}{' '}
            <span style={{ fontWeight: 500, fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              ({appt.petBreed})
            </span>
          </strong>
          <span style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
            Tutor: {appt.tutorName} · {appt.tutorNeighborhood} · {appt.scheduledTime}–{appt.estimatedEndTime}
          </span>
        </div>
      </div>

      {/* Celebratory banner when pet is Ready or Delivered */}
      {appt.status === 'pronto' || appt.status === 'entregue' ? (
        <div
          style={{
            background: '#0b1b3a',
            color: '#f4f8ff',
            borderRadius: 'var(--radius-lg)',
            padding: 16,
            display: 'flex',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <img
            src="/brand/complete-cat.webp"
            alt="Pet pronto e cheiroso na lua"
            style={{ width: 78, height: 78, borderRadius: 16, objectFit: 'cover', flexShrink: 0 }}
          />
          <div>
            <strong style={{ fontSize: '1.02rem', display: 'block', marginBottom: 3 }}>
              {appt.status === 'entregue'
                ? 'Missão Cumprida com Sucesso!'
                : `${appt.petName} está pronto(a), perfumado(a) e aguardando pouso!`}
            </strong>
            <span style={{ fontSize: '0.84rem', color: '#bdd1ee' }}>
              Envie o Boletim Espacial abaixo em 1 toque para encantar {appt.tutorName}.
            </span>
          </div>
        </div>
      ) : null}

      {/* Care & Allergy Callout */}
      {appt.perfumeLevel === 0 || appt.careNotes || (appt.petHealthAlerts?.length ?? 0) > 0 ? (
        <div
          className={`care-callout ${
            appt.perfumeLevel === 0 || (appt.petHealthAlerts?.length ?? 0) > 0
              ? 'care-callout--critical'
              : ''
          }`}
        >
          <AlertTriangle size={18} />
          <div>
            <strong>
              {PERFUME_LABELS[appt.perfumeLevel as PerfumeLevel]?.full}
              {appt.petHealthAlerts && appt.petHealthAlerts.length > 0
                ? ` · ${appt.petHealthAlerts.join(' · ')}`
                : ''}
            </strong>
            {appt.careNotes ? <div style={{ fontWeight: 500 }}>{appt.careNotes}</div> : null}
          </div>
        </div>
      ) : null}

      {/* Live Waiting Room Link Card */}
      {trackingUrl ? (
        <div
          style={{
            background: 'var(--brand-primary-soft)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-lg)',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Radio size={16} color="var(--brand-primary)" />
            <strong style={{ fontSize: '0.9rem' }}>Sala de Espera em Tempo Real</strong>
          </div>
          <code
            style={{
              fontSize: '0.76rem',
              background: 'var(--bg-surface)',
              padding: '6px 10px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-subtle)',
              wordBreak: 'break-all',
            }}
          >
            {trackingUrl}
          </code>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn--soft btn--sm" onClick={() => void handleCopyWaitingLink()}>
              <Copy size={14} /> Copiar Link
            </button>
            <a
              href={trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--secondary btn--sm"
            >
              <ExternalLink size={14} /> Abrir Sala
            </a>
          </div>
        </div>
      ) : null}

      {/* Tactile Stage Selector */}
      <div className="field">
        <span className="field__label">Estágio Atual na Estação (toque para mover)</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {ORDERED_STAGES.map((st) => {
            const active = appt.status === st;
            return (
              <button
                key={st}
                type="button"
                className={`filter-chip ${active ? 'filter-chip--active' : ''}`}
                onClick={() => handleSetStage(st)}
                disabled={busy}
              >
                {STATUS_META[st].shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Summary Details */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          fontSize: '0.84rem',
        }}
      >
        <span className="badge badge--neutral">Tutor: {appt.tutorName}</span>
        <span className="badge badge--neutral">Bairro: {appt.tutorNeighborhood}</span>
        <span className="badge badge--primary">Profissional: {appt.groomerName}</span>
        {appt.taxiMode !== 'nenhum' ? (
          <span className="badge badge--cyan">
            <Truck size={13} />
            TaxiDog: {appt.taxiMode.replaceAll('_', ' ')}
          </span>
        ) : null}
        <span
          className={`badge ${
            appt.paymentStatus === 'pago' || appt.paymentStatus === 'pacote'
              ? 'badge--mint'
              : 'badge--amber'
          }`}
        >
          {appt.paymentStatus === 'pacote'
            ? 'Crédito de Pacote'
            : `${appt.paymentStatus === 'pago' ? 'Pago' : 'Pendente'} · ${formatBrl(appt.totalCents)}`}
        </span>
      </div>

      {/* Boletim Espacial (Grooming Report Card) */}
      <div
        style={{
          background: 'var(--bg-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.94rem' }}>
            <Sparkles size={16} />
            Boletim Espacial do Banho
          </strong>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleSaveReportOnly}
            disabled={busy}
          >
            Salvar Boletim
          </button>
        </div>

        <div className="form-grid">
          <label className="field">
            <span className="field__label">Humor durante o cuidado</span>
            <select
              className="select"
              value={petMood}
              onChange={(e) => setPetMood(e.target.value as Appointment['petMood'])}
            >
              <option value="feliz">Feliz e abanando o rabinho</option>
              <option value="tranquilo">Tranquilo e relaxado</option>
              <option value="assustado">Tímido (tratado com pausas)</option>
              <option value="agitado">Agitado / cheio de energia</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">Condição da pelagem e pele</span>
            <select
              className="select"
              value={coatCondition}
              onChange={(e) => setCoatCondition(e.target.value as Appointment['coatCondition'])}
            >
              <option value="otima">Pelagem ótima e macia</option>
              <option value="poucos_nos">Poucos nozinhos removidos</option>
              <option value="muitos_nos">Muitos nós (sugerir hidratação)</option>
              <option value="pele_sensivel">Pele sensível observada</option>
            </select>
          </label>

          <label className="field field--full">
            <span className="field__label">Recado carinhoso da equipe p/ o tutor</span>
            <input
              type="text"
              className="input"
              value={reportNotes}
              onChange={(e) => setReportNotes(e.target.value)}
              placeholder="Ex.: Adorou a água morna hoje e saiu com gravata azul!"
            />
          </label>
        </div>
      </div>

      {/* Team Waiting Room Chat */}
      <div
        style={{
          background: 'var(--bg-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <strong style={{ fontSize: '0.92rem' }}>Chat da Sala de Espera com o Tutor</strong>
          <span className="badge badge--neutral">{chatMessages.length} msg(s)</span>
        </div>

        <div className="chat-thread" style={{ maxHeight: 200, background: 'var(--bg-surface)' }}>
          {chatMessages.length === 0 ? (
            <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', textAlign: 'center', margin: '10px 0' }}>
              Nenhum recado ainda. Respostas enviadas aqui aparecem na Sala de Espera do tutor.
            </p>
          ) : (
            chatMessages.map((m) => (
              <div
                key={m.id}
                className={`chat-bubble ${
                  m.senderRole === 'equipe' ? 'chat-bubble--tutor' : 'chat-bubble--shop'
                }`}
              >
                <span className="chat-bubble__meta">
                  {m.senderName} ·{' '}
                  {new Date(m.createdAt).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span>{m.messageText}</span>
              </div>
            ))
          )}
          <div ref={chatEndRef} />
        </div>

        <form onSubmit={handleSendChat} className="input-row">
          <input
            type="text"
            className="input"
            placeholder="Responder ao tutor na Sala de Espera..."
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            maxLength={400}
          />
          <button
            type="submit"
            className="btn btn--primary"
            disabled={sendingChat || !chatText.trim()}
            aria-label="Enviar recado para a Sala de Espera"
          >
            <Send size={16} />
          </button>
        </form>
      </div>

      {/* Hybrid WhatsApp Center */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="field__label">Comunicação Humanizada via WhatsApp ({appt.tutorPhone})</span>
        <div className="chip-scroll">
          {(
            [
              ['confirmacao', 'Confirmação'],
              ['lembrete_24h', 'Lembrete 24h'],
              ['taxidog_saindo', 'TaxiDog Saindo'],
              ['pet_pronto_boletim', 'Pet Pronto + Boletim'],
              ['cobranca_gentil', 'PIX Gentil'],
            ] as Array<[WhatsappTemplateKind, string]>
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`filter-chip ${waKind === k ? 'filter-chip--active' : ''}`}
              onClick={() => setWaKind(k)}
            >
              {label}
            </button>
          ))}
        </div>

        <textarea
          className="textarea"
          rows={5}
          value={waMessage}
          onChange={(e) => setWaMessage(e.target.value)}
        />

        <button
          type="button"
          id="btn-send-whatsapp-mission"
          className="btn btn--whatsapp"
          onClick={handleSendWhatsapp}
        >
          <MessageCircle size={17} />
          Enviar Mensagem para {appt.tutorName}
        </button>
      </div>
    </ModalDialog>
  );
}
