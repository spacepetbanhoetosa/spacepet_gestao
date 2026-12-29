import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  Mail,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  Navigation,
  Pencil,
  Phone,
  Scissors,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { PetAvatar } from './PetAvatar';
import { dispatchWhatsapp } from '../lib/api';
import { buildWazeStopUrl } from '../../shared/routeOptimizer';
import {
  PERFUME_LABELS,
  STATUS_META,
  formatBrl,
  type AccessoryPref,
  type Appointment,
  type FinanceAppointmentRecord,
  type Pet,
  type Subscription,
  type Tutor,
} from '../../shared/types';

interface PetDetailModalProps {
  pet: Pet | null;
  tutor?: Tutor;
  subscriptions: Subscription[];
  appointments: Array<Appointment | FinanceAppointmentRecord>;
  todayIso?: string;
  onClose: () => void;
  onEdit: (pet: Pet) => void;
  onSchedule: (pet: Pet) => void;
  onOpenAppointment?: (appointmentId: string) => void;
}

const ACCESSORY_LABELS: Record<AccessoryPref, string> = {
  laco: 'Laço',
  gravata: 'Gravata',
  bandana: 'Bandana',
  sem_acessorio: 'Sem acessório',
};

const COAT_LABELS: Record<string, string> = {
  curta: 'Curta',
  media: 'Média',
  longa: 'Longa',
  dupla: 'Pelagem dupla',
  cacheada: 'Cacheada',
};

const SIZE_LABELS: Record<string, string> = {
  mini: 'Mini',
  pequeno: 'Pequeno',
  medio: 'Médio',
  grande: 'Grande',
  gigante: 'Gigante',
};

function computeDaysSince(isoDate?: string | null, todayIso?: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const ref = todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso) ? todayIso : new Date().toISOString().slice(0, 10);
  const t1 = Date.parse(`${isoDate}T12:00:00Z`);
  const t2 = Date.parse(`${ref}T12:00:00Z`);
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return null;
  return Math.round((t2 - t1) / 86_400_000);
}

function formatDateBr(iso?: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

function computeAgeLabel(birthDate?: string | null, todayIso?: string): string | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const ref = todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso) ? todayIso : new Date().toISOString().slice(0, 10);
  const [by, bm] = birthDate.split('-').map(Number);
  const [ry, rm] = ref.split('-').map(Number);
  const months = (ry - by) * 12 + (rm - bm);
  if (!Number.isFinite(months) || months < 0) return null;
  if (months < 12) return `${months} ${months === 1 ? 'mês' : 'meses'}`;
  const years = Math.floor(months / 12);
  const rem = months % 12;
  return rem > 0 ? `${years}a ${rem}m` : `${years} ${years === 1 ? 'ano' : 'anos'}`;
}

