import {
  formatBrl,
  type Appointment,
  type FinancialEntry,
  type LiveAlert,
  type Pet,
  type SmartSuggestion,
  type Subscription,
} from '../shared/types';
import { buildSubscriptionRenewalWhatsapp } from '../shared/whatsapp';

function daysBetweenIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function computeSmartSuggestions(params: {
  todayIso: string;
  pets: Pet[];
  todayAppointments: Appointment[];
  subscriptions: Subscription[];
  pixKey: string;
}): SmartSuggestion[] {
  const { todayIso, pets, todayAppointments, subscriptions, pixKey } = params;
  const suggestions: SmartSuggestion[] = [];
  const bookedPetIdsToday = new Set(todayAppointments.map((a) => a.petId));

  // 1. Package renewals (vencido or <= 1 credit remaining or due within 5 days)
  for (const sub of subscriptions) {
    const remaining = Math.max(0, sub.totalCredits - sub.usedCredits);
    const daysToDue = daysBetweenIso(todayIso, sub.dueDate);
    if (sub.status === 'encerrado') continue;

    if (remaining <= 1 || daysToDue <= 5) {
      suggestions.push({
        id: `sug-sub-${sub.id}`,
        kind: 'renovacao_pacote',
        priority: remaining === 0 || daysToDue < 0 ? 'alta' : 'media',
        title: `Renovar pacote de ${sub.petName} (${sub.planName})`,
        description:
          remaining === 0
            ? `Todos os ${sub.totalCredits} créditos já foram utilizados. Renovar garante o horário fixo de ${sub.preferredTime} e receita recorrente.`
            : `Resta apenas ${remaining} crédito e o ciclo vence em ${
                daysToDue >= 0 ? `${daysToDue} dia(s)` : 'atraso'
              }.`,
        impactLabel: `+${formatBrl(sub.priceCents)} recorrente`,
        petId: sub.petId,
        petName: sub.petName,
        tutorId: sub.tutorId,
        tutorName: sub.tutorName,
        tutorPhone: sub.tutorPhone,
        neighborhood: sub.tutorNeighborhood,
        whatsappMessage: buildSubscriptionRenewalWhatsapp(sub, pixKey),
      });
    }
  }

  // 2. Neighborhood route clustering ("Vizinhança em Órbita")
  const taxiNeighborhoodsToday = new Set(
    todayAppointments
      .filter((a) => a.taxiMode !== 'nenhum' && a.tutorNeighborhood)
      .map((a) => a.tutorNeighborhood!)
  );

  // 3. Overdue return cycle & neighborhood Piggyback
  for (const pet of pets) {
    if (bookedPetIdsToday.has(pet.id)) continue;
    if (!pet.lastBathDate) continue;

    const daysSince = daysBetweenIso(pet.lastBathDate, todayIso);
    const overdueBy = daysSince - pet.idealFrequencyDays;

    if (overdueBy >= 4) {
      const sameNeighborhoodRoute =
        pet.tutorNeighborhood && taxiNeighborhoodsToday.has(pet.tutorNeighborhood);
      const firstTutorName = (pet.tutorName || 'Tutor(a)').split(' ')[0];

      if (sameNeighborhoodRoute) {
        suggestions.push({
          id: `sug-route-${pet.id}`,
          kind: 'vizinhanca_rota',
          priority: 'alta',
          title: `Aproveitar TaxiDog no ${pet.tutorNeighborhood} para ${pet.name}`,
          description: `${pet.name} está há ${daysSince} dias sem banho (ciclo ideal: ${pet.idealFrequencyDays}d) e nosso TaxiDog já tem rota hoje pelo ${pet.tutorNeighborhood} — custo marginal de coleta quase zero!`,
          impactLabel: 'Economiza ~65% combustível',
          petId: pet.id,
          petName: pet.name,
          tutorId: pet.tutorId,
          tutorName: pet.tutorName,
          tutorPhone: pet.tutorPhone,
          neighborhood: pet.tutorNeighborhood,
          suggestedDate: todayIso,
          suggestedTime: '13:30',
          whatsappMessage:
            `Oi, ${firstTutorName}! 🚐✨ Tudo bem? Nosso *TaxiDog SpacePet* estará passando aí pelo *${pet.tutorNeighborhood}* e vimos que já faz ${daysSince} dias do último banho de *${pet.name}*.\n\n` +
            `Quer aproveitar a rota do bairro com taxa reduzida para deixá-lo(a) cheiroso(a)?`,
        });
      } else {
        suggestions.push({
          id: `sug-cycle-${pet.id}`,
          kind: 'retorno_ciclo',
          priority: overdueBy >= 10 ? 'alta' : 'media',
          title: `${pet.name} passou ${overdueBy} dias do ciclo ideal de banho`,
          description: `Último banho há ${daysSince} dias (ideal a cada ${pet.idealFrequencyDays} dias para pelagem ${pet.coatType}). Enviar convite carinhoso evita formação de nós.`,
          impactLabel: 'Retenção ativa',
          petId: pet.id,
          petName: pet.name,
          tutorId: pet.tutorId,
          tutorName: pet.tutorName,
          tutorPhone: pet.tutorPhone,
          neighborhood: pet.tutorNeighborhood,
          whatsappMessage:
            `Oi, ${firstTutorName}! 💙 Aqui é da *SpacePet*! Sentimos saudade de *${pet.name}* por aqui — já se passaram ${daysSince} dias desde o último cuidado.\n\n` +
            `Vamos reservar um horário essa semana para manter a pelagem bem macia e saudável?`,
        });
      }
    }
  }

  // 4. Coat hydration upsell for long/double coats scheduled today without hydration
  for (const appt of todayAppointments) {
    if (appt.status === 'entregue' || appt.status === 'cancelado') continue;
    const pet = pets.find((p) => p.id === appt.petId);
    if (!pet) continue;
    const hasSpa = appt.services.some((s) =>
      /hidrata|argan|ozonio|spa/i.test(s.name)
    );
    if ((pet.coatType === 'longa' || pet.coatType === 'dupla') && !hasSpa) {
      const firstTutor = (appt.tutorName || 'Tutor(a)').split(' ')[0];
      suggestions.push({
        id: `sug-spa-${appt.id}`,
        kind: 'cuidado_pelagem',
        priority: 'oportunidade',
        title: `Sugerir Hidratação Lunar para ${pet.name} hoje (${appt.scheduledTime})`,
        description: `Pelagem ${pet.coatType} (${pet.breed}) aproveita o banho de hoje sem ocupar nova vaga de secagem (+20 min, alta margem).`,
        impactLabel: '+R$ 38,00 no ticket',
        petId: pet.id,
        petName: pet.name,
        tutorId: pet.tutorId,
        tutorName: appt.tutorName,
        tutorPhone: appt.tutorPhone,
        whatsappMessage:
          `Oi, ${firstTutor}! ✨ Durante a recepção de *${pet.name}* hoje podemos incluir nossa *Hidratação Lunar de Argan* por apenas +R$ 38? Deixa a pelagem ${pet.coatType} super sedosa e protegida contra nós!`,
      });
    }
  }

  return suggestions.slice(0, 8);
}

