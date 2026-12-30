import type {
  AccessoryPref,
  CoatType,
  PerfumeLevel,
  PetSize,
  PetSpecies,
  Temperament,
} from './types';

export interface ParsedImportRow {
  tutorName: string;
  tutorPhone: string;
  tutorEmail?: string;
  neighborhood: string;
  addressLine: string;
  tutorNotes: string;
  petName: string;
  hasExplicitPet?: boolean;
  species: PetSpecies;
  breed: string;
  size: PetSize;
  coatType: CoatType;
  weightKg: number;
  temperament: Temperament;
  perfumeLevel: PerfumeLevel;
  accessoryPref: AccessoryPref;
  specialCare: string;
  healthAlerts: string[];
  bladeNotes: string;
  idealFrequencyDays: number;
  soloRideRequired: boolean;
  lat: number;
  lng: number;
  sourceHint?: string;
}

export const SPACEPET_BASE_COORDS = {
  lat: -23.5062,
  lng: -47.4608,
};

export const SOROCABA_NEIGHBORHOOD_COORDS: Record<
  string,
  { label: string; lat: number; lng: number }
> = {
  'parque campolim': { label: 'Parque Campolim', lat: -23.5321, lng: -47.4653 },
  campolim: { label: 'Parque Campolim', lat: -23.5321, lng: -47.4653 },
  'jardim vergueiro': { label: 'Jardim Vergueiro', lat: -23.5082, lng: -47.4622 },
  vergueiro: { label: 'Jardim Vergueiro', lat: -23.5082, lng: -47.4622 },
  centro: { label: 'Centro', lat: -23.5015, lng: -47.4581 },
  mangal: { label: 'Mangal', lat: -23.5097, lng: -47.4706 },
  'santa rosalia': { label: 'Santa Rosália', lat: -23.4898, lng: -47.4342 },
  'jardim faculdade': { label: 'Jardim Faculdade', lat: -23.5098, lng: -47.4534 },
  'alem ponte': { label: 'Além Ponte', lat: -23.4959, lng: -47.4418 },
  eden: { label: 'Éden', lat: -23.4281, lng: -47.4193 },
  'wanel ville': { label: 'Wanel Ville', lat: -23.5042, lng: -47.5084 },
  'julio de mesquita': { label: 'Júlio de Mesquita', lat: -23.5162, lng: -47.5078 },
  'vila hortencia': { label: 'Vila Hortência', lat: -23.5114, lng: -47.4446 },
  'jardim simus': { label: 'Jardim Simus', lat: -23.5215, lng: -47.4841 },
  'boa vista': { label: 'Boa Vista', lat: -23.4793, lng: -47.4285 },
  'alto da boa vista': { label: 'Alto da Boa Vista', lat: -23.4876, lng: -47.4191 },
  aparecidinha: { label: 'Aparecidinha', lat: -23.4494, lng: -47.3768 },
  trujillo: { label: 'Trujillo', lat: -23.4988, lng: -47.4718 },
  'vila santana': { label: 'Vila Santana', lat: -23.4902, lng: -47.4556 },
  cerrado: { label: 'Cerrado', lat: -23.5078, lng: -47.4812 },
  'jardim europa': { label: 'Jardim Europa', lat: -23.5179, lng: -47.4719 },
  'jardim america': { label: 'Jardim América', lat: -23.5194, lng: -47.4605 },
  'parque sao bento': { label: 'Parque São Bento', lat: -23.4375, lng: -47.4736 },
  'vitoria regia': { label: 'Vitória Régia', lat: -23.4319, lng: -47.4938 },
  ibiti: { label: 'Ibiti', lat: -23.4628, lng: -47.4284 },
  'ibiti do paco': { label: 'Ibiti do Paço', lat: -23.4628, lng: -47.4284 },
  cajuru: { label: 'Cajuru', lat: -23.4216, lng: -47.3924 },
  'jardim sao paulo': { label: 'Jardim São Paulo', lat: -23.5162, lng: -47.4682 },
  'vila carvalho': { label: 'Vila Carvalho', lat: -23.4926, lng: -47.4651 },
  'vila progresso': { label: 'Vila Progresso', lat: -23.4961, lng: -47.4792 },
  'jardim paulistano': { label: 'Jardim Paulistano', lat: -23.5245, lng: -47.4552 },
  'jardim prestes de barros': { label: 'Jardim Prestes de Barros', lat: -23.5089, lng: -47.4368 },
  'parque das laranjeiras': { label: 'Parque das Laranjeiras', lat: -23.4498, lng: -47.4675 },
  'vila barcelona': { label: 'Vila Barcelona', lat: -23.5042, lng: -47.4329 },
  'parque esmeralda': { label: 'Parque Esmeralda', lat: -23.5165, lng: -47.4911 },
  'nova sorocaba': { label: 'Nova Sorocaba', lat: -23.4738, lng: -47.4775 },
};

