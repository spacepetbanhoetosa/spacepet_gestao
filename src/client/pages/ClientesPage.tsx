import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModalDialog } from '../components/ModalDialog';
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
  const { data, refresh, notifyToast, openNewMission } = useWorkspace();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'todos' | 'cao' | 'gato' | 'hipo' | 'solo'>('todos');

  const [tutorModalOpen, setTutorModalOpen] = useState(false);
  const [petModalOpen, setPetModalOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<Pet | null>(null);

  // Tutor form state
  const [tName, setTName] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [tNeighborhood, setTNeighborhood] = useState('Parque Campolim');
  const [tAddress, setTAddress] = useState('');
  const [tLat, setTLat] = useState(-23.5321);
  const [tLng, setTLng] = useState(-47.4653);
  const [tNotes, setTNotes] = useState('');
  const [geocoding, setGeocoding] = useState(false);

  // Pet form state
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
  const [pGroomer, setPGroomer] = useState('Bia');
  const [pFreq, setPFreq] = useState('14');
  const [pSolo, setPSolo] = useState(false);

  const pets = data?.pets || [];
  const tutors = data?.tutors || [];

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
    setPGroomer(data?.settings.groomers?.[0] || 'Bia');
    setPFreq('14');
    setPSolo(false);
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
    setPetModalOpen(true);
  };

  const handleGeocodeTutor = async () => {
    if (!tAddress.trim()) {
      notifyToast('Digite a rua e número antes de localizar no mapa.');
      return;
    }
    setGeocoding(true);
    try {
      const { data: res } = await apiRequest<{
        results: Array<{ label: string; lat: number; lng: number }>;
      }>('GET', `/api/geocode?q=${encodeURIComponent(`${tAddress}, ${tNeighborhood}, Sorocaba`)}`);
      const hit = res?.results?.[0];
      if (hit) {
        setTLat(Number(hit.lat.toFixed(6)));
        setTLng(Number(hit.lng.toFixed(6)));
        notifyToast(`Coordenadas localizadas p/ o TaxiDog (${hit.lat.toFixed(4)}, ${hit.lng.toFixed(4)})!`);
      } else {
        notifyToast('Endereço não encontrado automaticamente — usando referência de Sorocaba.');
      }
    } finally {
      setGeocoding(false);
    }
  };

  const handleSaveTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('POST', '/api/tutors', {
        name: tName,
        phone: tPhone,
        neighborhood: tNeighborhood,
        addressLine: tAddress,
        lat: tLat,
        lng: tLng,
        notes: tNotes,
      });
      setTutorModalOpen(false);
      setTName('');
      setTPhone('');
      setTAddress('');
      setTNotes('');
      await refresh(true);
      notifyToast('Novo tutor cadastrado com coordenadas para o TaxiDog!');
    } catch (err) {
      notifyToast((err as Error).message);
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
            Tripulação · Passaportes dos Pets &amp; Tutores
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.93rem' }}>
            Preferências individuais de perfume, lâminas, temperamento, alergias e endereço
            georreferenciado para o TaxiDog.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            id="btn-new-tutor"
            className="btn btn--secondary"
            onClick={() => setTutorModalOpen(true)}
          >
            <UserPlus size={17} />
            Novo Tutor
          </button>
          <button
            type="button"
            id="btn-new-pet"
            className="btn btn--primary"
            onClick={openCreatePet}
          >
            <Plus size={17} />
            Novo Passaporte Pet
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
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

      {/* Astronaut Pet Passports Grid */}
      <div className="cards-grid">
        {filteredPets.map((pet) => (
          <article
            key={pet.id}
            className="surface-card"
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div className="pet-avatar" style={{ background: pet.avatarColor }}>
                  {pet.name.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <h2 style={{ fontSize: '1.12rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                    {pet.name}
                    <span className="badge badge--neutral">
                      {pet.species === 'gato' ? 'Gato' : 'Cão'} · {pet.size}
                    </span>
                  </h2>
                  <div style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)' }}>
                    {pet.breed} · {pet.weightKg} kg · Pelagem {pet.coatType}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="icon-btn"
                aria-label={`Editar ficha de ${pet.name}`}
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

      {/* Create Tutor Modal with OpenStreetMap Geocoding */}
      <ModalDialog
        open={tutorModalOpen}
        onClose={() => setTutorModalOpen(false)}
        title="Cadastrar Novo Tutor & Endereço TaxiDog"
        footer={
          <>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setTutorModalOpen(false)}
            >
              Cancelar
            </button>
            <button type="submit" form="tutor-form" className="btn btn--primary">
              Salvar Tutor
            </button>
          </>
        }
      >
        <form id="tutor-form" onSubmit={handleSaveTutor} className="form-grid">
          <label className="field">
            <span className="field__label">Nome Completo</span>
            <input
              className="input"
              value={tName}
              onChange={(e) => setTName(e.target.value)}
              required
              placeholder="Ex.: Juliana Prado"
            />
          </label>

          <label className="field">
            <span className="field__label">WhatsApp (com DDD)</span>
            <input
              className="input"
              type="tel"
              value={tPhone}
              onChange={(e) => setTPhone(e.target.value)}
              required
              placeholder="15991234567"
            />
          </label>

          <label className="field">
            <span className="field__label">Bairro (Sorocaba)</span>
            <input
              className="input"
              value={tNeighborhood}
              onChange={(e) => setTNeighborhood(e.target.value)}
              required
              placeholder="Ex.: Parque Campolim"
            />
          </label>

          <label className="field">
            <span className="field__label">Rua, Número e Complemento</span>
            <input
              className="input"
              value={tAddress}
              onChange={(e) => setTAddress(e.target.value)}
              required
              placeholder="Ex.: Av. Dom Aguirre, 2100"
            />
          </label>

          <div className="field field--full">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={handleGeocodeTutor}
                disabled={geocoding}
              >
                <MapPin size={15} />
                {geocoding ? 'Localizando...' : 'Obter Coordenadas p/ Rota TaxiDog'}
              </button>
              <span className="tabular" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                Lat: {tLat} · Lng: {tLng}
              </span>
            </div>
          </div>

          <label className="field field--full">
            <span className="field__label">Observações de Atendimento / Portaria</span>
            <textarea
              className="textarea"
              rows={2}
              value={tNotes}
              onChange={(e) => setTNotes(e.target.value)}
              placeholder="Ex.: Interfone na portaria B; prefere PIX."
            />
          </label>
        </form>
      </ModalDialog>

      {/* Create / Edit Pet Passport Modal */}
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
