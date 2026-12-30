import { describe, expect, it } from 'vitest';
import {
  SAMPLE_CSV_TEMPLATE,
  parseAnyContactFile,
  parseFreeformWhatsappList,
  parseSpreadsheetImport,
  parseVCardImport,
  resolveSorocabaCoords,
} from '../bulkImport';

describe('bulkImport engine (SpacePet Sorocaba)', () => {
  it('parses semicolon CSV template with headers and Sorocaba coords', () => {
    const rows = parseSpreadsheetImport(SAMPLE_CSV_TEMPLATE);
    expect(rows).toHaveLength(2);
    expect(rows[0].tutorName).toBe('Juliana Prado');
    expect(rows[0].tutorPhone).toBe('15991234567');
    expect(rows[0].petName).toBe('Thor');
    expect(rows[0].perfumeLevel).toBe(0);
    expect(rows[0].neighborhood).toBe('Parque Campolim');
    expect(rows[0].lat).toBeCloseTo(-23.5321, 3);
    expect(rows[1].petName).toBe('Mel');
    expect(rows[1].idealFrequencyDays).toBe(7);
  });

  it('parses tab-separated cells pasted directly from Excel or Google Sheets', () => {
    const tsv = [
      'Tutor\tWhatsApp\tPet\tRaça\tBairro\tPerfume',
      'Ana Paula\t(15) 99111-2233\tNina\tPersa\tWanel Ville\tzero',
    ].join('\n');
    const rows = parseSpreadsheetImport(tsv);
    expect(rows).toHaveLength(1);
    expect(rows[0].tutorPhone).toBe('15991112233');
    expect(rows[0].species).toBe('gato');
    expect(rows[0].perfumeLevel).toBe(0);
    expect(rows[0].neighborhood).toBe('Wanel Ville');
  });

  it('parses freeform WhatsApp/notebook lists into structured pets', () => {
    const raw = [
      'Juliana Prado - (15) 99123-4567 - Thor - Spitz Alemão - Campolim - Rua Comitre, 120 - sem perfume - ouvido sensível',
      '• Pedro Lima | 15 99888-7766 | Bolt | Golden | Santa Rosália | viagem solo',
    ].join('\n');

    const rows = parseFreeformWhatsappList(raw);
    expect(rows).toHaveLength(2);

    expect(rows[0].tutorName).toBe('Juliana Prado');
    expect(rows[0].tutorPhone).toBe('15991234567');
    expect(rows[0].petName).toBe('Thor');
    expect(rows[0].breed).toBe('Spitz Alemão');
    expect(rows[0].neighborhood).toBe('Parque Campolim');
    expect(rows[0].perfumeLevel).toBe(0);
    expect(rows[0].healthAlerts).toContain('Ouvido sensível');
    expect(rows[0].addressLine).toContain('Rua Comitre');

    expect(rows[1].tutorName).toBe('Pedro Lima');
    expect(rows[1].petName).toBe('Bolt');
    expect(rows[1].size).toBe('grande');
    expect(rows[1].neighborhood).toBe('Santa Rosália');
    expect(rows[1].soloRideRequired).toBe(true);
  });

  it('falls back to SpacePet Sorocaba base coords for unknown neighborhoods', () => {
    const hit = resolveSorocabaCoords('Bairro Novo', '');
    expect(hit.lat).toBeCloseTo(-23.5062, 4);
    expect(hit.lng).toBeCloseTo(-47.4608, 4);
  });

  it('parses Google Contacts CSV exports with multiline Notes, ::: phones, and pet hints', () => {
    const googleCsv = [
      'First Name,Middle Name,Last Name,E-mail 1 - Value,Phone 1 - Value,Address 1 - Formatted,Notes',
      'Juliana,,Prado (Thor Spitz),juliana@example.com,15 3222-1100 ::: +55 15 99123-4567,"Av. Antônio Carlos Comitre, 450\nParque Campolim, Sorocaba","Alérgico a perfume\nOuvido sensível"',
      'Carlos,,Mendes,carlos@example.com,+55 15 99876-5432,Rua Riachuelo 210 Jardim Vergueiro,""',
    ].join('\n');

    const rows = parseAnyContactFile(googleCsv);
    expect(rows).toHaveLength(2);
    expect(rows[0].tutorName).toBe('Juliana Prado');
    expect(rows[0].tutorPhone).toBe('15991234567');
    expect(rows[0].tutorEmail).toBe('juliana@example.com');
    expect(rows[0].petName).toBe('Thor');
    expect(rows[0].hasExplicitPet).toBe(true);
    expect(rows[0].breed).toBe('Spitz Alemão');
    expect(rows[0].neighborhood).toBe('Parque Campolim');
    expect(rows[0].healthAlerts).toContain('Ouvido sensível');
    expect(rows[0].healthAlerts).toContain('Alérgico');

    expect(rows[1].tutorName).toBe('Carlos Mendes');
    expect(rows[1].petName).toBe('Pet de Carlos');
    expect(rows[1].hasExplicitPet).toBe(false);
    expect(rows[1].neighborhood).toBe('Jardim Vergueiro');
  });

  it('parses vCard 3.0 and vCard 2.1 Quoted-Printable UTF-8 Android/Google exports', () => {
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Fernanda Costa - Mel Shih Tzu',
      'TEL;TYPE=CELL:+55 15 99777-8899',
      'EMAIL:fernanda@example.com',
      'ADR;TYPE=HOME:;;Rua Chile, 88;Sorocaba;SP;;',
      'NOTE:Sem perfume\\nViagem solo',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:2.1',
      'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jo=C3=A3o =C3=89den',
      'TEL;CELL:15994445566',
      'NOTE;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Pet: Pipoca - Santa Ros=C3=A1lia',
      'END:VCARD',
    ].join('\n');

    const rows = parseVCardImport(vcf);
    expect(rows).toHaveLength(2);
    expect(rows[0].tutorName).toBe('Fernanda Costa');
    expect(rows[0].petName).toBe('Mel');
    expect(rows[0].breed).toBe('Shih Tzu');
    expect(rows[0].tutorPhone).toBe('15997778899');
    expect(rows[0].perfumeLevel).toBe(0);
    expect(rows[0].soloRideRequired).toBe(true);

    expect(rows[1].tutorName).toBe('João Éden');
    expect(rows[1].petName).toBe('Pipoca');
    expect(rows[1].neighborhood).toBe('Santa Rosália');
    expect(rows[1].tutorPhone).toBe('15994445566');
  });
});
