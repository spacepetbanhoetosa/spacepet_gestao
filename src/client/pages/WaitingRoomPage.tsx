import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  CheckCircle2,
  Copy,
  Gamepad2,
  Heart,
  MessageCircle,
  Music2,
  Radio,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  UserRound,
  VolumeX,
} from 'lucide-react';
import {
  PERFUME_LABELS,
  formatBrl,
  type AppointmentMessage,
  type AppointmentStatus,
  type PerfumeLevel,
} from '../../shared/types';
import {
  AVATAR_PRESETS,
  DEFAULT_AVATAR_CONFIG,
  POPULAR_PET_NAMES,
  POWER_OPTIONS,
  SILHOUETTE_OPTIONS,
  isDefaultRosterName,
  normalizeHeroPetName,
  sanitizeAvatarConfig,
  type AvatarPreset,
  type PetAvatarConfig,
} from '../../shared/avatar';
import { buildWaMeUrl } from '../../shared/whatsapp';
import { PetAvatar } from '../components/PetAvatar';
import { PetAvatarStudio, PetAvatarSvg } from '../components/PetAvatarStudio';
import { PetPhotoPicker } from '../components/PetPhotoPicker';
import { SpacePetArcadeGame } from '../components/SpacePetArcadeGame';

interface WaitingPayload {
  shop: {
    shopName: string;
    ceoName: string;
    whatsappBusinessPhone: string;
    baseAddress: string;
    pixKey: string | null;
  };
  appointment: {
    trackingToken: string;
    scheduledDate: string;
    scheduledTime: string;
    estimatedEndTime: string;
    durationMinutes: number;
    status: AppointmentStatus;
    groomerName: string;
    perfumeLevel: number;
    accessoryApplied: string;
    taxiMode: string;
    services: Array<{ name: string; durationMinutes: number }>;
    totalCents: number;
    paymentStatus: string;
    careNotes: string;
    reportCardNotes: string;
    coatCondition: string;
    petMood: string;
    checkedInAt: string | null;
    readyAt: string | null;
    completedAt: string | null;
  };
  pet: {
    name: string;
    species: string;
    breed: string;
    size: string;
    photoUrl: string | null;
    avatarColor: string;
    avatarConfig: PetAvatarConfig;
  };
  tutorFirstName: string;
  messages: AppointmentMessage[];
}

const TIMELINE_STAGES: Array<{
  key: AppointmentStatus;
  title: string;
  desc: string;
}> = [
  { key: 'agendado', title: 'Missão Confirmada', desc: 'Horário reservado na estação SpacePet.' },
  { key: 'embarque', title: 'Embarque / TaxiDog', desc: 'A caminho da loja ou aguardando chegada.' },
  { key: 'checkin', title: 'Check-in & Avaliação', desc: 'Carinho de boas-vindas e checagem de pelagem.' },
  { key: 'banho', title: 'Banho Relaxante', desc: 'Água morna, espuma suave e cuidado especial.' },
  { key: 'secagem', title: 'Secagem & Tosa', desc: 'Escovação delicada, acabamento e acessório.' },
  { key: 'pronto', title: 'Pronto & Perfumado!', desc: 'Missão cumprida! Aguardando retirada ou TaxiDog.' },
];

const STAGE_ORDER: Record<AppointmentStatus, number> = {
  agendado: 0,
  embarque: 1,
  checkin: 2,
  banho: 3,
  secagem: 4,
  pronto: 5,
  entregue: 6,
  cancelado: -1,
};

const QUICK_CHIPS = [
  'Chego em 10 minutinhos! 🚗',
  'Pode colocar perfume suave hoje ✨',
  'Tudo bem com ele(a) por aí? 🐾',
  'Vou mandar o PIX já já!',
];

