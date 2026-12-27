import { describe, expect, it } from 'vitest';
import { optimizeTaxiDogRoutes } from '../routeOptimizer';
import { parseQuickCaptureText } from '../quickCapture';
import type { Pet, RouteStopInput, ServiceCatalogItem } from '../types';

const BASE = {
  name: 'SpacePet Banho & Tosa',
  address: 'Av. Barão de Tatuí, 680 - Jardim Vergueiro, Sorocaba - SP',
  lat: -23.5062,
  lng: -47.4608,
};

const VEHICLE = {
  maxCapacity: 4,
  maxPetMinutesOnboard: 45,
  kmPerLiter: 10.5,
  fuelPriceBrl: 6.19,
  wearBrlPerKm: 0.48,
};

describe('TaxiDog Route Optimizer & Logistics Decision Engine', () => {
  it('combines compatible neighborhood stops and saves distance/cost vs single trips while isolating solo pets', () => {
    const stops: RouteStopInput[] = [
      {
        id: 's1',
        appointmentId: 'a1',
        kind: 'pickup',
        petId: 'p1',
        petName: 'Luna',
        petSize: 'pequeno',
        soloRideRequired: false,
        tutorName: 'Mariana',
        tutorPhone: '15991112222',
        neighborhood: 'Campolim',
        address: 'Av. Antônio Carlos Comitre, 550',
        lat: -23.5318,
        lng: -47.4651,
        targetTime: '08:40',
        windowStart: '08:20',
        windowEnd: '09:05',
        serviceMinutesAtStop: 4,
      },
      {
        id: 's2',
        appointmentId: 'a2',
        kind: 'pickup',
        petId: 'p2',
        petName: 'Astro',
        petSize: 'pequeno',
        soloRideRequired: false,
        tutorName: 'Rafael',
        tutorPhone: '15992223333',
        neighborhood: 'Campolim',
        address: 'Rua Paulo Varchavtchik, 180',
        lat: -23.5352,
        lng: -47.4682,
        targetTime: '08:50',
        windowStart: '08:25',
        windowEnd: '09:15',
        serviceMinutesAtStop: 4,
      },
      {
        id: 's3',
        appointmentId: 'a3',
        kind: 'pickup',
        petId: 'p3',
        petName: 'Milo',
        petSize: 'medio',
        soloRideRequired: false,
        tutorName: 'Camila',
        tutorPhone: '15993334444',
        neighborhood: 'Mangal',
        address: 'Rua Gustavo Teixeira, 320',
        lat: -23.5129,
        lng: -47.4701,
        targetTime: '09:05',
        windowStart: '08:35',
        windowEnd: '09:25',
        serviceMinutesAtStop: 4,
      },
      {
        id: 's4',
        appointmentId: 'a4',
        kind: 'pickup',
        petId: 'p4',
        petName: 'Thor',
        petSize: 'grande',
        soloRideRequired: true,
        tutorName: 'Eduardo',
        tutorPhone: '15994445555',
        neighborhood: 'Santa Rosália',
        address: 'Av. Pereira da Silva, 900',
        lat: -23.4922,
        lng: -47.4455,
        targetTime: '11:00',
        windowStart: '10:40',
        windowEnd: '11:20',
        serviceMinutesAtStop: 5,
      },
    ];

    const res = optimizeTaxiDogRoutes('2026-12-27', BASE, stops, VEHICLE);

    expect(res.waves.length).toBe(2);
    expect(res.recommendedStrategy).toBe('hibrido_com_solo');
    expect(res.combinedMetrics.distanceKm).toBeLessThan(res.singleTripMetrics.distanceKm);
    expect(res.savingsKm).toBeGreaterThan(5);
    expect(res.savingsBrl).toBeGreaterThan(5);

    const soloWave = res.waves.find((w) => w.mode === 'dedicada_solo');
    expect(soloWave).toBeDefined();
    expect(soloWave?.stops.map((s) => s.petName)).toEqual(['Thor']);
  });
});

describe('Quick Capture Portuguese NLP Parser', () => {
  const pets: Pet[] = [
    {
      id: 'pet-luna',
      tutorId: 'tut-1',
      name: 'Luna',
      species: 'cao',
      breed: 'Shih Tzu',
      size: 'pequeno',
      coatType: 'longa',
      weightKg: 5.4,
      temperament: 'calmo',
      perfumeLevel: 2,
      accessoryPref: 'laco',
      specialCare: 'Ouvido sensível',
      healthAlerts: [],
      bladeNotes: '',
      favoriteGroomer: 'Bia',
      idealFrequencyDays: 14,
      soloRideRequired: false,
      avatarColor: '#2B9EC2',
      createdAt: '2026-12-01',
    },
  ];

  const catalog: ServiceCatalogItem[] = [
    {
      id: 'srv-banho',
      code: 'BANHO_ESPACIAL',
      name: 'Banho Espacial',
      category: 'banho',
      basePriceCents: 6500,
      durationMinutes: 50,
      description: '',
      active: true,
    },
    {
      id: 'srv-hig',
      code: 'BANHO_HIGIENICA',
      name: 'Banho + Tosa Higiênica',
      category: 'tosa',
      basePriceCents: 8500,
      durationMinutes: 70,
      description: '',
      active: true,
    },
    {
      id: 'srv-hidra',
      code: 'HIDRATACAO_LUNAR',
      name: 'Hidratação Lunar de Argan',
      category: 'spa',
      basePriceCents: 3500,
      durationMinutes: 20,
      description: '',
      active: true,
    },
  ];

  it('extracts pet, services, tomorrow date, time, taxi mode, and perfume from WhatsApp text', () => {
    const parsed = parseQuickCaptureText(
      'Oi pessoal! Agenda banho com tosa higiênica e hidratação pra Luna amanhã às 14h30 com leva e traz e perfume suave por favor',
      pets,
      catalog,
      '2026-12-27'
    );

    expect(parsed.matchedPetId).toBe('pet-luna');
    expect(parsed.scheduledDate).toBe('2026-12-28');
    expect(parsed.scheduledTime).toBe('14:30');
    expect(parsed.taxiMode).toBe('leva_e_traz');
    expect(parsed.perfumeLevel).toBe(1);
    expect(parsed.matchedServiceIds).toContain('srv-hig');
    expect(parsed.matchedServiceIds).toContain('srv-hidra');
  });
});