const KNOWN_BREEDS: Array<{ pattern: RegExp; label: string; species: PetSpecies; size: PetSize }> = [
  { pattern: /\bshih\s*tzu\b/i, label: 'Shih Tzu', species: 'cao', size: 'pequeno' },
  { pattern: /\bspitz(\s+alemao)?\b/i, label: 'Spitz Alemão', species: 'cao', size: 'mini' },
  { pattern: /\blulu(\s+da\s+pomerania)?\b/i, label: 'Spitz Alemão', species: 'cao', size: 'mini' },
  { pattern: /\blhasa(\s+apso)?\b/i, label: 'Lhasa Apso', species: 'cao', size: 'pequeno' },
  { pattern: /\bpoodle\b/i, label: 'Poodle', species: 'cao', size: 'pequeno' },
  { pattern: /\bgolden(\s+retriever)?\b/i, label: 'Golden Retriever', species: 'cao', size: 'grande' },
  { pattern: /\bpug\b/i, label: 'Pug', species: 'cao', size: 'pequeno' },
  { pattern: /\byork(shire)?\b/i, label: 'Yorkshire', species: 'cao', size: 'mini' },
  { pattern: /\bmaltes\b/i, label: 'Maltês', species: 'cao', size: 'mini' },
  { pattern: /\bbulldog\s+frances\b/i, label: 'Bulldog Francês', species: 'cao', size: 'medio' },
  { pattern: /\bbulldog\b/i, label: 'Bulldog', species: 'cao', size: 'medio' },
  { pattern: /\blabrador\b/i, label: 'Labrador', species: 'cao', size: 'grande' },
  { pattern: /\bchow\s*chow\b/i, label: 'Chow Chow', species: 'cao', size: 'grande' },
  { pattern: /\bschnauzer\b/i, label: 'Schnauzer', species: 'cao', size: 'pequeno' },
  { pattern: /\bbeagle\b/i, label: 'Beagle', species: 'cao', size: 'medio' },
  { pattern: /\bdachshund|salsicha\b/i, label: 'Dachshund', species: 'cao', size: 'pequeno' },
  { pattern: /\bchihuahua\b/i, label: 'Chihuahua', species: 'cao', size: 'mini' },
  { pattern: /\bborder\s+collie\b/i, label: 'Border Collie', species: 'cao', size: 'grande' },
  { pattern: /\bhusky\b/i, label: 'Husky Siberiano', species: 'cao', size: 'grande' },
  { pattern: /\bpinscher\b/i, label: 'Pinscher', species: 'cao', size: 'mini' },
  { pattern: /\bbichon\b/i, label: 'Bichon Frisé', species: 'cao', size: 'pequeno' },
  { pattern: /\bcocker\b/i, label: 'Cocker Spaniel', species: 'cao', size: 'medio' },
  { pattern: /\bpersa\b/i, label: 'Persa', species: 'gato', size: 'pequeno' },
  { pattern: /\bsiames\b/i, label: 'Siamês', species: 'gato', size: 'pequeno' },
  { pattern: /\bragdoll\b/i, label: 'Ragdoll', species: 'gato', size: 'medio' },
  { pattern: /\bmaine\s+coon\b/i, label: 'Maine Coon', species: 'gato', size: 'grande' },
  { pattern: /\bgato\b/i, label: 'SRD Felino', species: 'gato', size: 'pequeno' },
  { pattern: /\bsrd|vira[- ]?lata\b/i, label: 'SRD', species: 'cao', size: 'medio' },
];

export const SAMPLE_CSV_TEMPLATE = [
  'tutor;telefone;pet;especie;raca;porte;bairro;endereco;perfume;cuidados;alergias;frequencia_dias;solo',
  'Juliana Prado;15991234567;Thor;cao;Spitz Alemão;mini;Parque Campolim;Av. Antônio Carlos Comitre, 450;0;Secar com vento morno;Ouvido sensível;14;nao',
  'Carlos Eduardo;15998765432;Mel;cao;Shih Tzu;pequeno;Jardim Vergueiro;Rua Riachuelo, 210;2;Gosta de laço rosa;;7;nao',
].join('\n');

export function stripAccentsLower(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normalizePhoneDigits(raw: string): string {
  let digits = (raw || '').replace(/\D/g, '');
  if (digits.startsWith('55') && digits.length >= 12) {
    digits = digits.slice(2);
  }
  return digits;
}

export function resolveSorocabaCoords(
  neighborhood?: string | null,
  address?: string | null
): { neighborhoodLabel: string; lat: number; lng: number } {
  const haystack = `${stripAccentsLower(neighborhood || '')} ${stripAccentsLower(address || '')}`;
  const keys = Object.keys(SOROCABA_NEIGHBORHOOD_COORDS).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (haystack.includes(key)) {
      const hit = SOROCABA_NEIGHBORHOOD_COORDS[key];
      return { neighborhoodLabel: hit.label, lat: hit.lat, lng: hit.lng };
    }
  }
  return {
    neighborhoodLabel: neighborhood?.trim() || 'Centro',
    lat: SPACEPET_BASE_COORDS.lat,
    lng: SPACEPET_BASE_COORDS.lng,
  };
}

function parseSpecies(raw: string): PetSpecies {
  const norm = stripAccentsLower(raw);
  if (/gato|felin|cat/.test(norm)) return 'gato';
  return 'cao';
}