const CARE_TIPS = [
  'Escove a pelagem longa antes de dormir para evitar nós após o banho.',
  'Mantenha os ouvidos bem sequinhos após passeios em dias úmidos.',
  'Banhos regulares a cada 7 ou 14 dias preservam o brilho e a saúde da pele.',
  'Recompense seu pet com carinho e petisco ao chegar em casa para reforçar a calma.',
];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function WaitingRoomPage() {
  const { token } = useParams<{ token?: string }>();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'status' | 'avatar' | 'game'>(token ? 'status' : 'game');
  const [payload, setPayload] = useState<WaitingPayload | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupPet, setLookupPet] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [lookingUp, setLookingUp] = useState(false);

  const [avatarConfig, setAvatarConfig] = useState<PetAvatarConfig>(() => {
    try {
      const saved = localStorage.getItem('spacepet_custom_avatar');
      if (saved) return sanitizeAvatarConfig(JSON.parse(saved), DEFAULT_AVATAR_CONFIG);
    } catch {
      // ignore storage errors
    }
    return DEFAULT_AVATAR_CONFIG;
  });
  const [heroPetName, setHeroPetName] = useState(() => {
    try {
      const savedAvatar = localStorage.getItem('spacepet_custom_avatar');
      const parsed = savedAvatar ? sanitizeAvatarConfig(JSON.parse(savedAvatar), DEFAULT_AVATAR_CONFIG) : DEFAULT_AVATAR_CONFIG;
      return normalizeHeroPetName(localStorage.getItem('spacepet_hero_pet_name'), parsed.silhouette);
    } catch {
      return normalizeHeroPetName('', DEFAULT_AVATAR_CONFIG.silhouette);
    }
  });
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Chat state
  const [messages, setMessages] = useState<AppointmentMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Relaxing Web Audio ambient lounge toggle
  const [ambientOn, setAmbientOn] = useState(false);
  const ambientNodesRef = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % CARE_TIPS.length);
    }, 8000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    return () => {
      if (ambientNodesRef.current) {
        void ambientNodesRef.current.ctx.close().catch(() => undefined);
        ambientNodesRef.current = null;
      }
    };
  }, []);

  const toggleAmbient = () => {
    if (ambientOn && ambientNodesRef.current) {
      const { ctx, gain } = ambientNodesRef.current;
      ambientNodesRef.current = null;
      setAmbientOn(false);
      try {
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        window.setTimeout(() => {
          void ctx.close().catch(() => undefined);
        }, 420);
      } catch {
        void ctx.close().catch(() => undefined);
      }
      return;
    }
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      const ctx = new AudioCtor();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      filter.Q.value = 0.85;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.042, now + 1.2);
      filter.connect(gain);
      gain.connect(ctx.destination);

      // Warm Cmaj7 ambient spa chord (C4, E4, G4, B4) with blended sine/triangle warmth
      const notes: Array<{ freq: number; type: OscillatorType; detune: number }> = [
        { freq: 261.63, type: 'sine', detune: -3 },
        { freq: 329.63, type: 'triangle', detune: 2 },
        { freq: 392.0, type: 'sine', detune: 4 },
        { freq: 493.88, type: 'sine', detune: -2 },
      ];
      notes.forEach(({ freq, type, detune }) => {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start();
      });
      ambientNodesRef.current = { ctx, gain };
      setAmbientOn(true);
    } catch {
      setAmbientOn(false);
    }
  };

  const fetchWaiting = useCallback(async (tok: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/public/waiting/${encodeURIComponent(tok)}`);
      if (!res.ok) {
        if (!silent) {
          const err = await res.json().catch(() => ({}));
          setLookupError(err.error || 'Link de acompanhamento não encontrado.');
          setPayload(null);
        }
        return;
      }
      const data: WaitingPayload = await res.json();
      setPayload(data);
      setMessages(data.messages || []);
      setHeroPetName(data.pet.name);
      if (!silent) {
        setAvatarConfig(sanitizeAvatarConfig(data.pet.avatarConfig, DEFAULT_AVATAR_CONFIG));
      }
    } catch {
      if (!silent) setLookupError('Sem conexão agora — tente novamente em instantes.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setPayload(null);
      setLoading(false);
      return;
    }
    setActiveTab('status');
    void fetchWaiting(token, false);
    const id = window.setInterval(() => void fetchWaiting(token, true), 8000);
    return () => window.clearInterval(id);
  }, [token, fetchWaiting]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookingUp(true);
    try {
      const res = await fetch('/api/public/waiting/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: lookupPhone, petName: lookupPet }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.trackingToken) {
        setLookupError(
          data.error ||
            'Não encontramos um atendimento ativo com esse WhatsApp. Você ainda pode montar o avatar e jogar!'
        );
        return;
      }
      navigate(`/espera/${data.trackingToken}`);
    } catch {
      setLookupError('Falha ao consultar agora. Tente novamente.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleSendChat = async (textToSend?: string) => {
    const clean = (textToSend ?? chatText).trim();
    if (!clean || !token) return;
    setSendingChat(true);
    try {
      const res = await fetch(`/api/public/waiting/${encodeURIComponent(token)}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageText: clean,
          senderName: payload?.tutorFirstName || 'Tutor(a)',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.message) setMessages((prev) => [...prev, data.message]);
        setChatText('');
      }
    } finally {
      setSendingChat(false);
    }
  };

  const handleSaveAvatar = async (nextPhoto?: string | null) => {
    setSavingAvatar(true);
    setFeedbackMsg('');
    try {
      localStorage.setItem('spacepet_custom_avatar', JSON.stringify(avatarConfig));
      localStorage.setItem('spacepet_hero_pet_name', heroPetName || 'Seu Pet');
    } catch {
      // ignore storage errors
    }

    if (token) {
      try {
        const res = await fetch(`/api/public/waiting/${encodeURIComponent(token)}/avatar`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            avatarConfig,
            ...(nextPhoto !== undefined ? { photoUrl: nextPhoto } : {}),
          }),
        });
        if (res.ok) {
          await fetchWaiting(token, true);
        }
      } catch {
        // local save already applied
      }
    }
    setSavingAvatar(false);
    if (nextPhoto === undefined) {
      setFeedbackMsg('Herói salvo! Hora de decolar 🚀');
      setActiveTab('game');
    } else {
      setFeedbackMsg(nextPhoto ? 'Foto do pet atualizada!' : 'Foto removida.');
    }
  };

  const currentIdx = payload ? STAGE_ORDER[payload.appointment.status] ?? 0 : 0;
  const shopWaPhone = payload?.shop.whatsappBusinessPhone || '5515997415680';
  const waHref = buildWaMeUrl(
    shopWaPhone,
    payload
      ? `Olá, Valéria! Estou acompanhando ${payload.pet.name} na Sala de Espera SpacePet.`
      : 'Olá, Valéria! Gostaria de saber sobre o banho do meu pet na SpacePet.'
  );

  return (
    <div className="waiting-page">
      <div className="waiting-container">
        {/* Hero Banner */}
        <header className="waiting-hero">
          <div className="waiting-hero__identity">
            <img src="/brand/logo.webp" alt="SpacePet Banho e Tosa" className="waiting-hero__logo" />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="pulse-dot" aria-hidden="true" />
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#67e8f9', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Sala de Espera Virtual ao Vivo
                </span>
              </div>
              <h1 style={{ fontSize: 'clamp(1.3rem, 3vw, 1.75rem)', color: '#fff', marginTop: 2 }}>
                {payload ? `${payload.pet.name} na SpacePet` : 'SpacePet Banho & Tosa'}
              </h1>
              <p style={{ fontSize: '0.86rem', color: '#cbd5e1', marginTop: 2 }}>
                {payload
                  ? `${payload.pet.breed} · Profissional: ${payload.appointment.groomerName} · Previsto: ${payload.appointment.estimatedEndTime}`
                  : 'Acompanhe o banho em tempo real, crie o avatar espacial do seu pet e jogue enquanto espera!'}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              style={{
                background: ambientOn ? 'rgba(52,211,153,0.22)' : 'rgba(255,255,255,0.12)',
                color: '#fff',
                borderColor: ambientOn ? '#34d399' : 'rgba(255,255,255,0.22)',
              }}
              onClick={toggleAmbient}
            >
              {ambientOn ? <Music2 size={15} /> : <VolumeX size={15} />}
              {ambientOn ? 'Música Relaxante: ON' : 'Som Relaxante'}
            </button>
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="btn btn--whatsapp btn--sm">
              <MessageCircle size={15} /> WhatsApp Valéria
            </a>
          </div>
        </header>

        {/* Feedback Banner */}
        {feedbackMsg ? (
          <div className="alert-banner alert-banner--success" role="status" style={{ marginBottom: 0 }}>
            <strong>{feedbackMsg}</strong>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFeedbackMsg('')}>
              Fechar
            </button>
          </div>
        ) : null}

        {/* Navigation Tabs */}
        <nav className="waiting-tabs" aria-label="Áreas da sala de espera">
          <button
            type="button"
            className={`waiting-tab ${activeTab === 'status' ? 'waiting-tab--active' : ''}`}
            onClick={() => setActiveTab('status')}
          >
            <Radio size={17} /> Status &amp; Chat
          </button>
          <button
            type="button"
            className={`waiting-tab ${activeTab === 'avatar' ? 'waiting-tab--active' : ''}`}
            onClick={() => setActiveTab('avatar')}
          >
            <UserRound size={17} /> Avatar do Pet ({SILHOUETTE_OPTIONS.length})
          </button>
          <button
            type="button"
            className={`waiting-tab ${activeTab === 'game' ? 'waiting-tab--active' : ''}`}
            onClick={() => setActiveTab('game')}
          >
            <Gamepad2 size={17} /> SpacePet Odyssey
          </button>
        </nav>

        {/* Quick Hero Mascot Strip */}
        {(() => {
          const activeSil =
            SILHOUETTE_OPTIONS.find((s) => s.id === avatarConfig.silhouette) || SILHOUETTE_OPTIONS[0];
          const activePow =
            POWER_OPTIONS.find((p) => p.id === avatarConfig.power) || POWER_OPTIONS[0];
          const displayName = payload?.pet.name || heroPetName;
          return (
            <section className="hero-mascot-strip" aria-label="Mascote ativo">
              <div className="hero-mascot-strip__info">
                <div className="hero-mascot-strip__avatar">
                  <PetAvatarSvg config={avatarConfig} size={46} animated motionMode="run" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.94rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span>{displayName}</span>
                    <span className="hero-callsign-pill">{activeSil.callsign}</span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#bae6fd' }}>
                    {activeSil.emoji} {activeSil.label} · Poder: <strong>{activePow.label}</strong>
                  </div>
                </div>
              </div>

              <div className="hero-mascot-strip__chips">
                {!payload ? (
                  AVATAR_PRESETS.slice(0, 6).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`avatar-preset-chip ${
                        avatarConfig.silhouette === preset.config.silhouette && displayName === preset.name
                          ? 'avatar-preset-chip--active'
                          : ''
                      }`}
                      title={`${preset.name} — ${preset.callsign} (${preset.breedLabel})`}
                      onClick={() => {
                        setAvatarConfig({ ...preset.config });
                        setHeroPetName(preset.name);
                        try {
                          localStorage.setItem('spacepet_custom_avatar', JSON.stringify(preset.config));
                          localStorage.setItem('spacepet_hero_pet_name', preset.name);
                        } catch {
                          // ignore storage errors
                        }
                      }}
                    >
                      <span aria-hidden="true">{preset.emoji}</span>
                      <span>{preset.name}</span>
                      <small style={{ opacity: 0.78 }}>{preset.breedLabel}</small>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    className="avatar-preset-chip"
                    onClick={() => {
                      const restored = sanitizeAvatarConfig(
                        payload.pet.avatarConfig,
                        DEFAULT_AVATAR_CONFIG
                      );
                      setAvatarConfig(restored);
                      setHeroPetName(payload.pet.name);
                      setFeedbackMsg(`Avatar de ${payload.pet.name} restaurado!`);
                    }}
                  >
                    <RotateCcw size={13} /> Restaurar Meu Pet
                  </button>
                )}
              </div>
            </section>
          );
        })()}

        {/* TAB 1: Live Status & Chat (or Lookup when no token) */}
        {activeTab === 'status' ? (
          loading ? (
            <div className="surface-card" style={{ textAlign: 'center', padding: 36 }}>
              <p style={{ color: 'var(--ink-secondary)', fontWeight: 600 }}>
                Conectando ao boletim ao vivo do seu pet...
              </p>
            </div>
          ) : !payload ? (
            <section className="surface-card" style={{ maxWidth: 640, margin: '0 auto', width: '100%' }}>
              <h2 style={{ fontSize: '1.22rem', marginBottom: 6 }}>
                Localizar meu Pet em Atendimento
              </h2>
              <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: 16 }}>
                Digite o WhatsApp cadastrado para acompanhar cada etapa ao vivo. Se preferir, vá
                direto para as abas <strong>Avatar do Pet</strong> ou <strong>SpacePet Odyssey</strong>!
              </p>

              <form onSubmit={handleLookup} className="form-grid">
                <label className="field">
                  <span className="field__label">WhatsApp (com DDD) *</span>
                  <input
                    type="tel"
                    className="input"
                    placeholder="(15) 99741-5680"
                    value={lookupPhone}
                    onChange={(e) => setLookupPhone(e.target.value)}
                    required
                  />
                </label>
                <label className="field">
                  <span className="field__label">Nome do Pet (opcional)</span>
                  <input
                    type="text"
                    className="input"
                    placeholder="Ex.: Thor"
                    value={lookupPet}
                    onChange={(e) => setLookupPet(e.target.value)}
                  />
                </label>
                {lookupError ? (
                  <div className="field--full alert-banner alert-banner--error" role="alert" style={{ marginBottom: 0 }}>
                    {lookupError}
                  </div>
                ) : null}
                <div className="field--full" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button type="submit" className="btn btn--primary" disabled={lookingUp}>
                    <Search size={16} />
                    {lookingUp ? 'Buscando...' : 'Acompanhar Meu Pet'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--soft"
                    onClick={() => setActiveTab('avatar')}
                  >
                    <Sparkles size={16} /> Montar Avatar &amp; Jogar
                  </button>
                </div>
              </form>
            </section>
          ) : (
            <div className="waiting-split">
              {/* Left: Live Pet Card + Timeline */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                    <PetAvatar
                      name={payload.pet.name}
                      photoUrl={payload.pet.photoUrl}
                      avatarColor={payload.pet.avatarColor}
                      avatarConfig={avatarConfig}
                      size={74}
                    />
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h2 style={{ fontSize: '1.25rem' }}>{payload.pet.name}</h2>
                        <span
                          className={`badge ${
                            payload.appointment.status === 'pronto' || payload.appointment.status === 'entregue'
                              ? 'badge--mint'
                              : 'badge--primary'
                          }`}
                        >
                          {payload.appointment.status === 'pronto'
                            ? 'PRONTO! ✨'
                            : payload.appointment.status === 'entregue'
                              ? 'ENTREGUE 💚'
                              : 'ATUALIZAÇÃO AUTOMÁTICA'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 3 }}>
                        {payload.appointment.services.map((s) => s.name).join(' + ') || 'Banho SpacePet'} ·{' '}
                        {PERFUME_LABELS[payload.appointment.perfumeLevel as PerfumeLevel]?.short || 'Perfume Suave'}
                      </p>
                    </div>
                  </div>

                  {/* Allow tutor to send/update pet photo directly from waiting room */}
                  <PetPhotoPicker
                    petName={payload.pet.name}
                    value={payload.pet.photoUrl}
                    label="Foto do Pet no Passaporte SpacePet"
                    compact
                    onChange={(nextUrl) => void handleSaveAvatar(nextUrl)}
                  />
                </section>

                {/* Live 6-stage Timeline */}
                <section className="surface-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <h2 style={{ fontSize: '1.08rem' }}>Etapas em Tempo Real</h2>
                    <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>Atualiza a cada 8s</span>
                  </div>
                  <div className="timeline-track">
                    {TIMELINE_STAGES.map((st, idx) => {
                      const done = currentIdx > idx || payload.appointment.status === 'entregue';
                      const current = currentIdx === idx && payload.appointment.status !== 'entregue';
                      return (
                        <div
                          key={st.key}
                          className={`timeline-step ${done ? 'timeline-step--done' : ''} ${current ? 'timeline-step--current' : ''}`}
                        >
                          <div className="timeline-step__node">
                            {done ? <CheckCircle2 size={17} /> : idx + 1}
                          </div>
                          <div className="timeline-step__content">
                            <div className="timeline-step__title">
                              {st.title}
                              {current ? <span className="badge badge--primary">Agora</span> : null}
                            </div>
                            <p className="timeline-step__desc">{st.desc}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Report Card & Pending PIX */}
                {payload.appointment.reportCardNotes || payload.appointment.status === 'pronto' ? (
                  <section className="surface-card" style={{ borderColor: 'var(--brand-mint)' }}>
                    <h3 style={{ fontSize: '1.04rem', marginBottom: 6, color: 'var(--brand-mint)' }}>
                      Boletim Espacial da Equipe
                    </h3>
                    <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
                      {payload.appointment.reportCardNotes ||
                        `${payload.pet.name} está sendo cuidado(a) com todo carinho pela equipe da Valéria!`}
                    </p>
                  </section>
                ) : null}

                {payload.appointment.paymentStatus === 'pendente' && payload.shop.pixKey ? (
                  <section className="surface-card">
                    <h3 style={{ fontSize: '1rem', marginBottom: 4 }}> Acerto Rápido via PIX (Opcional)</h3>
                    <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: 10 }}>
                      Valor: <strong>{formatBrl(payload.appointment.totalCents)}</strong> · Chave PIX:{' '}
                      <code>{payload.shop.pixKey}</code>
                    </p>
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={() => {
                        navigator.clipboard?.writeText(payload.shop.pixKey || '').catch(() => undefined);
                        setFeedbackMsg('Chave PIX copiada!');
                      }}
                    >
                      <Copy size={14} /> Copiar Chave PIX
                    </button>
                  </section>
                ) : null}
              </div>

              {/* Right: Live Chat + Lounge Card */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <h2 style={{ fontSize: '1.06rem' }}>Recados Direto com a Loja</h2>
                    <span className="badge badge--mint">Online</span>
                  </div>

                  <div className="chat-thread" aria-live="polite">
                    {messages.length === 0 ? (
                      <p style={{ fontSize: '0.83rem', color: 'var(--ink-muted)', textAlign: 'center', margin: '18px 0' }}>
                        Envie um recado rápido para a equipe da Valéria (ex.: horário de busca ou
                        algum cuidado especial).
                      </p>
                    ) : (
                      messages.map((m) => (
                        <div
                          key={m.id}
                          className={`chat-bubble ${
                            m.senderRole === 'tutor' ? 'chat-bubble--tutor' : 'chat-bubble--shop'
                          }`}
                        >
                          <span className="chat-bubble__meta">
                            {m.senderName} · {formatTime(m.createdAt)}
                          </span>
                          <span>{m.messageText}</span>
                        </div>
                      ))
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <div className="chip-scroll">
                    {QUICK_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        className="filter-chip"
                        style={{ fontSize: '0.78rem', padding: '5px 10px' }}
                        onClick={() => void handleSendChat(chip)}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSendChat();
                    }}
                    className="input-row"
                  >
                    <input
                      type="text"
                      className="input"
                      placeholder="Escreva um recado para a equipe..."
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      maxLength={400}
                    />
                    <button type="submit" className="btn btn--primary" disabled={sendingChat || !chatText.trim()}>
                      <Send size={16} />
                    </button>
                  </form>
                </section>

                {/* Lounge Relax & Game CTA */}
                <section className="avatar-preview-stage" style={{ padding: 20, gap: 10 }}>
                  <PetAvatarSvg config={avatarConfig} size={110} animated />
                  <strong style={{ fontSize: '1.05rem', color: '#fff' }}>
                    Enquanto espera, que tal uma aventura?
                  </strong>
                  <p style={{ fontSize: '0.82rem', color: '#bae6fd' }}>
                    <Heart size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                    Dica SpacePet: {CARE_TIPS[tipIndex]}
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button type="button" className="btn btn--primary btn--sm" onClick={() => setActiveTab('game')}>
                      <Gamepad2 size={15} /> Jogar com {payload.pet.name}
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.25)' }}
                      onClick={() => setActiveTab('avatar')}
                    >
                      Editar Avatar
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )
        ) : null}

        {/* TAB 2: Avatar Builder */}
        {activeTab === 'avatar' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {!payload ? (
              <div className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label className="field">
                  <span className="field__label">Nome do seu Pet Herói</span>
                  <input
                    type="text"
                    className="input"
                    value={heroPetName}
                    maxLength={28}
                    onChange={(e) => {
                      setHeroPetName(e.target.value);
                      try {
                        localStorage.setItem('spacepet_hero_pet_name', e.target.value);
                      } catch {
                        // ignore storage errors
                      }
                    }}
                    placeholder="Ex.: Bento, Amora, Paçoca, Kiwi..."
                  />
                </label>
                <div className="name-chip-row" aria-label="Sugestões rápidas de nomes">
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                    Sugestões:
                  </span>
                  {POPULAR_PET_NAMES.map((suggested) => (
                    <button
                      key={suggested}
                      type="button"
                      className={`name-chip ${heroPetName === suggested ? 'name-chip--active' : ''}`}
                      onClick={() => {
                        setHeroPetName(suggested);
                        try {
                          localStorage.setItem('spacepet_hero_pet_name', suggested);
                        } catch {
                          // ignore storage errors
                        }
                      }}
                    >
                      {suggested}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <PetAvatarStudio
              petName={payload?.pet.name || heroPetName}
              value={avatarConfig}
              onChange={(next) => {
                if (!payload && next.silhouette !== avatarConfig.silhouette && isDefaultRosterName(heroPetName)) {
                  const nextSil = SILHOUETTE_OPTIONS.find((s) => s.id === next.silhouette);
                  if (nextSil) {
                    setHeroPetName(nextSil.heroName);
                    try {
                      localStorage.setItem('spacepet_hero_pet_name', nextSil.heroName);
                    } catch {
                      // ignore storage errors
                    }
                  }
                }
                setAvatarConfig(next);
              }}
              onSelectPreset={(preset: AvatarPreset) => {
                setAvatarConfig({ ...preset.config });
                if (!payload) {
                  setHeroPetName(preset.name);
                  try {
                    localStorage.setItem('spacepet_custom_avatar', JSON.stringify(preset.config));
                    localStorage.setItem('spacepet_hero_pet_name', preset.name);
                  } catch {
                    // ignore storage errors
                  }
                }
              }}
              saving={savingAvatar}
              onSaveAndPlay={() => void handleSaveAvatar(undefined)}
            />
          </div>
        ) : null}

        {/* TAB 3: SpacePet Odyssey Game */}
        {activeTab === 'game' ? (
          <SpacePetArcadeGame
            avatar={avatarConfig}
            petName={payload?.pet.name || heroPetName}
            petBreed={
              payload?.pet.breed ||
              SILHOUETTE_OPTIONS.find((s) => s.id === avatarConfig.silhouette)?.label ||
              'SpacePet'
            }
            trackingToken={payload?.appointment.trackingToken}
            onOpenAvatarBuilder={() => setActiveTab('avatar')}
          />
        ) : null}
      </div>
    </div>
  );
}
