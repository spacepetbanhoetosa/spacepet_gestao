import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  MessageCircle,
  PawPrint,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  PERFUME_LABELS,
  formatBrl,
  type AccessoryPref,
  type CoatType,
  type PackagePlan,
  type PerfumeLevel,
  type PetSize,
  type PetSpecies,
  type Temperament,
} from '../../shared/types';
import { PetPhotoPicker } from '../components/PetPhotoPicker';

interface ShopPublicInfo {
  shopName: string;
  ceoName: string;
  whatsappBusinessPhone: string;
  baseAddress: string;
  plans: PackagePlan[];
}

interface PetDraft {
  id: string;
  name: string;
  species: PetSpecies;
  breed: string;
  size: PetSize;
  coatType: CoatType;
  weightKg: string;
  temperament: Temperament;
  perfumeLevel: PerfumeLevel;
  accessoryPref: AccessoryPref;
  healthAlerts: string;
  specialCare: string;
  soloRideRequired: boolean;
  photoUrl: string | null;
}

function createEmptyPetDraft(): PetDraft {
  return {
    id: crypto.randomUUID(),
    name: '',
    species: 'cao',
    breed: '',
    size: 'pequeno',
    coatType: 'media',
    weightKg: '5',
    temperament: 'calmo',
    perfumeLevel: 2,
    accessoryPref: 'laco',
    healthAlerts: '',
    specialCare: '',
    soloRideRequired: false,
    photoUrl: null,
  };
}

function formatPhoneDisplay(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '').replace(/^55/, '');
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return '(15) 99741-5680';
}