function parseSize(raw: string, fallback: PetSize = 'pequeno'): PetSize {
  const norm = stripAccentsLower(raw);
  if (/mini|toy|micro/.test(norm)) return 'mini';
  if (/gigante|gg/.test(norm)) return 'gigante';
  if (/grande|\bg\b/.test(norm)) return 'grande';
  if (/medio|\bm\b/.test(norm)) return 'medio';
  if (/pequeno|\bp\b/.test(norm)) return 'pequeno';
  return fallback;
}

function parsePerfume(raw: string): PerfumeLevel {
  const norm = stripAccentsLower(raw);
  if (!norm) return 2;
  if (norm === '0' || /sem\s*perfume|zero|hipo|nenhum|nao/.test(norm)) return 0;
  if (norm === '1' || /suave|pouco|leve|brisa/.test(norm)) return 1;
  if (norm === '3' || /intenso|forte|bastante|estelar/.test(norm)) return 3;
  return 2;
}

function parseCoat(raw: string): CoatType {
  const norm = stripAccentsLower(raw);
  if (/dupla/.test(norm)) return 'dupla';
  if (/cacheada|enrolada/.test(norm)) return 'cacheada';
  if (/longa|lisa/.test(norm)) return 'longa';
  if (/curta/.test(norm)) return 'curta';
  return 'media';
}

function parseTemperament(raw: string): Temperament {
  const norm = stripAccentsLower(raw);
  if (/reativ|bravo|morde/.test(norm)) return 'reativo';
  if (/agitad|eletric/.test(norm)) return 'agitado';
  if (/timid|medros/.test(norm)) return 'timido';
  if (/brincalh|alegre/.test(norm)) return 'brincalhao';
  return 'calmo';
}

function parseAccessory(raw: string): AccessoryPref {
  const norm = stripAccentsLower(raw);
  if (/gravata/.test(norm)) return 'gravata';
  if (/bandana/.test(norm)) return 'bandana';
  if (/sem|nenhum|nao/.test(norm)) return 'sem_acessorio';
  return 'laco';
}

function parseBooleanPt(raw: string): boolean {
  const norm = stripAccentsLower(raw);
  return norm === '1' || norm === 'true' || norm === 'sim' || norm === 's' || /solo|exclusiv/.test(norm);
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(headerLine: string): string {
  const tabs = (headerLine.match(/\t/g) || []).length;
  const semis = (headerLine.match(/;/g) || []).length;
  const commas = (headerLine.match(/,/g) || []).length;
  if (tabs >= semis && tabs >= commas && tabs > 0) return '\t';
  if (semis >= commas && semis > 0) return ';';
  return ',';
}

function splitCsvRecords(rawText: string): string[] {
  const normalized = (rawText || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const records: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === '"') {
      if (inQuotes && normalized[i + 1] === '"') {
        current += '""';
        i++;
      } else {
        inQuotes = !inQuotes;
        current += ch;
      }
    } else if (ch === '\n' && !inQuotes) {
      const trimmed = current.trim();
      if (trimmed) records.push(trimmed);
      current = '';
    } else {
      current += ch;
    }
  }
  const tail = current.trim();
  if (tail) records.push(tail);
  return records;
}

function pickBestBrazilianPhone(candidates: string[]): string {
  const cleaned: string[] = [];
  for (const raw of candidates) {
    const parts = (raw || '').split(/\s*:::\s*|[|;]/);
    for (const part of parts) {
      const digits = normalizePhoneDigits(part);
      if (digits.length >= 8) cleaned.push(digits);
    }
  }
  if (!cleaned.length) return '';
  const mobileBr11 = cleaned.find((d) => d.length === 11 && d[2] === '9');
  if (mobileBr11) return mobileBr11;
  const br10 = cleaned.find((d) => d.length === 10);
  if (br10) return br10;
  return cleaned.sort((a, b) => b.length - a.length)[0];
}

function pickFirstEmail(candidates: string[]): string {
  for (const raw of candidates) {
    const parts = (raw || '').split(/\s*:::\s*|[|;,]/);
    for (const part of parts) {
      const trimmed = part.trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return trimmed.toLowerCase();
    }
  }
  return '';
}

