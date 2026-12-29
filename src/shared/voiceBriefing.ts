import {
  STATUS_META,
  formatBrl,
  type Appointment,
  type AssistantPersonaId,
  type FinanceAppointmentRecord,
  type FinancialEntry,
  type LiveAlert,
  type Pet,
  type ShopSettings,
  type SmartSuggestion,
  type Subscription,
  type Tutor,
} from './types';

export type BriefingMode = 'rapido' | 'completo' | 'pendencias' | 'agenda';

export type AssistantQueryIntent =
  | 'o_que_falta'
  | 'prontos'
  | 'alertas_recados'
  | 'caixa_contas'
  | 'taxidog'
  | 'amanha_calendario'
  | 'pacotes'
  | 'acao_navegar'
  | 'resumo_geral';

export interface AssistantQueryResult {
  intent: AssistantQueryIntent;
  title: string;
  spokenLines: string[];
  visualSummary: string;
  href?: string;
  appointmentId?: string;
  stageFilter?: 'todos' | 'em_curso' | 'prontos' | 'taxidog';
  openNewMission?: boolean;
}

export const QUICK_ASSISTANT_PROMPTS: Array<{ label: string; query: string }> = [
  { label: 'O que falta hoje?', query: 'O que falta hoje?' },
  { label: 'Quem está pronto?', query: 'Quem está pronto para entrega?' },
  { label: 'Recados & Alertas', query: 'Tem recados ou alertas críticos?' },
  { label: 'Como está o caixa?', query: 'Como está o caixa e as contas?' },
  { label: 'Agenda de amanhã', query: 'Como está a agenda de amanhã?' },
];

export type BriefingChapterId =
  | 'operacao'
  | 'clientes_alertas'
  | 'taxidog'
  | 'caixa_pacotes'
  | 'calendario';

export interface BriefingActionLink {
  label: string;
  href?: string;
  appointmentId?: string;
  stageFilter?: 'todos' | 'em_curso' | 'prontos' | 'taxidog';
}

export interface BriefingChapter {
  id: BriefingChapterId;
  title: string;
  shortLabel: string;
  badge: string;
  severity: 'ok' | 'atencao' | 'urgente';
  headline: string;
  visualBullets: string[];
  spokenSentences: string[];
  actions: BriefingActionLink[];
}

export interface SpokenSegment {
  index: number;
  chapterId: BriefingChapterId;
  chapterTitle: string;
  text: string;
}

export interface ExecutiveBriefingPayload {
  todayIso: string;
  selectedDate: string;
  settings: ShopSettings;
  tutors: Tutor[];
  pets: Pet[];
  appointments: Appointment[];
  financeAppointments?: FinanceAppointmentRecord[];
  weekCounts: Record<string, number>;
  subscriptions: Subscription[];
  financialEntries: FinancialEntry[];
  smartSuggestions: SmartSuggestion[];
  liveAlerts: LiveAlert[];
}

export interface ExecutiveBriefingResult {
  greeting: string;
  managerFirstName: string;
  isToday: boolean;
  dateLabel: string;
  headlineStats: {
    totalCount: number;
    remainingCount: number;
    inProgressCount: number;
    readyCount: number;
    deliveredCount: number;
    criticalCareCount: number;
    unreadMessagesCount: number;
    pendingTaxiPickups: number;
    pendingTaxiDropoffs: number;
    confirmedRevenueCents: number;
    pendingReceivablesCents: number;
    dueExpensesCount: number;
    dueExpensesCents: number;
    expiringPackagesCount: number;
    tomorrowCount: number;
    tomorrowIso: string;
    estimatedFinishTime: string | null;
  };
  tomorrowPetsPreview: Array<{
    time: string;
    petName: string;
    tutorName: string;
    servicesLabel: string;
  }>;
  upcomingDays: Array<{
    iso: string;
    label: string;
    shortDow: string;
    count: number;
    isTomorrow: boolean;
  }>;
  urgentPetItems: Array<{
    appointmentId: string;
    petName: string;
    time: string;
    reason: string;
    severity: 'urgente' | 'atencao';
  }>;
  chapters: BriefingChapter[];
  segments: SpokenSegment[];
  estimatedDurationSeconds: number;
}

export const BRIEFING_MODE_META: Array<{
  id: BriefingMode;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'rapido',
    label: 'Rápido (~30s)',
    shortLabel: 'Rápido 30s',
    description: 'O pulso essencial do dia: o que falta, prontos, alertas críticos e amanhã.',
  },
  {
    id: 'completo',
    label: 'Briefing Completo',
    shortLabel: 'Completo',
    description: 'Todos os 5 capítulos: operação, clientes, TaxiDog, caixa e calendário.',
  },
  {
    id: 'pendencias',
    label: 'O Que Falta & Alertas',
    shortLabel: 'Pendências',
    description: 'Foco direto em atrasos, recados de tutores, PIX, contas e pacotes.',
  },
  {
    id: 'agenda',
    label: 'Agenda & Calendário',
    shortLabel: 'Agenda',
    description: 'Lista cliente por cliente do dia e previsão dos próximos dias da semana.',
  },
];

const MONTHS_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const DOW_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DOW_LONG_PT = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];

const MAX_SEGMENT_CHARS = 195;

