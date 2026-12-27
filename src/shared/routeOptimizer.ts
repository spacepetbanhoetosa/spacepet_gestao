import type {
  Appointment,
  PlannedStop,
  PlannedWave,
  RouteOptimizationResult,
  RouteStopInput,
  RouteStrategyMetrics,
} from './types';

export function buildStopsFromAppointments(appointments: Appointment[]): RouteStopInput[] {
  const stops: RouteStopInput[] = [];

  for (const appt of appointments) {
    if (appt.status === 'cancelado') continue;
    if (!appt.taxiMode || appt.taxiMode === 'nenhum') continue;
    if (typeof appt.tutorLat !== 'number' || typeof appt.tutorLng !== 'number') continue;

    const schedMin = parseTimeToMinutes(appt.scheduledTime);
    const endMin = parseTimeToMinutes(
      appt.estimatedEndTime || minutesToTime(schedMin + appt.durationMinutes)
    );

    if (appt.taxiMode === 'buscar' || appt.taxiMode === 'leva_e_traz') {
      const alreadyAtShop = ['checkin', 'banho', 'secagem', 'pronto', 'entregue'].includes(
        appt.status
      );
      const targetMin = Math.max(7 * 60, schedMin - 30);
      stops.push({
        id: `${appt.id}-pickup`,
        appointmentId: appt.id,
        kind: 'pickup',
        petId: appt.petId,
        petName: appt.petName || 'Pet',
        petSize: appt.petSize || 'pequeno',
        soloRideRequired: Boolean(appt.petSoloRideRequired),
        tutorName: appt.tutorName || 'Tutor',
        tutorPhone: appt.tutorPhone || '',
        neighborhood: appt.tutorNeighborhood || 'Sorocaba',
        address: appt.tutorAddress || '',
        lat: appt.tutorLat,
        lng: appt.tutorLng,
        targetTime: appt.pickupWindowStart || minutesToTime(targetMin),
        windowStart: appt.pickupWindowStart || minutesToTime(Math.max(7 * 60, schedMin - 50)),
        windowEnd: appt.pickupWindowEnd || minutesToTime(schedMin - 5),
        serviceMinutesAtStop: 4,
        completed: alreadyAtShop,
      });
    }

    if (appt.taxiMode === 'levar' || appt.taxiMode === 'leva_e_traz') {
      const alreadyDelivered = appt.status === 'entregue';
      const targetDrop = endMin + 20;
      stops.push({
        id: `${appt.id}-dropoff`,
        appointmentId: appt.id,
        kind: 'dropoff',
        petId: appt.petId,
        petName: appt.petName || 'Pet',
        petSize: appt.petSize || 'pequeno',
        soloRideRequired: Boolean(appt.petSoloRideRequired),
        tutorName: appt.tutorName || 'Tutor',
        tutorPhone: appt.tutorPhone || '',
        neighborhood: appt.tutorNeighborhood || 'Sorocaba',
        address: appt.tutorAddress || '',
        lat: appt.tutorLat,
        lng: appt.tutorLng,
        targetTime: minutesToTime(targetDrop),
        windowStart: minutesToTime(endMin + 5),
        windowEnd: minutesToTime(endMin + 65),
        serviceMinutesAtStop: 4,
        completed: alreadyDelivered,
      });
    }
  }

  return stops;
}

export interface BaseLocation {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface VehicleParams {
  maxCapacity: number;
  maxPetMinutesOnboard: number;
  kmPerLiter: number;
  fuelPriceBrl: number;
  wearBrlPerKm: number;
}

export interface TravelMatrix {
  source: 'osrm_live' | 'ors_live' | 'urban_model';
  /** (N+1) x (N+1), index 0 = base, 1..N = stops in input order */
  distanceKm: number[][];
  /** (N+1) x (N+1) base free-flow or street minutes before peak multiplier */
  durationMinutes: number[][];
}

const URBAN_TORTUOSITY = 1.34;
const URBAN_BASE_SPEED_KMH = 27;

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '09:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function haversineRoadKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const straight = 2 * R * Math.asin(Math.sqrt(a));
  return Math.max(0.35, straight * URBAN_TORTUOSITY);
}