export function computeLiveAlerts(params: {
  todayIso: string;
  todayAppointments: Appointment[];
  subscriptions: Subscription[];
  financialEntries: FinancialEntry[];
}): LiveAlert[] {
  const { todayIso, todayAppointments, subscriptions, financialEntries } = params;
  const alerts: LiveAlert[] = [];

  const readyPets = todayAppointments.filter((a) => a.status === 'pronto');
  for (const r of readyPets) {
    alerts.push({
      id: `al-ready-${r.id}`,
      severity: 'urgente',
      title: `${r.petName} está pronto p/ entrega!`,
      subtitle:
        r.taxiMode === 'leva_e_traz' || r.taxiMode === 'levar'
          ? `Incluir no retorno do TaxiDog (${r.tutorNeighborhood}) e enviar Boletim no WhatsApp.`
          : `Avisar ${r.tutorName} no WhatsApp para retirada na estação.`,
      actionLabel: 'Abrir Missão',
      actionHref: `/?focus=${r.id}`,
    });
  }

  const zeroPerfumeToday = todayAppointments.filter(
    (a) => a.perfumeLevel === 0 && !['entregue', 'cancelado'].includes(a.status)
  );
  for (const zp of zeroPerfumeToday) {
    alerts.push({
      id: `al-allergy-${zp.id}`,
      severity: 'atencao',
      title: `Atenção: ${zp.petName} é ZERO PERFUME (Hipoalergênico)`,
      subtitle: zp.careNotes || 'Usar apenas linha neutra sem colônia na finalização.',
      actionLabel: 'Ver Cuidados',
      actionHref: `/?focus=${zp.id}`,
    });
  }

  const expiringSubs = subscriptions.filter((s) => {
    const rem = s.totalCredits - s.usedCredits;
    return s.status !== 'encerrado' && (rem <= 1 || s.dueDate <= todayIso);
  });
  if (expiringSubs.length > 0) {
    alerts.push({
      id: 'al-subs-expiring',
      severity: 'atencao',
      title: `${expiringSubs.length} pacote(s) em janela de renovação`,
      subtitle: `${expiringSubs.map((s) => s.petName).join(', ')} precisam de renovação para manter agenda fixa.`,
      actionLabel: 'Ver Pacotes',
      actionHref: '/pacotes',
    });
  }

  const dueBills = financialEntries.filter(
    (f) => f.status === 'pendente' && f.dueDate <= shiftDays(todayIso, 3)
  );
  if (dueBills.length > 0) {
    const totalDue = dueBills.reduce((s, b) => s + b.amountCents, 0);
    alerts.push({
      id: 'al-fin-due',
      severity: 'info',
      title: `${dueBills.length} lançamento(s) pendente(s) (${formatBrl(totalDue)})`,
      subtitle: 'Contas a receber ou despesas próximas do vencimento nos próximos 3 dias.',
      actionLabel: 'Abrir Caixa',
      actionHref: '/financeiro',
    });
  }

  return alerts;
}

function shiftDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}