function extractPetHintsFromContact(
  rawName: string,
  rawNotes: string,
  rawAddress: string
): {
  cleanTutorName: string;
  petName: string;
  hasExplicitPet: boolean;
  species: PetSpecies;
  breed: string;
  size: PetSize;
  perfumeLevel: PerfumeLevel;
  healthAlerts: string[];
  soloRideRequired: boolean;
  neighborhood: string;
  specialCare: string;
} {
  const cleanNameBase = (rawName || '').replace(/\s+/g, ' ').trim();
  const cleanNotes = (rawNotes || '').replace(/\s+/g, ' ').trim();
  const combined = `${cleanNameBase} ${cleanNotes} ${rawAddress || ''}`;
  const normCombined = stripAccentsLower(combined);

  // Detect breed & species from name or notes
  let breed = '';
  let species: PetSpecies = 'cao';
  let size: PetSize = 'pequeno';
  for (const b of KNOWN_BREEDS) {
    if (b.pattern.test(normCombined)) {
      breed = b.label;
      species = b.species;
      size = b.size;
      break;
    }
  }

  // Detect neighborhood
  let neighborhood = '';
  const neighborhoodKeys = Object.keys(SOROCABA_NEIGHBORHOOD_COORDS).sort(
    (a, b) => b.length - a.length
  );
  for (const key of neighborhoodKeys) {
    if (normCombined.includes(key)) {
      neighborhood = SOROCABA_NEIGHBORHOOD_COORDS[key].label;
      break;
    }
  }

  // Detect perfume
  let perfumeLevel: PerfumeLevel = 2;
  if (/sem\s+perfume|zero\s+perfume|hipoalergen|alergia\s+a\s+perfume/.test(normCombined)) {
    perfumeLevel = 0;
  } else if (/perfume\s+suave|pouco\s+perfume|brisa/.test(normCombined)) {
    perfumeLevel = 1;
  } else if (/perfume\s+(?:forte|intenso)|bem\s+cheiros/.test(normCombined)) {
    perfumeLevel = 3;
  }

  const healthAlerts: string[] = [];
  if (/ouvido\s+sensiv|otite/.test(normCombined)) healthAlerts.push('Ouvido sensível');
  if (/alergi/.test(normCombined)) healthAlerts.push('Alérgico');
  if (/cardiopat/.test(normCombined)) healthAlerts.push('Cardiopata');
  if (/idoso|senior/.test(normCombined)) healthAlerts.push('Pet sênior');

  const soloRideRequired = /\bsolo\b|nao\s+agrupa|vai\s+sozinh|ansios/.test(normCombined);

  // Try extracting explicit pet name from title or notes
  let cleanTutorName = cleanNameBase;
  let explicitPetName = '';

  const parenMatch = cleanNameBase.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (parenMatch) {
    cleanTutorName = parenMatch[1].trim();
    const inside = parenMatch[2].trim();
    // Strip breed words if someone wrote "Thor Spitz" inside parentheses
    let petCandidate = inside;
    for (const b of KNOWN_BREEDS) {
      petCandidate = petCandidate.replace(b.pattern, '').trim();
    }
    petCandidate = petCandidate.replace(/^[-–—:,\s]+|[-–—:,\s]+$/g, '');
    if (petCandidate && petCandidate.length >= 2 && !/\d{4}/.test(petCandidate)) {
      explicitPetName = petCandidate;
    }
  } else {
    const dashMatch = cleanNameBase.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (dashMatch) {
      cleanTutorName = dashMatch[1].trim();
      let right = dashMatch[2].trim();
      for (const b of KNOWN_BREEDS) {
        right = right.replace(b.pattern, '').trim();
      }
      right = right.replace(/\b(spacepet|cliente|tutor|pet|banho|tosa|taxidog)\b/gi, '').trim();
      right = right.replace(/^[-–—:,\s]+|[-–—:,\s]+$/g, '');
      const firstToken = right.split(/\s+/)[0] || '';
      if (firstToken.length >= 2 && !/\d{3}/.test(firstToken)) {
        explicitPetName = right.split(/\s+/).slice(0, 2).join(' ');
      }
    }
  }

  if (!explicitPetName && cleanNotes) {
    const notePetMatch = cleanNotes.match(
      /\bpet\s*[:=-]\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9\s]{0,22}?)(?=[.,;\n|/-]|$)/i
    );
    if (notePetMatch?.[1]) {
      explicitPetName = notePetMatch[1].trim();
    }
  }

  const finalTutorName = cleanTutorName || cleanNameBase || 'Cliente Google';
  const firstTutorWord = finalTutorName.split(/\s+/)[0] || 'Cliente';
  const hasExplicitPet = Boolean(explicitPetName);
  const petName = explicitPetName || `Pet de ${firstTutorWord}`;

  return {
    cleanTutorName: finalTutorName,
    petName,
    hasExplicitPet,
    species,
    breed: breed || 'SRD',
    size,
    perfumeLevel,
    healthAlerts,
    soloRideRequired,
    neighborhood,
    specialCare: cleanNotes,
  };
}