export function getTrafficProfile(departureMinutes: number): {
  profile: 'normal' | 'moderado' | 'pico_urbano';
  multiplier: number;
} {
  // Morning rush 07:15 - 09:15
  if (departureMinutes >= 435 && departureMinutes <= 555) {
    return { profile: 'pico_urbano', multiplier: 1.32 };
  }
  // Evening rush 17:00 - 19:15
  if (departureMinutes >= 1020 && departureMinutes <= 1155) {
    return { profile: 'pico_urbano', multiplier: 1.36 };
  }
  // Midday school/lunch traffic 11:45 - 13:30
  if (departureMinutes >= 705 && departureMinutes <= 810) {
    return { profile: 'moderado', multiplier: 1.16 };
  }
  return { profile: 'normal', multiplier: 1.0 };
}

export function buildUrbanFallbackMatrix(
  base: BaseLocation,
  stops: RouteStopInput[]
): TravelMatrix {
  const points = [{ lat: base.lat, lng: base.lng }, ...stops.map((s) => ({ lat: s.lat, lng: s.lng }))];
  const n = points.length;
  const distanceKm: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const durationMinutes: number[][] = Array.from({ length: n }, () => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const km = haversineRoadKm(points[i].lat, points[i].lng, points[j].lat, points[j].lng);
      distanceKm[i][j] = Number(km.toFixed(2));
      durationMinutes[i][j] = Number(Math.max(2, (km / URBAN_BASE_SPEED_KMH) * 60 + 1.2).toFixed(1));
    }
  }

  return {
    source: 'urban_model',
    distanceKm,
    durationMinutes,
  };
}

function checkWaveCapacity(orderIndices: number[], stops: RouteStopInput[], maxCap: number): {
  feasible: boolean;
  peakOccupancy: number;
} {
  // Dropoffs start onboard at Base; pickups board at their stop
  let onboard = orderIndices.reduce(
    (acc, idx) => acc + (stops[idx].kind === 'dropoff' ? 1 : 0),
    0
  );
  let peak = onboard;
  if (onboard > maxCap) return { feasible: false, peakOccupancy: onboard };

  for (const idx of orderIndices) {
    const s = stops[idx];
    if (s.kind === 'dropoff') {
      onboard -= 1;
    } else {
      onboard += 1;
    }
    if (onboard > peak) peak = onboard;
    if (onboard > maxCap) return { feasible: false, peakOccupancy: peak };
  }
  return { feasible: true, peakOccupancy: peak };
}

