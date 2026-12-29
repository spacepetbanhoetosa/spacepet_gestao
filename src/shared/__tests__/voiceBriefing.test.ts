import { describe, expect, it } from 'vitest';
import {
  answerAssistantQuery,
  buildExecutiveBriefing,
  formatBrlForSpeech,
  formatTimeForSpeech,
  type ExecutiveBriefingPayload,
} from '../voiceBriefing';

function makeBasePayload(): ExecutiveBriefingPayload {
  return {
    todayIso: '2026-12-28',
    selectedDate: '2026-12-28',
    settings: {
      shopName: 'SpacePet Banho & Tosa',
      ceoName: 'Valéria Ladeira da Costa',
      baseAddress: 'Sorocaba - SP',
      baseLat: -23.5,
      baseLng: -47.45,
      pixKey: '15997415680',
      whatsappBusinessPhone: '5515997415680',
      fuelPriceBrl: 5.9,
      vehicleKmPerLiter: 10,
      vehicleWearBrlPerKm: 0.4,
      vehicleMaxCapacity: 4,
      maxPetMinutesOnboard: 45,
      groomers: ['Valéria', 'Camila'],
      cloudWhatsappEnabled: false,
      demoMode: false,
      pinConfigured: false,
    },
    tutors: [],
    pets: [],
    appointments: [
      {
        id: 'appt-1',
        petId: 'pet-1',
        tutorId: 'tut-1',
        scheduledDate: '2026-12-28',
        scheduledTime: '09:00',
        estimatedEndTime: '10:30',
        durationMinutes: 90,
        status: 'pronto',
        groomerName: 'Valéria',
        perfumeLevel: 0,
        accessoryApplied: 'laco',
        taxiMode: 'leva_e_traz',
        taxiFeeCents: 2000,
        services: [{ serviceId: 's1', name: 'Banho & Tosa', priceCents: 9000, durationMinutes: 90 }],
        totalCents: 11000,
        paymentStatus: 'pendente',
        paymentMethod: 'pix',
        careNotes: 'Evitar secador forte nas orelhas',
        reportCardNotes: '',
        coatCondition: 'pele_sensivel',
        petMood: 'tranquilo',
        petName: 'Luna',
        tutorName: 'Mariana',
        tutorNeighborhood: 'Campolim',
        petHealthAlerts: ['Alergia a fragrância'],
        petSoloRideRequired: true,
        unreadTutorMessages: 2,
      },
      {
        id: 'appt-2',
        petId: 'pet-2',
        tutorId: 'tut-2',
        scheduledDate: '2026-12-28',
        scheduledTime: '11:00',
        estimatedEndTime: '12:00',
        durationMinutes: 60,
        status: 'banho',
        groomerName: 'Camila',
        perfumeLevel: 2,
        accessoryApplied: 'gravata',
        taxiMode: 'nenhum',
        taxiFeeCents: 0,
        services: [{ serviceId: 's2', name: 'Banho Simples', priceCents: 7000, durationMinutes: 60 }],
        totalCents: 7000,
        paymentStatus: 'pago',
        paymentMethod: 'pix',
        careNotes: '',
        reportCardNotes: '',
        coatCondition: 'otima',
        petMood: 'feliz',
        petName: 'Thor',
        tutorName: 'Carlos',
        tutorNeighborhood: 'Centro',
      },
      {
        id: 'appt-3',
        petId: 'pet-3',
        tutorId: 'tut-3',
        scheduledDate: '2026-12-28',
        scheduledTime: '14:30',
        estimatedEndTime: '15:30',
        durationMinutes: 60,
        status: 'agendado',
        groomerName: 'Valéria',
        perfumeLevel: 1,
        accessoryApplied: 'bandana',
        taxiMode: 'buscar',
        taxiFeeCents: 1500,
        services: [{ serviceId: 's3', name: 'Banho & Hidratação', priceCents: 9500, durationMinutes: 60 }],
        totalCents: 11000,
        paymentStatus: 'pacote',
        paymentMethod: 'pacote',
        careNotes: '',
        reportCardNotes: '',
        coatCondition: 'otima',
        petMood: 'tranquilo',
        petName: 'Mel',
        tutorName: 'Fernanda',
        tutorNeighborhood: 'Wanel Ville',
      },
    ],
    financeAppointments: [
      {
        id: 'appt-tmr-1',
        petId: 'pet-4',
        tutorId: 'tut-4',
        scheduledDate: '2026-12-29',
        scheduledTime: '08:30',
        durationMinutes: 60,
        status: 'agendado',
        groomerName: 'Valéria',
        taxiMode: 'nenhum',
        taxiFeeCents: 0,
        services: [{ serviceId: 's2', name: 'Banho Simples', priceCents: 6500, durationMinutes: 60 }],
        totalCents: 6500,
        paymentStatus: 'pendente',
        paymentMethod: 'pix',
        petName: 'Pipoca',
        tutorName: 'Rafael',
      },
    ],
    weekCounts: {
      '2026-12-28': 3,
      '2026-12-29': 1,
      '2026-12-30': 5,
      '2026-12-31': 0,
    },
    subscriptions: [
      {
        id: 'sub-1',
        tutorId: 'tut-3',
        petId: 'pet-3',
        planId: 'plan-1',
        planName: 'Clube Mensal 4x',
        totalCredits: 4,
        usedCredits: 3,
        priceCents: 26000,
        paymentStatus: 'pago',
        preferredWeekday: 1,
        preferredTime: '14:30',
        taxiMode: 'buscar',
        startDate: '2026-12-01',
        dueDate: '2026-12-31',
        status: 'ativo',
        notes: '',
        petName: 'Mel',
      },
    ],
    financialEntries: [
      // Duplicate of appt-1 (must NOT be double-counted)
      {
        id: 'fe-dup',
        type: 'receita',
        category: 'servico_avulso',
        title: 'Banho Luna',
        amountCents: 11000,
        entryDate: '2026-12-28',
        dueDate: '2026-12-28',
        status: 'pendente',
        paymentMethod: 'pix',
        appointmentId: 'appt-1',
        notes: '',
      },
      // Standalone pending revenue due today
      {
        id: 'fe-extra',
        type: 'receita',
        category: 'pacote_assinatura',
        title: 'Saldo Pacote Rex',
        amountCents: 5000,
        entryDate: '2026-12-28',
        dueDate: '2026-12-28',
        status: 'pendente',
        paymentMethod: 'pix',
        notes: '',
      },
      // Expense due within 3 days
      {
        id: 'fe-exp',
        type: 'despesa',
        category: 'insumos_banho',
        title: 'Shampoo Neutro 5L',
        amountCents: 18500,
        entryDate: '2026-12-20',
        dueDate: '2026-12-30',
        status: 'pendente',
        paymentMethod: 'pix',
        notes: '',
      },
    ],
    smartSuggestions: [
      {
        id: 'sug-1',
        kind: 'vizinhanca_rota',
        priority: 'alta',
        title: 'Aproveitar rota no Campolim',
        description: 'Economia estimada combinando coleta.',
        impactLabel: '-18% km',
      },
      {
        id: 'sug-2',
        kind: 'retorno_ciclo',
        priority: 'media',
        title: 'Bob está há 22 dias sem banho',
        description: 'Enviar convite no WhatsApp.',
        impactLabel: '+R$ 85',
      },
    ],
    liveAlerts: [
      {
        id: 'al-1',
        severity: 'urgente',
        title: 'Recado de Mariana (Luna)',
        subtitle: '2 mensagens aguardando resposta',
        actionLabel: 'Responder',
        actionHref: '/',
      },
    ],
  };
}