function parseIsoUtc(iso: string): Date {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : '2026-12-28';
  const [y, m, d] = safe.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoUtc(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function sanitizeText(raw?: string | null): string {
  return (raw || '').replace(/\s+/g, ' ').trim();
}

function joinNaturalList(items: string[], maxItems = 4): string {
  const clean = items.map((i) => sanitizeText(i)).filter(Boolean);
  if (clean.length === 0) return '';
  const visible = clean.slice(0, maxItems);
  const rest = clean.length - visible.length;
  if (visible.length === 1) return visible[0];
  if (rest > 0) {
    return `${visible.join(', ')} e mais ${rest}`;
  }
  return `${visible.slice(0, -1).join(', ')} e ${visible[visible.length - 1]}`;
}

export function formatBrlForSpeech(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  const abs = Math.abs(safe);
  const reais = Math.floor(abs / 100);
  const centavos = abs % 100;
  const prefix = safe < 0 ? 'menos ' : '';

  if (reais === 0 && centavos === 0) return 'zero reais';
  const reaisPart =
    reais === 0 ? '' : reais === 1 ? '1 real' : `${reais} reais`;
  const centavosPart =
    centavos === 0 ? '' : centavos === 1 ? '1 centavo' : `${centavos} centavos`;

  if (reaisPart && centavosPart) return `${prefix}${reaisPart} e ${centavosPart}`;
  return `${prefix}${reaisPart || centavosPart}`;
}

export function formatTimeForSpeech(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(sanitizeText(hhmm));
  if (!match) return sanitizeText(hhmm);
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return sanitizeText(hhmm);
  if (m === 0) return h === 1 ? '1 hora' : `${h} horas`;
  return `${h} e ${m}`;
}

export function formatDateHumanPt(iso: string, todayIso: string): string {
  if (iso === todayIso) return 'hoje';
  if (iso === addDaysIso(todayIso, 1)) return 'amanhã';
  if (iso === addDaysIso(todayIso, -1)) return 'ontem';
  const dt = parseIsoUtc(iso);
  const dow = DOW_LONG_PT[dt.getUTCDay()];
  const day = dt.getUTCDate();
  const month = MONTHS_PT[dt.getUTCMonth()];
  return `${dow}, ${day} de ${month}`;
}

function splitSentenceForSpeech(text: string, maxLen = MAX_SEGMENT_CHARS): string[] {
  const clean = sanitizeText(text);
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks: string[] = [];
  let remaining = clean;
  while (remaining.length > maxLen) {
    let cut = remaining.lastIndexOf('. ', maxLen);
    if (cut < 60) cut = remaining.lastIndexOf('; ', maxLen);
    if (cut < 60) cut = remaining.lastIndexOf(', ', maxLen);
    if (cut < 60) cut = remaining.lastIndexOf(' ', maxLen);
    if (cut <= 0) cut = maxLen;
    chunks.push(remaining.slice(0, cut).trim().replace(/[;,]$/, ''));
    remaining = remaining.slice(cut).trim().replace(/^[.,;]\s*/, '');
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

function buildSegments(
  raw: Array<{ chapterId: BriefingChapterId; chapterTitle: string; text: string }>
): SpokenSegment[] {
  const out: SpokenSegment[] = [];
  for (const item of raw) {
    for (const part of splitSentenceForSpeech(item.text)) {
      out.push({
        index: out.length,
        chapterId: item.chapterId,
        chapterTitle: item.chapterTitle,
        text: part,
      });
    }
  }
  return out;
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function getGreetingByHour(nowHour?: number): string {
  const hour =
    typeof nowHour === 'number' && Number.isFinite(nowHour)
      ? nowHour
      : new Date().getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function extractFirstName(fullName?: string | null): string {
  const first = sanitizeText(fullName).split(' ')[0];
  return first || 'Valéria';
}

function summarizeServices(appt: { services?: Array<{ name: string }> }): string {
  const names = (appt.services || []).map((s) => sanitizeText(s.name)).filter(Boolean);
  if (names.length === 0) return 'banho';
  return joinNaturalList(names, 2);
}

export function buildExecutiveBriefing(input: {
  payload: ExecutiveBriefingPayload;
  selectedDate: string;
  mode: BriefingMode;
  nowHour?: number;
  persona?: AssistantPersonaId;
  assistantName?: string;
  commanderTitle?: string;
}): ExecutiveBriefingResult {
  const { payload, mode, nowHour } = input;
  const persona: AssistantPersonaId = input.persona || 'direto';
  const selectedDate = input.selectedDate || payload.selectedDate || payload.todayIso;
  const todayIso = payload.todayIso || selectedDate;
  const isToday = selectedDate === todayIso;
  const dateLabel = formatDateHumanPt(selectedDate, todayIso);
  const managerFirstName = extractFirstName(payload.settings?.ceoName);
  const commanderTitle = sanitizeText(input.commanderTitle) || `Comandante ${managerFirstName}`;
  const assistantName = sanitizeText(input.assistantName) || (persona === 'stella' ? 'Stella' : 'J.A.R.V.I.S.');
  const greeting = `${getGreetingByHour(nowHour)}, ${managerFirstName}`;

  const dayAppts = (payload.appointments || [])
    .filter((a) => a.status !== 'cancelado')
    .slice()
    .sort((a, b) => (a.scheduledTime || '').localeCompare(b.scheduledTime || ''));

  const remainingAppts = dayAppts.filter((a) =>
    ['agendado', 'embarque'].includes(a.status)
  );
  const inProgressAppts = dayAppts.filter((a) =>
    ['checkin', 'banho', 'secagem'].includes(a.status)
  );
  const readyAppts = dayAppts.filter((a) => a.status === 'pronto');
  const deliveredAppts = dayAppts.filter((a) => a.status === 'entregue');

  const openAppts = dayAppts.filter((a) => a.status !== 'entregue');
  const finishPool = openAppts.length > 0 ? openAppts : dayAppts;
  const estimatedFinishTime =
    finishPool
      .map((a) => sanitizeText(a.estimatedEndTime))
      .filter((t) => /^\d{2}:\d{2}$/.test(t))
      .sort()
      .pop() || null;

  // --- Chapter 1: Operação & O Que Falta ---
  const nextPending = remainingAppts[0] || inProgressAppts[0] || null;
  const groomerCounts = new Map<string, number>();
  for (const appt of dayAppts) {
    const groomer = sanitizeText(appt.groomerName) || 'Equipe';
    groomerCounts.set(groomer, (groomerCounts.get(groomer) || 0) + 1);
  }
  const groomerSummary = Array.from(groomerCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, cnt]) => `${name}: ${cnt}`);

  const operacaoBullets: string[] = [];
  const operacaoSpoken: string[] = [];

  if (dayAppts.length === 0) {
    operacaoBullets.push(`Nenhum atendimento agendado para ${dateLabel}.`);
    operacaoBullets.push('Ótimo momento para ativar retornos no WhatsApp ou organizar insumos.');
    operacaoSpoken.push(
      `Para ${dateLabel} ainda não há atendimentos agendados na agenda.`
    );
    operacaoSpoken.push(
      'É um bom momento para confirmar encaixes com clientes pendentes ou organizar a estação.'
    );
  } else {
    operacaoBullets.push(
      `${pluralize(dayAppts.length, 'missão agendada', 'missões agendadas')}: ${remainingAppts.length} a iniciar, ${inProgressAppts.length} na bancada, ${readyAppts.length} prontos e ${deliveredAppts.length} entregues.`
    );
    if (readyAppts.length > 0) {
      const readyNames = joinNaturalList(readyAppts.map((a) => a.petName || 'Pet'));
      operacaoBullets.push(`Aguardando retirada ou entrega: ${readyNames}.`);
    }
    if (nextPending) {
      operacaoBullets.push(
        `Próximo foco: ${nextPending.scheduledTime} · ${nextPending.petName || 'Pet'} (${nextPending.tutorName || 'Tutor'}) com ${nextPending.groomerName || 'equipe'}.`
      );
    }
    if (estimatedFinishTime) {
      operacaoBullets.push(`Previsão de término da última bancada: ~${estimatedFinishTime}.`);
    }
    if (groomerSummary.length > 0) {
      operacaoBullets.push(`Distribuição da equipe: ${groomerSummary.join(' · ')}.`);
    }

    operacaoSpoken.push(
      `${isToday ? 'Hoje' : `Em ${dateLabel}`} temos ${pluralize(dayAppts.length, 'atendimento agendado', 'atendimentos agendados')}.`
    );
    if (deliveredAppts.length > 0 || readyAppts.length > 0) {
      operacaoSpoken.push(
        `${deliveredAppts.length} já ${deliveredAppts.length === 1 ? 'foi entregue' : 'foram entregues'}, ${inProgressAppts.length} ${inProgressAppts.length === 1 ? 'está' : 'estão'} em atendimento e faltam iniciar ${remainingAppts.length}.`
      );
    } else {
      operacaoSpoken.push(
        `${inProgressAppts.length} ${inProgressAppts.length === 1 ? 'está' : 'estão'} na bancada e ainda faltam iniciar ${remainingAppts.length}.`
      );
    }

    if (readyAppts.length > 0) {
      const readyNames = joinNaturalList(readyAppts.map((a) => a.petName || 'pet'));
      operacaoSpoken.push(
        `Atenção: ${readyNames} ${readyAppts.length === 1 ? 'está pronto aguardando retirada ou entrega' : 'estão prontos aguardando retirada ou entrega'}.`
      );
    }
    if (nextPending) {
      operacaoSpoken.push(
        `O próximo da fila é ${nextPending.petName || 'um pet'}, às ${formatTimeForSpeech(nextPending.scheduledTime)}, com ${nextPending.groomerName || 'a equipe'}.`
      );
    }
    if (estimatedFinishTime && openAppts.length > 0) {
      operacaoSpoken.push(
        `A previsão de encerramento da bancada é às ${formatTimeForSpeech(estimatedFinishTime)}.`
      );
    }
  }

  const operacaoSeverity: BriefingChapter['severity'] =
    readyAppts.length > 0
      ? 'atencao'
      : remainingAppts.length > 0 || inProgressAppts.length > 0
        ? 'ok'
        : 'ok';

  const operacaoChapter: BriefingChapter = {
    id: 'operacao',
    title: 'Operação & O Que Falta',
    shortLabel: 'Operação',
    badge:
      dayAppts.length === 0
        ? 'Agenda livre'
        : remainingAppts.length > 0
          ? `Faltam ${remainingAppts.length}`
          : readyAppts.length > 0
            ? `${readyAppts.length} prontos`
            : 'Em dia',
    severity: operacaoSeverity,
    headline:
      dayAppts.length === 0
        ? 'Nenhum pet agendado ainda'
        : readyAppts.length > 0
          ? `${readyAppts.length} pronto${readyAppts.length === 1 ? '' : 's'} p/ pouso · faltam ${remainingAppts.length}`
          : remainingAppts.length > 0
            ? `Faltam iniciar ${remainingAppts.length} de ${dayAppts.length}`
            : inProgressAppts.length > 0
              ? `${inProgressAppts.length} em bancada · zero fila`
              : 'Todas as missões concluídas!',
    visualBullets: operacaoBullets,
    spokenSentences: operacaoSpoken,
    actions: [
      ...(remainingAppts.length > 0 || inProgressAppts.length > 0
        ? [{ label: 'Filtrar em curso', stageFilter: 'em_curso' as const }]
        : []),
      ...(readyAppts.length > 0
        ? [{ label: 'Ver prontos', stageFilter: 'prontos' as const }]
        : []),
    ],
  };

  // --- Chapter 2: Clientes, Cuidados Críticos & Recados ---
  const urgentPetItems: ExecutiveBriefingResult['urgentPetItems'] = [];
  let unreadMessagesCount = 0;

  for (const appt of dayAppts) {
    const petName = appt.petName || 'Pet';
    const unread = appt.unreadTutorMessages || 0;
    if (unread > 0) {
      unreadMessagesCount += unread;
      urgentPetItems.push({
        appointmentId: appt.id,
        petName,
        time: appt.scheduledTime,
        reason: `${pluralize(unread, 'recado do tutor', 'recados do tutor')} na Sala de Espera`,
        severity: 'urgente',
      });
    }

    const alerts = (appt.petHealthAlerts || []).map((t) => sanitizeText(t)).filter(Boolean);
    const notePieces: string[] = [];
    if (appt.perfumeLevel === 0) notePieces.push('Zero perfume');
    if (alerts.length > 0) notePieces.push(alerts.join(', '));
    if (appt.coatCondition === 'pele_sensivel') notePieces.push('Pele sensível');
    if (appt.coatCondition === 'muitos_nos') notePieces.push('Muitos nós');
    const care = sanitizeText(appt.careNotes);
    if (care) notePieces.push(care);

    if (notePieces.length > 0) {
      urgentPetItems.push({
        appointmentId: appt.id,
        petName,
        time: appt.scheduledTime,
        reason: notePieces.join(' · '),
        severity: appt.perfumeLevel === 0 || alerts.length > 0 ? 'urgente' : 'atencao',
      });
    }
  }

  const criticalPetIds = new Set(urgentPetItems.map((u) => u.appointmentId));
  const isTutorMessageItem = (item: { reason: string }) => /recados? do tutor/i.test(item.reason);
  const criticalCareCount = urgentPetItems.filter((u) => !isTutorMessageItem(u)).length;

  const clientesBullets: string[] = [];
  const clientesSpoken: string[] = [];

  if (unreadMessagesCount > 0) {
    const msgPets = joinNaturalList(
      dayAppts
        .filter((a) => (a.unreadTutorMessages || 0) > 0)
        .map((a) => a.petName || 'Pet')
    );
    clientesBullets.push(
      `${pluralize(unreadMessagesCount, 'mensagem não lida', 'mensagens não lidas')} na Sala de Espera (${msgPets}).`
    );
    clientesSpoken.push(
      `Você tem ${pluralize(unreadMessagesCount, 'mensagem não lida', 'mensagens não lidas')} de tutores na sala de espera, envolvendo ${msgPets}.`
    );
  }

  const careItems = urgentPetItems.filter((u) => !isTutorMessageItem(u));
  if (careItems.length > 0) {
    for (const item of careItems.slice(0, 4)) {
      clientesBullets.push(`${item.time} · ${item.petName}: ${item.reason}.`);
    }
    const careVoice = careItems
      .slice(0, 3)
      .map((item) => `${item.petName}, com ${item.reason}`)
      .join('; ');
    clientesSpoken.push(
      `Cuidados críticos do dia: ${careVoice}.`
    );
  }

  if (dayAppts.length > 0) {
    for (const appt of dayAppts.slice(0, 6)) {
      clientesBullets.push(
        `${appt.scheduledTime} · ${appt.petName || 'Pet'} (${appt.tutorName || 'Tutor'}) — ${STATUS_META[appt.status].shortLabel} · ${summarizeServices(appt)}.`
      );
    }
    if (dayAppts.length > 6) {
      clientesBullets.push(`+ ${dayAppts.length - 6} outro(s) atendimento(s) na agenda do dia.`);
    }
  } else {
    clientesBullets.push('Sem alertas de saúde ou recados pendentes na agenda selecionada.');
    clientesSpoken.push('Não há recados de tutores nem alertas de saúde pendentes para esta data.');
  }

  if (dayAppts.length > 0 && unreadMessagesCount === 0 && careItems.length === 0) {
    clientesSpoken.push(
      'Nenhum recado novo de tutor e nenhum alerta especial de alergia ou zero perfume hoje.'
    );
  }

  const agendaLineSpoken = dayAppts.map(
    (appt) =>
      `Às ${formatTimeForSpeech(appt.scheduledTime)}, ${appt.petName || 'pet'}, de ${appt.tutorName || 'tutor'}, ${summarizeServices(appt)}, com ${appt.groomerName || 'equipe'}, status ${STATUS_META[appt.status].shortLabel}.`
  );

  const clientesSeverity: BriefingChapter['severity'] =
    unreadMessagesCount > 0 || urgentPetItems.some((u) => u.severity === 'urgente')
      ? 'urgente'
      : careItems.length > 0
        ? 'atencao'
        : 'ok';

  const clientesChapter: BriefingChapter = {
    id: 'clientes_alertas',
    title: 'Clientes, Cuidados & Recados',
    shortLabel: 'Alertas',
    badge:
      unreadMessagesCount > 0
        ? `${unreadMessagesCount} recado${unreadMessagesCount === 1 ? '' : 's'}`
        : criticalCareCount > 0
          ? `${criticalCareCount} alerta${criticalCareCount === 1 ? '' : 's'}`
          : `${criticalPetIds.size} em foco`,
    severity: clientesSeverity,
    headline:
      unreadMessagesCount > 0
        ? `${pluralize(unreadMessagesCount, 'recado', 'recados')} de tutores + ${pluralize(criticalCareCount, 'cuidado', 'cuidados')}`
        : criticalCareCount > 0
          ? `${pluralize(criticalCareCount, 'pet exige', 'pets exigem')} cuidado especial`
          : dayAppts.length > 0
            ? 'Sem alertas críticos ou recados pendentes'
            : 'Nenhum alerta registrado',
    visualBullets: clientesBullets,
    spokenSentences: clientesSpoken,
    actions: urgentPetItems.slice(0, 2).map((item) => ({
      label: `Abrir ${item.petName}`,
      appointmentId: item.appointmentId,
    })),
  };

  // --- Chapter 3: Logística TaxiDog ---
  const taxiAppts = dayAppts.filter((a) => a.taxiMode !== 'nenhum');
  const pendingPickups = taxiAppts.filter(
    (a) =>
      (a.taxiMode === 'buscar' || a.taxiMode === 'leva_e_traz') &&
      ['agendado', 'embarque'].includes(a.status)
  );
  const pendingDropoffs = taxiAppts.filter(
    (a) =>
      (a.taxiMode === 'levar' || a.taxiMode === 'leva_e_traz') &&
      a.status !== 'entregue'
  );
  const soloRidePets = taxiAppts.filter((a) => a.petSoloRideRequired);
  const neighborhoods = Array.from(
    new Set(taxiAppts.map((a) => sanitizeText(a.tutorNeighborhood)).filter(Boolean))
  );
  const routeSug = (payload.smartSuggestions || []).find((s) => s.kind === 'vizinhanca_rota');

  const taxiBullets: string[] = [];
  const taxiSpoken: string[] = [];

  if (taxiAppts.length === 0) {
    taxiBullets.push('Nenhuma corrida de TaxiDog agendada para esta data.');
    taxiSpoken.push('Não há corridas de táxi dog agendadas para esta data.');
  } else {
    taxiBullets.push(
      `${pluralize(taxiAppts.length, 'missão com TaxiDog', 'missões com TaxiDog')}: ${pendingPickups.length} coleta(s) e ${pendingDropoffs.length} entrega(s) pendentes.`
    );
    if (soloRidePets.length > 0) {
      taxiBullets.push(
        `Transporte individual obrigatório (Solo): ${joinNaturalList(soloRidePets.map((a) => a.petName || 'Pet'))}.`
      );
    }
    if (neighborhoods.length > 0) {
      taxiBullets.push(`Bairros na rota: ${joinNaturalList(neighborhoods, 5)}.`);
    }
    if (routeSug) {
      taxiBullets.push(`Oportunidade de carona: ${routeSug.title}.`);
    }

    taxiSpoken.push(
      `No táxi dog, faltam ${pluralize(pendingPickups.length, 'coleta', 'coletas')} e ${pluralize(pendingDropoffs.length, 'entrega', 'entregas')}.`
    );
    if (soloRidePets.length > 0) {
      taxiSpoken.push(
        `Lembrete de rota: ${joinNaturalList(soloRidePets.map((a) => a.petName || 'pet'))} precisa viajar sozinho no carro.`
      );
    }
    if (neighborhoods.length > 0) {
      taxiSpoken.push(`Os bairros na rota são ${joinNaturalList(neighborhoods, 4)}.`);
    }
    if (routeSug) {
      taxiSpoken.push(`Dica de economia: ${routeSug.title}.`);
    }
  }

  const taxiChapter: BriefingChapter = {
    id: 'taxidog',
    title: 'Logística TaxiDog',
    shortLabel: 'TaxiDog',
    badge:
      taxiAppts.length === 0
        ? 'Sem rotas'
        : `${pendingPickups.length} coleta · ${pendingDropoffs.length} entr.`,
    severity:
      soloRidePets.length > 0 || pendingPickups.length > 0
        ? 'atencao'
        : 'ok',
    headline:
      taxiAppts.length === 0
        ? 'Sem coletas ou entregas hoje'
        : `${pendingPickups.length} coleta${pendingPickups.length === 1 ? '' : 's'} e ${pendingDropoffs.length} entrega${pendingDropoffs.length === 1 ? '' : 's'} restantes`,
    visualBullets: taxiBullets,
    spokenSentences: taxiSpoken,
    actions: [
      ...(taxiAppts.length > 0
        ? [
            { label: 'Filtrar TaxiDog', stageFilter: 'taxidog' as const },
            { label: 'Abrir Órbita TaxiDog', href: '/rotas' },
          ]
        : [{ label: 'Ver rotas', href: '/rotas' }]),
    ],
  };

  // --- Chapter 4: Caixa, Pendências & Pacotes ---
  const dayApptIds = new Set(dayAppts.map((a) => a.id));
  const pendingApptIds = new Set(
    dayAppts.filter((a) => a.paymentStatus === 'pendente').map((a) => a.id)
  );

  const apptConfirmedCents = dayAppts
    .filter((a) => a.paymentStatus === 'pago' || a.paymentStatus === 'pacote')
    .reduce((sum, a) => sum + (a.totalCents || 0), 0);

  const extraPaidEntriesCents = (payload.financialEntries || [])
    .filter(
      (e) =>
        e.type === 'receita' &&
        e.status === 'pago' &&
        e.entryDate === selectedDate &&
        (!e.appointmentId || !dayApptIds.has(e.appointmentId))
    )
    .reduce((sum, e) => sum + (e.amountCents || 0), 0);

  const confirmedRevenueCents = apptConfirmedCents + extraPaidEntriesCents;

  const apptPendingCents = dayAppts
    .filter((a) => a.paymentStatus === 'pendente')
    .reduce((sum, a) => sum + (a.totalCents || 0), 0);

  const extraPendingEntriesCents = (payload.financialEntries || [])
    .filter(
      (e) =>
        e.type === 'receita' &&
        e.status === 'pendente' &&
        e.dueDate === selectedDate &&
        (!e.appointmentId || !pendingApptIds.has(e.appointmentId))
    )
    .reduce((sum, e) => sum + (e.amountCents || 0), 0);

  const pendingReceivablesCents = apptPendingCents + extraPendingEntriesCents;

  const expenseHorizonIso = addDaysIso(todayIso, 3);
  const dueExpenses = (payload.financialEntries || [])
    .filter(
      (e) =>
        e.type === 'despesa' &&
        e.status === 'pendente' &&
        e.dueDate <= expenseHorizonIso
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const dueExpensesCents = dueExpenses.reduce((sum, e) => sum + (e.amountCents || 0), 0);

  const expiringPackages = (payload.subscriptions || []).filter((s) => {
    if (s.status === 'encerrado') return false;
    const remaining = s.totalCredits - s.usedCredits;
    return (
      s.status === 'vencido' ||
      s.status === 'vencendo' ||
      remaining <= 1 ||
      s.paymentStatus === 'pendente'
    );
  });

  const caixaBullets: string[] = [
    `Confirmado no dia: ${formatBrl(confirmedRevenueCents)} · A receber hoje: ${formatBrl(pendingReceivablesCents)}.`,
  ];
  const caixaSpoken: string[] = [
    `No caixa de ${dateLabel}, temos ${formatBrlForSpeech(confirmedRevenueCents)} confirmados e ${formatBrlForSpeech(pendingReceivablesCents)} pendentes a receber.`,
  ];

  if (dueExpenses.length > 0) {
    const names = joinNaturalList(dueExpenses.map((e) => e.title), 3);
    caixaBullets.push(
      `${pluralize(dueExpenses.length, 'conta', 'contas')} vencendo em até 3 dias (${formatBrl(dueExpensesCents)}): ${names}.`
    );
    caixaSpoken.push(
      `Atenção para ${pluralize(dueExpenses.length, 'conta vencendo', 'contas vencendo')} em até 3 dias, somando ${formatBrlForSpeech(dueExpensesCents)}: ${names}.`
    );
  } else {
    caixaBullets.push('Nenhuma conta ou despesa vencendo nos próximos 3 dias.');
  }

  if (expiringPackages.length > 0) {
    const pkgNames = joinNaturalList(
      expiringPackages.map((s) => `${s.petName || 'Pet'} (${Math.max(0, s.totalCredits - s.usedCredits)} cr.)`),
      3
    );
    caixaBullets.push(
      `${pluralize(expiringPackages.length, 'pacote pede', 'pacotes pedem')} atenção ou renovação: ${pkgNames}.`
    );
    caixaSpoken.push(
      `Em pacotes, ${pluralize(expiringPackages.length, 'assinatura precisa', 'assinaturas precisam')} de atenção ou renovação: ${joinNaturalList(expiringPackages.map((s) => s.petName || 'pet'), 3)}.`
    );
  }

  const urgentAlertsCount = (payload.liveAlerts || []).filter(
    (a) => a.severity === 'urgente'
  ).length;
  if (urgentAlertsCount > 0) {
    caixaBullets.push(
      `${pluralize(urgentAlertsCount, 'alerta urgente', 'alertas urgentes')} no sino de obrigações.`
    );
  }

  const caixaSeverity: BriefingChapter['severity'] =
    dueExpenses.some((e) => e.dueDate < todayIso) ||
    expiringPackages.some((s) => s.status === 'vencido')
      ? 'urgente'
      : pendingReceivablesCents > 0 || dueExpenses.length > 0 || expiringPackages.length > 0
        ? 'atencao'
        : 'ok';

  const caixaChapter: BriefingChapter = {
    id: 'caixa_pacotes',
    title: 'Caixa, Contas & Pacotes',
    shortLabel: 'Caixa',
    badge:
      pendingReceivablesCents > 0
        ? `A receber ${formatBrl(pendingReceivablesCents)}`
        : dueExpenses.length > 0
          ? `${dueExpenses.length} conta${dueExpenses.length === 1 ? '' : 's'}`
          : 'Em dia',
    severity: caixaSeverity,
    headline:
      pendingReceivablesCents > 0
        ? `${formatBrl(pendingReceivablesCents)} a receber · ${dueExpenses.length} conta${dueExpenses.length === 1 ? '' : 's'}`
        : dueExpenses.length > 0
          ? `${pluralize(dueExpenses.length, 'conta próxima', 'contas próximas')} (${formatBrl(dueExpensesCents)})`
          : `Confirmado ${formatBrl(confirmedRevenueCents)} · tudo em dia`,
    visualBullets: caixaBullets,
    spokenSentences: caixaSpoken,
    actions: [
      { label: 'Abrir Caixa', href: '/financeiro' },
      ...(expiringPackages.length > 0 ? [{ label: 'Ver Pacotes', href: '/pacotes' }] : []),
    ],
  };

  // --- Chapter 5: Calendário & Informativos da Semana ---
  const tomorrowIso = addDaysIso(selectedDate, 1);
  const finAppts = payload.financeAppointments || [];

  const upcomingDays: ExecutiveBriefingResult['upcomingDays'] = [];
  for (let offset = 1; offset <= 6; offset++) {
    const iso = addDaysIso(selectedDate, offset);
    const dt = parseIsoUtc(iso);
    const finCount = finAppts.filter(
      (a) => a.scheduledDate === iso && a.status !== 'cancelado'
    ).length;
    const weekCount = payload.weekCounts?.[iso] ?? 0;
    const count = Math.max(finCount, weekCount);
    upcomingDays.push({
      iso,
      label: offset === 1 ? 'Amanhã' : `${DOW_SHORT_PT[dt.getUTCDay()]} ${iso.slice(8, 10)}`,
      shortDow: offset === 1 ? 'Am.' : DOW_SHORT_PT[dt.getUTCDay()],
      count,
      isTomorrow: offset === 1,
    });
  }

  const tomorrowPetsPreview = finAppts
    .filter((a) => a.scheduledDate === tomorrowIso && a.status !== 'cancelado')
    .sort((a, b) => (a.scheduledTime || '').localeCompare(b.scheduledTime || ''))
    .map((a) => ({
      time: a.scheduledTime,
      petName: a.petName || 'Pet',
      tutorName: a.tutorName || 'Tutor',
      servicesLabel: summarizeServices(a),
    }));

  const tomorrowCount = Math.max(
    tomorrowPetsPreview.length,
    payload.weekCounts?.[tomorrowIso] ?? 0
  );

  const busiestDay = upcomingDays
    .slice()
    .sort((a, b) => b.count - a.count)[0];
  const openDay = upcomingDays.find((d) => d.count <= 2);

  const topInfoSug = (payload.smartSuggestions || []).find(
    (s) => s.kind !== 'vizinhanca_rota'
  );

  const calendarioBullets: string[] = [];
  const calendarioSpoken: string[] = [];

  if (tomorrowCount === 0) {
    calendarioBullets.push('Amanhã: agenda ainda aberta (0 agendamentos).');
    calendarioSpoken.push('Para amanhã, a agenda ainda está aberta sem horários marcados.');
  } else {
    const previewNames =
      tomorrowPetsPreview.length > 0
        ? ` (${joinNaturalList(tomorrowPetsPreview.map((p) => `${p.time} ${p.petName}`), 3)})`
        : '';
    calendarioBullets.push(
      `Amanhã: ${pluralize(tomorrowCount, 'pet agendado', 'pets agendados')}${previewNames}.`
    );
    if (tomorrowPetsPreview.length > 0) {
      calendarioSpoken.push(
        `Amanhã temos ${pluralize(tomorrowCount, 'atendimento', 'atendimentos')}, começando com ${tomorrowPetsPreview[0].petName} às ${formatTimeForSpeech(tomorrowPetsPreview[0].time)}.`
      );
    } else {
      calendarioSpoken.push(
        `Amanhã temos ${pluralize(tomorrowCount, 'atendimento agendado', 'atendimentos agendados')}.`
      );
    }
  }

  if (busiestDay && busiestDay.count > 0) {
    calendarioBullets.push(`Pico dos próximos dias: ${busiestDay.label} (${busiestDay.count} pets).`);
  }
  if (openDay) {
    calendarioBullets.push(`Melhor janela livre para encaixes: ${openDay.label} (${openDay.count} pets).`);
    calendarioSpoken.push(
      `A melhor janela livre para novos encaixes é ${openDay.label.replace('Am.', 'amanhã')}, com apenas ${pluralize(openDay.count, 'pet', 'pets')}.`
    );
  }
  if (topInfoSug) {
    calendarioBullets.push(`Informativo: ${topInfoSug.title} — ${topInfoSug.impactLabel}.`);
    calendarioSpoken.push(`Informativo inteligente: ${topInfoSug.title}.`);
  }

  const calendarioChapter: BriefingChapter = {
    id: 'calendario',
    title: 'Calendário & Informativos',
    shortLabel: 'Calendário',
    badge: `Amanhã: ${tomorrowCount}`,
    severity: 'ok',
    headline:
      tomorrowCount === 0
        ? 'Amanhã livre para novos encaixes'
        : `Amanhã com ${pluralize(tomorrowCount, 'pet', 'pets')}${tomorrowPetsPreview[0] ? ` (1º às ${tomorrowPetsPreview[0].time})` : ''}`,
    visualBullets: calendarioBullets,
    spokenSentences: calendarioSpoken,
    actions: [{ label: 'Ver pacotes e retornos', href: '/pacotes' }],
  };

  const chapters: BriefingChapter[] = [
    operacaoChapter,
    clientesChapter,
    taxiChapter,
    caixaChapter,
    calendarioChapter,
  ];

  // --- Assemble Spoken Segments according to Mode & Persona ---
  const rawSegments: Array<{ chapterId: BriefingChapterId; chapterTitle: string; text: string }> = [];
  const timeGreeting = getGreetingByHour(nowHour);

  const buildOpeningLine = (scope: BriefingMode): string => {
    if (persona === 'jarvis') {
      const displayName = assistantName.replace(/\./g, '');
      if (scope === 'rapido') {
        return `Sistemas da estação online, ${commanderTitle}. Aqui é ${displayName}. Telemetria rápida sincronizada para ${dateLabel}.`;
      }
      if (scope === 'pendencias') {
        return `${commanderTitle}, relatório de pendências e alertas prioritários de ${dateLabel} na tela.`;
      }
      if (scope === 'agenda') {
        return `${commanderTitle}, acessando a agenda cronológica de ${dateLabel} e o horizonte da semana.`;
      }
      return `Sistemas da estação online, ${commanderTitle}. Iniciando briefing tático completo da SpacePet para ${dateLabel}.`;
    }
    if (persona === 'stella') {
      if (scope === 'rapido') {
        return `${timeGreeting}, ${managerFirstName}! Aqui é a ${assistantName}. Estação SpacePet sincronizada, vamos ao resumo de ${dateLabel}.`;
      }
      if (scope === 'pendencias') {
        return `${timeGreeting}, ${managerFirstName}! Separei o que falta e os alertas importantes de ${dateLabel}.`;
      }
      if (scope === 'agenda') {
        return `${timeGreeting}, ${managerFirstName}! Confira a agenda de ${dateLabel} e os próximos dias.`;
      }
      return `${timeGreeting}, ${managerFirstName}! Aqui é a ${assistantName}. Vamos ao panorama completo da SpacePet para ${dateLabel}.`;
    }
    // 'direto'
    if (scope === 'rapido') {
      return `${greeting}. Aqui está o resumo rápido da SpacePet para ${dateLabel}.`;
    }
    if (scope === 'pendencias') {
      return `${greeting}. Listando o que falta e os alertas prioritários de ${dateLabel}.`;
    }
    if (scope === 'agenda') {
      return `${greeting}. Agenda detalhada de ${dateLabel} e calendário dos próximos dias.`;
    }
    return `${greeting}. Iniciando o briefing completo da operação SpacePet para ${dateLabel}.`;
  };

  const closingLine =
    persona === 'jarvis'
      ? 'Transmissão concluída. Todos os sistemas sob seu comando.'
      : persona === 'stella'
        ? `Tudo pronto, ${managerFirstName}! Excelente operação para a equipe hoje.`
        : 'Fim do briefing. Bom trabalho e ótima operação.';

  if (mode === 'rapido') {
    rawSegments.push({
      chapterId: 'operacao',
      chapterTitle: operacaoChapter.title,
      text: buildOpeningLine('rapido'),
    });
    if (operacaoSpoken[0]) {
      rawSegments.push({
        chapterId: 'operacao',
        chapterTitle: operacaoChapter.title,
        text: operacaoSpoken[0],
      });
    }
    if (operacaoSpoken[1]) {
      rawSegments.push({
        chapterId: 'operacao',
        chapterTitle: operacaoChapter.title,
        text: operacaoSpoken[1],
      });
    }
    if (readyAppts.length > 0 && operacaoSpoken[2]) {
      rawSegments.push({
        chapterId: 'operacao',
        chapterTitle: operacaoChapter.title,
        text: operacaoSpoken[2],
      });
    }
    if (unreadMessagesCount > 0 || careItems.length > 0) {
      for (const s of clientesSpoken.slice(0, 2)) {
        rawSegments.push({
          chapterId: 'clientes_alertas',
          chapterTitle: clientesChapter.title,
          text: s,
        });
      }
    }
    if (pendingReceivablesCents > 0 || dueExpenses.length > 0 || expiringPackages.length > 0) {
      rawSegments.push({
        chapterId: 'caixa_pacotes',
        chapterTitle: caixaChapter.title,
        text: caixaSpoken[0],
      });
      if (dueExpenses.length > 0 && caixaSpoken[1]) {
        rawSegments.push({
          chapterId: 'caixa_pacotes',
          chapterTitle: caixaChapter.title,
          text: caixaSpoken[1],
        });
      }
    }
    if (calendarioSpoken[0]) {
      rawSegments.push({
        chapterId: 'calendario',
        chapterTitle: calendarioChapter.title,
        text: calendarioSpoken[0],
      });
    }
  } else if (mode === 'pendencias') {
    rawSegments.push({
      chapterId: 'operacao',
      chapterTitle: operacaoChapter.title,
      text: buildOpeningLine('pendencias'),
    });
    if (remainingAppts.length > 0) {
      const remNames = joinNaturalList(
        remainingAppts.map((a) => `${a.petName || 'pet'} às ${formatTimeForSpeech(a.scheduledTime)}`),
        4
      );
      rawSegments.push({
        chapterId: 'operacao',
        chapterTitle: operacaoChapter.title,
        text: `Faltam iniciar ${pluralize(remainingAppts.length, 'atendimento', 'atendimentos')}: ${remNames}.`,
      });
    } else {
      rawSegments.push({
        chapterId: 'operacao',
        chapterTitle: operacaoChapter.title,
        text: 'Nenhum atendimento pendente de início na agenda.',
      });
    }
    if (readyAppts.length > 0) {
      rawSegments.push({
        chapterId: 'operacao',
        chapterTitle: operacaoChapter.title,
        text: `Pets prontos aguardando entrega ou retirada: ${joinNaturalList(readyAppts.map((a) => a.petName || 'pet'))}.`,
      });
    }
    for (const s of clientesSpoken) {
      rawSegments.push({
        chapterId: 'clientes_alertas',
        chapterTitle: clientesChapter.title,
        text: s,
      });
    }
    if (pendingPickups.length > 0 || pendingDropoffs.length > 0) {
      rawSegments.push({
        chapterId: 'taxidog',
        chapterTitle: taxiChapter.title,
        text: taxiSpoken[0],
      });
    }
    for (const s of caixaSpoken) {
      rawSegments.push({
        chapterId: 'caixa_pacotes',
        chapterTitle: caixaChapter.title,
        text: s,
      });
    }
  } else if (mode === 'agenda') {
    rawSegments.push({
      chapterId: 'operacao',
      chapterTitle: operacaoChapter.title,
      text: buildOpeningLine('agenda'),
    });
    if (agendaLineSpoken.length === 0) {
      rawSegments.push({
        chapterId: 'clientes_alertas',
        chapterTitle: clientesChapter.title,
        text: `Não há clientes agendados para ${dateLabel}.`,
      });
    } else {
      for (const line of agendaLineSpoken) {
        rawSegments.push({
          chapterId: 'clientes_alertas',
          chapterTitle: 'Clientes Agendados',
          text: line,
        });
      }
    }
    for (const s of calendarioSpoken) {
      rawSegments.push({
        chapterId: 'calendario',
        chapterTitle: calendarioChapter.title,
        text: s,
      });
    }
  } else {
    // 'completo'
    rawSegments.push({
      chapterId: 'operacao',
      chapterTitle: operacaoChapter.title,
      text: buildOpeningLine('completo'),
    });
    for (const ch of chapters) {
      for (const s of ch.spokenSentences) {
        rawSegments.push({
          chapterId: ch.id,
          chapterTitle: ch.title,
          text: s,
        });
      }
    }
    rawSegments.push({
      chapterId: 'calendario',
      chapterTitle: calendarioChapter.title,
      text: closingLine,
    });
  }

  const segments = buildSegments(rawSegments);
  const totalWords = segments.reduce(
    (sum, s) => sum + s.text.split(/\s+/).filter(Boolean).length,
    0
  );
  const estimatedDurationSeconds = Math.max(8, Math.round(totalWords / 2.4));

  return {
    greeting,
    managerFirstName,
    isToday,
    dateLabel,
    headlineStats: {
      totalCount: dayAppts.length,
      remainingCount: remainingAppts.length,
      inProgressCount: inProgressAppts.length,
      readyCount: readyAppts.length,
      deliveredCount: deliveredAppts.length,
      criticalCareCount,
      unreadMessagesCount,
      pendingTaxiPickups: pendingPickups.length,
      pendingTaxiDropoffs: pendingDropoffs.length,
      confirmedRevenueCents,
      pendingReceivablesCents,
      dueExpensesCount: dueExpenses.length,
      dueExpensesCents,
      expiringPackagesCount: expiringPackages.length,
      tomorrowCount,
      tomorrowIso,
      estimatedFinishTime,
    },
    tomorrowPetsPreview,
    upcomingDays,
    urgentPetItems,
    chapters,
    segments,
    estimatedDurationSeconds,
  };
}

function normalizePtQuery(raw: string): string {
  return sanitizeText(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function answerAssistantQuery(input: {
  query: string;
  payload: ExecutiveBriefingPayload;
  selectedDate: string;
  persona?: AssistantPersonaId;
  assistantName?: string;
  commanderTitle?: string;
  nowHour?: number;
}): AssistantQueryResult {
  const q = normalizePtQuery(input.query);
  const briefing = buildExecutiveBriefing({
    payload: input.payload,
    selectedDate: input.selectedDate,
    mode: 'completo',
    persona: input.persona,
    assistantName: input.assistantName,
    commanderTitle: input.commanderTitle,
    nowHour: input.nowHour,
  });

  const prefix =
    input.persona === 'jarvis'
      ? `Entendido, ${sanitizeText(input.commanderTitle) || `Comandante ${briefing.managerFirstName}`}. `
      : input.persona === 'stella'
        ? `Claro, ${briefing.managerFirstName}! `
        : '';

  const wantsNavigate = /\b(abrir|abra|ir para|mostrar tela|navegar|acessar)\b/.test(q);
  const operacaoCh = briefing.chapters.find((c) => c.id === 'operacao')!;
  const clientesCh = briefing.chapters.find((c) => c.id === 'clientes_alertas')!;
  const taxiCh = briefing.chapters.find((c) => c.id === 'taxidog')!;
  const caixaCh = briefing.chapters.find((c) => c.id === 'caixa_pacotes')!;
  const calendarioCh = briefing.chapters.find((c) => c.id === 'calendario')!;

  if (/\b(lancar missao|novo agendamento|agendar pet|nova missao|marcar banho)\b/.test(q)) {
    return {
      intent: 'acao_navegar',
      title: 'Nova Missão',
      spokenLines: [`${prefix}Abrindo o lançamento rápido de nova missão agora.`],
      visualSummary: 'Abrindo o formulário de novo agendamento.',
      openNewMission: true,
    };
  }

  if (/\b(pronto|entregar|retirada|pouso|terminou|finalizado)\b/.test(q)) {
    const readyCount = briefing.headlineStats.readyCount;
    const readyLine =
      readyCount > 0
        ? operacaoCh.spokenSentences.find((s) => /pronto/i.test(s)) ||
          `Temos ${pluralize(readyCount, 'pet pronto', 'pets prontos')} aguardando retirada ou entrega.`
        : 'No momento não há nenhum pet pronto aguardando retirada.';
    return {
      intent: 'prontos',
      title: 'Pets Prontos',
      spokenLines: [`${prefix}${readyLine}`],
      visualSummary: readyLine,
      stageFilter: readyCount > 0 ? 'prontos' : 'todos',
    };
  }

  if (/\b(recado|mensagem|chat|sala de espera|alerta|perfume|alergia|saude|cuidado|especial)\b/.test(q)) {
    const lines = clientesCh.spokenSentences.slice(0, 3);
    const firstUrgent = briefing.urgentPetItems[0];
    return {
      intent: 'alertas_recados',
      title: 'Recados & Cuidados',
      spokenLines: [`${prefix}${lines[0] || 'Nenhum alerta crítico pendente.'}`, ...lines.slice(1)],
      visualSummary: clientesCh.headline,
      appointmentId: firstUrgent?.appointmentId,
    };
  }

  if (/\b(caixa|financeiro|dinheiro|faturamento|receber|pix|conta|contas|despesa|pagar)\b/.test(q)) {
    const lines = caixaCh.spokenSentences.slice(0, 3);
    return {
      intent: 'caixa_contas',
      title: 'Caixa & Obrigações',
      spokenLines: [`${prefix}${lines[0]}`, ...lines.slice(1)],
      visualSummary: caixaCh.headline,
      href: wantsNavigate ? '/financeiro' : undefined,
    };
  }

  if (/\b(taxi|rota|rotas|coleta|buscar|levar|motorista|van)\b/.test(q)) {
    const lines = taxiCh.spokenSentences.slice(0, 3);
    return {
      intent: 'taxidog',
      title: 'Logística TaxiDog',
      spokenLines: [`${prefix}${lines[0]}`, ...lines.slice(1)],
      visualSummary: taxiCh.headline,
      stageFilter: !wantsNavigate ? 'taxidog' : undefined,
      href: wantsNavigate ? '/rotas' : undefined,
    };
  }

  if (/\b(amanha|semana|calendario|agenda livre|encaixe|proximos dias)\b/.test(q)) {
    const lines = calendarioCh.spokenSentences.slice(0, 3);
    return {
      intent: 'amanha_calendario',
      title: 'Calendário & Amanhã',
      spokenLines: [`${prefix}${lines[0]}`, ...lines.slice(1)],
      visualSummary: calendarioCh.headline,
    };
  }

  if (/\b(pacote|pacotes|clube|assinatura|credito|renovacao|vencer)\b/.test(q)) {
    const pkgBullet =
      caixaCh.visualBullets.find((b) => /pacote/i.test(b)) ||
      'Nenhum pacote exige renovação imediata.';
    const pkgSpoken =
      caixaCh.spokenSentences.find((s) => /pacote|assinatura/i.test(s)) ||
      'Todos os pacotes ativos estão com créditos em dia.';
    return {
      intent: 'pacotes',
      title: 'Clube & Pacotes',
      spokenLines: [`${prefix}${pkgSpoken}`],
      visualSummary: pkgBullet,
      href: wantsNavigate ? '/pacotes' : undefined,
    };
  }

  if (/\b(falta|faltam|pendente|fila|proximo|bancada|status|andamento|resumo)\b/.test(q)) {
    const lines = operacaoCh.spokenSentences.slice(0, 3);
    return {
      intent: 'o_que_falta',
      title: 'Status & O Que Falta',
      spokenLines: [`${prefix}${lines[0] || 'Agenda vazia para esta data.'}`, ...lines.slice(1)],
      visualSummary: operacaoCh.headline,
      stageFilter: briefing.headlineStats.remainingCount > 0 ? 'em_curso' : undefined,
    };
  }

  const quickBriefing = buildExecutiveBriefing({
    payload: input.payload,
    selectedDate: input.selectedDate,
    mode: 'rapido',
    persona: input.persona,
    assistantName: input.assistantName,
    commanderTitle: input.commanderTitle,
    nowHour: input.nowHour,
  });
  return {
    intent: 'resumo_geral',
    title: 'Resumo Geral da Estação',
    spokenLines: quickBriefing.segments.map((s) => s.text),
    visualSummary: `${operacaoCh.headline} · ${caixaCh.headline}`,
  };
}