function evaluateSequenceScore(
  orderIndices: number[],
  stops: RouteStopInput[],
  matrix: TravelMatrix,
  vehicle: VehicleParams
): {
  score: number;
  distanceKm: number;
  driveMinutes: number;
  maxOnboardMinutes: number;
  feasible: boolean;
} {
  const cap = checkWaveCapacity(orderIndices, stops, vehicle.maxCapacity);
  if (!cap.feasible) {
    return {
      score: Number.POSITIVE_INFINITY,
      distanceKm: 0,
      driveMinutes: 0,
      maxOnboardMinutes: 0,
      feasible: false,
    };
  }

  const firstStop = stops[orderIndices[0]];
  const firstTarget = parseTimeToMinutes(firstStop.targetTime);
  const firstLegBase = matrix.durationMinutes[0][orderIndices[0] + 1];
  const { multiplier } = getTrafficProfile(firstTarget - firstLegBase);

  let totalKm = 0;
  let totalDrive = 0;
  let prevMatrixIdx = 0;

  // Determine departure from Base so we arrive near first stop's window
  const depMinutes = Math.max(
    6 * 60 + 30,
    Math.min(
      parseTimeToMinutes(firstStop.windowEnd) - firstLegBase * multiplier,
      firstTarget - firstLegBase * multiplier
    )
  );
  let clock = depMinutes;
  let penalty = 0;

  const legArriveTimes: number[] = [];
  const legDepartTimes: number[] = [];

  for (const idx of orderIndices) {
    const mIdx = idx + 1;
    const legKm = matrix.distanceKm[prevMatrixIdx][mIdx];
    const legMin = matrix.durationMinutes[prevMatrixIdx][mIdx] * multiplier;
    totalKm += legKm;
    totalDrive += legMin;
    clock += legMin;

    const winStart = parseTimeToMinutes(stops[idx].windowStart);
    const winEnd = parseTimeToMinutes(stops[idx].windowEnd);
    if (clock < winStart - 12) {
      // Early wait penalty (mild)
      penalty += (winStart - 12 - clock) * 0.35;
    } else if (clock > winEnd) {
      // Late arrival penalty (strong)
      penalty += (clock - winEnd) * 4.5;
    }

    legArriveTimes.push(clock);
    clock += stops[idx].serviceMinutesAtStop;
    legDepartTimes.push(clock);
    prevMatrixIdx = mIdx;
  }

  // Return to base
  const backKm = matrix.distanceKm[prevMatrixIdx][0];
  const backMin = matrix.durationMinutes[prevMatrixIdx][0] * multiplier;
  totalKm += backKm;
  totalDrive += backMin;
  const baseReturnClock = clock + backMin;

  // Compute max onboard minutes across all pets in wave
  let maxOnboard = 0;
  for (let pos = 0; pos < orderIndices.length; pos++) {
    const stop = stops[orderIndices[pos]];
    const onboardMin =
      stop.kind === 'dropoff'
        ? legArriveTimes[pos] - depMinutes
        : baseReturnClock - legDepartTimes[pos];
    if (onboardMin > maxOnboard) maxOnboard = onboardMin;
    if (onboardMin > vehicle.maxPetMinutesOnboard) {
      penalty += (onboardMin - vehicle.maxPetMinutesOnboard) * 6.0;
    }
  }

  const costPerKm = vehicle.fuelPriceBrl / vehicle.kmPerLiter + vehicle.wearBrlPerKm;
  const score = totalKm * costPerKm + totalDrive * 0.45 + penalty;

  return {
    score,
    distanceKm: totalKm,
    driveMinutes: totalDrive,
    maxOnboardMinutes: maxOnboard,
    feasible: true,
  };
}

/**
 * Optimizes stop order inside a wave using greedy nearest-window construction
 * followed by 2-opt and single-node Or-opt local search.
 */
function optimizeWaveOrder(
  waveIndices: number[],
  stops: RouteStopInput[],
  matrix: TravelMatrix,
  vehicle: VehicleParams
): number[] {
  if (waveIndices.length <= 1) return [...waveIndices];

  // Initial greedy construction weighted by distance + target time
  const remaining = new Set(waveIndices);
  let currentMIdx = 0;
  const ordered: number[] = [];

  while (remaining.size > 0) {
    let bestIdx = -1;
    let bestVal = Number.POSITIVE_INFINITY;
    for (const candidate of remaining) {
      const dist = matrix.distanceKm[currentMIdx][candidate + 1];
      const tMin = parseTimeToMinutes(stops[candidate].targetTime);
      // Slight preference to dropoffs early so vehicle boxes free up
      const dropoffBonus = stops[candidate].kind === 'dropoff' ? -2.2 : 0;
      const val = dist * 2.1 + tMin * 0.045 + dropoffBonus;
      if (val < bestVal) {
        bestVal = val;
        bestIdx = candidate;
      }
    }
    ordered.push(bestIdx);
    remaining.delete(bestIdx);
    currentMIdx = bestIdx + 1;
  }

  let bestOrder = ordered;
  let bestEval = evaluateSequenceScore(bestOrder, stops, matrix, vehicle);

  // Local search: 2-opt + Or-opt (relocate 1 stop)
  let improved = true;
  let guard = 0;
  while (improved && guard < 40) {
    improved = false;
    guard++;

    // 2-opt segment reversal
    for (let i = 0; i < bestOrder.length - 1; i++) {
      for (let k = i + 1; k < bestOrder.length; k++) {
        const candidate = [
          ...bestOrder.slice(0, i),
          ...bestOrder.slice(i, k + 1).reverse(),
          ...bestOrder.slice(k + 1),
        ];
        const ev = evaluateSequenceScore(candidate, stops, matrix, vehicle);
        if (ev.feasible && ev.score + 1e-4 < bestEval.score) {
          bestOrder = candidate;
          bestEval = ev;
          improved = true;
        }
      }
    }

    // Or-opt single-stop relocation
    for (let i = 0; i < bestOrder.length; i++) {
      for (let j = 0; j < bestOrder.length; j++) {
        if (i === j) continue;
        const copy = [...bestOrder];
        const [item] = copy.splice(i, 1);
        copy.splice(j, 0, item);
        const ev = evaluateSequenceScore(copy, stops, matrix, vehicle);
        if (ev.feasible && ev.score + 1e-4 < bestEval.score) {
          bestOrder = copy;
          bestEval = ev;
          improved = true;
        }
      }
    }
  }

  return bestOrder;
}