function mapHeaderIndex(headers: string[]): Record<string, number | number[]> {
  const map: Record<string, number | number[]> = {};
  const pushArr = (key: string, idx: number) => {
    const prev = map[key];
    if (Array.isArray(prev)) prev.push(idx);
    else if (typeof prev === 'number') map[key] = [prev, idx];
    else map[key] = [idx];
  };

  headers.forEach((raw, idx) => {
    const h = stripAccentsLower(raw).replace(/\s+/g, ' ');
    if (!h) return;

    // Google Contacts / Outlook split name columns
    if (/^(first name|given name|primeiro nome)$/.test(h)) map.firstName = idx;
    else if (/^(middle name|additional name|nome do meio)$/.test(h)) map.middleName = idx;
    else if (/^(last name|family name|sobrenome)$/.test(h)) map.lastName = idx;
    else if (/^(name|nome|full name|nome completo)$/.test(h) || /tutor|cliente|dono|responsavel|nome\s*cliente/.test(h)) {
      if (map.tutorName === undefined) map.tutorName = idx;
    }
    // Multi-phone columns (Google / Outlook / SpacePet)
    else if (
      /^phone\s*\d*\s*-\s*value$/.test(h) ||
      /^telefone\s*\d*\s*-\s*valor$/.test(h) ||
      /^(mobile|primary|business|home)\s*phone$/.test(h) ||
      /tel|whats|cel|fone|numero/.test(h)
    ) {
      pushArr('tutorPhones', idx);
    }
    // Emails
    else if (
      /^e-?mail\s*\d*\s*-\s*value$/.test(h) ||
      /^e-?mail\s*address$/.test(h) ||
      /\be-?mail\b/.test(h)
    ) {
      pushArr('tutorEmails', idx);
    }
    // Google address parts
    else if (/^address\s*1\s*-\s*formatted$|^endereco\s*1\s*-\s*formatado$/.test(h)) {
      map.addressFormatted = idx;
    } else if (/^address\s*1\s*-\s*street$|^endereco\s*1\s*-\s*rua$/.test(h)) {
      map.addressStreet = idx;
    } else if (/^address\s*1\s*-\s*extended address$/.test(h)) {
      map.addressExtended = idx;
    } else if (/^address\s*1\s*-\s*(neighborhood|sublocality)$/.test(h) || /bairro/.test(h)) {
      map.neighborhood = idx;
    } else if (/endereco|rua|logradouro|^street$/.test(h)) {
      map.addressLine = idx;
    } else if (/obs\s*tutor|portaria/.test(h)) {
      map.tutorNotes = idx;
    } else if (/^pet$|nome\s*(?:do\s*)?pet|animal|cao|cachorro|gato/.test(h)) {
      map.petName = idx;
    } else if (/especie/.test(h)) map.species = idx;
    else if (/raca|breed/.test(h)) map.breed = idx;
    else if (/porte|tamanho|size/.test(h)) map.size = idx;
    else if (/pelagem|pelo/.test(h)) map.coatType = idx;
    else if (/peso/.test(h)) map.weightKg = idx;
    else if (/temperamento|humor|comportamento/.test(h)) map.temperament = idx;
    else if (/perfume|colonia|cheiro/.test(h)) map.perfumeLevel = idx;
    else if (/acessorio|laco|gravata|bandana/.test(h)) map.accessoryPref = idx;
    else if (/alergia|alerta|saude/.test(h)) map.healthAlerts = idx;
    else if (/^(notes|notas|observacoes|biography)$/.test(h)) map.contactNotes = idx;
    else if (/cuidado|manejo|obs/.test(h)) map.specialCare = idx;
    else if (/lamina|corte|tosa/.test(h)) map.bladeNotes = idx;
    else if (/freq|ciclo|dias/.test(h)) map.idealFrequencyDays = idx;
    else if (/solo|separad/.test(h)) map.soloRideRequired = idx;
  });

  return map;
}