export function PublicIntakePage() {
  const [info, setInfo] = useState<ShopPublicInfo>({
    shopName: 'SpacePet Banho & Tosa',
    ceoName: 'Valéria Ladeira da Costa',
    whatsappBusinessPhone: '5515997415680',
    baseAddress: 'Sorocaba - SP',
    plans: [],
  });

  // Tutor fields
  const [website, setWebsite] = useState(''); // anti-spam honeypot
  const [tutorName, setTutorName] = useState('');
  const [tutorPhone, setTutorPhone] = useState('');
  const [cep, setCep] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('Sorocaba - SP');
  const [lat, setLat] = useState<number | undefined>(undefined);
  const [lng, setLng] = useState<number | undefined>(undefined);
  const [cepStatus, setCepStatus] = useState<string>('');
  const [lookingUpCep, setLookingUpCep] = useState(false);

  const [wantsTaxiDog, setWantsTaxiDog] = useState(false);
  const [interestedPlanName, setInterestedPlanName] = useState('');
  const [tutorNotes, setTutorNotes] = useState('');

  // Family pets
  const [pets, setPets] = useState<PetDraft[]>([createEmptyPetDraft()]);

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successData, setSuccessData] = useState<{
    petNames: string[];
    shopWhatsappUrl: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/public/shop-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((payload: ShopPublicInfo | null) => {
        if (payload?.shopName) setInfo(payload);
      })
      .catch(() => undefined);
  }, []);

  const lookupCep = async (rawCep: string) => {
    const digits = rawCep.replace(/\D/g, '');
    if (digits.length !== 8) {
      setCepStatus('Digite os 8 dígitos do CEP para buscar.');
      return;
    }
    setLookingUpCep(true);
    setCepStatus('Buscando endereço...');
    try {
      const res = await fetch(`/api/public/cep/${digits}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCepStatus(payload.error || 'CEP não encontrado — preencha rua e bairro manualmente.');
        return;
      }
      if (payload.street) {
        setAddressLine((prev) => (prev.trim() ? prev : `${payload.street}, `));
      }
      if (payload.neighborhood) setNeighborhood(payload.neighborhood);
      if (payload.city) setCity(payload.city);
      if (typeof payload.lat === 'number') setLat(payload.lat);
      if (typeof payload.lng === 'number') setLng(payload.lng);
      setCepStatus(`Localizado: ${payload.neighborhood} (${payload.city})! Informe o número.`);
    } catch {
      setCepStatus('Sem conexão no momento — preencha o endereço manualmente.');
    } finally {
      setLookingUpCep(false);
    }
  };

  const updatePet = (id: string, patch: Partial<PetDraft>) => {
    setPets((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const validPets = pets.filter((p) => p.name.trim().length > 0);
    if (validPets.length === 0) {
      setErrorMsg('Informe o nome de pelo menos 1 pet.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          website,
          tutorName,
          tutorPhone,
          cep,
          neighborhood,
          addressLine,
          city,
          lat,
          lng,
          tutorNotes,
          wantsTaxiDog,
          interestedPlanName,
          pets: validPets.map((p) => ({
            name: p.name.trim(),
            species: p.species,
            breed: p.breed.trim() || 'SRD',
            size: p.size,
            coatType: p.coatType,
            weightKg: Number(p.weightKg.replace(',', '.') || 5),
            temperament: p.temperament,
            perfumeLevel: p.perfumeLevel,
            accessoryPref: p.accessoryPref,
            healthAlerts: p.healthAlerts,
            specialCare: p.specialCare.trim(),
            soloRideRequired: p.soloRideRequired,
            photoUrl: p.photoUrl,
          })),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(payload.error || 'Não foi possível enviar o cadastro. Confira os campos.');
        return;
      }
      setSuccessData({
        petNames: payload.petNames || validPets.map((p) => p.name.trim()),
        shopWhatsappUrl: payload.shopWhatsappUrl || '',
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setErrorMsg('Falha de conexão. Tente novamente em instantes.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: 'linear-gradient(180deg, #0b1b3a 0%, #0e2750 260px, var(--bg-canvas) 260px)',
        padding: '24px 16px 64px',
      }}
    >
      <div style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Header Hero */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            color: '#f4f8ff',
            padding: '10px 4px',
          }}
        >
          <img
            src="/brand/logo.webp"
            alt="Logo SpacePet Banho e Tosa"
            style={{ width: 68, height: 68, borderRadius: 18, objectFit: 'contain', background: '#fff', padding: 4 }}
          />
          <div>
            <h1 style={{ fontSize: 'clamp(1.35rem, 3vw, 1.8rem)', color: '#fff', marginBottom: 4 }}>
              {info.shopName}
            </h1>
            <p style={{ fontSize: '0.9rem', color: '#bdd1ee' }}>
              Passaporte do Pet · Atendimento direto com <strong>{info.ceoName}</strong> ·{' '}
              {formatPhoneDisplay(info.whatsappBusinessPhone)}
            </p>
          </div>
        </header>

        {successData ? (
          <section className="surface-card" style={{ textAlign: 'center', padding: '36px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <CheckCircle2 size={54} color="var(--brand-mint)" />
            <h2 style={{ fontSize: '1.45rem' }}>
              Passaporte recebido com sucesso!
            </h2>
            <p style={{ color: 'var(--ink-secondary)', maxWidth: 480 }}>
              Obrigado, <strong>{tutorName.split(' ')[0]}</strong>! Os dados de{' '}
              <strong>{successData.petNames.join(', ')}</strong> já estão salvos na ficha da{' '}
              <strong>{info.shopName}</strong>.
            </p>
            <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', maxWidth: 460 }}>
              Toque abaixo para avisar a Valéria no WhatsApp e já combinarmos o melhor horário de
              banho, tosa ou TaxiDog.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
              {successData.shopWhatsappUrl ? (
                <a
                  href={successData.shopWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--whatsapp"
                >
                  <MessageCircle size={18} />
                  Avisar Valéria no WhatsApp
                </a>
              ) : null}
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  setSuccessData(null);
                  setPets([createEmptyPetDraft()]);
                }}
              >
                Cadastrar outro pet
              </button>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Honeypot field hidden from humans & screen readers */}
            <div className="visually-hidden" aria-hidden="true">
              <label htmlFor="intake-website">Não preencha</label>
              <input
                id="intake-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            {/* Section 1: Tutor & Address */}
            <section className="surface-card form-grid">
              <div className="field--full">
                <h2 style={{ fontSize: '1.12rem', marginBottom: 4 }}>1. Seus Dados &amp; Endereço</h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                  Preenchimento rápido em 1 minuto — seus dados ficam restritos apenas à equipe da SpacePet.
                </p>
              </div>

              <div className="field">
                <label htmlFor="intake-tutor-name" className="field__label">
                  Nome Completo <span aria-hidden="true">*</span>
                </label>
                <input
                  id="intake-tutor-name"
                  name="tutorName"
                  type="text"
                  autoComplete="name"
                  enterKeyHint="next"
                  className="input"
                  placeholder="Ex.: Juliana Prado"
                  value={tutorName}
                  onChange={(e) => setTutorName(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="intake-tutor-phone" className="field__label">
                  WhatsApp (com DDD) <span aria-hidden="true">*</span>
                </label>
                <input
                  id="intake-tutor-phone"
                  name="tutorPhone"
                  type="tel"
                  autoComplete="tel"
                  enterKeyHint="next"
                  className="input"
                  placeholder="(15) 99123-4567"
                  value={tutorPhone}
                  onChange={(e) => setTutorPhone(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="intake-cep" className="field__label">
                  CEP (opcional — preenche bairro automático)
                </label>
                <div className="input-row">
                  <input
                    id="intake-cep"
                    name="cep"
                    type="text"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={9}
                    className="input"
                    placeholder="18047-630"
                    value={cep}
                    onChange={(e) => {
                      const v = e.target.value;
                      setCep(v);
                      if (v.replace(/\D/g, '').length === 8) {
                        void lookupCep(v);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn--soft"
                    onClick={() => void lookupCep(cep)}
                    disabled={lookingUpCep}
                    aria-label="Buscar CEP"
                  >
                    <Search size={16} />
                    {lookingUpCep ? '...' : 'Buscar'}
                  </button>
                </div>
                {cepStatus ? (
                  <span style={{ fontSize: '0.78rem', color: 'var(--brand-primary)', fontWeight: 600 }}>
                    <MapPin size={12} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                    {cepStatus}
                  </span>
                ) : null}
              </div>

              <div className="field">
                <label htmlFor="intake-neighborhood" className="field__label">
                  Bairro <span aria-hidden="true">*</span>
                </label>
                <input
                  id="intake-neighborhood"
                  name="neighborhood"
                  type="text"
                  autoComplete="address-level3"
                  className="input"
                  placeholder="Ex.: Parque Campolim"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  required
                />
              </div>

              <div className="field field--full">
                <label htmlFor="intake-address" className="field__label">
                  Rua, Número e Complemento (p/ TaxiDog se precisar) <span aria-hidden="true">*</span>
                </label>
                <textarea
                  id="intake-address"
                  name="addressLine"
                  autoComplete="street-address"
                  rows={2}
                  className="textarea"
                  placeholder="Ex.: Av. Antônio Carlos Comitre, 450 - Apto 32"
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  required
                />
              </div>

              <div className="field field--full">
                <label htmlFor="intake-tutor-notes" className="field__label">
                  Observações de portaria, horários preferidos ou recado para a Valéria
                </label>
                <input
                  id="intake-tutor-notes"
                  name="tutorNotes"
                  type="text"
                  className="input"
                  placeholder="Ex.: Prefiro sábados pela manhã / interfone portaria B"
                  value={tutorNotes}
                  onChange={(e) => setTutorNotes(e.target.value)}
                />
              </div>
            </section>

            {/* Section 2: Family Pets */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <h2 style={{ fontSize: '1.14rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <PawPrint size={20} color="var(--brand-primary)" />
                  2. Dados do(s) seu(s) Pet(s)
                </h2>
                {pets.length < 6 ? (
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={() => setPets((prev) => [...prev, createEmptyPetDraft()])}
                  >
                    <Plus size={15} />
                    Adicionar outro pet
                  </button>
                ) : null}
              </div>

              {pets.map((pet, idx) => (
                <div key={pet.id} className="surface-card form-grid">
                  <div className="field--full" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>Pet #{idx + 1}</strong>
                    {pets.length > 1 ? (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        style={{ color: 'var(--brand-coral)' }}
                        onClick={() => setPets((prev) => prev.filter((x) => x.id !== pet.id))}
                      >
                        <Trash2 size={14} /> Remover
                      </button>
                    ) : null}
                  </div>

                  <PetPhotoPicker
                    petName={pet.name}
                    value={pet.photoUrl}
                    label="Foto do seu Pet (opcional)"
                    compact
                    onChange={(url) => updatePet(pet.id, { photoUrl: url })}
                  />

                  <div className="field">
                    <label htmlFor={`pet-name-${pet.id}`} className="field__label">
                      Nome do Pet <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id={`pet-name-${pet.id}`}
                      type="text"
                      className="input"
                      placeholder="Ex.: Thor"
                      value={pet.name}
                      onChange={(e) => updatePet(pet.id, { name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`pet-breed-${pet.id}`} className="field__label">
                      Raça (ou SRD) <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id={`pet-breed-${pet.id}`}
                      type="text"
                      className="input"
                      placeholder="Ex.: Shih Tzu"
                      value={pet.breed}
                      onChange={(e) => updatePet(pet.id, { breed: e.target.value })}
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`pet-species-${pet.id}`} className="field__label">Espécie</label>
                    <select
                      id={`pet-species-${pet.id}`}
                      className="select"
                      value={pet.species}
                      onChange={(e) => updatePet(pet.id, { species: e.target.value as PetSpecies })}
                    >
                      <option value="cao">Cão</option>
                      <option value="gato">Gato</option>
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor={`pet-size-${pet.id}`} className="field__label">Porte</label>
                    <select
                      id={`pet-size-${pet.id}`}
                      className="select"
                      value={pet.size}
                      onChange={(e) => updatePet(pet.id, { size: e.target.value as PetSize })}
                    >
                      <option value="mini">Mini (até 4 kg)</option>
                      <option value="pequeno">Pequeno (4–10 kg)</option>
                      <option value="medio">Médio (10–22 kg)</option>
                      <option value="grande">Grande (22–40 kg)</option>
                      <option value="gigante">Gigante (+40 kg)</option>
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor={`pet-perfume-${pet.id}`} className="field__label">Preferência de Perfume</label>
                    <select
                      id={`pet-perfume-${pet.id}`}
                      className="select"
                      value={pet.perfumeLevel}
                      onChange={(e) => updatePet(pet.id, { perfumeLevel: Number(e.target.value) as PerfumeLevel })}
                    >
                      {([0, 1, 2, 3] as const).map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {PERFUME_LABELS[lvl].full}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor={`pet-temp-${pet.id}`} className="field__label">Temperamento</label>
                    <select
                      id={`pet-temp-${pet.id}`}
                      className="select"
                      value={pet.temperament}
                      onChange={(e) => updatePet(pet.id, { temperament: e.target.value as Temperament })}
                    >
                      <option value="calmo">Calmo</option>
                      <option value="brincalhao">Brincalhão</option>
                      <option value="timido">Tímido / Medroso</option>
                      <option value="agitado">Agitado</option>
                      <option value="reativo">Reativo (cuidado extra)</option>
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor={`pet-acc-${pet.id}`} className="field__label">Acessório Favorito</label>
                    <select
                      id={`pet-acc-${pet.id}`}
                      className="select"
                      value={pet.accessoryPref}
                      onChange={(e) => updatePet(pet.id, { accessoryPref: e.target.value as AccessoryPref })}
                    >
                      <option value="laco">Laço Estelar</option>
                      <option value="gravata">Gravata Astronauta</option>
                      <option value="bandana">Bandana</option>
                      <option value="sem_acessorio">Sem acessório</option>
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor={`pet-coat-${pet.id}`} className="field__label">Tipo de Pelagem</label>
                    <select
                      id={`pet-coat-${pet.id}`}
                      className="select"
                      value={pet.coatType}
                      onChange={(e) => updatePet(pet.id, { coatType: e.target.value as CoatType })}
                    >
                      <option value="curta">Curta</option>
                      <option value="media">Média</option>
                      <option value="longa">Longa / Lisa</option>
                      <option value="dupla">Dupla (Spitz / Golden)</option>
                      <option value="cacheada">Cacheada (Poodle / Doodle)</option>
                    </select>
                  </div>

                  <div className="field field--full">
                    <label htmlFor={`pet-alerts-${pet.id}`} className="field__label">
                      Alergias ou alertas de saúde (opcional)
                    </label>
                    <input
                      id={`pet-alerts-${pet.id}`}
                      type="text"
                      className="input"
                      placeholder="Ex.: Ouvido sensível, alergia a perfume, cardiopata"
                      value={pet.healthAlerts}
                      onChange={(e) => updatePet(pet.id, { healthAlerts: e.target.value })}
                    />
                  </div>

                  <div className="field field--full">
                    <label htmlFor={`pet-care-${pet.id}`} className="field__label">
                      Cuidados especiais, manias ou corte preferido (opcional)
                    </label>
                    <textarea
                      id={`pet-care-${pet.id}`}
                      rows={2}
                      className="textarea"
                      placeholder="Ex.: Secador morno, não passar máquina curta, prefere tosa bebê..."
                      value={pet.specialCare}
                      onChange={(e) => updatePet(pet.id, { specialCare: e.target.value })}
                    />
                  </div>

                  <div className="field--full" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <input
                      id={`pet-solo-${pet.id}`}
                      type="checkbox"
                      checked={pet.soloRideRequired}
                      onChange={(e) => updatePet(pet.id, { soloRideRequired: e.target.checked })}
                    />
                    <label htmlFor={`pet-solo-${pet.id}`} style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                      Se usar TaxiDog, prefiro viagem individual (não dividir o veículo com outros pets)
                    </label>
                  </div>
                </div>
              ))}
            </section>

            {/* Section 3: Optional Interest */}
            <section className="surface-card form-grid">
              <div className="field--full">
                <h2 style={{ fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={18} color="var(--brand-primary)" />
                  3. Interesse em TaxiDog ou Pacotes (opcional)
                </h2>
              </div>

              <div className="field--full" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  id="intake-taxi"
                  type="checkbox"
                  checked={wantsTaxiDog}
                  onChange={(e) => setWantsTaxiDog(e.target.checked)}
                />
                <label htmlFor="intake-taxi" style={{ fontWeight: 600 }}>
                  Tenho interesse no serviço TaxiDog (leva e traz em Sorocaba)
                </label>
              </div>

              {info.plans.length > 0 ? (
                <div className="field field--full">
                  <label htmlFor="intake-plan" className="field__label">
                    Quer conhecer algum pacote mensal / quinzenal?
                  </label>
                  <select
                    id="intake-plan"
                    className="select"
                    value={interestedPlanName}
                    onChange={(e) => setInterestedPlanName(e.target.value)}
                  >
                    <option value="">Atendimento avulso / Quero conversar antes</option>
                    {info.plans.map((pl) => (
                      <option key={pl.id} value={pl.name}>
                        {pl.name} — {formatBrl(pl.priceCents)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </section>

            {errorMsg ? (
              <div role="alert" className="alert-banner alert-banner--error" style={{ fontWeight: 700 }}>
                {errorMsg}
              </div>
            ) : null}

            <button
              type="submit"
              className="btn btn--primary"
              style={{ minHeight: 52, fontSize: '1rem' }}
              disabled={submitting}
            >
              <CheckCircle2 size={20} />
              {submitting ? 'Enviando Passaporte...' : 'Enviar Passaporte para a SpacePet'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
