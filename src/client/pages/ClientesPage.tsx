import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  AlertTriangle,
  CalendarPlus,
  Download,
  MapPin,
  Maximize2,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
  UserPlus,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModalDialog } from '../components/ModalDialog';
import { ClientOnboardingModal } from '../components/ClientOnboardingModal';
import { PetAvatar } from '../components/PetAvatar';
import { PetDetailModal } from '../components/PetDetailModal';
import { PetPhotoPicker } from '../components/PetPhotoPicker';
import { apiRequest, dispatchWhatsapp } from '../lib/api';
import {
  PERFUME_LABELS,
  type AccessoryPref,
  type CoatType,
  type PerfumeLevel,
  type Pet,
  type PetSize,
  type PetSpecies,
  type Temperament,
} from '../../shared/types';

export function ClientesPage() {
  const { data, refresh, notifyToast, openNewMission, openMissionDetail } = useWorkspace();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'todos' | 'cao' | 'gato' | 'hipo' | 'solo'>('todos');

  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [expressOpen, setExpressOpen] = useState(false);
  const [petModalOpen, setPetModalOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<Pet | null>(null);
  const [viewingPet, setViewingPet] = useState<Pet | null>(null);

  // Express (Tutor + Pet + CEP) state
  const [exName, setExName] = useState('');
  const [exPhone, setExPhone] = useState('');
  const [exCep, setExCep] = useState('');
  const [exNeighborhood, setExNeighborhood] = useState('Parque Campolim');
  const [exAddress, setExAddress] = useState('');
  const [exLat, setExLat] = useState(-23.5321);
  const [exLng, setExLng] = useState(-47.4653);
  const [exTutorNotes, setExTutorNotes] = useState('');
  const [exPetName, setExPetName] = useState('');
  const [exSpecies, setExSpecies] = useState<PetSpecies>('cao');
  const [exBreed, setExBreed] = useState('');
  const [exSize, setExSize] = useState<PetSize>('pequeno');
  const [exPerfume, setExPerfume] = useState<PerfumeLevel>(2);
  const [exAlerts, setExAlerts] = useState('');
  const [exCare, setExCare] = useState('');
  const [exSolo, setExSolo] = useState(false);
  const [exPhotoUrl, setExPhotoUrl] = useState<string | null>(null);
  const [lookingUpCep, setLookingUpCep] = useState(false);
  const [savingExpress, setSavingExpress] = useState(false);

  // Pet-only / edit modal state
  const [pTutorId, setPTutorId] = useState('');
  const [pName, setPName] = useState('');
  const [pSpecies, setPSpecies] = useState<PetSpecies>('cao');
  const [pBreed, setPBreed] = useState('');
  const [pSize, setPSize] = useState<PetSize>('pequeno');
  const [pCoat, setPCoat] = useState<CoatType>('longa');
  const [pWeight, setPWeight] = useState('5.0');
  const [pTemp, setPTemp] = useState<Temperament>('calmo');
  const [pPerfume, setPPerfume] = useState<PerfumeLevel>(2);
  const [pAcc, setPAcc] = useState<AccessoryPref>('laco');
  const [pCare, setPCare] = useState('');
  const [pAlertsText, setPAlertsText] = useState('');
  const [pBlade, setPBlade] = useState('');
  const [pGroomer, setPGroomer] = useState('Valéria');
  const [pFreq, setPFreq] = useState('14');
  const [pSolo, setPSolo] = useState(false);
  const [pPhotoUrl, setPPhotoUrl] = useState<string | null>(null);

  const pets = data?.pets || [];
  const tutors = data?.tutors || [];
  const demoMode = Boolean(data?.settings.demoMode);

  const filteredPets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pets.filter((p) => {
      if (filter === 'cao' && p.species !== 'cao') return false;
      if (filter === 'gato' && p.species !== 'gato') return false;
      if (filter === 'hipo' && p.perfumeLevel !== 0) return false;
      if (filter === 'solo' && !p.soloRideRequired) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.breed.toLowerCase().includes(q) ||
        (p.tutorName || '').toLowerCase().includes(q) ||
        (p.tutorNeighborhood || '').toLowerCase().includes(q)
      );
    });
  }, [pets, query, filter]);

  const openCreatePet = () => {
    if (tutors.length === 0) {
      setExpressOpen(true);
      return;
    }
    setEditingPet(null);
    setPTutorId(tutors[0]?.id || '');
    setPName('');
    setPSpecies('cao');
    setPBreed('');
    setPSize('pequeno');
    setPCoat('longa');
    setPWeight('5.0');
    setPTemp('calmo');
    setPPerfume(2);
    setPAcc('laco');
    setPCare('');
    setPAlertsText('');
    setPBlade('');
    setPGroomer(data?.settings.groomers?.[0] || 'Valéria');
    setPFreq('14');
    setPSolo(false);
    setPPhotoUrl(null);
    setPetModalOpen(true);
  };

  const openEditPet = (pet: Pet) => {
    setEditingPet(pet);
    setPTutorId(pet.tutorId);
    setPName(pet.name);
    setPSpecies(pet.species);
    setPBreed(pet.breed);
    setPSize(pet.size);
    setPCoat(pet.coatType);
    setPWeight(String(pet.weightKg));
    setPTemp(pet.temperament);
    setPPerfume(pet.perfumeLevel);
    setPAcc(pet.accessoryPref);
    setPCare(pet.specialCare);
    setPAlertsText(pet.healthAlerts.join(', '));
    setPBlade(pet.bladeNotes);
    setPGroomer(pet.favoriteGroomer);
    setPFreq(String(pet.idealFrequencyDays));
    setPSolo(pet.soloRideRequired);
    setPPhotoUrl(pet.photoUrl ?? null);
    setPetModalOpen(true);
  };

  const lookupCepExpress = async (rawCep: string) => {
    const digits = rawCep.replace(/\D/g, '');
    if (digits.length !== 8) {
      notifyToast('Informe os 8 dígitos do CEP para buscar.');
      return;
    }
    setLookingUpCep(true);
    try {
      const { data: hit } = await apiRequest<{
        street: string;
        neighborhood: string;
        lat: number;
        lng: number;
      }>('GET', `/api/public/cep/${digits}`);
      if (hit) {
        if (hit.street) setExAddress((prev) => (prev.trim() ? prev : `${hit.street}, `));
        if (hit.neighborhood) setExNeighborhood(hit.neighborhood);
        setExLat(Number(hit.lat.toFixed(6)));
        setExLng(Number(hit.lng.toFixed(6)));
        notifyToast(`CEP localizado: ${hit.neighborhood}! Informe o número da casa.`);
      }
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setLookingUpCep(false);
    }
  };

  const handleSaveExpress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingExpress(true);
    try {
      const { data: tutorRes } = await apiRequest<{ tutor: { id: string } }>('POST', '/api/tutors', {
        name: exName.trim(),
        phone: exPhone.trim(),
        neighborhood: exNeighborhood.trim() || 'Centro',
        addressLine: exAddress.trim() || `${exNeighborhood.trim() || 'Centro'}, Sorocaba - SP`,
        lat: exLat,
        lng: exLng,
        notes: [exCep.trim() ? `CEP: ${exCep.trim()}` : '', exTutorNotes.trim()].filter(Boolean).join(' · '),
      });

      const tutorId = tutorRes?.tutor?.id;
      if (!tutorId) throw new Error('Falha ao criar tutor.');

      await apiRequest('POST', '/api/pets', {
        tutorId,
        name: exPetName.trim(),
        species: exSpecies,
        breed: exBreed.trim() || 'SRD',
        size: exSize,
        coatType: exSpecies === 'gato' ? 'curta' : 'media',
        weightKg: exSize === 'mini' ? 3 : exSize === 'grande' ? 24 : 6,
        temperament: 'calmo',
        perfumeLevel: exPerfume,
        accessoryPref: 'laco',
        specialCare: exCare.trim(),
        healthAlerts: exAlerts
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        favoriteGroomer: data?.settings.groomers?.[0] || 'Valéria',
        idealFrequencyDays: 14,
        soloRideRequired: exSolo,
        photoUrl: exPhotoUrl,
      });

      setExpressOpen(false);
      setExName('');
      setExPhone('');
      setExCep('');
      setExAddress('');
      setExTutorNotes('');
      setExPetName('');
      setExBreed('');
      setExAlerts('');
      setExCare('');
      setExSolo(false);
      setExPhotoUrl(null);
      await refresh(true);
      notifyToast(`Tutor ${exName} e pet ${exPetName} cadastrados de uma só vez!`);
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setSavingExpress(false);
    }
  };

  const handleSavePet = async (e: React.FormEvent) => {
    e.preventDefault();
    const alerts = pAlertsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      tutorId: pTutorId,
      name: pName,
      species: pSpecies,
      breed: pBreed || 'SRD',
      size: pSize,
      coatType: pCoat,
      weightKg: Number(pWeight || 5),
      temperament: pTemp,
      perfumeLevel: pPerfume,
      accessoryPref: pAcc,
      specialCare: pCare,
      healthAlerts: alerts,
      bladeNotes: pBlade,
      favoriteGroomer: pGroomer,
      idealFrequencyDays: Number(pFreq || 14),
      soloRideRequired: pSolo,
      photoUrl: pPhotoUrl,
    };

    try {
      if (editingPet) {
        await apiRequest('PUT', `/api/pets/${editingPet.id}`, payload);
        notifyToast(`Passaporte de ${pName} atualizado!`);
      } else {
        await apiRequest('POST', '/api/pets', payload);
        notifyToast(`Novo tripulante ${pName} cadastrado na SpacePet!`);
      }
      setPetModalOpen(false);
      await refresh(true);
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'tutor',
      'telefone',
      'pet',
      'especie',
      'raca',
      'porte',
      'bairro',
      'perfume',
      'cuidados',
      'alergias',
      'frequencia_dias',
      'solo',
    ].join(';');
    const esc = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;
    const lines = pets.map((p) =>
      [
        esc(p.tutorName || ''),
        esc(p.tutorPhone || ''),
        esc(p.name),
        p.species,
        esc(p.breed),
        p.size,
        esc(p.tutorNeighborhood || ''),
        String(p.perfumeLevel),
        esc(p.specialCare || ''),
        esc((p.healthAlerts || []).join(', ')),
        String(p.idealFrequencyDays),
        p.soloRideRequired ? 'sim' : 'nao',
      ].join(';')
    );
    const blob = new Blob([`\uFEFF${[header, ...lines].join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clientes-spacepet-${data?.todayIso || 'export'}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notifyToast(`Exportados ${pets.length} pets para CSV!`);
  };

  return (
    <div>
      {demoMode ? (
        <div className="alert-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={19} color="var(--brand-amber)" />
            <span style={{ fontSize: '0.88rem' }}>
              <strong>Modo Demonstração ativo:</strong> use o link público <code>/cadastro</code> ou
              importação em lote para trazer seus clientes reais e limpe os exemplos quando estiver
              pronta.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => setOnboardingOpen(true)}
            >
              <Upload size={14} />
              Importar / Link
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => navigate('/ajustes')}
            >
              Ir p/ Ajustes → Limpar Demo
            </button>
          </div>
        </div>
      ) : null}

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
            Tripulação · Passaportes dos Pets &amp; Tutores
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.93rem' }}>
            {tutors.length} tutor(es) · {pets.length} pet(s) cadastrados com preferências de
            perfume, alergias e coordenadas TaxiDog.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            id="btn-onboarding-modal"
            className="btn btn--soft"
            onClick={() => setOnboardingOpen(true)}
          >
            <Upload size={16} />
            Importar / Link Auto-Cadastro
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={handleExportCsv}
          >
            <Download size={16} />
            Exportar CSV
          </button>
          <button
            type="button"
            id="btn-express-cadastro"
            className="btn btn--primary"
            onClick={() => setExpressOpen(true)}
          >
            <UserPlus size={17} />
            Cadastro Express
          </button>
          {tutors.length > 0 ? (
            <button
              type="button"
              id="btn-new-pet"
              className="btn btn--secondary"
              onClick={openCreatePet}
            >
              <Plus size={17} />
              + Pet p/ Tutor Existente
            </button>
          ) : null}
        </div>
      </div>

      {/* Search & Filter Bar */}
      <search>
        <div
          style={{
            display: 'flex',
            gap: 12,
            flexWrap: 'wrap',
            alignItems: 'center',
            marginBottom: 18,
          }}
        >
          <div style={{ position: 'relative', flex: '1 1 260px' }}>
            <Search
              size={17}
              style={{
                position: 'absolute',
                left: 13,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--ink-muted)',
              }}
            />
            <input
              id="input-search-pets"
              type="search"
              className="input"
              style={{ paddingLeft: 38 }}
              placeholder="Buscar por pet, raça, tutor ou bairro (ex.: Campolim)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="chip-scroll">
            {(
              [
                ['todos', `Todos (${pets.length})`],
                ['cao', 'Cães'],
                ['gato', 'Gatos'],
                ['hipo', 'Zero Perfume / Alérgicos'],
                ['solo', 'TaxiDog Solo'],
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
        </div>
      </search>

      {filteredPets.length === 0 ? (
        <div className="surface-card empty-state">
          <img src="/brand/empty-pug.webp" alt="" className="empty-state__img" />
          <h2 style={{ fontSize: '1.15rem' }}>Nenhum pet encontrado</h2>
          <p style={{ color: 'var(--ink-secondary)', maxWidth: 420, fontSize: '0.9rem' }}>
            Comece enviando o link <strong>/cadastro</strong> para seus clientes no WhatsApp,
            importando uma planilha/lista ou usando o Cadastro Express.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setOnboardingOpen(true)}
            >
              <Upload size={16} /> Abrir Auto-Cadastro &amp; Importação
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setExpressOpen(true)}
            >
              <UserPlus size={16} /> Cadastro Express
            </button>
          </div>
        </div>
      ) : (
        <div className="cards-grid">
          {filteredPets.map((pet) => (
            <article
              key={pet.id}
              className="surface-card pet-passport-card"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
                  <PetAvatar
                    name={pet.name}
                    photoUrl={pet.photoUrl}
                    avatarColor={pet.avatarColor}
                    avatarConfig={pet.avatarConfig}
                    size={54}
                  />
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ fontSize: '1.12rem', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="pet-card__expand-btn"
                        aria-label={`Ver ficha completa e foto de ${pet.name}`}
                        onClick={() => setViewingPet(pet)}
                      >
                        {pet.name}
                      </button>
                      <span className="badge badge--neutral">
                        {pet.species === 'gato' ? 'Gato' : 'Cão'} · {pet.size}
                      </span>
                    </h2>
                    <div style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)' }}>
                      {pet.breed} · {pet.weightKg} kg · Pelagem {pet.coatType}
                    </div>
                    <span className="pet-card__photo-hint">
                      <Maximize2 size={11} />
                      {pet.photoUrl ? 'Ver foto e ficha completa' : 'Expandir ficha completa'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Editar ficha de ${pet.name}`}
                  title={`Editar ficha de ${pet.name}`}
                  onClick={() => openEditPet(pet)}
                >
                  <Pencil size={16} />
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <span
                  className={`badge ${
                    pet.perfumeLevel === 0 ? 'badge--coral' : 'badge--primary'
                  }`}
                >
                  {'💧'.repeat(pet.perfumeLevel) || '🛡️'}{' '}
                  {PERFUME_LABELS[pet.perfumeLevel].short}
                </span>
                <span className="badge badge--cyan">Humor: {pet.temperament}</span>
                <span className="badge badge--neutral">Banhista: {pet.favoriteGroomer}</span>
                <span className="badge badge--neutral">Ciclo: {pet.idealFrequencyDays}d</span>
                {pet.soloRideRequired ? (
                  <span className="badge badge--amber">
                    <ShieldAlert size={12} /> TaxiDog Solo
                  </span>
                ) : null}
              </div>

              {pet.healthAlerts.length > 0 || pet.specialCare ? (
                <div
                  className={`care-callout ${
                    pet.healthAlerts.length > 0 || pet.perfumeLevel === 0
                      ? 'care-callout--critical'
                      : ''
                  }`}
                >
                  <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                  <span>
                    {pet.healthAlerts.length > 0 ? `${pet.healthAlerts.join(' · ')} — ` : ''}
                    {pet.specialCare}
                  </span>
                </div>
              ) : null}

              {pet.bladeNotes ? (
                <div style={{ fontSize: '0.81rem', color: 'var(--ink-secondary)' }}>
                  <strong>Padrão de corte/lâmina:</strong> {pet.bladeNotes}
                </div>
              ) : null}

              <div
                style={{
                  marginTop: 'auto',
                  paddingTop: 10,
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ fontSize: '0.81rem', color: 'var(--ink-secondary)' }}>
                  <strong>{pet.tutorName}</strong>
                  <div>
                    <MapPin size={12} style={{ verticalAlign: '-1px' }} /> {pet.tutorNeighborhood}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  {pet.tutorPhone ? (
                    <button
                      type="button"
                      className="btn btn--whatsapp btn--sm"
                      aria-label={`Conversar no WhatsApp com ${pet.tutorName || 'tutor'}`}
                      onClick={() =>
                        dispatchWhatsapp({
                          phone: pet.tutorPhone!,
                          messageText: `Olá, ${(pet.tutorName || '').split(' ')[0]}! ✨ Aqui é da *SpacePet Banho & Tosa*. Tudo bem com *${pet.name}*?`,
                          tutorId: pet.tutorId,
                          petId: pet.id,
                        })
                      }
                    >
                      <MessageCircle size={14} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => openNewMission({ petId: pet.id })}
                  >
                    <CalendarPlus size={14} />
                    Agendar
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Expanded Pet Dossier & Photo Viewer Modal */}
      <PetDetailModal
        pet={viewingPet}
        tutor={tutors.find((t) => t.id === viewingPet?.tutorId)}
        subscriptions={data?.subscriptions || []}
        appointments={[...(data?.appointments || []), ...(data?.financeAppointments || [])]}
        todayIso={data?.todayIso}
        onClose={() => setViewingPet(null)}
        onEdit={(p) => {
          setViewingPet(null);
          openEditPet(p);
        }}
        onSchedule={(p) => {
          setViewingPet(null);
          openNewMission({ petId: p.id });
        }}
        onOpenAppointment={(apptId) => {
          setViewingPet(null);
          openMissionDetail(apptId);
        }}
      />

      {/* Onboarding Modal (Link / WhatsApp Freeform / CSV & Sheets) */}
      <ClientOnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        onImported={() => refresh(true)}
        notifyToast={notifyToast}
        shopName={data?.settings.shopName}
      />

      {/* Unified Express Registration Modal (Tutor + Pet + CEP in 1 screen) */}
      <ModalDialog
        open={expressOpen}
        onClose={() => setExpressOpen(false)}
        title="Cadastro Express · Tutor + Pet + CEP"
        maxWidth={680}
        footer={
          <>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setExpressOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="express-form"
              className="btn btn--primary"
              disabled={savingExpress}
            >
              <UserPlus size={16} />
              {savingExpress ? 'Salvando...' : 'Cadastrar Tutor + Pet'}
            </button>
          </>
        }
      >
        <form id="express-form" onSubmit={handleSaveExpress} className="form-grid">
          <div className="field--full" style={{ fontWeight: 700, color: 'var(--brand-primary)', fontSize: '0.88rem' }}>
            1. Dados do Tutor &amp; Endereço (Sorocaba)
          </div>

          <div className="field">
            <label htmlFor="ex-name" className="field__label">Nome do Tutor *</label>
            <input
              id="ex-name"
              type="text"
              autoComplete="name"
              className="input"
              value={exName}
              onChange={(e) => setExName(e.target.value)}
              required
              placeholder="Ex.: Juliana Prado"
            />
          </div>

          <div className="field">
            <label htmlFor="ex-phone" className="field__label">WhatsApp (com DDD) *</label>
            <input
              id="ex-phone"
              type="tel"
              autoComplete="tel"
              className="input"
              value={exPhone}
              onChange={(e) => setExPhone(e.target.value)}
              required
              placeholder="15991234567"
            />
          </div>

          <div className="field">
            <label htmlFor="ex-cep" className="field__label">CEP (busca rua e bairro)</label>
            <div className="input-row">
              <input
                id="ex-cep"
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={9}
                className="input"
                value={exCep}
                onChange={(e) => {
                  const v = e.target.value;
                  setExCep(v);
                  if (v.replace(/\D/g, '').length === 8) void lookupCepExpress(v);
                }}
                placeholder="18047-630"
              />
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => void lookupCepExpress(exCep)}
                disabled={lookingUpCep}
              >
                <MapPin size={14} /> {lookingUpCep ? '...' : 'CEP'}
              </button>
            </div>
          </div>

          <div className="field">
            <label htmlFor="ex-neigh" className="field__label">Bairro *</label>
            <input
              id="ex-neigh"
              type="text"
              className="input"
              value={exNeighborhood}
              onChange={(e) => setExNeighborhood(e.target.value)}
              required
            />
          </div>

          <div className="field field--full">
            <label htmlFor="ex-addr" className="field__label">Rua, Número e Complemento</label>
            <input
              id="ex-addr"
              type="text"
              autoComplete="street-address"
              className="input"
              value={exAddress}
              onChange={(e) => setExAddress(e.target.value)}
              placeholder="Ex.: Av. Antônio Carlos Comitre, 450"
            />
          </div>

          <div className="field--full" style={{ fontWeight: 700, color: 'var(--brand-primary)', fontSize: '0.88rem', paddingTop: 6 }}>
            2. Primeiro Pet da Família
          </div>

          <PetPhotoPicker
            petName={exPetName}
            value={exPhotoUrl}
            label="Foto do Pet (opcional)"
            compact
            onChange={setExPhotoUrl}
          />

          <div className="field">
            <label htmlFor="ex-pet-name" className="field__label">Nome do Pet *</label>
            <input
              id="ex-pet-name"
              type="text"
              className="input"
              value={exPetName}
              onChange={(e) => setExPetName(e.target.value)}
              required
              placeholder="Ex.: Thor"
            />
          </div>

          <div className="field">
            <label htmlFor="ex-breed" className="field__label">Raça *</label>
            <input
              id="ex-breed"
              type="text"
              className="input"
              value={exBreed}
              onChange={(e) => setExBreed(e.target.value)}
              required
              placeholder="Ex.: Spitz Alemão"
            />
          </div>

          <div className="field">
            <label htmlFor="ex-species" className="field__label">Espécie</label>
            <select
              id="ex-species"
              className="select"
              value={exSpecies}
              onChange={(e) => setExSpecies(e.target.value as PetSpecies)}
            >
              <option value="cao">Cão</option>
              <option value="gato">Gato</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="ex-size" className="field__label">Porte</label>
            <select
              id="ex-size"
              className="select"
              value={exSize}
              onChange={(e) => setExSize(e.target.value as PetSize)}
            >
              <option value="mini">Mini (até 4 kg)</option>
              <option value="pequeno">Pequeno (4–10 kg)</option>
              <option value="medio">Médio (10–22 kg)</option>
              <option value="grande">Grande (22–40 kg)</option>
              <option value="gigante">Gigante (+40 kg)</option>
            </select>
          </div>

          <div className="field field--full">
            <label htmlFor="ex-perfume" className="field__label">Perfume Padrão</label>
            <select
              id="ex-perfume"
              className="select"
              value={exPerfume}
              onChange={(e) => setExPerfume(Number(e.target.value) as PerfumeLevel)}
            >
              {([0, 1, 2, 3] as const).map((lvl) => (
                <option key={lvl} value={lvl}>{PERFUME_LABELS[lvl].full}</option>
              ))}
            </select>
          </div>

          <div className="field field--full">
            <label htmlFor="ex-alerts" className="field__label">Alertas / Alergias (vírgula)</label>
            <input
              id="ex-alerts"
              type="text"
              className="input"
              value={exAlerts}
              onChange={(e) => setExAlerts(e.target.value)}
              placeholder="Ex.: Ouvido sensível, Alergia a perfume"
            />
          </div>

          <div className="field field--full">
            <label htmlFor="ex-care" className="field__label">Cuidados Especiais / Notas</label>
            <input
              id="ex-care"
              type="text"
              className="input"
              value={exCare}
              onChange={(e) => setExCare(e.target.value)}
              placeholder="Ex.: Secador morno, prefere tesoura"
            />
          </div>

          <label className="field--full" style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700 }}>
            <input
              type="checkbox"
              checked={exSolo}
              onChange={(e) => setExSolo(e.target.checked)}
            />
            <span>Exige Viagem Solo no TaxiDog</span>
          </label>
        </form>
      </ModalDialog>

      {/* Create / Edit Pet Passport Modal (for existing tutor) */}
      <ModalDialog
        open={petModalOpen}
        onClose={() => setPetModalOpen(false)}
        title={editingPet ? `Editar Passaporte · ${editingPet.name}` : 'Novo Passaporte Astronauta'}
        maxWidth={660}
        footer={
          <>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setPetModalOpen(false)}
            >
              Cancelar
            </button>
            <button type="submit" form="pet-form" className="btn btn--primary">
              Salvar Passaporte
            </button>
          </>
        }
      >
        <form id="pet-form" onSubmit={handleSavePet} className="form-grid">
          <PetPhotoPicker
            petName={pName}
            value={pPhotoUrl}
            label="Foto do Pet no Passaporte"
            compact
            onChange={setPPhotoUrl}
          />

          <label className="field field--full">
            <span className="field__label">Tutor Responsável</span>
            <select
              className="select"
              value={pTutorId}
              onChange={(e) => setPTutorId(e.target.value)}
              required
            >
              {tutors.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} — {t.neighborhood} ({t.phone})
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">Nome do Pet</span>
            <input
              className="input"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              required
              placeholder="Ex.: Cometa"
            />
          </label>

          <label className="field">
            <span className="field__label">Raça</span>
            <input
              className="input"
              value={pBreed}
              onChange={(e) => setPBreed(e.target.value)}
              required
              placeholder="Ex.: Lhasa Apso"
            />
          </label>

          <label className="field">
            <span className="field__label">Espécie</span>
            <select
              className="select"
              value={pSpecies}
              onChange={(e) => setPSpecies(e.target.value as PetSpecies)}
            >
              <option value="cao">Cão</option>
              <option value="gato">Gato</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">Porte</span>
            <select
              className="select"
              value={pSize}
              onChange={(e) => setPSize(e.target.value as PetSize)}
            >
              <option value="mini">Mini (até 4 kg)</option>
              <option value="pequeno">Pequeno (4–10 kg)</option>
              <option value="medio">Médio (10–22 kg)</option>
              <option value="grande">Grande (22–40 kg)</option>
              <option value="gigante">Gigante (+40 kg)</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">Pelagem</span>
            <select
              className="select"
              value={pCoat}
              onChange={(e) => setPCoat(e.target.value as CoatType)}
            >
              <option value="curta">Curta</option>
              <option value="media">Média</option>
              <option value="longa">Longa / Lisa</option>
              <option value="dupla">Dupla (Spitz / Golden)</option>
              <option value="cacheada">Cacheada (Poodle / Doodle)</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">Temperamento</span>
            <select
              className="select"
              value={pTemp}
              onChange={(e) => setPTemp(e.target.value as Temperament)}
            >
              <option value="calmo">Calmo</option>
              <option value="brincalhao">Brincalhão</option>
              <option value="timido">Tímido / Medroso</option>
              <option value="agitado">Agitado</option>
              <option value="reativo">Reativo (cuidado extra)</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">Peso (kg)</span>
            <input
              type="number"
              step="0.1"
              className="input"
              value={pWeight}
              onChange={(e) => setPWeight(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field__label">Frequência Ideal entre Banhos (dias)</span>
            <input
              type="number"
              className="input"
              value={pFreq}
              onChange={(e) => setPFreq(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field__label">Perfume Padrão</span>
            <select
              className="select"
              value={pPerfume}
              onChange={(e) => setPPerfume(Number(e.target.value) as PerfumeLevel)}
            >
              <option value={0}>0 · Zero Perfume (Hipoalergênico)</option>
              <option value={1}>1 · Brisa Suave</option>
              <option value={2}>2 · Clássico SpacePet</option>
              <option value={3}>3 · Intenso Estelar</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">Acessório Favorito</span>
            <select
              className="select"
              value={pAcc}
              onChange={(e) => setPAcc(e.target.value as AccessoryPref)}
            >
              <option value="laco">Laço Estelar</option>
              <option value="gravata">Gravata Astronauta</option>
              <option value="bandana">Bandana</option>
              <option value="sem_acessorio">Sem acessório</option>
            </select>
          </label>

          <label className="field field--full">
            <span className="field__label">Alertas de Saúde / Segurança (separar por vírgula)</span>
            <input
              className="input"
              value={pAlertsText}
              onChange={(e) => setPAlertsText(e.target.value)}
              placeholder="Ex.: Ouvido sensível, Alergia a perfume, Cardiopata"
            />
          </label>

          <label className="field field--full">
            <span className="field__label">Cuidados Especiais &amp; Manejo</span>
            <textarea
              className="textarea"
              rows={2}
              value={pCare}
              onChange={(e) => setPCare(e.target.value)}
              placeholder="Ex.: Secar com temperatura morna; não usar soprador perto do focinho."
            />
          </label>

          <label className="field field--full">
            <span className="field__label">Padrão de Tosa / Lâminas</span>
            <input
              className="input"
              value={pBlade}
              onChange={(e) => setPBlade(e.target.value)}
              placeholder="Ex.: Lâmina 4F no corpo, carinha redonda na tesoura"
            />
          </label>

          <label
            className="field--full"
            style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700 }}
          >
            <input
              type="checkbox"
              checked={pSolo}
              onChange={(e) => setPSolo(e.target.checked)}
            />
            <span>Exige Viagem Solo no TaxiDog (não agrupar com outros animais no veículo)</span>
          </label>
        </form>
      </ModalDialog>
    </div>
  );
}
