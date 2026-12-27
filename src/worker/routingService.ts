import {
  buildStopsFromAppointments,
  buildUrbanFallbackMatrix,
  optimizeTaxiDogRoutes,
  type BaseLocation,
  type TravelMatrix,
  type VehicleParams,
} from '../shared/routeOptimizer';
import type { RouteOptimizationResult, RouteStopInput } from '../shared/types';

export { buildStopsFromAppointments };

async function fetchOsrmMatrix(
  base: BaseLocation,
  stops: RouteStopInput[]
): Promise<TravelMatrix | null> {
  if (stops.length === 0 || stops.length > 25) return null;
  const coords = [{ lat: base.lat, lng: base.lng }, ...stops]
    .map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`)
    .join(';');

  const url = `https://router.project-osrm.org/table/v1/driving/${coords}?annotations=duration,distance`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'SpacePetGestao/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      code?: string;
      distances?: number[][];
      durations?: number[][];
    };
    if (data.code !== 'Ok' || !data.distances || !data.durations) return null;

    const distanceKm = data.distances.map((row) =>
      row.map((meters) => Number((Math.max(0, meters || 0) / 1000).toFixed(2)))
    );
    const durationMinutes = data.durations.map((row) =>
      row.map((secs) => Number((Math.max(0, secs || 0) / 60).toFixed(1)))
    );

    return {
      source: 'osrm_live',
      distanceKm,
      durationMinutes,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOsrmWavePolyline(
  base: BaseLocation,
  waveStops: Array<{ lat: number; lng: number }>
): Promise<[number, number][] | null> {
  if (waveStops.length === 0) return null;
  const pts = [{ lat: base.lat, lng: base.lng }, ...waveStops, { lat: base.lat, lng: base.lng }];
  const coords = pts.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'SpacePetGestao/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{ geometry?: { coordinates?: [number, number][] } }>;
    };
    const coordsGeo = data.routes?.[0]?.geometry?.coordinates;
    if (!coordsGeo || coordsGeo.length < 2) return null;
    return coordsGeo.map(([lng, lat]) => [lat, lng]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function planDayRoutesWithStreetData(
  date: string,
  base: BaseLocation,
  stops: RouteStopInput[],
  vehicle: VehicleParams
): Promise<RouteOptimizationResult> {
  const activeStops = stops;
  let matrix: TravelMatrix | null = null;

  if (activeStops.length > 0) {
    matrix = await fetchOsrmMatrix(base, activeStops);
  }
  const finalMatrix = matrix ?? buildUrbanFallbackMatrix(base, activeStops);
  const result = optimizeTaxiDogRoutes(date, base, activeStops, vehicle, finalMatrix);

  // Enrich waves with street-level polylines in parallel when online
  if (result.waves.length > 0 && finalMatrix.source === 'osrm_live') {
    await Promise.all(
      result.waves.map(async (wave) => {
        const poly = await fetchOsrmWavePolyline(base, wave.stops);
        if (poly) {
          wave.geometry = poly;
        }
      })
    );
  }

  return result;
}