export function parseSpreadsheetImport(rawText: string): ParsedImportRow[] {
  const lines = splitCsvRecords(rawText);
  if (lines.length === 0) return [];

  const delimiter = detectDelimiter(lines[0]);
  const firstCells = splitDelimitedLine(lines[0], delimiter);
  const headerMap = mapHeaderIndex(firstCells);

  const isGoogleOrOutlookContacts =
    (headerMap.firstName !== undefined ||
      headerMap.addressFormatted !== undefined ||
      headerMap.addressStreet !== undefined ||
      headerMap.contactNotes !== undefined ||
      (headerMap.tutorEmails !== undefined && headerMap.petName === undefined)) &&
    headerMap.petName === undefined;

  const hasHeader =
    headerMap.tutorName !== undefined ||
    headerMap.firstName !== undefined ||
    headerMap.lastName !== undefined ||
    headerMap.tutorPhones !== undefined ||
    headerMap.petName !== undefined;

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const rows: ParsedImportRow[] = [];

  for (const line of dataLines) {
    const cells = splitDelimitedLine(line, delimiter);
    const get = (key: string, positionalIdx: number): string => {
      const ref = headerMap[key];
      if (hasHeader) {
        if (typeof ref === 'number') return cells[ref] || '';
        if (Array.isArray(ref) && ref.length > 0) return cells[ref[0]] || '';
        return '';
      }
      return cells[positionalIdx] || '';
    };
    const getAll = (key: string, positionalIdx?: number): string[] => {
      const ref = headerMap[key];
      if (hasHeader) {
        if (Array.isArray(ref)) return ref.map((idx) => cells[idx] || '').filter(Boolean);
        if (typeof ref === 'number') return cells[ref] ? [cells[ref]] : [];
        return [];
      }
      return positionalIdx !== undefined && cells[positionalIdx] ? [cells[positionalIdx]] : [];
    };

    const rawTutorCombined = [
      get('firstName', 99),
      get('middleName', 99),
      get('lastName', 99),
    ]
      .filter(Boolean)
      .join(' ')
      .trim();
    const rawTutorName = get('tutorName', 0) || rawTutorCombined;
    const tutorPhone = pickBestBrazilianPhone(getAll('tutorPhones', 1));
    const tutorEmail = pickFirstEmail(getAll('tutorEmails'));

    if (isGoogleOrOutlookContacts) {
      const formattedAddr = get('addressFormatted', 99);
      const streetAddr = [get('addressStreet', 99), get('addressExtended', 99)]
        .filter(Boolean)
        .join(', ')
        .trim();
      const rawAddress = (formattedAddr || streetAddr).replace(/\s*\n\s*/g, ', ').trim();
      const rawNotes = get('contactNotes', 99) || get('specialCare', 99) || get('tutorNotes', 99);
      if (!rawTutorName && !tutorPhone && !tutorEmail) continue;

      const hints = extractPetHintsFromContact(rawTutorName, rawNotes, rawAddress);
      const rawNeighborhood = get('neighborhood', 99) || hints.neighborhood;
      const resolved = resolveSorocabaCoords(rawNeighborhood, rawAddress);

      rows.push({
        tutorName: hints.cleanTutorName,
        tutorPhone,
        tutorEmail: tutorEmail || undefined,
        neighborhood: resolved.neighborhoodLabel,
        addressLine: rawAddress || `${resolved.neighborhoodLabel}, Sorocaba - SP`,
        tutorNotes: rawNotes,
        petName: hints.petName,
        hasExplicitPet: hints.hasExplicitPet,
        species: hints.species,
        breed: hints.breed,
        size: hints.size,
        coatType: hints.species === 'gato' ? 'curta' : 'media',
        weightKg: hints.size === 'mini' ? 3 : hints.size === 'grande' ? 24 : 6,
        temperament: hints.soloRideRequired ? 'timido' : 'calmo',
        perfumeLevel: hints.perfumeLevel,
        accessoryPref: 'laco',
        specialCare: hints.specialCare,
        healthAlerts: hints.healthAlerts,
        bladeNotes: '',
        idealFrequencyDays: 14,
        soloRideRequired: hints.soloRideRequired,
        lat: resolved.lat,
        lng: resolved.lng,
        sourceHint: 'google_contacts',
      });
      continue;
    }

    const petName = get('petName', 2);
    if (!rawTutorName && !petName) continue;

    const rawSpecies = get('species', 3);
    const rawBreed = get('breed', 4) || 'SRD';
    const breedInfo = KNOWN_BREEDS.find((b) => b.pattern.test(stripAccentsLower(rawBreed)));
    const species = rawSpecies ? parseSpecies(rawSpecies) : breedInfo?.species || 'cao';
    const size = parseSize(get('size', 5), breedInfo?.size || 'pequeno');
    const rawNeighborhood = get('neighborhood', 6);
    const addressLine = get('addressLine', 7) || 'Sorocaba - SP';
    const resolved = resolveSorocabaCoords(rawNeighborhood, addressLine);
    const perfumeLevel = parsePerfume(get('perfumeLevel', 8));
    const specialCare = get('specialCare', 9) || get('contactNotes', 99);
    const alertsRaw = get('healthAlerts', 10);
    const healthAlerts = alertsRaw
      ? alertsRaw
          .split(/[,|/]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const freqNum = Number(get('idealFrequencyDays', 11));
    const idealFrequencyDays = Number.isFinite(freqNum) && freqNum >= 3 ? Math.round(freqNum) : 14;
    const weightNum = Number((get('weightKg', 99) || '').replace(',', '.'));

    rows.push({
      tutorName: rawTutorName || 'Tutor sem nome',
      tutorPhone,
      tutorEmail: tutorEmail || undefined,
      neighborhood: resolved.neighborhoodLabel,
      addressLine,
      tutorNotes: get('tutorNotes', 99),
      petName: petName || 'Pet',
      hasExplicitPet: Boolean(petName),
      species,
      breed: rawBreed,
      size,
      coatType: parseCoat(get('coatType', 99)),
      weightKg: Number.isFinite(weightNum) && weightNum > 0 ? weightNum : 6,
      temperament: parseTemperament(get('temperament', 99)),
      perfumeLevel,
      accessoryPref: parseAccessory(get('accessoryPref', 99)),
      specialCare,
      healthAlerts,
      bladeNotes: get('bladeNotes', 99),
      idealFrequencyDays,
      soloRideRequired: parseBooleanPt(get('soloRideRequired', 12)),
      lat: resolved.lat,
      lng: resolved.lng,
      sourceHint: 'planilha',
    });
  }

  return rows;
}

function decodeQuotedPrintableUtf8(input: string): string {
  const bytes: number[] = [];
  const cleaned = input.replace(/=\r?\n/g, '');
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '=' && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
      bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const encoded = new TextEncoder().encode(ch);
      for (const b of encoded) bytes.push(b);
    }
  }
  try {
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  } catch {
    return cleaned;
  }
}