describe('voiceBriefing formatters', () => {
  it('formats BRL cents naturally for pt-BR speech', () => {
    expect(formatBrlForSpeech(0)).toBe('zero reais');
    expect(formatBrlForSpeech(100)).toBe('1 real');
    expect(formatBrlForSpeech(14800)).toBe('148 reais');
    expect(formatBrlForSpeech(8850)).toBe('88 reais e 50 centavos');
  });

  it('formats HH:mm times naturally for pt-BR speech', () => {
    expect(formatTimeForSpeech('09:00')).toBe('9 horas');
    expect(formatTimeForSpeech('10:30')).toBe('10 e 30');
    expect(formatTimeForSpeech('01:00')).toBe('1 hora');
    expect(formatTimeForSpeech('14:05')).toBe('14 e 5');
  });
});

describe('buildExecutiveBriefing', () => {
  it('cross-references operation, alerts, TaxiDog, deduplicated receivables, packages and tomorrow preview', () => {
    const res = buildExecutiveBriefing({
      payload: makeBasePayload(),
      selectedDate: '2026-12-28',
      mode: 'completo',
      nowHour: 9,
    });

    expect(res.greeting).toBe('Bom dia, Valéria');
    expect(res.headlineStats.totalCount).toBe(3);
    expect(res.headlineStats.remainingCount).toBe(1);
    expect(res.headlineStats.inProgressCount).toBe(1);
    expect(res.headlineStats.readyCount).toBe(1);
    expect(res.headlineStats.deliveredCount).toBe(0);
    expect(res.headlineStats.unreadMessagesCount).toBe(2);
    expect(res.headlineStats.criticalCareCount).toBe(1);
    expect(res.headlineStats.pendingTaxiPickups).toBe(1);
    expect(res.headlineStats.pendingTaxiDropoffs).toBe(1);
    // appt-1 (11000) + fe-extra (5000) without double-counting fe-dup (11000)
    expect(res.headlineStats.pendingReceivablesCents).toBe(16000);
    // appt-2 (7000 pago) + appt-3 (11000 pacote)
    expect(res.headlineStats.confirmedRevenueCents).toBe(18000);
    expect(res.headlineStats.dueExpensesCount).toBe(1);
    expect(res.headlineStats.dueExpensesCents).toBe(18500);
    expect(res.headlineStats.expiringPackagesCount).toBe(1);
    expect(res.headlineStats.tomorrowCount).toBe(1);
    expect(res.tomorrowPetsPreview[0].petName).toBe('Pipoca');
    expect(res.headlineStats.estimatedFinishTime).toBe('15:30');

    const joined = res.segments.map((s) => s.text).join(' ');
    expect(joined).toContain('Zero perfume');
    expect(joined).toContain('Luna');
    expect(joined).toContain('Pipoca');
    expect(joined).toContain('160 reais');
    expect(joined).not.toContain('undefined');
    expect(joined).not.toContain('NaN');
  });

  it('produces distinct scripts for all 4 modes with safe utterance length', () => {
    const payload = makeBasePayload();
    const rapido = buildExecutiveBriefing({ payload, selectedDate: '2026-12-28', mode: 'rapido', nowHour: 10 });
    const completo = buildExecutiveBriefing({ payload, selectedDate: '2026-12-28', mode: 'completo', nowHour: 10 });
    const pendencias = buildExecutiveBriefing({ payload, selectedDate: '2026-12-28', mode: 'pendencias', nowHour: 10 });
    const agenda = buildExecutiveBriefing({ payload, selectedDate: '2026-12-28', mode: 'agenda', nowHour: 10 });

    expect(completo.segments.length).toBeGreaterThan(rapido.segments.length);
    expect(pendencias.segments.map((s) => s.text).join(' ')).toContain('Faltam iniciar');
    expect(agenda.segments.map((s) => s.text).join(' ')).toContain('Thor');

    for (const run of [rapido, completo, pendencias, agenda]) {
      for (const seg of run.segments) {
        expect(seg.text.length).toBeLessThanOrEqual(240);
        expect(seg.text).not.toContain('NaN');
        expect(seg.text).not.toContain('undefined');
      }
    }
  });

  it('handles an empty day gracefully with zero errors or NaN', () => {
    const payload = makeBasePayload();
    payload.appointments = [];
    payload.financeAppointments = [];
    payload.weekCounts = {};
    payload.subscriptions = [];
    payload.financialEntries = [];
    payload.smartSuggestions = [];
    payload.liveAlerts = [];

    const res = buildExecutiveBriefing({
      payload,
      selectedDate: '2026-12-28',
      mode: 'rapido',
      nowHour: 19,
    });

    expect(res.greeting).toBe('Boa noite, Valéria');
    expect(res.headlineStats.totalCount).toBe(0);
    expect(res.headlineStats.estimatedFinishTime).toBeNull();
    expect(res.segments.length).toBeGreaterThan(0);
    expect(res.segments.map((s) => s.text).join(' ')).not.toContain('NaN');
  });
});

