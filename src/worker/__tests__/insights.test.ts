import { describe, expect, it } from 'vitest';
import { computeLiveAlerts, computeSmartSuggestions } from '../insights';
import { buildAppointmentWhatsappMessage } from '../../shared/whatsapp';
import type { Appointment, FinancialEntry, Pet, Subscription } from '../../shared/types';

describe('SpacePet Insights, Alerts & WhatsApp Templates', () => {
  const today = '2026-12-27';

  const pets: Pet[] = [
    {
      id: 'pet-pipoca',
      tutorId: 'tut-6',
      tutorName: 'Bruno Pires',
      tutorPhone: '15981336655',
      tutorNeighborhood: 'Parque Campolim',
      name: 'Pipoca',
      species: 'cao',
      breed: 'Maltês',
      size: 'mini',
      coatType: 'longa',
      weightKg: 3.4,
      temperament: 'calmo',
      perfumeLevel: 2,
      accessoryPref: 'laco',
      specialCare: '',
      healthAlerts: [],
      bladeNotes: '',
      favoriteGroomer: 'Dani',
      idealFrequencyDays: 14,
      soloRideRequired: false,
      avatarColor: '#125B8C',
      lastBathDate: '2026-12-03',
      createdAt: '2026-11-01',
    },
  ];

  const todayAppointments: Appointment[] = [
    {
      id: 'apt-1',
      petId: 'pet-luna',
      petName: 'Luna',
      tutorId: 'tut-1',
      tutorName: 'Mariana Costa',
      tutorPhone: '15991248811',
      tutorNeighborhood: 'Parque Campolim',
      scheduledDate: today,
      scheduledTime: '09:00',
      estimatedEndTime: '10:10',
      durationMinutes: 70,
      status: 'pronto',
      groomerName: 'Bia',
      perfumeLevel: 0,
      accessoryApplied: 'laco',
      taxiMode: 'leva_e_traz',
      taxiFeeCents: 0,
      services: [
        {
          serviceId: 'srv-hig',
          name: 'Banho + Tosa Higiênica',
          priceCents: 8800,
          durationMinutes: 70,
        },
      ],
      totalCents: 8800,
      paymentStatus: 'pendente',
      paymentMethod: 'pix',
      careNotes: 'Zero perfume',
      reportCardNotes: 'Comportou-se super bem!',
      coatCondition: 'otima',
      petMood: 'feliz',
      subscriptionRemaining: 1,
    },
  ];

  const subscriptions: Subscription[] = [
    {
      id: 'sub-1',
      tutorId: 'tut-1',
      tutorName: 'Mariana Costa',
      tutorPhone: '15991248811',
      petId: 'pet-luna',
      petName: 'Luna',
      planId: 'plan-1',
      planName: 'Galáxia VIP',
      totalCredits: 4,
      usedCredits: 3,
      priceCents: 31900,
      paymentStatus: 'pago',
      preferredWeekday: 0,
      preferredTime: '09:00',
      taxiMode: 'leva_e_traz',
      startDate: '2026-12-01',
      dueDate: '2026-12-29',
      status: 'vencendo',
      notes: '',
    },
  ];

  const financialEntries: FinancialEntry[] = [
    {
      id: 'fin-1',
      type: 'despesa',
      category: 'manutencao',
      title: 'Afiação de lâminas',
      amountCents: 9500,
      entryDate: today,
      dueDate: '2026-12-28',
      status: 'pendente',
      paymentMethod: 'pix',
      notes: '',
    },
  ];

  it('detects neighborhood TaxiDog piggyback opportunities and package renewals', () => {
    const suggestions = computeSmartSuggestions({
      todayIso: today,
      pets,
      todayAppointments,
      subscriptions,
      pixKey: 'pix@spacepet.com.br',
    });

    expect(suggestions.some((s) => s.kind === 'renovacao_pacote')).toBe(true);
    expect(suggestions.some((s) => s.kind === 'vizinhanca_rota' && s.petName === 'Pipoca')).toBe(
      true
    );
  });

  it('raises urgent ready-pet alerts and Boletim Espacial WhatsApp copy', () => {
    const alerts = computeLiveAlerts({
      todayIso: today,
      todayAppointments,
      subscriptions,
      financialEntries,
    });

    expect(alerts.some((a) => a.severity === 'urgente' && a.title.includes('Luna'))).toBe(true);

    const msg = buildAppointmentWhatsappMessage('pet_pronto_boletim', todayAppointments[0], {
      pixKey: 'pix@spacepet.com.br',
    });
    expect(msg).toContain('Missão Cumprida na SpacePet');
    expect(msg).toContain('Luna');
    expect(msg).toContain('pix@spacepet.com.br');
  });
});
