import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Crosshair,
  ExternalLink,
  Fuel,
  MapPin,
  Maximize2,
  MessageCircle,
  Navigation,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  Truck,
  Wallet,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { PetAvatar } from '../components/PetAvatar';
import { apiRequest, dispatchWhatsapp, type RouteOptimizeResponse } from '../lib/api';
import {
  buildStopsFromAppointments,
  buildWazeStopUrl,
  optimizeTaxiDogRoutes,
} from '../../shared/routeOptimizer';
import { formatBrl, type Appointment, type PlannedStop } from '../../shared/types';

const WAVE_COLORS = ['#0284c7', '#059669', '#d97706', '#2563eb'];

function shiftDateIso(iso: string, deltaDays: number): string {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : new Date().toISOString().slice(0, 10);
  const [y, m, d] = safe.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function buildStopGoogleMapsUrl(lat: number, lng: number, address: string): string {
  const dest = lat && lng ? `${lat},${lng}` : address;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

function trafficLabelPt(profile?: 'normal' | 'moderado' | 'pico_urbano'): string {
  if (profile === 'pico_urbano') return 'Pico urbano';
  if (profile === 'moderado') return 'Moderado';
  return 'Fluido';
}

function strategyLabelPt(strategy?: 'trajeto_combinado' | 'rota_unica' | 'hibrido_com_solo'): string {
  if (strategy === 'hibrido_com_solo') return 'Híbrido c/ Solo';
  if (strategy === 'rota_unica') return 'Rota Única';
  return 'Trajeto Combinado';
}

export function RotasPage() {
  const {
    data,
    selectedDate,
    setSelectedDate,
    refresh,
    notifyToast,
    openNewMission,
    openMissionDetail,
  } = useWorkspace();

  const [routeData, setRouteData] = useState<RouteOptimizeResponse | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [includeCompleted, setIncludeCompleted] = useState(true);
  const [fuelPrice, setFuelPrice] = useState(6.19);
  const [kmPerLiter, setKmPerLiter] = useState(10.5);
  const [maxCapacity, setMaxCapacity] = useState(4);
  const [selectedWaveIdx, setSelectedWaveIdx] = useState<number>(0); // 0 = show all waves
  const [stopFilter, setStopFilter] = useState<'todas' | 'pendentes' | 'coletas' | 'entregas'>(
    'todas'
  );
  const [activeStopId, setActiveStopId] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());
  const boundsPointsRef = useRef<L.LatLngExpression[]>([]);

  useEffect(() => {
    if (data?.settings) {
      setFuelPrice(data.settings.fuelPriceBrl);
      setKmPerLiter(data.settings.vehicleKmPerLiter);
      setMaxCapacity(data.settings.vehicleMaxCapacity);
    }
  }, [data?.settings]);

  const apptById = useMemo(() => {
    const map = new Map<string, Appointment>();
    for (const appt of data?.appointments || []) {
      map.set(appt.id, appt);
    }
    return map;
  }, [data?.appointments]);

  const computeRoutes = useCallback(async () => {
    if (!data) return;
    setLoadingPlan(true);
    try {
      const { data: res } = await apiRequest<RouteOptimizeResponse>(
        'POST',
        '/api/routes/optimize',
        {
          date: selectedDate,
          includeCompleted,
          fuelPriceBrl: fuelPrice,
          kmPerLiter,
          maxCapacity,
        }
      );
      if (res) {
        setRouteData(res);
      }
    } catch {
      // Offline local solver fallback!
      let stops = buildStopsFromAppointments(data.appointments);
      if (!includeCompleted) stops = stops.filter((s) => !s.completed);
      const base = {
        name: data.settings.shopName,
        address: data.settings.baseAddress,
        lat: data.settings.baseLat,
        lng: data.settings.baseLng,
      };
      const plan = optimizeTaxiDogRoutes(selectedDate, base, stops, {
        maxCapacity,
        maxPetMinutesOnboard: data.settings.maxPetMinutesOnboard || 45,
        kmPerLiter,
        fuelPriceBrl: fuelPrice,
        wearBrlPerKm: data.settings.vehicleWearBrlPerKm || 0.48,
      });
      setRouteData({ base, stops, plan });
    } finally {
      setLoadingPlan(false);
    }
  }, [data, selectedDate, includeCompleted, fuelPrice, kmPerLiter, maxCapacity]);

  useEffect(() => {
    void computeRoutes();
  }, [computeRoutes]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    const baseLat = data?.settings.baseLat ?? -23.5062;
    const baseLng = data?.settings.baseLng ?? -47.4608;

    const map = L.map(mapContainerRef.current, {
      center: [baseLat, baseLng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
      markerMapRef.current.clear();
    };
  }, [data?.settings.baseLat, data?.settings.baseLng]);

  // Render Base, Stops, and Street Polylines whenever routeData or selectedWaveIdx updates
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || !routeData) return;

    group.clearLayers();
    markerMapRef.current.clear();
    const boundsPoints: L.LatLngExpression[] = [[routeData.base.lat, routeData.base.lng]];

    // Base SpacePet Station Marker
    const baseIcon = L.divIcon({
      className: 'spacepet-pin spacepet-pin--base',
      html: '🚀',
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });
    L.marker([routeData.base.lat, routeData.base.lng], { icon: baseIcon })
      .bindPopup(`<strong>${routeData.base.name}</strong><br/>${routeData.base.address}`)
      .addTo(group);

    const visibleWaves =
      selectedWaveIdx === 0
        ? routeData.plan.waves
        : routeData.plan.waves.filter((w) => w.waveIndex === selectedWaveIdx);

    visibleWaves.forEach((wave) => {
      const color = WAVE_COLORS[(wave.waveIndex - 1) % WAVE_COLORS.length];
      if (wave.geometry && wave.geometry.length >= 2) {
        L.polyline(wave.geometry, {
          color,
          weight: 4.5,
          opacity: 0.88,
          dashArray: wave.mode === 'dedicada_solo' ? '8, 8' : undefined,
        }).addTo(group);
      }

      wave.stops.forEach((stop) => {
        boundsPoints.push([stop.lat, stop.lng]);
        const variantClass = stop.soloRideRequired
          ? 'spacepet-pin--solo'
          : stop.kind === 'dropoff'
            ? 'spacepet-pin--dropoff'
            : 'spacepet-pin--pickup';
        const pinIcon = L.divIcon({
          className: `spacepet-pin ${variantClass}`,
          html: `${wave.waveIndex}.${stop.sequenceInWave}`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });
        const marker = L.marker([stop.lat, stop.lng], { icon: pinIcon })
          .bindPopup(
            `<strong>${stop.petName}</strong> (${stop.kind === 'pickup' ? 'Buscar' : 'Entregar'})<br/>` +
              `ETA: ${stop.etaTime} · Janela ${stop.windowStart}–${stop.windowEnd}<br/>` +
              `${stop.neighborhood} — ${stop.address}`
          )
          .addTo(group);
        marker.on('click', () => {
          setActiveStopId(stop.id);
        });
        markerMapRef.current.set(stop.id, marker);
      });
    });

    boundsPointsRef.current = boundsPoints;
    if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 15 });
    } else {
      map.setView([routeData.base.lat, routeData.base.lng], 13);
    }
  }, [routeData, selectedWaveIdx]);

  const focusStopOnMap = (stop: PlannedStop) => {
    setActiveStopId(stop.id);
    const map = mapInstanceRef.current;
    const marker = markerMapRef.current.get(stop.id);
    if (map) {
      map.flyTo([stop.lat, stop.lng], 16, { duration: 0.45 });
    }
    if (marker) {
      marker.openPopup();
    }
  };

  const resetMapBounds = () => {
    const map = mapInstanceRef.current;
    const pts = boundsPointsRef.current;
    if (!map || pts.length === 0) return;
    if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 15 });
    } else if (routeData) {
      map.setView([routeData.base.lat, routeData.base.lng], 13);
    }
  };

  const handleMarkStopDone = async (stop: PlannedStop) => {
    const nextStatus = stop.kind === 'pickup' ? 'checkin' : 'entregue';
    try {
      const { queuedOffline } = await apiRequest(
        'PATCH',
        `/api/appointments/${stop.appointmentId}/status`,
        { status: nextStatus },
        { allowOfflineQueue: true }
      );
      await refresh(true);
      await computeRoutes();
      notifyToast(
        queuedOffline
          ? 'Check-in do TaxiDog salvo offline!'
          : `${stop.petName}: ${stop.kind === 'pickup' ? 'chegou na estação' : 'entregue em casa'}!`
      );
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const handleNotifyArriving = async (stop: PlannedStop) => {
    if (!stop.tutorPhone) return;
    const actionWord = stop.kind === 'pickup' ? 'buscar' : 'entregar';
    const text =
      `🚐✨ Oi, ${stop.tutorName.split(' ')[0]}! O *TaxiDog SpacePet* está em rota para *${actionWord} ${stop.petName}* aí no *${stop.neighborhood}*!\n\n` +
      `⏱️ *Previsão de chegada (ETA):* ~${stop.etaTime}\n` +
      `📍 ${stop.address}`;
    await dispatchWhatsapp({
      phone: stop.tutorPhone,
      messageText: text,
      templateKind: 'taxidog_saindo',
      petId: stop.petId,
      appointmentId: stop.appointmentId,
    });
  };

  const handleCopyAddress = async (stop: PlannedStop) => {
    const full = `${stop.address} - ${stop.neighborhood}, Sorocaba - SP`;
    try {
      await navigator.clipboard.writeText(full);
      notifyToast(`Endereço de ${stop.petName} copiado!`);
    } catch {
      notifyToast(full);
    }
  };

  const plan = routeData?.plan;

  const routeMetrics = useMemo(() => {
    const allStops = (plan?.waves || []).flatMap((w) => w.stops);
    const totalStopsCount = allStops.length;
    const completedStopsCount = allStops.filter((s) => s.completed).length;
    const pendingStopsCount = totalStopsCount - completedStopsCount;
    const pickupCount = allStops.filter((s) => s.kind === 'pickup').length;
    const dropoffCount = allStops.filter((s) => s.kind === 'dropoff').length;
    const soloCount = allStops.filter((s) => s.soloRideRequired).length;
    const readyToBoardCount = allStops.filter((s) => {
      if (s.kind !== 'dropoff' || s.completed) return false;
      return apptById.get(s.appointmentId)?.status === 'pronto';
    }).length;
    const stopsPct =
      totalStopsCount > 0 ? Math.round((completedStopsCount / totalStopsCount) * 100) : 0;

    const taxiRevenueCents = (data?.appointments || [])
      .filter((a) => a.status !== 'cancelado' && a.taxiMode !== 'nenhum')
      .reduce((sum, a) => sum + (a.taxiFeeCents || 0), 0);
    const routeCostCents = Math.round((plan?.combinedMetrics.totalCostBrl || 0) * 100);
    const netResultCents = taxiRevenueCents - routeCostCents;

    return {
      totalStopsCount,
      completedStopsCount,
      pendingStopsCount,
      pickupCount,
      dropoffCount,
      soloCount,
      readyToBoardCount,
      stopsPct,
      taxiRevenueCents,
      routeCostCents,
      netResultCents,
    };
  }, [plan, apptById, data?.appointments]);

  const neighborhoodOpportunity = useMemo(() => {
    return (data?.smartSuggestions || []).find((s) => s.kind === 'vizinhanca_rota') || null;
  }, [data?.smartSuggestions]);

  const buildDriverManifest = (): string => {
    if (!plan || plan.waves.length === 0) return '';
    const dateBr = `${selectedDate.slice(8, 10)}/${selectedDate.slice(5, 7)}/${selectedDate.slice(0, 4)}`;
    const lines: string[] = [
      `🚐 *ROTEIRO TAXIDOG · SPACEPET (${dateBr})*`,
      `Percurso: ${plan.combinedMetrics.distanceKm} km · ${plan.combinedMetrics.driveMinutes} min · Custo est.: R$ ${plan.combinedMetrics.totalCostBrl.toFixed(2)}`,
      '',
    ];
    for (const wave of plan.waves) {
      lines.push(
        `*${wave.label}* (${wave.departureFromBase} → ${wave.returnToBase}${wave.mode === 'dedicada_solo' ? ' · VIAGEM SOLO' : ''})`
      );
      for (const stop of wave.stops) {
        const tag = stop.kind === 'pickup' ? 'BUSCAR' : 'ENTREGAR';
        const solo = stop.soloRideRequired ? ' [SOLO]' : '';
        const done = stop.completed ? ' ✅' : '';
        lines.push(
          `${wave.waveIndex}.${stop.sequenceInWave} [${tag}] ${stop.petName}${solo} (${stop.neighborhood}) · ETA ${stop.etaTime}${done}\n   ${stop.address} · Tutor: ${stop.tutorName}`
        );
      }
      if (wave.googleMapsUrl) {
        lines.push(`🗺️ Maps: ${wave.googleMapsUrl}`);
      }
      lines.push('');
    }
    return lines.join('\n').trim();
  };

  const handleCopyManifest = async () => {
    const manifest = buildDriverManifest();
    if (!manifest) {
      notifyToast('Sem paradas para gerar roteiro nesta data.');
      return;
    }
    try {
      await navigator.clipboard.writeText(manifest);
      notifyToast('Roteiro completo do motorista copiado!');
    } catch {
      notifyToast('Não foi possível copiar automaticamente.');
    }
  };

  const handleSendManifestWhatsapp = async () => {
    const manifest = buildDriverManifest();
    if (!manifest) {
      notifyToast('Sem paradas para enviar nesta data.');
      return;
    }
    const phone = data?.settings.whatsappBusinessPhone || '5515997415680';
    await dispatchWhatsapp({
      phone,
      messageText: manifest,
      templateKind: 'taxidog_manifesto',
    });
  };

  const filteredWaves = useMemo(() => {
    if (!plan) return [];
    const baseWaves =
      selectedWaveIdx === 0
        ? plan.waves
        : plan.waves.filter((w) => w.waveIndex === selectedWaveIdx);

    return baseWaves
      .map((wave) => {
        const stops = wave.stops.filter((stop) => {
          if (stopFilter === 'pendentes') return !stop.completed;
          if (stopFilter === 'coletas') return stop.kind === 'pickup';
          if (stopFilter === 'entregas') return stop.kind === 'dropoff';
          return true;
        });
        return { ...wave, stops };
      })
      .filter((w) => w.stops.length > 0);
  }, [plan, selectedWaveIdx, stopFilter]);

  return (
    <div>
      {/* Upgraded Hero Banner */}
      <section className="hero-banner" aria-labelledby="routes-page-heading">
        <div className="hero-banner__main">
          <div className="hero-banner__eyebrow">
            <span className="hero-pill hero-pill--live">
              <span className="hero-pill--live-dot" aria-hidden="true" />
              {plan?.matrixSource === 'osrm_live'
                ? 'Matriz Viária Real (OSRM)'
                : 'Malha Urbana Sorocaba'}
            </span>
            <span className={`hero-pill ${plan?.trafficProfile === 'pico_urbano' ? 'hero-pill--amber' : ''}`}>
              <Clock size={12} /> Trânsito: {trafficLabelPt(plan?.trafficProfile)}
            </span>
            <span className="hero-pill">
              <Truck size={12} /> {maxCapacity} caixas · máx. {data?.settings.maxPetMinutesOnboard || 45} min a bordo
            </span>
            {routeMetrics.readyToBoardCount > 0 ? (
              <span className="hero-pill hero-pill--coral">
                <Sparkles size={12} /> {routeMetrics.readyToBoardCount} pronto{routeMetrics.readyToBoardCount === 1 ? '' : 's'} p/ embarque
              </span>
            ) : null}
          </div>

          <div>
            <h1 id="routes-page-heading" tabIndex={-1} className="hero-banner__title">
              Órbita TaxiDog &amp; Decisão Logística
            </h1>
            <p className="hero-banner__lead">
              Solver VRPTW com janelas de horário, capacidade do veículo, tempo máximo a bordo e
              isolamento de pets reativos — comparando Rota Única vs. Trajeto Combinado com
              navegação direta no Waze e Google Maps.
            </p>
          </div>

          <div className="hero-progress">
            <div className="hero-progress__meta">
              <span>
                Progresso da rota: {routeMetrics.completedStopsCount}/{routeMetrics.totalStopsCount}{' '}
                paradas ({routeMetrics.stopsPct}%)
              </span>
              <span>
                {routeMetrics.pickupCount} coleta{routeMetrics.pickupCount === 1 ? '' : 's'} ·{' '}
                {routeMetrics.dropoffCount} entrega{routeMetrics.dropoffCount === 1 ? '' : 's'}
                {routeMetrics.soloCount > 0 ? ` · ${routeMetrics.soloCount} solo` : ''}
              </span>
            </div>
            <div className="hero-progress__track" aria-hidden="true">
              <div
                className="hero-progress__fill"
                style={{ width: `${routeMetrics.stopsPct}%` }}
              />
            </div>
          </div>

          <div className="hero-banner__actions">
            <button
              type="button"
              className="hero-btn hero-btn--primary"
              onClick={() => openNewMission({ scheduledDate: selectedDate, taxiMode: 'leva_e_traz' })}
            >
              <Plus size={14} strokeWidth={2.6} /> Nova Corrida TaxiDog
            </button>
            <button
              type="button"
              className="hero-btn"
              onClick={() => void handleCopyManifest()}
              disabled={!plan || plan.waves.length === 0}
            >
              <Copy size={14} /> Copiar Roteiro
            </button>
            <button
              type="button"
              className="hero-btn"
              onClick={() => void handleSendManifestWhatsapp()}
              disabled={!plan || plan.waves.length === 0}
            >
              <MessageCircle size={14} /> Enviar p/ Motorista
            </button>
          </div>

          {plan ? (
            <div className="hero-banner__metrics--grid">
              <div className="hero-stat">
                <span className="hero-stat__head">
                  <span>Paradas do dia</span>
                  <MapPin size={13} />
                </span>
                <span className="hero-stat__value">{routeMetrics.totalStopsCount}</span>
                <span className="hero-stat__sub">
                  {routeMetrics.pendingStopsCount} pendentes · {plan.waves.length} onda(s)
                </span>
              </div>

              <div className="hero-stat">
                <span className="hero-stat__head">
                  <span>Percurso otimizado</span>
                  <Navigation size={13} />
                </span>
                <span className="hero-stat__value">{plan.combinedMetrics.distanceKm} km</span>
                <span className="hero-stat__sub">
                  vs. {plan.singleTripMetrics.distanceKm} km individual
                </span>
              </div>

              <div className="hero-stat">
                <span className="hero-stat__head">
                  <span>Tempo de direção</span>
                  <Clock size={13} />
                </span>
                <span className="hero-stat__value">{plan.combinedMetrics.driveMinutes} min</span>
                <span className="hero-stat__sub">
                  Máx. a bordo: {plan.combinedMetrics.maxOnboardMinutes} min
                </span>
              </div>

              <div className="hero-stat">
                <span className="hero-stat__head">
                  <span>Custo da rota</span>
                  <Fuel size={13} />
                </span>
                <span className="hero-stat__value">
                  R$ {plan.combinedMetrics.totalCostBrl.toFixed(2)}
                </span>
                <span className="hero-stat__sub">
                  {plan.combinedMetrics.fuelLiters} L + desgaste
                </span>
              </div>

              <div className="hero-stat hero-stat--highlight-mint">
                <span className="hero-stat__head">
                  <span>Economia VRPTW</span>
                  <TrendingDown size={13} />
                </span>
                <span className="hero-stat__value">-{plan.savingsPercent}%</span>
                <span className="hero-stat__sub">
                  Poupa R$ {plan.savingsBrl.toFixed(2)} · -{plan.savingsKm} km
                </span>
              </div>

              <div
                className={`hero-stat ${routeMetrics.netResultCents >= 0 ? 'hero-stat--highlight-mint' : 'hero-stat--highlight-amber'}`}
              >
                <span className="hero-stat__head">
                  <span>Saldo TaxiDog</span>
                  <Wallet size={13} />
                </span>
                <span className="hero-stat__value">
                  {formatBrl(routeMetrics.netResultCents)}
                </span>
                <span className="hero-stat__sub">
                  Taxas: {formatBrl(routeMetrics.taxiRevenueCents)} no dia
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="hero-banner__art-wrap">
          <div className="hero-banner__showcase">
            <img
              src="/brand/taxidog-van.webp"
              alt="Van espacial TaxiDog com pug motorista e gatinha na janela"
              className="hero-banner__art"
            />
            <div className="hero-banner__showcase-badge">
              <span>Estratégia</span>
              <strong>{strategyLabelPt(plan?.recommendedStrategy)}</strong>
            </div>
          </div>
        </div>
      </section>

      {/* Controls Bar with Quick Day Switcher */}
      <div
        className="surface-card"
        style={{
          padding: 16,
          marginBottom: 16,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <div className="field" style={{ gridColumn: 'span 2', minWidth: 0 }}>
          <span className="field__label">Data da Operação</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="date"
              className="input"
              style={{ flex: '1 1 150px' }}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
            <div className="route-date-nav">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                title="Dia anterior"
                aria-label="Dia anterior"
                onClick={() => setSelectedDate(shiftDateIso(selectedDate, -1))}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => setSelectedDate(data?.todayIso || selectedDate)}
              >
                <Calendar size={13} /> Hoje
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                title="Dia seguinte"
                aria-label="Dia seguinte"
                onClick={() => setSelectedDate(shiftDateIso(selectedDate, 1))}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>

        <label className="field">
          <span className="field__label">Gasolina (R$/L)</span>
          <input
            type="number"
            step="0.05"
            className="input"
            value={fuelPrice}
            onChange={(e) => setFuelPrice(Number(e.target.value))}
          />
        </label>

        <label className="field">
          <span className="field__label">Consumo (km/L)</span>
          <input
            type="number"
            step="0.5"
            className="input"
            value={kmPerLiter}
            onChange={(e) => setKmPerLiter(Number(e.target.value))}
          />
        </label>

        <label className="field">
          <span className="field__label">Vagas no Carro</span>
          <select
            className="select"
            value={maxCapacity}
            onChange={(e) => setMaxCapacity(Number(e.target.value))}
          >
            <option value={2}>2 caixas</option>
            <option value={3}>3 caixas</option>
            <option value={4}>4 caixas</option>
            <option value={6}>6 caixas (Van)</option>
          </select>
        </label>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: '0.84rem',
            fontWeight: 700,
            minHeight: 46,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={includeCompleted}
            onChange={(e) => setIncludeCompleted(e.target.checked)}
          />
          Incluir concluídas
        </label>

        <button
          type="button"
          id="btn-reoptimize-routes"
          className="btn btn--primary"
          style={{ minHeight: 46, width: '100%' }}
          onClick={computeRoutes}
          disabled={loadingPlan}
        >
          <RefreshCw size={15} />
          {loadingPlan ? 'Calculando...' : 'Recalcular Órbita'}
        </button>
      </div>

      {/* Neighborhood Piggyback Opportunity Banner */}
      {neighborhoodOpportunity ? (
        <div className="route-opportunity-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <Sparkles size={19} color="#059669" style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ fontSize: '0.9rem', display: 'block' }}>
                Oportunidade de carona na rota: {neighborhoodOpportunity.title}
              </strong>
              <span style={{ fontSize: '0.81rem', color: 'var(--ink-secondary)' }}>
                {neighborhoodOpportunity.description} ·{' '}
                <strong>{neighborhoodOpportunity.impactLabel}</strong>
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {neighborhoodOpportunity.whatsappMessage && neighborhoodOpportunity.tutorPhone ? (
              <button
                type="button"
                className="btn btn--whatsapp btn--sm"
                onClick={() =>
                  void dispatchWhatsapp({
                    phone: neighborhoodOpportunity.tutorPhone!,
                    messageText: neighborhoodOpportunity.whatsappMessage!,
                    templateKind: neighborhoodOpportunity.kind,
                    tutorId: neighborhoodOpportunity.tutorId,
                    petId: neighborhoodOpportunity.petId,
                  })
                }
              >
                <MessageCircle size={14} /> Convidar no WhatsApp
              </button>
            ) : null}
            {neighborhoodOpportunity.petId ? (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() =>
                  openNewMission({
                    petId: neighborhoodOpportunity.petId,
                    scheduledDate: neighborhoodOpportunity.suggestedDate || selectedDate,
                    scheduledTime: neighborhoodOpportunity.suggestedTime || '13:30',
                    taxiMode: 'leva_e_traz',
                  })
                }
              >
                <Plus size={14} /> Encaixar na Van
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Split Map + Logistics Decision & Waves */}
      <div className="routes-layout">
        {/* Left: Interactive Map + Decision Comparison Table */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="surface-card" style={{ padding: 14 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                marginBottom: 10,
              }}
            >
              <div className="chip-scroll">
                <button
                  type="button"
                  onClick={() => setSelectedWaveIdx(0)}
                  className={`filter-chip ${selectedWaveIdx === 0 ? 'filter-chip--active' : ''}`}
                >
                  Todas as Ondas ({plan?.waves.length || 0})
                </button>
                {(plan?.waves || []).map((w) => (
                  <button
                    key={w.waveIndex}
                    type="button"
                    onClick={() => setSelectedWaveIdx(w.waveIndex)}
                    className={`filter-chip ${
                      selectedWaveIdx === w.waveIndex ? 'filter-chip--active' : ''
                    }`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <span
                      className="route-color-dot"
                      style={{ background: WAVE_COLORS[(w.waveIndex - 1) % WAVE_COLORS.length] }}
                    />
                    Onda {w.waveIndex} ({w.stops.length})
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={resetMapBounds}
                  title="Voltar visão geral da rota"
                >
                  <Maximize2 size={13} /> Enquadrar Rota
                </button>
                <span className="badge badge--cyan">
                  {plan?.matrixSource === 'osrm_live'
                    ? 'Matriz Viária Real (OSRM)'
                    : 'Malha Urbana Sorocaba'}
                </span>
              </div>
            </div>

            <div ref={mapContainerRef} className="map-frame" />
          </div>

          {/* Decision Engine Comparison Matrix */}
          {plan ? (
            <section className="surface-card" aria-label="Veredito de Decisão Logística">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Compass size={19} color="var(--brand-primary)" />
                <h2 style={{ fontSize: '1.08rem' }}>{plan.verdictTitle}</h2>
              </div>
              <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
                {plan.verdictSummary}
              </p>

              <table className="compare-table tabular">
                <thead>
                  <tr>
                    <th>Indicador</th>
                    <th>Trajeto Combinado / Híbrido</th>
                    <th>Rotas Únicas (1 a 1)</th>
                    <th>Ganho</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Saídas da Estação</td>
                    <td>
                      <strong>{plan.combinedMetrics.tripsCount} onda(s)</strong>
                    </td>
                    <td>{plan.singleTripMetrics.tripsCount} viagens</td>
                    <td>
                      {Math.max(
                        0,
                        plan.singleTripMetrics.tripsCount - plan.combinedMetrics.tripsCount
                      )}{' '}
                      saídas a menos
                    </td>
                  </tr>
                  <tr>
                    <td>Distância Total</td>
                    <td>
                      <strong>{plan.combinedMetrics.distanceKm} km</strong>
                    </td>
                    <td>{plan.singleTripMetrics.distanceKm} km</td>
                    <td style={{ color: 'var(--brand-mint)', fontWeight: 700 }}>
                      -{plan.savingsKm} km ({plan.savingsPercent}%)
                    </td>
                  </tr>
                  <tr>
                    <td>Tempo ao Volante</td>
                    <td>
                      <strong>{plan.combinedMetrics.driveMinutes} min</strong>
                    </td>
                    <td>{plan.singleTripMetrics.driveMinutes} min</td>
                    <td style={{ color: 'var(--brand-mint)', fontWeight: 700 }}>
                      -{plan.savingsMinutes} min
                    </td>
                  </tr>
                  <tr>
                    <td>Combustível + Custo</td>
                    <td>
                      <strong>
                        {plan.combinedMetrics.fuelLiters} L · R${' '}
                        {plan.combinedMetrics.totalCostBrl.toFixed(2)}
                      </strong>
                    </td>
                    <td>
                      {plan.singleTripMetrics.fuelLiters} L · R${' '}
                      {plan.singleTripMetrics.totalCostBrl.toFixed(2)}
                    </td>
                    <td style={{ color: 'var(--brand-mint)', fontWeight: 700 }}>
                      -R$ {plan.savingsBrl.toFixed(2)}
                    </td>
                  </tr>
                  <tr>
                    <td>Máx. Tempo do Pet a Bordo</td>
                    <td>
                      <strong>{plan.combinedMetrics.maxOnboardMinutes} min</strong>
                    </td>
                    <td>{plan.singleTripMetrics.maxOnboardMinutes} min</td>
                    <td>Limite bem-estar: {data?.settings.maxPetMinutesOnboard || 45} min</td>
                  </tr>
                </tbody>
              </table>
            </section>
          ) : null}
        </div>

        {/* Right: Step-by-Step Driver Wave Cards (Android Ready!) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {plan && plan.waves.length > 0 ? (
            <div className="chip-scroll" role="group" aria-label="Filtrar paradas do motorista">
              {(
                [
                  ['todas', `Todas (${routeMetrics.totalStopsCount})`],
                  ['pendentes', `Pendentes (${routeMetrics.pendingStopsCount})`],
                  ['coletas', `Coletas (${routeMetrics.pickupCount})`],
                  ['entregas', `Entregas (${routeMetrics.dropoffCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`filter-chip ${stopFilter === key ? 'filter-chip--active' : ''}`}
                  onClick={() => setStopFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          {!plan || plan.waves.length === 0 ? (
            <div className="surface-card empty-state">
              <img
                src="/brand/taxidog-van.webp"
                alt="Van TaxiDog SpacePet"
                className="empty-state__img"
              />
              <h2>Sem coletas ou entregas neste dia</h2>
              <p style={{ color: 'var(--ink-secondary)' }}>
                Ao agendar uma missão com TaxiDog, o solver monta as ondas ideais aqui.
              </p>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => openNewMission({ scheduledDate: selectedDate, taxiMode: 'leva_e_traz' })}
              >
                <Plus size={14} /> Agendar Corrida TaxiDog
              </button>
            </div>
          ) : filteredWaves.length === 0 ? (
            <div className="surface-card empty-state">
              <h2>Nenhuma parada neste filtro</h2>
              <p style={{ color: 'var(--ink-secondary)' }}>
                Ajuste o filtro acima para visualizar todas as paradas planejadas.
              </p>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setStopFilter('todas')}
              >
                Mostrar todas as paradas
              </button>
            </div>
          ) : (
            filteredWaves.map((wave) => {
              const waveColor = WAVE_COLORS[(wave.waveIndex - 1) % WAVE_COLORS.length];
              return (
                <section
                  key={wave.waveIndex}
                  className="surface-card route-wave-card"
                  style={{ borderTopColor: waveColor }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 10,
                      marginBottom: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="route-color-dot" style={{ background: waveColor }} />
                        <h2 style={{ fontSize: '1.05rem' }}>{wave.label}</h2>
                        {wave.mode === 'dedicada_solo' ? (
                          <span className="badge badge--amber">
                            <ShieldAlert size={12} /> Viagem Solo Segura
                          </span>
                        ) : (
                          <span className="badge badge--primary">
                            Pico: {wave.maxOccupancy}/{maxCapacity} caixas
                          </span>
                        )}
                      </div>
                      <div
                        className="tabular"
                        style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: 3 }}
                      >
                        Saída da base <strong>{wave.departureFromBase}</strong> → Retorno{' '}
                        <strong>{wave.returnToBase}</strong> · {wave.distanceKm} km ·{' '}
                        {wave.driveMinutes} min ·{' '}
                        <Fuel size={12} style={{ verticalAlign: '-1px' }} /> R${' '}
                        {wave.costBrl.toFixed(2)}
                      </div>
                    </div>

                    <a
                      href={wave.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn--primary btn--sm"
                    >
                      <Navigation size={14} />
                      Google Maps
                      <ExternalLink size={12} />
                    </a>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {wave.stops.map((stop) => {
                      const appt = apptById.get(stop.appointmentId);
                      const isReadyToBoard =
                        stop.kind === 'dropoff' && !stop.completed && appt?.status === 'pronto';
                      const isActive = activeStopId === stop.id;
                      const healthAlerts = appt?.petHealthAlerts || [];
                      const zeroPerfume = appt?.perfumeLevel === 0;

                      return (
                        <div
                          key={stop.id}
                          className={`route-stop-card ${isActive ? 'route-stop-card--active' : ''} ${stop.completed ? 'route-stop-card--completed' : ''}`}
                        >
                          <div className="route-stop-header">
                            <div className="route-stop-identity">
                              <PetAvatar
                                name={stop.petName}
                                photoUrl={appt?.petPhotoUrl}
                                avatarColor={appt?.petAvatarColor}
                                avatarConfig={appt?.petAvatarConfig}
                                size={38}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <span
                                    className={`badge ${
                                      stop.kind === 'pickup' ? 'badge--primary' : 'badge--mint'
                                    }`}
                                  >
                                    #{wave.waveIndex}.{stop.sequenceInWave} ·{' '}
                                    {stop.kind === 'pickup' ? 'BUSCAR' : 'ENTREGAR'}
                                  </span>
                                  <strong>{stop.petName}</strong>
                                  <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                                    ({stop.petSize} · {stop.neighborhood})
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                                  Janela {stop.windowStart}–{stop.windowEnd} ·{' '}
                                  <span style={{ color: stop.onTime ? 'var(--brand-mint)' : 'var(--brand-amber)', fontWeight: 700 }}>
                                    {stop.onTime ? 'No horário' : 'Janela justa'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <strong className="tabular" style={{ fontSize: '0.92rem' }}>
                              ETA {stop.etaTime}
                            </strong>
                          </div>

                          <div style={{ fontSize: '0.81rem', color: 'var(--ink-secondary)' }}>
                            {stop.address} · Tutor: <strong>{stop.tutorName}</strong> · +{stop.legDistanceKm} km (
                            {stop.onboardMinutes} min a bordo)
                          </div>

                          {isReadyToBoard || stop.soloRideRequired || zeroPerfume || healthAlerts.length > 0 ? (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {isReadyToBoard ? (
                                <span className="badge badge--mint">
                                  <Sparkles size={12} /> Pet pronto p/ embarque!
                                </span>
                              ) : null}
                              {stop.soloRideRequired ? (
                                <span className="badge badge--amber">
                                  <ShieldAlert size={12} /> Viagem Solo
                                </span>
                              ) : null}
                              {zeroPerfume ? (
                                <span className="badge badge--coral">🛡️ Zero Perfume</span>
                              ) : null}
                              {healthAlerts.slice(0, 2).map((alert, i) => (
                                <span key={i} className="badge badge--coral">
                                  <AlertTriangle size={11} /> {alert}
                                </span>
                              ))}
                            </div>
                          ) : null}

                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() => focusStopOnMap(stop)}
                            >
                              <Crosshair size={13} />
                              Mapa
                            </button>

                            <a
                              href={buildWazeStopUrl(stop.lat, stop.lng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn--secondary btn--sm"
                            >
                              Waze Ao Vivo
                            </a>

                            <a
                              href={buildStopGoogleMapsUrl(stop.lat, stop.lng, stop.address)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn--secondary btn--sm"
                            >
                              <Navigation size={13} />
                              Maps
                            </a>

                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() => void handleCopyAddress(stop)}
                              title="Copiar endereço completo"
                            >
                              <Copy size={13} />
                              Endereço
                            </button>

                            {appt ? (
                              <button
                                type="button"
                                className="btn btn--ghost btn--sm"
                                onClick={() => openMissionDetail(stop.appointmentId)}
                              >
                                Ver Missão
                              </button>
                            ) : null}

                            <button
                              type="button"
                              className="btn btn--whatsapp btn--sm"
                              onClick={() => void handleNotifyArriving(stop)}
                            >
                              <MessageCircle size={14} />
                              Avisar Chegada
                            </button>

                            {!stop.completed ? (
                              <button
                                type="button"
                                className="btn btn--soft btn--sm"
                                onClick={() => void handleMarkStopDone(stop)}
                              >
                                <CheckCircle2 size={14} />
                                {stop.kind === 'pickup' ? 'Coletado' : 'Entregue'}
                              </button>
                            ) : (
                              <span className="badge badge--mint">Concluído</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