export function buildGoogleMapsMultiStopUrl(
  base: BaseLocation,
  waveStops: Array<{ lat: number; lng: number }>
): string {
  const origin = `${base.lat},${base.lng}`;
  const destination = `${base.lat},${base.lng}`;
  const waypoints = waveStops.map((s) => `${s.lat},${s.lng}`).join('|');
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    origin
  )}&destination=${encodeURIComponent(destination)}&waypoints=${encodeURIComponent(
    waypoints
  )}&travelmode=driving`;
}

export function buildWazeStopUrl(lat: number, lng: number): string {
  return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
}

function materializeWave(
  waveIndex: number,
  label: string,
  mode: 'combinada' | 'dedicada_solo',
  orderIndices: number[],
  stops: RouteStopInput[],
  base: BaseLocation,
  matrix: TravelMatrix,
  vehicle: VehicleParams
): PlannedWave {
  const firstStop = stops[orderIndices[0]];
  const firstTarget = parseTimeToMinutes(firstStop.targetTime);
  const firstLegBase = matrix.durationMinutes[0][orderIndices[0] + 1];
  const { multiplier } = getTrafficProfile(firstTarget - firstLegBase);

  const depMinutes = Math.max(
    6 * 60 + 30,
    Math.min(
      parseTimeToMinutes(firstStop.windowEnd) - firstLegBase * multiplier,
      firstTarget - firstLegBase * multiplier
    )
  );

  let clock = depMinutes;
  let prevMIdx = 0;
  let totalKm = 0;
  let totalDrive = 0;

  const rawPlanned: Array<{
    input: RouteStopInput;
    arriveMin: number;
    departMin: number;
    legKm: number;
    legMin: number;
  }> = [];

  for (const idx of orderIndices) {
    const mIdx = idx + 1;
    const legKm = matrix.distanceKm[prevMIdx][mIdx];
    const legMin = matrix.durationMinutes[prevMIdx][mIdx] * multiplier;
    totalKm += legKm;
    totalDrive += legMin;
    clock += legMin;
    const arriveMin = clock;
    clock += stops[idx].serviceMinutesAtStop;
    const departMin = clock;
    rawPlanned.push({ input: stops[idx], arriveMin, departMin, legKm, legMin });
    prevMIdx = mIdx;
  }

  const returnKm = matrix.distanceKm[prevMIdx][0];
  const returnMin = matrix.durationMinutes[prevMIdx][0] * multiplier;
  totalKm += returnKm;
  totalDrive += returnMin;
  const returnClock = clock + returnMin;

  const plannedStops: PlannedStop[] = rawPlanned.map((item, pos) => {
    const onboard =
      item.input.kind === 'dropoff'
        ? Math.round(item.arriveMin - depMinutes)
        : Math.round(returnClock - item.departMin);
    const winEnd = parseTimeToMinutes(item.input.windowEnd);
    return {
      ...item.input,
      waveIndex,
      sequenceInWave: pos + 1,
      etaTime: minutesToTime(item.arriveMin),
      departureTime: minutesToTime(item.departMin),
      legDistanceKm: Number(item.legKm.toFixed(2)),
      legDriveMinutes: Math.max(1, Math.round(item.legMin)),
      onboardMinutes: Math.max(1, onboard),
      onTime: item.arriveMin <= winEnd + 5,
    };
  });

  const cap = checkWaveCapacity(orderIndices, stops, vehicle.maxCapacity);
  const fuelLiters = totalKm / vehicle.kmPerLiter;
  const costBrl = fuelLiters * vehicle.fuelPriceBrl + totalKm * vehicle.wearBrlPerKm;

  const geometry: [number, number][] = [
    [base.lat, base.lng],
    ...plannedStops.map((s): [number, number] => [s.lat, s.lng]),
    [base.lat, base.lng],
  ];

  return {
    waveIndex,
    label,
    mode,
    departureFromBase: minutesToTime(depMinutes),
    returnToBase: minutesToTime(returnClock),
    distanceKm: Number(totalKm.toFixed(2)),
    driveMinutes: Math.round(totalDrive),
    fuelLiters: Number(fuelLiters.toFixed(2)),
    costBrl: Number(costBrl.toFixed(2)),
    maxOccupancy: cap.peakOccupancy,
    stops: plannedStops,
    geometry,
    googleMapsUrl: buildGoogleMapsMultiStopUrl(base, plannedStops),
  };
}

/**
 * Full TaxiDog & Leva-e-Traz Logistics Decision Engine.
 * Evaluates dedicated point-to-point routes vs. multi-stop capacitated time-window waves.
 */
export function optimizeTaxiDogRoutes(
  date: string,
  base: BaseLocation,
  stops: RouteStopInput[],
  vehicle: VehicleParams,
  providedMatrix?: TravelMatrix
): RouteOptimizationResult {
  const matrix = providedMatrix ?? buildUrbanFallbackMatrix(base, stops);

  if (stops.length === 0) {
    const zero: RouteStrategyMetrics = {
      distanceKm: 0,
      driveMinutes: 0,
      fuelLiters: 0,
      totalCostBrl: 0,
      tripsCount: 0,
      maxOnboardMinutes: 0,
    };
    return {
      date,
      matrixSource: matrix.source,
      trafficProfile: 'normal',
      trafficMultiplier: 1,
      recommendedStrategy: 'trajeto_combinado',
      verdictTitle: 'Nenhuma parada de TaxiDog programada para esta data',
      verdictSummary:
        'Adicione missões com "Buscar", "Levar" ou "Leva & Traz" na agenda para planejar ondas logísticas.',
      savingsKm: 0,
      savingsPercent: 0,
      savingsMinutes: 0,
      savingsBrl: 0,
      savingsFuelLiters: 0,
      combinedMetrics: zero,
      singleTripMetrics: zero,
      waves: [],
    };
  }

  // 1. Evaluate Single-Route (Dedicated point-to-point trips Base -> Stop -> Base)
  let singleKm = 0;
  let singleDrive = 0;
  let singleMaxOnboard = 0;
  for (let i = 0; i < stops.length; i++) {
    const tMin = parseTimeToMinutes(stops[i].targetTime);
    const { multiplier } = getTrafficProfile(tMin);
    const outKm = matrix.distanceKm[0][i + 1];
    const backKm = matrix.distanceKm[i + 1][0];
    const outMin = matrix.durationMinutes[0][i + 1] * multiplier;
    const backMin = matrix.durationMinutes[i + 1][0] * multiplier;
    singleKm += outKm + backKm;
    singleDrive += outMin + backMin;
    const petLeg = stops[i].kind === 'dropoff' ? outMin : backMin;
    if (petLeg > singleMaxOnboard) singleMaxOnboard = petLeg;
  }
  const singleFuel = singleKm / vehicle.kmPerLiter;
  const singleCost = singleFuel * vehicle.fuelPriceBrl + singleKm * vehicle.wearBrlPerKm;

  const singleTripMetrics: RouteStrategyMetrics = {
    distanceKm: Number(singleKm.toFixed(2)),
    driveMinutes: Math.round(singleDrive),
    fuelLiters: Number(singleFuel.toFixed(2)),
    totalCostBrl: Number(singleCost.toFixed(2)),
    tripsCount: stops.length,
    maxOnboardMinutes: Math.round(singleMaxOnboard),
  };

  // 2. Partition stops into Solo-required vs Shareable time-window clusters
  const soloIndices: number[] = [];
  const shareableIndices: number[] = [];
  stops.forEach((s, idx) => {
    if (s.soloRideRequired) {
      soloIndices.push(idx);
    } else {
      shareableIndices.push(idx);
    }
  });

  // Sort shareable stops chronologically by targetTime and group into waves
  // respecting time horizon (~95 min span) and vehicle capacity
  shareableIndices.sort(
    (a, b) => parseTimeToMinutes(stops[a].targetTime) - parseTimeToMinutes(stops[b].targetTime)
  );

  const rawBuckets: Array<{ mode: 'combinada' | 'dedicada_solo'; indices: number[] }> = [];
  let currentBucket: number[] = [];

  for (const idx of shareableIndices) {
    if (currentBucket.length === 0) {
      currentBucket.push(idx);
      continue;
    }
    const anchorMin = parseTimeToMinutes(stops[currentBucket[0]].targetTime);
    const candMin = parseTimeToMinutes(stops[idx].targetTime);
    const candidateList = [...currentBucket, idx];

    // Check span <= 95 min, stop count <= maxCapacity + 1, and feasible capacity/onboard score
    const trialOrder = optimizeWaveOrder(candidateList, stops, matrix, vehicle);
    const trialEval = evaluateSequenceScore(trialOrder, stops, matrix, vehicle);

    if (
      candMin - anchorMin <= 95 &&
      candidateList.length <= vehicle.maxCapacity + 1 &&
      trialEval.feasible &&
      trialEval.maxOnboardMinutes <= vehicle.maxPetMinutesOnboard + 5
    ) {
      currentBucket.push(idx);
    } else {
      rawBuckets.push({ mode: 'combinada', indices: currentBucket });
      currentBucket = [idx];
    }
  }
  if (currentBucket.length > 0) {
    rawBuckets.push({ mode: 'combinada', indices: currentBucket });
  }

  for (const sIdx of soloIndices) {
    rawBuckets.push({ mode: 'dedicada_solo', indices: [sIdx] });
  }

  // Sort all waves chronologically by their earliest targetTime
  rawBuckets.sort((a, b) => {
    const tA = Math.min(...a.indices.map((i) => parseTimeToMinutes(stops[i].targetTime)));
    const tB = Math.min(...b.indices.map((i) => parseTimeToMinutes(stops[i].targetTime)));
    return tA - tB;
  });

  const waves: PlannedWave[] = rawBuckets.map((bucket, wIdx) => {
    const optimizedOrder =
      bucket.mode === 'combinada'
        ? optimizeWaveOrder(bucket.indices, stops, matrix, vehicle)
        : bucket.indices;
    const waveNumber = wIdx + 1;
    const firstHour = parseTimeToMinutes(stops[optimizedOrder[0]].targetTime);
    const periodLabel =
      firstHour < 12 * 60 ? 'Manhã' : firstHour < 15 * 60 + 30 ? 'Meio-Dia' : 'Tarde';
    const label =
      bucket.mode === 'dedicada_solo'
        ? `Onda ${waveNumber} · Viagem Dedicada (${stops[optimizedOrder[0]].petName})`
        : optimizedOrder.length > 1
          ? `Onda ${waveNumber} · Órbita Combinada (${periodLabel})`
          : `Onda ${waveNumber} · Saída Rápida (${periodLabel})`;

    return materializeWave(
      waveNumber,
      label,
      bucket.mode,
      optimizedOrder,
      stops,
      base,
      matrix,
      vehicle
    );
  });

  const combKm = waves.reduce((sum, w) => sum + w.distanceKm, 0);
  const combDrive = waves.reduce((sum, w) => sum + w.driveMinutes, 0);
  const combFuel = waves.reduce((sum, w) => sum + w.fuelLiters, 0);
  const combCost = waves.reduce((sum, w) => sum + w.costBrl, 0);
  const combMaxOnboard = waves.reduce(
    (mx, w) => Math.max(mx, ...w.stops.map((s) => s.onboardMinutes)),
    0
  );

  const combinedMetrics: RouteStrategyMetrics = {
    distanceKm: Number(combKm.toFixed(2)),
    driveMinutes: Math.round(combDrive),
    fuelLiters: Number(combFuel.toFixed(2)),
    totalCostBrl: Number(combCost.toFixed(2)),
    tripsCount: waves.length,
    maxOnboardMinutes: combMaxOnboard,
  };

  const savingsKm = Number(Math.max(0, singleKm - combKm).toFixed(2));
  const savingsPercent =
    singleKm > 0 ? Math.max(0, Math.round(((singleKm - combKm) / singleKm) * 100)) : 0;
  const savingsMinutes = Math.max(0, singleTripMetrics.driveMinutes - combinedMetrics.driveMinutes);
  const savingsBrl = Number(Math.max(0, singleCost - combCost).toFixed(2));
  const savingsFuelLiters = Number(Math.max(0, singleFuel - combFuel).toFixed(2));

  // Representative traffic profile for the busiest wave
  const dominantTraffic = waves.reduce<{
    profile: 'normal' | 'moderado' | 'pico_urbano';
    multiplier: number;
  }>(
    (acc, w) => {
      const p = getTrafficProfile(parseTimeToMinutes(w.departureFromBase));
      return p.multiplier > acc.multiplier ? p : acc;
    },
    { profile: 'normal', multiplier: 1 }
  );

  let recommendedStrategy: RouteOptimizationResult['recommendedStrategy'] = 'trajeto_combinado';
  let verdictTitle = '';
  let verdictSummary = '';

  if (soloIndices.length > 0 && waves.some((w) => w.stops.length > 1)) {
    recommendedStrategy = 'hibrido_com_solo';
    verdictTitle = `Estratégia Híbrida Recomendada · Economia de ${savingsPercent}% (${savingsKm.toFixed(1)} km)`;
    verdictSummary = `Combinamos ${shareableIndices.length} paradas compatíveis em ondas otimizadas e isolamos ${soloIndices.length} viagem(ns) dedicada(s) por segurança comportamental. Economia de R$ ${savingsBrl.toFixed(2)} e ${savingsMinutes} min no trânsito hoje.`;
  } else if (savingsKm >= 1.2 && waves.some((w) => w.stops.length > 1)) {
    recommendedStrategy = 'trajeto_combinado';
    verdictTitle = `Trajeto Combinado Vence · Economiza ${savingsKm.toFixed(1)} km (${savingsPercent}%) e ${savingsMinutes} min`;
    verdictSummary = `Agrupar as ${stops.length} paradas em ${waves.length} onda(s) reduz ${savingsFuelLiters.toFixed(2)} L de combustível (R$ ${savingsBrl.toFixed(2)}) mantendo cada pet no máximo ${combMaxOnboard} min a bordo.`;
  } else {
    recommendedStrategy = 'rota_unica';
    verdictTitle = 'Rotas Únicas Dedicadas Recomendadas para os Horários Atuais';
    verdictSummary =
      'As janelas de horário estão espaçadas ou exigem atendimento individual, então saídas dedicadas garantem pontualidade máxima sem ganho relevante em agrupar.';
  }

  return {
    date,
    matrixSource: matrix.source,
    trafficProfile: dominantTraffic.profile,
    trafficMultiplier: dominantTraffic.multiplier,
    recommendedStrategy,
    verdictTitle,
    verdictSummary,
    savingsKm,
    savingsPercent,
    savingsMinutes,
    savingsBrl,
    savingsFuelLiters,
    combinedMetrics,
    singleTripMetrics,
    waves,
  };
}
