import React, { useEffect, useMemo, useState } from 'react';
import { Mic, MicOff, Sparkles, Wand2, AlertTriangle, Truck } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiRequest } from '../lib/api';
import { parseQuickCaptureText } from '../../shared/quickCapture';
import {
  PERFUME_LABELS,
  formatBrl,
  type AccessoryPref,
  type PerfumeLevel,
  type TaxiMode,
} from '../../shared/types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function NewMissionDialog() {
  const {
    data,
    selectedDate,
    newMissionOpen,
    newMissionPrefill,
    closeNewMission,
    refresh,
    notifyToast,
  } = useWorkspace();

  const [mode, setMode] = useState<'quick' | 'form'>('form');
  const [quickText, setQuickText] = useState('');
  const [listening, setListening] = useState(false);

  const [petId, setPetId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:30');
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [groomer, setGroomer] = useState('Bia');
  const [perfume, setPerfume] = useState<PerfumeLevel>(2);
  const [accessory, setAccessory] = useState<AccessoryPref>('laco');
  const [taxiMode, setTaxiMode] = useState<TaxiMode>('nenhum');
  const [usePackage, setUsePackage] = useState(false);
  const [recurrenceWeeks, setRecurrenceWeeks] = useState(1);
  const [recurrenceIntervalDays, setRecurrenceIntervalDays] = useState(7);
  const [careNotes, setCareNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pets = data?.pets || [];
  const catalog = data?.catalog || [];
  const groomers = data?.settings.groomers || ['Bia', 'Lucas', 'Dani'];

  // Initialize form whenever opened
  useEffect(() => {
    if (!newMissionOpen || !data) return;
    const defaultPet =
      pets.find((p) => p.id === newMissionPrefill?.petId) || pets[0] || null;
    setPetId(defaultPet?.id || '');
    setDate(newMissionPrefill?.scheduledDate || selectedDate || data.todayIso);
    setTime(newMissionPrefill?.scheduledTime || '10:00');
    setServiceIds(catalog[0] ? [catalog[0].id] : []);
    setGroomer(defaultPet?.favoriteGroomer || groomers[0] || 'Bia');
    setPerfume(newMissionPrefill?.perfumeLevel ?? defaultPet?.perfumeLevel ?? 2);
    setAccessory(defaultPet?.accessoryPref || 'laco');
    setTaxiMode(newMissionPrefill?.taxiMode || 'nenhum');
    setCareNotes(defaultPet?.specialCare || '');
    setRecurrenceWeeks(1);
    setUsePackage(false);

    if (newMissionPrefill?.rawQuickText) {
      setQuickText(newMissionPrefill.rawQuickText);
      setMode('quick');
    } else {
      setQuickText('');
      setMode('form');
    }
  }, [newMissionOpen, newMissionPrefill, data, pets, catalog, groomers, selectedDate]);

  const selectedPet = useMemo(() => pets.find((p) => p.id === petId) || null, [pets, petId]);

  const activePetSub = useMemo(
    () =>
      (data?.subscriptions || []).find(
        (s) =>
          s.petId === petId &&
          (s.status === 'ativo' || s.status === 'vencendo') &&
          s.usedCredits < s.totalCredits
      ) || null,
    [data?.subscriptions, petId]
  );

  // Sync pet defaults when user switches pet manually
  const handleSelectPet = (nextPetId: string) => {
    setPetId(nextPetId);
    const found = pets.find((p) => p.id === nextPetId);
    if (found) {
      setPerfume(found.perfumeLevel);
      setAccessory(found.accessoryPref);
      setGroomer(found.favoriteGroomer || 'Bia');
      setCareNotes(found.specialCare || '');
      const hasSub = (data?.subscriptions || []).some(
        (s) => s.petId === nextPetId && s.usedCredits < s.totalCredits && s.status !== 'encerrado'
      );
      setUsePackage(hasSub);
    }
  };

  // Live NLP preview for Quick Capture
  const quickPreview = useMemo(() => {
    if (!quickText.trim() || !data) return null;
    return parseQuickCaptureText(quickText, pets, catalog, data.todayIso);
  }, [quickText, data, pets, catalog]);

  const applyQuickCaptureToForm = () => {
    if (!quickPreview) return;
    if (quickPreview.matchedPetId) {
      handleSelectPet(quickPreview.matchedPetId);
    }
    setDate(quickPreview.scheduledDate);
    setTime(quickPreview.scheduledTime);
    if (quickPreview.matchedServiceIds.length > 0) {
      setServiceIds(quickPreview.matchedServiceIds);
    }
    setTaxiMode(quickPreview.taxiMode);
    if (quickPreview.perfumeLevel !== null) {
      setPerfume(quickPreview.perfumeLevel);
    }
    setMode('form');
    notifyToast('Dados extraídos! Confira e confirme o lançamento.');
  };

  const toggleVoiceDictation = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      notifyToast('Ditado por voz não disponível neste navegador — cole a mensagem do WhatsApp.');
      return;
    }
    if (listening) {
      setListening(false);
      return;
    }
    const rec = new Ctor();
    rec.lang = 'pt-BR';
    rec.interimResults = true;
    rec.continuous = false;
    setListening(true);
    rec.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setQuickText(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const toggleService = (id: string) => {
    setServiceIds((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const estimatedTotals = useMemo(() => {
    const chosen = catalog.filter((c) => serviceIds.includes(c.id));
    const minutes = chosen.reduce((acc, s) => acc + s.durationMinutes, 0) || 50;
    const srvCents = usePackage ? 0 : chosen.reduce((acc, s) => acc + s.basePriceCents, 0);
    const taxiCents =
      taxiMode === 'leva_e_traz' ? 2400 : taxiMode === 'buscar' || taxiMode === 'levar' ? 1400 : 0;
    return { minutes, totalCents: srvCents + taxiCents, taxiCents };
  }, [catalog, serviceIds, taxiMode, usePackage]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!petId) return;
    setSubmitting(true);
    try {
      const { data: res, queuedOffline } = await apiRequest<{ createdCount: number }>(
        'POST',
        '/api/appointments',
        {
          petId,
          scheduledDate: date,
          scheduledTime: time,
          serviceIds,
          groomerName: groomer,
          perfumeLevel: perfume,
          accessoryApplied: accessory,
          taxiMode,
          taxiFeeCents: estimatedTotals.taxiCents,
          subscriptionId: usePackage && activePetSub ? activePetSub.id : null,
          paymentStatus: usePackage ? 'pacote' : 'pendente',
          careNotes,
          recurrenceWeeks,
          recurrenceIntervalDays,
        },
        { allowOfflineQueue: true }
      );
      closeNewMission();
      await refresh(true);
      if (queuedOffline) {
        notifyToast('Missão salva offline — será sincronizada assim que houver sinal.');
      } else if ((res?.createdCount || 1) > 1) {
        notifyToast(`${res?.createdCount} missões recorrentes agendadas na órbita!`);
      } else {
        notifyToast('Nova missão lançada na agenda!');
      }
    } catch (err) {
      notifyToast((err as Error).message || 'Não foi possível agendar');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={newMissionOpen}
      onClose={closeNewMission}
      title="Lançar Nova Missão"
      maxWidth={660}
      footer={
        mode === 'form' ? (
          <>
            <button type="button" className="btn btn--secondary" onClick={closeNewMission}>
              Cancelar
            </button>
            <button
              type="submit"
              form="new-mission-form"
              id="btn-confirm-new-mission"
              className="btn btn--primary"
              disabled={submitting || !petId}
            >
              {submitting
                ? 'Agendando...'
                : recurrenceWeeks > 1
                  ? `Agendar ${recurrenceWeeks} Sessões`
                  : `Confirmar · ${formatBrl(estimatedTotals.totalCents)}`}
            </button>
          </>
        ) : undefined
      }
    >
      <div className="segmented" style={{ alignSelf: 'flex-start' }}>
        <button
          type="button"
          className={`segmented__btn ${mode === 'form' ? 'segmented__btn--active' : ''}`}
          onClick={() => setMode('form')}
        >
          Ficha Completa
        </button>
        <button
          type="button"
          id="tab-quick-capture"
          className={`segmented__btn ${mode === 'quick' ? 'segmented__btn--active' : ''}`}
          onClick={() => setMode('quick')}
        >
          <Sparkles size={15} />
          Voz / Colar do WhatsApp
        </button>
      </div>

      {mode === 'quick' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
            Cole a mensagem enviada pelo tutor no WhatsApp ou dite por voz no celular Android. O
            sistema identifica o pet, dia, horário, serviços, perfume e TaxiDog automaticamente:
          </p>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              id="btn-voice-dictate"
              className={`btn ${listening ? 'btn--primary' : 'btn--soft'}`}
              onClick={toggleVoiceDictation}
            >
              {listening ? <MicOff size={17} /> : <Mic size={17} />}
              {listening ? 'Ouvindo... toque p/ parar' : 'Ditar por Voz (pt-BR)'}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() =>
                setQuickText(
                  'Oi! Marca banho com tosa higiênica e hidratação pra Luna amanhã às 14h30 com leva e traz e perfume suave'
                )
              }
            >
              Testar exemplo
            </button>
          </div>

          <textarea
            id="input-quick-capture-text"
            className="textarea"
            rows={4}
            placeholder="Ex.: Oi SpacePet! Agenda banho e tosa higiênica pro Astro quinta às 10h com buscar em casa e sem perfume..."
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            autoFocus
          />

          {quickPreview ? (
            <div
              style={{
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <strong style={{ fontSize: '0.86rem' }}>Leitura Inteligente SpacePet:</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <span className="badge badge--primary">
                  Pet: {quickPreview.matchedPetName || 'Selecionar no passo seguinte'}
                </span>
                <span className="badge badge--cyan">
                  Data: {quickPreview.scheduledDate.split('-').reverse().join('/')} às{' '}
                  {quickPreview.scheduledTime}
                </span>
                <span className="badge badge--mint">
                  TaxiDog:{' '}
                  {quickPreview.taxiMode === 'leva_e_traz'
                    ? 'Leva & Traz'
                    : quickPreview.taxiMode === 'buscar'
                      ? 'Só Buscar'
                      : quickPreview.taxiMode === 'levar'
                        ? 'Só Levar'
                        : 'Na Loja'}
                </span>
                {quickPreview.perfumeLevel !== null ? (
                  <span className="badge badge--club">
                    {PERFUME_LABELS[quickPreview.perfumeLevel].short}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                id="btn-apply-quick-capture"
                className="btn btn--primary"
                onClick={applyQuickCaptureToForm}
              >
                <Wand2 size={16} />
                Preencher Agendamento com Estes Dados
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <form
          id="new-mission-form"
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <div className="form-grid">
            <label className="field field--full">
              <span className="field__label">Tripulante (Pet &amp; Tutor)</span>
              <select
                id="select-mission-pet"
                className="select"
                value={petId}
                onChange={(e) => handleSelectPet(e.target.value)}
                required
              >
                {pets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.breed}) — {p.tutorName} · {p.tutorNeighborhood}
                  </option>
                ))}
              </select>
            </label>

            {selectedPet && (selectedPet.healthAlerts.length > 0 || selectedPet.soloRideRequired) ? (
              <div className="care-callout care-callout--critical field--full">
                <AlertTriangle size={17} />
                <span>
                  Alertas de {selectedPet.name}:{' '}
                  {[
                    ...selectedPet.healthAlerts,
                    selectedPet.soloRideRequired ? 'Exige Viagem Solo no TaxiDog' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
            ) : null}

            <label className="field">
              <span className="field__label">Data da Missão</span>
              <input
                type="date"
                className="input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span className="field__label">Horário &amp; Duração (~{estimatedTotals.minutes} min)</span>
              <input
                type="time"
                className="input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span className="field__label">Profissional Responsável</span>
              <select
                className="select"
                value={groomer}
                onChange={(e) => setGroomer(e.target.value)}
              >
                {groomers.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field__label">Logística TaxiDog</span>
              <select
                className="select"
                value={taxiMode}
                onChange={(e) => setTaxiMode(e.target.value as TaxiMode)}
              >
                <option value="nenhum">Tutor traz e busca na loja</option>
                <option value="leva_e_traz">TaxiDog Leva &amp; Traz (+R$ 24)</option>
                <option value="buscar">TaxiDog Só Buscar (+R$ 14)</option>
                <option value="levar">TaxiDog Só Entregar (+R$ 14)</option>
              </select>
            </label>
          </div>

          <div className="field">
            <span className="field__label">Serviços Selecionados</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {catalog.map((srv) => {
                const active = serviceIds.includes(srv.id);
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => toggleService(srv.id)}
                    className={`filter-chip ${active ? 'filter-chip--active' : ''}`}
                  >
                    <span>{srv.name}</span>
                    <span className="tabular" style={{ opacity: 0.82 }}>
                      {formatBrl(srv.basePriceCents)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activePetSub ? (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: 'var(--brand-club-soft)',
                color: 'var(--brand-club)',
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                fontWeight: 700,
                fontSize: '0.88rem',
              }}
            >
              <input
                type="checkbox"
                checked={usePackage}
                onChange={(e) => setUsePackage(e.target.checked)}
              />
              <span>
                Usar crédito do pacote ativo ({activePetSub.planName} — restam{' '}
                {activePetSub.totalCredits - activePetSub.usedCredits} de{' '}
                {activePetSub.totalCredits})
              </span>
            </label>
          ) : null}

          <div className="field">
            <span className="field__label">Nível de Perfume Desejado</span>
            <div className="perfume-picker">
              {([0, 1, 2, 3] as PerfumeLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setPerfume(lvl)}
                  className={`perfume-option ${perfume === lvl ? 'perfume-option--selected' : ''}`}
                >
                  <strong style={{ fontSize: '0.83rem' }}>
                    {'💧'.repeat(lvl) || '🛡️'} {PERFUME_LABELS[lvl].short}
                  </strong>
                  <span style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                    {lvl === 0
                      ? 'Linha neutra'
                      : lvl === 1
                        ? 'Toque baby'
                        : lvl === 2
                          ? 'Padrão Space'
                          : 'Alta fixação'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="form-grid">
            <label className="field">
              <span className="field__label">Acessório Final</span>
              <select
                className="select"
                value={accessory}
                onChange={(e) => setAccessory(e.target.value as AccessoryPref)}
              >
                <option value="laco">Laço Estelar</option>
                <option value="gravata">Gravata Astronauta</option>
                <option value="bandana">Bandana SpacePet</option>
                <option value="sem_acessorio">Sem acessório</option>
              </select>
            </label>

            <label className="field">
              <span className="field__label">Recorrência Automática</span>
              <select
                className="select"
                value={`${recurrenceWeeks}:${recurrenceIntervalDays}`}
                onChange={(e) => {
                  const [w, d] = e.target.value.split(':').map(Number);
                  setRecurrenceWeeks(w);
                  setRecurrenceIntervalDays(d);
                }}
              >
                <option value="1:7">Sessão única (avulso)</option>
                <option value="4:7">Semanal · 4 semanas seguidas</option>
                <option value="2:14">Quinzenal · 2 quinzenas</option>
                <option value="4:14">Quinzenal · 4 quinzenas</option>
              </select>
            </label>

            <label className="field field--full">
              <span className="field__label">Cuidados Especiais &amp; Recomendações de Hoje</span>
              <textarea
                className="textarea"
                rows={2}
                value={careNotes}
                onChange={(e) => setCareNotes(e.target.value)}
                placeholder="Ex.: proteger ouvido direito, aparar franja perto dos olhos, medo de soprador..."
              />
            </label>
          </div>

          {taxiMode !== 'nenhum' && selectedPet ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.83rem',
                color: 'var(--ink-secondary)',
              }}
            >
              <Truck size={16} />
              <span>
                Esta missão entrará automaticamente no otimizador de rotas do{' '}
                <strong>TaxiDog ({selectedPet.tutorNeighborhood})</strong>.
              </span>
            </div>
          ) : null}
        </form>
      )}
    </ModalDialog>
  );
}
