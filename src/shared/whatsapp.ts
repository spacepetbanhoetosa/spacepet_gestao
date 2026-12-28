import {
  PERFUME_LABELS,
  formatBrl,
  type Appointment,
  type PerfumeLevel,
  type Subscription,
} from './types';

export type WhatsappTemplateKind =
  | 'confirmacao'
  | 'lembrete_24h'
  | 'taxidog_saindo'
  | 'pet_pronto_boletim'
  | 'renovacao_pacote'
  | 'cobranca_gentil';

export function normalizeBrPhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  return `55${digits}`;
}

export function buildWaMeUrl(phone: string, text: string): string {
  const clean = normalizeBrPhone(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

const MOOD_TEXT: Record<Appointment['petMood'], string> = {
  tranquilo: 'super tranquilo(a) e relaxado(a)',
  feliz: 'alegre, abanando o rabinho o tempo todo',
  assustado: 'um pouquinho tímido(a), então fizemos tudo com pausa e carinho extra',
  agitado: 'cheio(a) de energia estelar, tratado(a) com bastante paciência',
};

const COAT_TEXT: Record<Appointment['coatCondition'], string> = {
  otima: 'pelagem saudável, macia e desembaraçada',
  poucos_nos: 'alguns nozinhos leves que já removemos com cuidado',
  muitos_nos: 'bastante embolado(a) — recomendamos escovação frequente e hidratação',
  pele_sensivel: 'pele sensível observada — usamos linha suave e secagem morna',
};

export function buildAppointmentWhatsappMessage(
  kind: WhatsappTemplateKind,
  appt: Appointment,
  opts?: { etaMinutes?: number; pixKey?: string; trackingUrl?: string }
): string {
  const tutor = (appt.tutorName || 'Tutor(a)').split(' ')[0];
  const pet = appt.petName || 'seu pet';
  const serviceList = appt.services.map((s) => s.name).join(' + ') || 'Banho Espacial';
  const perfume = PERFUME_LABELS[appt.perfumeLevel as PerfumeLevel]?.short || 'Clássico Space';
  const dateBr = appt.scheduledDate.split('-').reverse().join('/');
  const trackingLine = opts?.trackingUrl
    ? `\n\n📡 *Sala de Espera ao Vivo & Game SpacePet:*\nAcompanhe cada etapa de ${pet}, fale com a equipe e brinque no jogo com o avatar do seu pet:\n${opts.trackingUrl}`
    : '';

  switch (kind) {
    case 'confirmacao': {
      const taxiNote =
        appt.taxiMode === 'leva_e_traz'
          ? '\n🚐 *TaxiDog SpacePet:* confirmado (leva e traz).'
          : appt.taxiMode === 'buscar'
            ? '\n🚐 *TaxiDog SpacePet:* vamos buscar em casa.'
            : appt.taxiMode === 'levar'
              ? '\n🚐 *TaxiDog SpacePet:* levamos em casa após o banho.'
              : '';
      return (
        `Olá, ${tutor}! ✨ Aqui é da *SpacePet Banho & Tosa*.\n\n` +
        `A missão de cuidado de *${pet}* está confirmada:\n` +
        `📅 *Data:* ${dateBr} às *${appt.scheduledTime}*\n` +
        `🛁 *Serviços:* ${serviceList}\n` +
        `🌸 *Perfume:* ${perfume}${taxiNote}${trackingLine}\n\n` +
        `Qualquer recomendação especial hoje é só responder por aqui!`
      );
    }

    case 'lembrete_24h':
      return (
        `Oi, ${tutor}! 🌙 Passando para lembrar que amanhã (${dateBr}) às *${appt.scheduledTime}* temos horário reservado para *${pet}* na *SpacePet* (${serviceList}).${trackingLine}\n\n` +
        `Está tudo certo para mantermos o embarque? Responda *SIM* para confirmar ou nos avise se precisar ajustar.`
      );

    case 'taxidog_saindo': {
      const eta = opts?.etaMinutes ? `em cerca de *${opts.etaMinutes} min*` : 'em instantes';
      return (
        `🚐✨ Oi, ${tutor}! O *TaxiDog SpacePet* acabou de sair em rota para buscar ou entregar *${pet}* e chega aí ${eta}.${trackingLine}\n\n` +
        `Se puder já deixar a guia/coleira separada, agiliza um embarque bem tranquilo!`
      );
    }

    case 'pet_pronto_boletim': {
      const remainingLine =
        typeof appt.subscriptionRemaining === 'number'
          ? `\n🎟️ *Pacote:* restam *${appt.subscriptionRemaining}* sessão(ões) disponíveis.`
          : '';
      const paymentLine =
        appt.paymentStatus === 'pendente'
          ? `\n💳 *Valor:* ${formatBrl(appt.totalCents)}${
              opts?.pixKey ? ` (Chave PIX: ${opts.pixKey})` : ''
            }`
          : appt.paymentStatus === 'pacote'
            ? '\n✅ *Acerto:* baixado do pacote ativo.'
            : '\n✅ *Pagamento:* quitado.';
      const deliveryLine =
        appt.taxiMode === 'leva_e_traz' || appt.taxiMode === 'levar'
          ? 'Já incluímos no próximo retorno do nosso *TaxiDog*!'
          : 'Já está prontinho(a) aguardando você aqui na estação SpacePet!';

      return (
        `🚀🐾 *Missão Cumprida na SpacePet!*\n\n` +
        `Oi, ${tutor}! *${pet}* ficou lindo(a) e cheiroso(a)!\n\n` +
        `*Boletim Espacial de Hoje:*\n` +
        `• *Humor:* esteve ${MOOD_TEXT[appt.petMood]}\n` +
        `• *Pelagem:* ${COAT_TEXT[appt.coatCondition]}\n` +
        `• *Perfume aplicado:* ${perfume}\n` +
        `${appt.reportCardNotes ? `• *Recado da equipe:* ${appt.reportCardNotes}\n` : ''}` +
        `${remainingLine}${paymentLine}\n\n` +
        `${deliveryLine}`
      );
    }

    case 'cobranca_gentil':
      return (
        `Oi, ${tutor}! Tudo bem por aí com *${pet}*? 💙\n\n` +
        `Identificamos um lançamento em aberto de *${formatBrl(appt.totalCents)}* referente a *${serviceList}* (${dateBr}).` +
        `${opts?.pixKey ? `\n\nChave PIX da SpacePet: *${opts.pixKey}*` : ''}\n` +
        `Assim que realizar o envio, pode mandar o comprovante por aqui. Muito obrigado!`
      );

    case 'renovacao_pacote':
    default:
      return (
        `Oi, ${tutor}! ✨ O ciclo de banhos de *${pet}* na *SpacePet* está chegando ao momento de renovação.\n\n` +
        `Quer que eu mantenha o horário fixo reservado na agenda para as próximas semanas?`
      );
  }
}

export function buildSubscriptionRenewalWhatsapp(sub: Subscription, pixKey?: string): string {
  const tutor = (sub.tutorName || 'Tutor(a)').split(' ')[0];
  const pet = sub.petName || 'seu pet';
  const remaining = Math.max(0, sub.totalCredits - sub.usedCredits);
  const dueBr = sub.dueDate.split('-').reverse().join('/');

  return (
    `Olá, ${tutor}! 🌙 Aqui é da *SpacePet Banho & Tosa*.\n\n` +
    `O pacote *${sub.planName}* de *${pet}* está com *${remaining} crédito(s)* restante(s) e vencimento em *${dueBr}*.\n` +
    `Renovando agora por *${formatBrl(sub.priceCents)}*, garantimos o horário fixo da semana sem fila!` +
    `${pixKey ? `\n\n🔑 *Chave PIX:* ${pixKey}` : ''}\n\n` +
    `Podemos já deixar as próximas datas reservadas?`
  );
}