function unescapeVCardValue(val: string): string {
  return val
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function parseVCardImport(rawVcf: string): ParsedImportRow[] {
  const normalized = (rawVcf || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const cards = normalized.split(/BEGIN:VCARD/i).slice(1);
  const rows: ParsedImportRow[] = [];

  for (const rawCard of cards) {
    const body = rawCard.split(/END:VCARD/i)[0] || '';
    // Unfold RFC 6350/2426 continuation lines AND Quoted-Printable soft line breaks
    const unfoldedLines = body
      .replace(/=\n/g, '')
      .replace(/\n[ \t]/g, '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    let fullName = '';
    let structuredName = '';
    const phones: string[] = [];
    const emails: string[] = [];
    let address = '';
    const notes: string[] = [];

    for (const line of unfoldedLines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      const metaRaw = line.slice(0, colonIdx);
      const valRaw = line.slice(colonIdx + 1);
      const metaParts = metaRaw.split(';');
      const prop = (metaParts[0] || '').replace(/^item\d+\./i, '').toUpperCase();
      const isQp = metaParts.some((p) => /QUOTED-PRINTABLE/i.test(p));
      const decoded = unescapeVCardValue(isQp ? decodeQuotedPrintableUtf8(valRaw) : valRaw);

      if (prop === 'FN' && !fullName) {
        fullName = decoded;
      } else if (prop === 'N' && !structuredName) {
        const [last = '', first = '', middle = ''] = decoded.split(';');
        structuredName = [first, middle, last].filter(Boolean).join(' ').trim();
      } else if (prop === 'TEL') {
        const isCell = /CELL|MOBILE|IPHONE|WHATS/i.test(metaRaw);
        if (isCell) phones.unshift(decoded);
        else phones.push(decoded);
      } else if (prop === 'EMAIL') {
        emails.push(decoded);
      } else if (prop === 'ADR' && !address) {
        const parts = decoded
          .split(';')
          .map((p) => p.trim())
          .filter(Boolean);
        address = parts.join(', ');
      } else if (prop === 'NOTE' && decoded) {
        notes.push(decoded);
      }
    }

    const rawName = fullName || structuredName;
    const tutorPhone = pickBestBrazilianPhone(phones);
    const tutorEmail = pickFirstEmail(emails);
    const rawNotes = notes.join(' · ');
    if (!rawName && !tutorPhone && !tutorEmail) continue;

    const hints = extractPetHintsFromContact(rawName, rawNotes, address);
    const resolved = resolveSorocabaCoords(hints.neighborhood, address);

    rows.push({
      tutorName: hints.cleanTutorName,
      tutorPhone,
      tutorEmail: tutorEmail || undefined,
      neighborhood: resolved.neighborhoodLabel,
      addressLine: address || `${resolved.neighborhoodLabel}, Sorocaba - SP`,
      tutorNotes: rawNotes,
      petName: hints.petName,
      hasExplicitPet: hints.hasExplicitPet,
      species: hints.species,
      breed: hints.breed,
      size: hints.size,
      coatType: hints.species === 'gato' ? 'curta' : 'media',
      weightKg: hints.size === 'mini' ? 3 : hints.size === 'grande' ? 24 : 6,
      temperament: hints.soloRideRequired ? 'timido' : 'calmo',
      perfumeLevel: hints.perfumeLevel,
      accessoryPref: 'laco',
      specialCare: hints.specialCare,
      healthAlerts: hints.healthAlerts,
      bladeNotes: '',
      idealFrequencyDays: 14,
      soloRideRequired: hints.soloRideRequired,
      lat: resolved.lat,
      lng: resolved.lng,
      sourceHint: 'google_contacts',
    });
  }

  return rows;
}

export function parseAnyContactFile(rawText: string): ParsedImportRow[] {
  if (/BEGIN:VCARD/i.test(rawText || '')) {
    return parseVCardImport(rawText);
  }
  return parseSpreadsheetImport(rawText);
}

export function convertRawContactsToImportRows(
  items: Array<{ name?: string; phone?: string; email?: string; address?: string; notes?: string }>
): ParsedImportRow[] {
  const rows: ParsedImportRow[] = [];
  for (const item of items) {
    const rawName = (item.name || '').trim();
    const tutorPhone = pickBestBrazilianPhone(item.phone ? [item.phone] : []);
    const tutorEmail = pickFirstEmail(item.email ? [item.email] : []);
    const rawAddress = (item.address || '').trim();
    const rawNotes = (item.notes || '').trim();
    if (!rawName && !tutorPhone && !tutorEmail) continue;

    const hints = extractPetHintsFromContact(rawName, rawNotes, rawAddress);
    const resolved = resolveSorocabaCoords(hints.neighborhood, rawAddress);

    rows.push({
      tutorName: hints.cleanTutorName,
      tutorPhone,
      tutorEmail: tutorEmail || undefined,
      neighborhood: resolved.neighborhoodLabel,
      addressLine: rawAddress || `${resolved.neighborhoodLabel}, Sorocaba - SP`,
      tutorNotes: rawNotes,
      petName: hints.petName,
      hasExplicitPet: hints.hasExplicitPet,
      species: hints.species,
      breed: hints.breed,
      size: hints.size,
      coatType: hints.species === 'gato' ? 'curta' : 'media',
      weightKg: hints.size === 'mini' ? 3 : hints.size === 'grande' ? 24 : 6,
      temperament: hints.soloRideRequired ? 'timido' : 'calmo',
      perfumeLevel: hints.perfumeLevel,
      accessoryPref: 'laco',
      specialCare: hints.specialCare,
      healthAlerts: hints.healthAlerts,
      bladeNotes: '',
      idealFrequencyDays: 14,
      soloRideRequired: hints.soloRideRequired,
      lat: resolved.lat,
      lng: resolved.lng,
      sourceHint: 'google_contacts',
    });
  }
  return rows;
}

export function parseFreeformWhatsappList(rawText: string): ParsedImportRow[] {
  const lines = (rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^[•\-*\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 4);

  const rows: ParsedImportRow[] = [];
  const neighborhoodKeys = Object.keys(SOROCABA_NEIGHBORHOOD_COORDS).sort(
    (a, b) => b.length - a.length
  );

  for (const line of lines) {
    // Extract Brazilian phone number anywhere in the line
    const phoneMatch = line.match(/(?:\+?55\s*)?\(?(\d{2})\)?\s*(9?\d{4})[-\s]?(\d{4})\b/);
    const tutorPhone = phoneMatch
      ? normalizePhoneDigits(`${phoneMatch[1]}${phoneMatch[2]}${phoneMatch[3]}`)
      : '';

    const lineWithoutPhone = phoneMatch
      ? line.replace(phoneMatch[0], ' ').replace(/\s{2,}/g, ' ')
      : line;

    // Split remaining tokens by common separators used in WhatsApp notes
    const parts = lineWithoutPhone
      .split(/\s*(?:[-–—|/]|;)\s*/)
      .map((p) => p.trim())
      .filter(Boolean);

    const normLine = stripAccentsLower(lineWithoutPhone);

    // Detect neighborhood
    let detectedNeighborhood = '';
    for (const key of neighborhoodKeys) {
      if (normLine.includes(key)) {
        detectedNeighborhood = SOROCABA_NEIGHBORHOOD_COORDS[key].label;
        break;
      }
    }

    // Detect breed & species
    let detectedBreed = '';
    let species: PetSpecies = 'cao';
    let size: PetSize = 'pequeno';
    for (const b of KNOWN_BREEDS) {
      if (b.pattern.test(normLine)) {
        detectedBreed = b.label;
        species = b.species;
        size = b.size;
        break;
      }
    }

    // Detect perfume
    let perfumeLevel: PerfumeLevel = 2;
    if (/sem\s+perfume|zero\s+perfume|hipoalergen|alergia\s+a\s+perfume/.test(normLine)) {
      perfumeLevel = 0;
    } else if (/perfume\s+suave|pouco\s+perfume|brisa/.test(normLine)) {
      perfumeLevel = 1;
    } else if (/perfume\s+(?:forte|intenso)|bem\s+cheiros/.test(normLine)) {
      perfumeLevel = 3;
    }

    // Detect solo ride & address
    const soloRideRequired = /\bsolo\b|nao\s+agrupa|vai\s+sozinh|ansios/.test(normLine);
    const addressPart =
      parts.find((p) => /\b(rua|av\.?|avenida|alameda|travessa|estrada|cond\.?)\b/i.test(p)) ||
      '';

    // Detect health/care hints
    const healthAlerts: string[] = [];
    if (/ouvido\s+sensiv|otite/.test(normLine)) healthAlerts.push('Ouvido sensível');
    if (/alergi/.test(normLine)) healthAlerts.push('Alérgico');
    if (/cardiopat/.test(normLine)) healthAlerts.push('Cardiopata');
    if (/idoso|senior/.test(normLine)) healthAlerts.push('Pet sênior');

    // Pick tutor name and pet name from cleanest parts
    const cleanParts = parts.filter((p) => {
      const pn = stripAccentsLower(p);
      if (addressPart && p === addressPart) return false;
      if (detectedNeighborhood && pn === stripAccentsLower(detectedNeighborhood)) return false;
      if (/sem\s+perfume|zero\s+perfume|perfume\s+suave|perfume\s+intenso/.test(pn)) return false;
      if (detectedBreed && pn === stripAccentsLower(detectedBreed)) return false;
      return true;
    });

    const tutorName = cleanParts[0] || parts[0] || 'Cliente WhatsApp';
    let petName = cleanParts[1] || '';

    // Handle "Maria (Luna)" or "Maria e pet Luna"
    if (!petName) {
      const parenMatch = tutorName.match(/^(.+?)\s*\(([^)]+)\)/);
      if (parenMatch) {
        petName = parenMatch[2].trim();
      }
    }

    const cleanTutorName = tutorName.replace(/\([^)]*\)/g, '').trim() || tutorName;
    const specialCare = cleanParts.slice(2).join(' · ');
    const resolved = resolveSorocabaCoords(detectedNeighborhood, addressPart);

    rows.push({
      tutorName: cleanTutorName,
      tutorPhone,
      neighborhood: resolved.neighborhoodLabel,
      addressLine: addressPart || `${resolved.neighborhoodLabel}, Sorocaba - SP`,
      tutorNotes: '',
      petName: petName || 'Pet',
      species,
      breed: detectedBreed || 'SRD',
      size,
      coatType: species === 'gato' ? 'curta' : 'media',
      weightKg: size === 'mini' ? 3 : size === 'grande' ? 24 : 6,
      temperament: soloRideRequired ? 'timido' : 'calmo',
      perfumeLevel,
      accessoryPref: 'laco',
      specialCare,
      healthAlerts,
      bladeNotes: '',
      idealFrequencyDays: 14,
      soloRideRequired,
      lat: resolved.lat,
      lng: resolved.lng,
      sourceHint: 'whatsapp',
    });
  }

  return rows;
}