export function PetDetailModal({
  pet,
  tutor,
  subscriptions,
  appointments,
  todayIso,
  onClose,
  onEdit,
  onSchedule,
  onOpenAppointment,
}: PetDetailModalProps) {
  const [zoomed, setZoomed] = useState(false);

  const petSubscriptions = useMemo(() => {
    if (!pet) return [];
    return subscriptions.filter((s) => s.petId === pet.id);
  }, [pet, subscriptions]);

  const petHistory = useMemo(() => {
    if (!pet) return [];
    const seen = new Set<string>();
    return appointments
      .filter((a) => {
        if (a.petId !== pet.id) return false;
        if (seen.has(a.id)) return false;
        seen.add(a.id);
        return true;
      })
      .sort((a, b) =>
        `${b.scheduledDate} ${b.scheduledTime}`.localeCompare(`${a.scheduledDate} ${a.scheduledTime}`)
      )
      .slice(0, 8);
  }, [pet, appointments]);

  const daysSinceBath = computeDaysSince(pet?.lastBathDate, todayIso);
  const ageLabel = computeAgeLabel(pet?.birthDate, todayIso);

  const tutorMapsUrl = tutor
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        tutor.lat && tutor.lng ? `${tutor.lat},${tutor.lng}` : `${tutor.addressLine}, ${tutor.neighborhood}, ${tutor.city}`
      )}`
    : null;

  const handleClose = () => {
    setZoomed(false);
    onClose();
  };

  return (
    <ModalDialog
      open={Boolean(pet)}
      onClose={handleClose}
      title={pet ? `Passaporte Completo · ${pet.name}` : 'Passaporte do Pet'}
      maxWidth={780}
      footer={
        pet ? (
          <>
            <button type="button" className="btn btn--secondary" onClick={handleClose}>
              Fechar
            </button>
            <button
              type="button"
              className="btn btn--soft"
              onClick={() => onEdit(pet)}
            >
              <Pencil size={15} />
              Editar pelo Formulário
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => onSchedule(pet)}
            >
              <CalendarPlus size={16} />
              Agendar Missão
            </button>
          </>
        ) : null
      }
    >
      {pet ? (
        <div className="pet-dossier">
          {/* Photo & Avatar Showcase */}
          <div className="pet-dossier-hero">
            {pet.photoUrl ? (
              <>
                <img
                  src={pet.photoUrl}
                  alt=""
                  aria-hidden="true"
                  className="pet-dossier-hero__backdrop"
                />
                <img
                  src={pet.photoUrl}
                  alt={`Foto real de ${pet.name}`}
                  className={`pet-dossier-hero__photo ${zoomed ? 'pet-dossier-hero__photo--zoomed' : ''}`}
                  onClick={() => setZoomed((prev) => !prev)}
                />
                <div className="pet-dossier-hero__avatar-badge">
                  <PetAvatar
                    name={pet.name}
                    avatarColor={pet.avatarColor}
                    avatarConfig={pet.avatarConfig}
                    size={34}
                  />
                  <span>Avatar SpacePet</span>
                </div>
                <button
                  type="button"
                  className="pet-dossier-hero__zoom-btn"
                  onClick={() => setZoomed((prev) => !prev)}
                >
                  {zoomed ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  {zoomed ? 'Ajustar Quadro' : 'Ampliar Foto 100%'}
                </button>
              </>
            ) : (
              <div className="pet-dossier-hero__empty">
                <PetAvatar
                  name={pet.name}
                  avatarColor={pet.avatarColor}
                  avatarConfig={pet.avatarConfig}
                  size={128}
                />
                <div>
                  <strong style={{ fontSize: '1rem', display: 'block' }}>{pet.name}</strong>
                  <span style={{ fontSize: '0.82rem', color: '#bae6fd' }}>
                    Sem foto real anexada ainda — clique no ícone de lápis para enviar uma foto.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Highlight Pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <span className="badge badge--neutral">
              {pet.species === 'gato' ? 'Gato' : 'Cão'} · {SIZE_LABELS[pet.size] || pet.size}
            </span>
            <span
              className={`badge ${pet.perfumeLevel === 0 ? 'badge--coral' : 'badge--primary'}`}
            >
              {'💧'.repeat(pet.perfumeLevel) || '🛡️'} {PERFUME_LABELS[pet.perfumeLevel].short}
            </span>
            <span className="badge badge--cyan">Humor: {pet.temperament}</span>
            <span className="badge badge--neutral">Banhista: {pet.favoriteGroomer}</span>
            <span className="badge badge--neutral">Ciclo: {pet.idealFrequencyDays}d</span>
            {pet.soloRideRequired ? (
              <span className="badge badge--amber">
                <ShieldAlert size={12} /> TaxiDog Solo Obrigatório
              </span>
            ) : null}
          </div>

          {/* Critical Health Alerts & Care */}
          {pet.healthAlerts.length > 0 || pet.specialCare || pet.bladeNotes ? (
            <section className="pet-dossier-section pet-dossier-section--full">
              <h3 className="pet-dossier-section__title">
                <Scissors size={14} /> Protocolos de Saúde, Alergias &amp; Tosa
              </h3>

              {pet.healthAlerts.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {pet.healthAlerts.map((alert, idx) => (
                    <span key={idx} className="badge badge--coral">
                      <AlertTriangle size={12} /> {alert}
                    </span>
                  ))}
                </div>
              ) : null}

              {pet.specialCare ? (
                <div
                  className={`care-callout ${
                    pet.healthAlerts.length > 0 || pet.perfumeLevel === 0
                      ? 'care-callout--critical'
                      : ''
                  }`}
                >
                  <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                  <span>{pet.specialCare}</span>
                </div>
              ) : null}

              {pet.bladeNotes ? (
                <div style={{ fontSize: '0.88rem', color: 'var(--ink-primary)' }}>
                  <strong>Padrão de corte / lâmina:</strong> {pet.bladeNotes}
                </div>
              ) : null}
            </section>
          ) : null}

          <div className="pet-dossier-grid">
            {/* Biometrics & Preferences */}
            <section className="pet-dossier-section">
              <h3 className="pet-dossier-section__title">
                <Sparkles size={14} /> Ficha Biométrica &amp; Preferências
              </h3>
              <dl className="pet-dossier-dl">
                <div>
                  <dt>Raça</dt>
                  <dd>{pet.breed}</dd>
                </div>
                <div>
                  <dt>Peso</dt>
                  <dd>{pet.weightKg} kg</dd>
                </div>
                <div>
                  <dt>Pelagem</dt>
                  <dd>{COAT_LABELS[pet.coatType] || pet.coatType}</dd>
                </div>
                <div>
                  <dt>Idade / Nascimento</dt>
                  <dd>
                    {pet.birthDate
                      ? `${ageLabel ? `${ageLabel} · ` : ''}${formatDateBr(pet.birthDate)}`
                      : 'Não informado'}
                  </dd>
                </div>
                <div>
                  <dt>Acessório preferido</dt>
                  <dd>{ACCESSORY_LABELS[pet.accessoryPref] || pet.accessoryPref}</dd>
                </div>
                <div>
                  <dt>Último banho</dt>
                  <dd>
                    {pet.lastBathDate
                      ? `${formatDateBr(pet.lastBathDate)}${daysSinceBath != null ? ` (${daysSinceBath}d)` : ''}`
                      : 'Sem registro'}
                  </dd>
                </div>
              </dl>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                <strong>Perfume:</strong> {PERFUME_LABELS[pet.perfumeLevel].full} —{' '}
                {PERFUME_LABELS[pet.perfumeLevel].description}
              </div>
            </section>

            {/* Tutor & GPS */}
            <section className="pet-dossier-section">
              <h3 className="pet-dossier-section__title">
                <User size={14} /> Tutor &amp; Endereço TaxiDog
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '0.96rem' }}>
                  {tutor?.name || pet.tutorName || 'Tutor não vinculado'}
                </strong>
                {tutor?.vipTag ? (
                  <span className="badge badge--club">{tutor.vipTag}</span>
                ) : null}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                {(tutor?.phone || pet.tutorPhone) ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Phone size={13} /> {tutor?.phone || pet.tutorPhone}
                    {tutor?.preferredChannel ? ` (${tutor.preferredChannel})` : ''}
                  </span>
                ) : null}
                {tutor?.email ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Mail size={13} /> {tutor.email}
                  </span>
                ) : null}
                <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 6 }}>
                  <MapPin size={13} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    {tutor
                      ? `${tutor.addressLine} — ${tutor.neighborhood}, ${tutor.city}`
                      : pet.tutorNeighborhood || 'Endereço não cadastrado'}
                  </span>
                </span>
                {tutor?.notes ? (
                  <div style={{ fontSize: '0.8rem', paddingTop: 4, borderTop: '1px solid var(--border-subtle)' }}>
                    <strong>Obs. do tutor:</strong> {tutor.notes}
                  </div>
                ) : null}
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto' }}>
                {(tutor?.phone || pet.tutorPhone) ? (
                  <button
                    type="button"
                    className="btn btn--whatsapp btn--sm"
                    onClick={() =>
                      void dispatchWhatsapp({
                        phone: (tutor?.phone || pet.tutorPhone)!,
                        messageText: `Olá, ${(tutor?.name || pet.tutorName || '').split(' ')[0]}! ✨ Aqui é da *SpacePet Banho & Tosa*. Tudo bem com *${pet.name}*?`,
                        tutorId: pet.tutorId,
                        petId: pet.id,
                      })
                    }
                  >
                    <MessageCircle size={14} /> WhatsApp
                  </button>
                ) : null}
                {tutorMapsUrl ? (
                  <a
                    href={tutorMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--secondary btn--sm"
                  >
                    <Navigation size={13} /> Maps
                  </a>
                ) : null}
                {tutor?.lat && tutor?.lng ? (
                  <a
                    href={buildWazeStopUrl(tutor.lat, tutor.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--secondary btn--sm"
                  >
                    Waze
                  </a>
                ) : null}
              </div>
            </section>
          </div>

          {/* Active Packages & Appointment History */}
          <div className="pet-dossier-grid">
            <section className="pet-dossier-section">
              <h3 className="pet-dossier-section__title">
                <Sparkles size={14} /> Clube &amp; Pacotes ({petSubscriptions.length})
              </h3>
              {petSubscriptions.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  Nenhum pacote ativo vinculado a este pet.
                </p>
              ) : (
                petSubscriptions.map((sub) => {
                  const remaining = Math.max(0, sub.totalCredits - sub.usedCredits);
                  return (
                    <div key={sub.id} className="pet-dossier-history-item">
                      <div>
                        <strong>{sub.planName}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                          Vence em {formatDateBr(sub.dueDate)} · {formatBrl(sub.priceCents)}
                        </div>
                      </div>
                      <span
                        className={`badge ${
                          sub.status === 'vencido'
                            ? 'badge--coral'
                            : remaining <= 1
                              ? 'badge--amber'
                              : 'badge--mint'
                        }`}
                      >
                        {remaining}/{sub.totalCredits} créditos
                      </span>
                    </div>
                  );
                })
              )}
            </section>

            <section className="pet-dossier-section">
              <h3 className="pet-dossier-section__title">
                <Calendar size={14} /> Histórico &amp; Próximas Missões ({petHistory.length})
              </h3>
              {petHistory.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  Nenhum atendimento registrado ainda na janela carregada.
                </p>
              ) : (
                petHistory.map((appt) => (
                  <div key={appt.id} className="pet-dossier-history-item">
                    <div>
                      <strong>
                        {formatDateBr(appt.scheduledDate)} · {appt.scheduledTime}
                      </strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                        {(appt.services || []).map((s) => s.name).join(' + ') || 'Banho'} ·{' '}
                        {formatBrl(appt.totalCents)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="badge badge--neutral">
                        {STATUS_META[appt.status].shortLabel}
                      </span>
                      {onOpenAppointment && 'trackingToken' in appt ? (
                        <button
                          type="button"
                          className="btn btn--soft btn--sm"
                          onClick={() => onOpenAppointment(appt.id)}
                        >
                          Abrir
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        </div>
      ) : null}
    </ModalDialog>
  );
}
