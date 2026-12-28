import { describe, expect, it } from 'vitest';
import { computeGroomingFinanceDashboard, shiftIso } from '../financeAnalytics';
import type {
  FinanceAppointmentRecord,
  FinancialEntry,
  PackagePlan,
  ServiceCatalogItem,
  Subscription,
} from '../types';

const catalog: ServiceCatalogItem[] = [
  {
    id: 'srv-banho',
    code: 'BANHO',
    name: 'Banho Espacial Ozônio',
    category: 'banho',
    basePriceCents: 6500,
    durationMinutes: 50,
    description: '',
    active: true,
  },
  {
    id: 'srv-hidra',
    code: 'HIDRA',
    name: 'Hidratação Lunar de Argan',
    category: 'spa',
    basePriceCents: 3800,
    durationMinutes: 20,
    description: '',
    active: true,
  },
];

const plans: PackagePlan[] = [
  {
    id: 'plan-vip',
    name: 'Galáxia VIP',
    description: '',
    includedBaths: 4,
    includedExtras: [],
    includesTaxi: true,
    validityDays: 35,
    priceCents: 32000,
    savingsPercent: 20,
    recurrenceDays: 7,
  },
];

describe('computeGroomingFinanceDashboard', () => {
  it('avoids double counting linked paid appointments while capturing unlinked pending agenda items', () => {
    const today = '2026-12-28';
    const entries: FinancialEntry[] = [
      {
        id: 'fin-apt6',
        type: 'receita',
        category: 'servico_avulso',
        title: 'Tosa Bebê · Pipoca',
        amountCents: 16100,
        entryDate: today,
        dueDate: today,
        status: 'pago',
        paymentMethod: 'pix',
        appointmentId: 'apt-6',
        notes: '',
      },
      {
        id: 'fin-insumo',
        type: 'despesa',
        category: 'insumos_banho',
        title: 'Shampoo Neutro 5L',
        amountCents: 9000,
        entryDate: today,
        dueDate: today,
        status: 'pago',
        paymentMethod: 'pix',
        notes: '',
      },
    ];

    const appointments: FinanceAppointmentRecord[] = [
      {
        id: 'apt-6',
        petId: 'p1',
        tutorId: 't1',
        scheduledDate: today,
        scheduledTime: '15:00',
        durationMinutes: 100,
        status: 'agendado',
        groomerName: 'Dani',
        taxiMode: 'leva_e_traz',
        taxiFeeCents: 2600,
        services: [{ serviceId: 'srv-banho', name: 'Banho', priceCents: 13500, durationMinutes: 100 }],
        totalCents: 16100,
        paymentStatus: 'pago',
        paymentMethod: 'pix',
        petName: 'Pipoca',
        tutorName: 'Letícia',
      },
      {
        id: 'apt-3',
        petId: 'p2',
        tutorId: 't2',
        scheduledDate: today,
        scheduledTime: '10:30',
        durationMinutes: 90,
        status: 'secagem',
        groomerName: 'Valéria',
        taxiMode: 'leva_e_traz',
        taxiFeeCents: 2000,
        services: [
          { serviceId: 'srv-banho', name: 'Banho Espacial Ozônio', priceCents: 6500, durationMinutes: 50 },
          { serviceId: 'srv-hidra', name: 'Hidratação Lunar de Argan', priceCents: 3800, durationMinutes: 20 },
        ],
        totalCents: 12300,
        paymentStatus: 'pendente',
        paymentMethod: 'pix',
        petName: 'Milo',
        tutorName: 'Camila',
        tutorPhone: '15988114499',
      },
    ];

    const result = computeGroomingFinanceDashboard({
      todayIso: today,
      period: '30d',
      entries,
      appointments,
      subscriptions: [],
      plans,
      catalog,
      groomers: ['Valéria', 'Dani'],
      monthlyGoalCents: 1000000,
      commissionRatePercent: 25,
    });

    // apt-6 is NOT double-counted!
    expect(result.paidRevenueCents).toBe(16100);
    expect(result.pendingAgendaRevenueCents).toBe(12300);
    expect(result.totalReceivableCents).toBe(12300);
    expect(result.receivables).toHaveLength(1);
    expect(result.receivables[0].source).toBe('agenda');
    expect(result.receivables[0].appointmentId).toBe('apt-3');
    expect(result.bench.petsServedCount).toBe(2);
    expect(result.bench.spaUpsellCount).toBe(1);
    expect(result.bench.spaUpsellRatePercent).toBe(50);
  });

  it('attributes package session value to groomer bench and excludes TaxiDog fee from commission base', () => {
    const today = '2026-12-28';
    const subscriptions: Subscription[] = [
      {
        id: 'sub-1',
        tutorId: 't1',
        petId: 'p1',
        planId: 'plan-vip',
        planName: 'Galáxia VIP',
        totalCredits: 4,
        usedCredits: 2,
        priceCents: 32000,
        paymentStatus: 'pago',
        preferredWeekday: 1,
        preferredTime: '09:00',
        taxiMode: 'leva_e_traz',
        startDate: shiftIso(today, -14),
        dueDate: shiftIso(today, 21),
        status: 'ativo',
        notes: '',
      },
    ];

    const appointments: FinanceAppointmentRecord[] = [
      {
        id: 'apt-pkg',
        petId: 'p1',
        tutorId: 't1',
        subscriptionId: 'sub-1',
        scheduledDate: today,
        scheduledTime: '09:00',
        durationMinutes: 60,
        status: 'pronto',
        groomerName: 'Valéria',
        taxiMode: 'leva_e_traz',
        taxiFeeCents: 0,
        services: [{ serviceId: 'srv-banho', name: 'Banho Pacote', priceCents: 0, durationMinutes: 60 }],
        totalCents: 0,
        paymentStatus: 'pacote',
        paymentMethod: 'pacote',
      },
      {
        id: 'apt-taxi',
        petId: 'p2',
        tutorId: 't2',
        scheduledDate: today,
        scheduledTime: '11:00',
        durationMinutes: 60,
        status: 'pronto',
        groomerName: 'Lucas',
        taxiMode: 'leva_e_traz',
        taxiFeeCents: 3000,
        services: [{ serviceId: 'srv-banho', name: 'Banho Avulso', priceCents: 7000, durationMinutes: 60 }],
        totalCents: 10000,
        paymentStatus: 'pendente',
        paymentMethod: 'cartao',
      },
    ];

    const result = computeGroomingFinanceDashboard({
      todayIso: today,
      period: '30d',
      entries: [],
      appointments,
      subscriptions,
      plans,
      catalog,
      groomers: ['Valéria', 'Lucas'],
      monthlyGoalCents: 500000,
      commissionRatePercent: 30,
    });

    const valeria = result.groomerStats.find((g) => g.groomerName === 'Valéria')!;
    const lucas = result.groomerStats.find((g) => g.groomerName === 'Lucas')!;

    // Package session attributed as 32000 / 4 = 8000
    expect(valeria.serviceRevenueCents).toBe(8000);
    expect(valeria.commissionCents).toBe(2400);

    // Lucas excludes the 3000 TaxiDog fee from commission base!
    expect(lucas.serviceRevenueCents).toBe(7000);
    expect(lucas.commissionCents).toBe(2100);

    // TaxiDog direct fee + 22% VIP allocation
    expect(result.taxiDog.directFeeCents).toBe(3000);
    expect(result.taxiDog.vipPackageAllocationCents).toBe(Math.round(32000 * 0.22));
    expect(result.club.remainingCredits).toBe(2);
    expect(result.club.deferredCreditsValueCents).toBe(16000);
  });

  it('handles empty workspace cleanly with zero NaN or Infinity values', () => {
    const result = computeGroomingFinanceDashboard({
      todayIso: '2026-12-28',
      period: '30d',
      entries: [],
      appointments: [],
      subscriptions: [],
      plans: [],
      catalog: [],
      groomers: [],
      monthlyGoalCents: 1200000,
      commissionRatePercent: 25,
    });

    expect(result.paidRevenueCents).toBe(0);
    expect(result.netMarginPercent).toBe(0);
    expect(result.bench.avgTicketCents).toBe(0);
    expect(result.bench.revenuePerBenchHourCents).toBe(0);
    expect(result.bench.spaUpsellRatePercent).toBe(0);
    expect(result.taxiDog.status).toBe('sem_dados');
    expect(Number.isFinite(result.goal.progressPercent)).toBe(true);
    expect(result.cashflowSeries).toHaveLength(6);
  });
});