describe('assistant personas and bidirectional queries', () => {
  it('customizes opening and closing scripts for jarvis, stella and direto personas', () => {
    const payload = makeBasePayload();
    const jarvis = buildExecutiveBriefing({
      payload,
      selectedDate: '2026-12-28',
      mode: 'completo',
      persona: 'jarvis',
      assistantName: 'J.A.R.V.I.S.',
      commanderTitle: 'Comandante Valéria',
      nowHour: 9,
    });
    const stella = buildExecutiveBriefing({
      payload,
      selectedDate: '2026-12-28',
      mode: 'completo',
      persona: 'stella',
      assistantName: 'Stella',
      nowHour: 9,
    });
    const direto = buildExecutiveBriefing({
      payload,
      selectedDate: '2026-12-28',
      mode: 'completo',
      persona: 'direto',
      nowHour: 9,
    });

    expect(jarvis.segments[0].text).toContain('Comandante Valéria');
    expect(jarvis.segments[jarvis.segments.length - 1].text).toContain('sob seu comando');
    expect(stella.segments[0].text).toContain('Stella');
    expect(direto.segments[0].text).toContain('Bom dia, Valéria');
  });

  it('answers natural pt-BR operational voice queries accurately', () => {
    const payload = makeBasePayload();

    const ready = answerAssistantQuery({
      query: 'Quem está pronto para entrega?',
      payload,
      selectedDate: '2026-12-28',
      persona: 'jarvis',
      commanderTitle: 'Comandante Valéria',
      nowHour: 10,
    });
    expect(ready.intent).toBe('prontos');
    expect(ready.stageFilter).toBe('prontos');
    expect(ready.spokenLines.join(' ')).toContain('Luna');

    const alerts = answerAssistantQuery({
      query: 'Tem recado ou alergia hoje?',
      payload,
      selectedDate: '2026-12-28',
      persona: 'jarvis',
      nowHour: 10,
    });
    expect(alerts.intent).toBe('alertas_recados');
    expect(alerts.appointmentId).toBe('appt-1');

    const cash = answerAssistantQuery({
      query: 'Abrir caixa e ver quanto falta receber',
      payload,
      selectedDate: '2026-12-28',
      persona: 'stella',
      nowHour: 10,
    });
    expect(cash.intent).toBe('caixa_contas');
    expect(cash.href).toBe('/financeiro');
    expect(cash.spokenLines.join(' ')).toContain('160 reais');

    const newMission = answerAssistantQuery({
      query: 'Lançar missão agora',
      payload,
      selectedDate: '2026-12-28',
      persona: 'jarvis',
      nowHour: 10,
    });
    expect(newMission.openNewMission).toBe(true);
  });

  it('answers specific pet, groomer, free-slot, pending-PIX and multi-turn pronoun queries', () => {
    const payload = makeBasePayload();
    payload.appointments[0].tutorPhone = '(15) 99999-1234';

    const petDossier = answerAssistantQuery({
      query: 'Como está a Luna?',
      payload,
      selectedDate: '2026-12-28',
      persona: 'jarvis',
      nowHour: 10,
    });
    expect(petDossier.intent).toBe('ficha_pet');
    expect(petDossier.appointmentId).toBe('appt-1');
    expect(petDossier.focusedPetName).toBe('Luna');
    expect(petDossier.spokenLines.join(' ')).toContain('Mariana');

    const followUpPhone = answerAssistantQuery({
      query: 'Qual o telefone dela?',
      payload,
      selectedDate: '2026-12-28',
      persona: 'jarvis',
      nowHour: 10,
      history: [
        { role: 'user', text: 'Como está a Luna?' },
        {
          role: 'assistant',
          text: petDossier.spokenLines.join(' '),
          focusedPetName: 'Luna',
          appointmentId: 'appt-1',
          intent: 'ficha_pet',
        },
      ],
    });
    expect(followUpPhone.intent).toBe('ficha_pet');
    expect(followUpPhone.spokenLines.join(' ')).toContain('(15) 99999-1234');

    const followUpNeighborhood = answerAssistantQuery({
      query: 'E qual o bairro dela?',
      payload,
      selectedDate: '2026-12-28',
      persona: 'jarvis',
      nowHour: 10,
      history: [
        {
          role: 'assistant',
          text: 'Luna pronta',
          focusedPetName: 'Luna',
          appointmentId: 'appt-1',
        },
      ],
    });
    expect(followUpNeighborhood.spokenLines.join(' ')).toContain('Campolim');

    const groomer = answerAssistantQuery({
      query: 'Como está a bancada da Camila?',
      payload,
      selectedDate: '2026-12-28',
      persona: 'jarvis',
      nowHour: 10,
    });
    expect(groomer.intent).toBe('equipe_bancada');
    expect(groomer.spokenLines.join(' ')).toContain('Camila');

    const freeSlots = answerAssistantQuery({
      query: 'Qual o melhor horário livre hoje?',
      payload,
      selectedDate: '2026-12-28',
      persona: 'jarvis',
      nowHour: 10,
    });
    expect(freeSlots.intent).toBe('horarios_livres');
    expect(freeSlots.visualSummary).toMatch(/\d{2}:\d{2}–\d{2}:\d{2}/);

    const whoOwes = answerAssistantQuery({
      query: 'Quem falta pagar hoje?',
      payload,
      selectedDate: '2026-12-28',
      persona: 'jarvis',
      nowHour: 10,
    });
    expect(whoOwes.intent).toBe('caixa_contas');
    expect(whoOwes.spokenLines.join(' ')).toContain('Luna');
    expect(whoOwes.spokenLines.join(' ')).toContain('160 reais');
  });
});

describe('polishTextForSpeech', () => {
  it('expands acronyms, BRL amounts, times, abbreviations and visual separators naturally', async () => {
    const { polishTextForSpeech } = await import('../voiceBriefing');
    const out = polishTextForSpeech(
      'J.A.R.V.I.S. · TaxiDog com 2 col. e 1 entr. · PIX R$ 120,50 ~15:30; 1º pacote (3 cr.)'
    );
    expect(out).toContain('Járvis');
    expect(out).toContain('Táxi Dog');
    expect(out).toContain('2 coletas');
    expect(out).toContain('1 entrega');
    expect(out).toContain('Pix 120 reais e 50 centavos');
    expect(out).toContain('por volta das 15 e 30');
    expect(out).toContain('primeiro pacote');
    expect(out).toContain('3 créditos');
    expect(out).not.toContain('·');
    expect(out).not.toContain(';');
  });
});


