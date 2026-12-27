import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Fuel,
  MessageCircle,
  Navigation,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiRequest, dispatchWhatsapp, type RouteOptimizeResponse } from '../lib/api';
import {
  buildStopsFromAppointments,
  buildWazeStopUrl,
  optimizeTaxiDogRoutes,
} from '../../shared/routeOptimizer';
import type { PlannedStop } from '../../shared/types';

const WAVE_COLORS = ['#125b8c', '#057a55', '#c96a04', '#2563eb'];

export function RotasPage() {
  const { data, selectedDate, setSelectedDate, refresh, notifyToast } = useWorkspace();

  const [routeData, setRouteData] = useState<RouteOptimizeResponse | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [includeCompleted, setIncludeCompleted] = useState(true);
  const [fuelPrice, setFuelPrice] = useState(6.19);
  const [kmPerLiter, setKmPerLiter] = useState(10.5);
  const [maxCapacity, setMaxCapacity] = useState(4);
  const [selectedWaveIdx, setSelectedWaveIdx] = useState<number>(0); // 0 = show all waves

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (data?.settings) {
      setFuelPrice(data.settings.fuelPriceBrl);
      setKmPerLiter(data.settings.vehicleKmPerLiter);
      setMaxCapacity(data.settings.vehicleMaxCapacity);
    }
  }, [data?.settings]);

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
    };
  }, [data?.settings.baseLat, data?.settings.baseLng]);

  // Render Base, Stops, and Street Polylines whenever routeData or selectedWaveIdx updates
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || !routeData) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [
      [routeData.base.lat, routeData.base.lng],
    ];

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

    visibleWaves.forEach((wave, idx) => {
      const color = WAVE_COLORS[(wave.waveIndex - 1) % WAVE_COLORS.length];
      if (wave.geometry && wave.geometry.length >= 2) {
        L.polyline(wave.geometry, {
          color,
          weight: 4.5,
          opacity: 0.85,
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
        L.marker([stop.lat, stop.lng], { icon: pinIcon })
          .bindPopup(
            `<strong>${stop.petName}</strong> (${stop.kind === 'pickup' ? 'Buscar' : 'Entregar'})<br/>` +
              `ETA: ${stop.etaTime} · ${stop.neighborhood}<br/>${stop.address}`
          )
          .addTo(group);
      });
      void idx;
    });

    if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 15 });
    } else {
      map.setView([routeData.base.lat, routeData.base.lng], 13);
    }
  }, [routeData, selectedWaveIdx]);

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

  const plan = routeData?.plan;

  return (
    <div>
      {/* Header Banner */}
      <div
        className="hero-banner"
        style={{ marginBottom: 18 }}
        aria-labelledby="routes-page-heading"
      >
        <div>
          <h1 id="routes-page-heading" tabIndex={-1} className="hero-banner__title">
            Órbita TaxiDog &amp; Decisão Logística
          </h1>
          <p className="hero-banner__lead">
            Solver VRPTW com janelas de horário, capacidade do veículo, tempo máximo a bordo e
            isolamento de pets reativos — comparando Rota Única vs. Trajeto Combinado com
            navegação direta no Waze e Google Maps.
          </p>

          {plan ? (
            <div className="hero-banner__metrics">
              <div className="hero-stat">
                <div className="hero-stat__value">{plan.combinedMetrics.distanceKm} km</div>
                <div className="hero-stat__label">Percurso otimizado</div>
              </div>
              <div className="hero-stat">
                <div className="hero-stat__value">{plan.combinedMetrics.driveMinutes} min</div>
                <div className="hero-stat__label">Tempo de direção</div>
              </div>
              <div className="hero-stat">
                <div className="hero-stat__value">R$ {plan.combinedMetrics.totalCostBrl.toFixed(2)}</div>
                <div className="hero-stat__label">
                  Custo ({plan.combinedMetrics.fuelLiters} L + desgaste)
                </div>
              </div>
              <div className="hero-stat">
                <div className="hero-stat__value">-{plan.savingsPercent}%</div>
                <div className="hero-stat__label">Economia vs. viagens únicas</div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="hero-banner__art-wrap">
          <img
            src="/brand/taxidog-van.webp"
            alt="Van espacial TaxiDog com pug motorista e gatinha na janela"
            className="hero-banner__art"
          />
        </div>
      </div>

      {/* Controls Bar */}
      <div
        className="surface-card"
        style={{
          padding: 14,
          marginBottom: 18,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'flex-end',
        }}
      >
        <label className="field" style={{ minWidth: 145 }}>
          <span className="field__label">Data da Operação</span>
          <input
            type="date"
            className="input"
            style={{ minHeight: 40 }}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </label>

        <label className="field" style={{ width: 125 }}>
          <span className="field__label">Gasolina (R$/L)</span>
          <input
            type="number"
            step="0.05"
            className="input"
            style={{ minHeight: 40 }}
            value={fuelPrice}
            onChange={(e) => setFuelPrice(Number(e.target.value))}
          />
        </label>

        <label className="field" style={{ width: 120 }}>
          <span className="field__label">Consumo (km/L)</span>
          <input
            type="number"
            step="0.5"
            className="input"
            style={{ minHeight: 40 }}
            value={kmPerLiter}
            onChange={(e) => setKmPerLiter(Number(e.target.value))}
          />
        </label>

        <label className="field" style={{ width: 125 }}>
          <span className="field__label">Vagas no Carro</span>
          <select
            className="select"
            style={{ minHeight: 40 }}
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
            fontSize: '0.85rem',
            fontWeight: 700,
            paddingBottom: 10,
          }}
        >
          <input
            type="checkbox"
            checked={includeCompleted}
            onChange={(e) => setIncludeCompleted(e.target.checked)}
          />
          Incluir paradas já concluídas
        </label>

        <button
          type="button"
          id="btn-reoptimize-routes"
          className="btn btn--primary btn--sm"
          style={{ marginLeft: 'auto', minHeight: 40 }}
          onClick={computeRoutes}
          disabled={loadingPlan}
        >
          <RefreshCw size={15} />
          {loadingPlan ? 'Calculando...' : 'Recalcular Órbita'}
        </button>
      </div>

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
                  >
                    Onda {w.waveIndex} ({w.stops.length})
                  </button>
                ))}
              </div>

              <span className="badge badge--cyan">
                {plan?.matrixSource === 'osrm_live'
                  ? 'Matriz Viária Real (OSRM)'
                  : 'Malha Urbana Sorocaba'}
              </span>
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
                    <td>Limite bem-estar: 45 min</td>
                  </tr>
                </tbody>
              </table>
            </section>
          ) : null}
        </div>

        {/* Right: Step-by-Step Driver Wave Cards (Android Ready!) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
            </div>
          ) : (
            plan.waves.map((wave) => (
              <section key={wave.waveIndex} className="surface-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 10,
                    marginBottom: 12,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
                  {wave.stops.map((stop) => (
                    <div
                      key={stop.id}
                      style={{
                        background: 'var(--bg-subtle)',
                        borderRadius: 'var(--radius-md)',
                        padding: 12,
                        opacity: stop.completed ? 0.68 : 1,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className={`badge ${
                              stop.kind === 'pickup' ? 'badge--primary' : 'badge--mint'
                            }`}
                          >
                            #{wave.waveIndex}.{stop.sequenceInWave} ·{' '}
                            {stop.kind === 'pickup' ? 'BUSCAR' : 'ENTREGAR'}
                          </span>
                          <strong>{stop.petName}</strong>
                          <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                            ({stop.neighborhood})
                          </span>
                        </div>
                        <strong className="tabular" style={{ fontSize: '0.9rem' }}>
                          ETA {stop.etaTime}
                        </strong>
                      </div>

                      <div style={{ fontSize: '0.81rem', color: 'var(--ink-secondary)' }}>
                        {stop.address} · Tutor: {stop.tutorName} · +{stop.legDistanceKm} km (
                        {stop.onboardMinutes} min a bordo)
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <a
                          href={buildWazeStopUrl(stop.lat, stop.lng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn--secondary btn--sm"
                        >
                          Waze Ao Vivo
                        </a>

                        <button
                          type="button"
                          className="btn btn--whatsapp btn--sm"
                          onClick={() => handleNotifyArriving(stop)}
                        >
                          <MessageCircle size={14} />
                          Avisar Chegada
                        </button>

                        {!stop.completed ? (
                          <button
                            type="button"
                            className="btn btn--soft btn--sm"
                            onClick={() => handleMarkStopDone(stop)}
                          >
                            <CheckCircle2 size={14} />
                            {stop.kind === 'pickup' ? 'Coletado' : 'Entregue'}
                          </button>
                        ) : (
                          <span className="badge badge--mint">Concluído</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
