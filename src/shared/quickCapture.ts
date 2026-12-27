import type { PerfumeLevel, Pet, ServiceCatalogItem, TaxiMode } from './types';

export interface QuickCaptureMatch {
  rawText: string;
  matchedPetId: string | null;
  matchedPetName: string | null;
  matchedServiceIds: string[];
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  taxiMode: TaxiMode;
  perfumeLevel: PerfumeLevel | null;
  careNotes: string;
  confidenceHints: string[];
}

function stripAccents(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function nextWeekdayIso(baseIso: string, targetWeekday: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const current = dt.getUTCDay();
  let diff = (targetWeekday - current + 7) % 7;
  if (diff === 0) diff = 7;
  return addDaysIso(baseIso, diff);
}

/**
 * Parses Portuguese natural-language voice dictation or pasted WhatsApp text
 * (e.g. "Oi, agenda banho e tosa higiênica pra Luna amanhã às 14h30 com leva e traz sem perfume")
 * into structured booking fields ready for one-tap confirmation on Android.
 */
export function parseQuickCaptureText(
  rawText: string,
  pets: Pet[],
  catalog: ServiceCatalogItem[],
  todayIso: string
): QuickCaptureMatch {
  const norm = stripAccents(rawText);
  const hints: string[] = [];

  // 1. Match registered pet by name (longest match first)
  let matchedPet: Pet | null = null;
  const sortedPets = [...pets].sort((a, b) => b.name.length - a.name.length);
  for (const pet of sortedPets) {
    const pNorm = stripAccents(pet.name);
    const regex = new RegExp(`\\b${pNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (regex.test(norm)) {
      matchedPet = pet;
      hints.push(`Pet reconhecido: ${pet.name} (${pet.breed})`);
      break;
    }
  }

  // 2. Parse date ("hoje", "amanha", "depois de amanha", weekday, or DD/MM)
  let scheduledDate = todayIso;
  const explicitDate = norm.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (explicitDate) {
    const day = explicitDate[1].padStart(2, '0');
    const month = explicitDate[2].padStart(2, '0');
    const yearRaw = explicitDate[3];
    const year = yearRaw
      ? yearRaw.length === 2
        ? `20${yearRaw}`
        : yearRaw
      : todayIso.slice(0, 4);
    scheduledDate = `${year}-${month}-${day}`;
    hints.push(`Data identificada: ${day}/${month}`);
  } else if (/\bdepois de amanha\b/.test(norm)) {
    scheduledDate = addDaysIso(todayIso, 2);
    hints.push('Data: depois de amanhã');
  } else if (/\bamanha\b/.test(norm)) {
    scheduledDate = addDaysIso(todayIso, 1);
    hints.push('Data: amanhã');
  } else if (/\bhoje\b/.test(norm)) {
    scheduledDate = todayIso;
    hints.push('Data: hoje');
  } else {
    const weekdays: Array<[RegExp, number, string]> = [
      [/\bsegunda\b/, 1, 'próxima segunda'],
      [/\bterca\b/, 2, 'próxima terça'],
      [/\bquarta\b/, 3, 'próxima quarta'],
      [/\bquinta\b/, 4, 'próxima quinta'],
      [/\bsexta\b/, 5, 'próxima sexta'],
      [/\bsabado\b/, 6, 'próximo sábado'],
      [/\bdomingo\b/, 0, 'próximo domingo'],
    ];
    for (const [rx, wd, label] of weekdays) {
      if (rx.test(norm)) {
        scheduledDate = nextWeekdayIso(todayIso, wd);
        hints.push(`Data: ${label}`);
        break;
      }
    }
  }

  // 3. Parse time ("14h", "14h30", "14:30", "as 9", "9 e meia")
  let scheduledTime = '10:00';
  const hmMatch =
    norm.match(/\b(?:as\s+)?(\d{1,2})\s*(?:h|:|horas?)\s*(\d{2})?\b/) ||
    norm.match(/\bas\s+(\d{1,2})(?:\s*e\s*(meia|\d{2}))?\b/);
  if (hmMatch) {
    let hour = Number(hmMatch[1]);
    const minToken = hmMatch[2];
    const minute = minToken === 'meia' ? 30 : minToken ? Number(minToken) : 0;
    if (hour >= 1 && hour <= 6 && /\btarde\b/.test(norm)) {
      hour += 12;
    }
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      scheduledTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      hints.push(`Horário: ${scheduledTime}`);
    }
  } else if (/\bcedo\b|\bmanha\b/.test(norm)) {
    scheduledTime = '09:00';
  } else if (/\btarde\b/.test(norm)) {
    scheduledTime = '14:30';
  }

  // 4. Parse TaxiDog mode
  let taxiMode: TaxiMode = 'nenhum';
  if (/\bleva\s*e\s*traz\b|\bbuscar?\s+e\s+(?:levar?|entregar?)\b|\btaxidog\s+completo\b/.test(norm)) {
    taxiMode = 'leva_e_traz';
    hints.push('TaxiDog: Leva & Traz');
  } else if (/\bbuscar?\b|\bcoleta\b|\bpegar\b/.test(norm)) {
    taxiMode = 'buscar';
    hints.push('TaxiDog: Só Buscar');
  } else if (/\bentregar?\b|\blevar\s+em\s+casa\b/.test(norm)) {
    taxiMode = 'levar';
    hints.push('TaxiDog: Só Entregar');
  } else if (/\btaxidog\b|\btaxi\s*dog\b/.test(norm)) {
    taxiMode = 'leva_e_traz';
    hints.push('TaxiDog: Leva & Traz');
  }

  // 5. Parse Perfume preference
  let perfumeLevel: PerfumeLevel | null = matchedPet ? matchedPet.perfumeLevel : null;
  if (/\bsem\s+perfume\b|\bzero\s+perfume\b|\bhipoalergenico\b|\balergia\b/.test(norm)) {
    perfumeLevel = 0;
    hints.push('Perfume: Zero (Hipoalergênico)');
  } else if (/\bperfume\s+suave\b|\bpouco\s+perfume\b|\bbrisa\b|\bleve\b/.test(norm)) {
    perfumeLevel = 1;
    hints.push('Perfume: Brisa Suave');
  } else if (/\bperfume\s+forte\b|\bbem\s+cheiroso\b|\bintenso\b|\bbastante\s+perfume\b/.test(norm)) {
    perfumeLevel = 3;
    hints.push('Perfume: Intenso Estelar');
  } else if (/\bperfume\b/.test(norm) && perfumeLevel === null) {
    perfumeLevel = 2;
  }

  // 6. Match requested services from catalog
  const matchedServiceIds: string[] = [];
  const findByCode = (code: string) => catalog.find((c) => c.code === code)?.id;

  if (/\btosa\s+higienica\b|\bhigienica\b/.test(norm)) {
    const id = findByCode('BANHO_HIGIENICA') || findByCode('TOSA_HIGIENICA');
    if (id) matchedServiceIds.push(id);
  }
  if (/\btosa\s+bebe\b/.test(norm)) {
    const id = findByCode('TOSA_BEBE');
    if (id) matchedServiceIds.push(id);
  } else if (/\btosa\s+(?:na\s+)?tesoura\b/.test(norm)) {
    const id = findByCode('TOSA_TESOURA');
    if (id) matchedServiceIds.push(id);
  } else if (/\btosa\b/.test(norm) && !/\bhigienica\b/.test(norm)) {
    const id = findByCode('TOSA_RACA') || findByCode('TOSA_TESOURA');
    if (id) matchedServiceIds.push(id);
  }
  if (/\bhidratacao\b|\bozonio\b|\bargan\b|\bspa\b/.test(norm)) {
    const id = findByCode('HIDRATACAO_LUNAR');
    if (id) matchedServiceIds.push(id);
  }
  if (/\bdesembolo\b|\bnos\b/.test(norm)) {
    const id = findByCode('DESEMBOLO');
    if (id) matchedServiceIds.push(id);
  }
  if (/\bunha\b|\bouvido\b/.test(norm)) {
    const id = findByCode('UNHAS_OUVIDOS');
    if (id) matchedServiceIds.push(id);
  }
  if (
    matchedServiceIds.length === 0 ||
    (/\bbanho\b/.test(norm) && !matchedServiceIds.some((id) => {
      const item = catalog.find((c) => c.id === id);
      return item?.code === 'BANHO_HIGIENICA' || item?.code === 'BANHO_ESPACIAL';
    }))
  ) {
    const banhoId = findByCode('BANHO_ESPACIAL') || catalog[0]?.id;
    if (banhoId && !matchedServiceIds.includes(banhoId)) {
      matchedServiceIds.unshift(banhoId);
    }
  }

  return {
    rawText,
    matchedPetId: matchedPet?.id ?? null,
    matchedPetName: matchedPet?.name ?? null,
    matchedServiceIds,
    scheduledDate,
    scheduledTime,
    taxiMode,
    perfumeLevel,
    careNotes: matchedPet?.specialCare || '',
    confidenceHints: hints,
  };
}
