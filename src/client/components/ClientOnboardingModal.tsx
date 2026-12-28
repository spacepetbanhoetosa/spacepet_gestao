import React, { useId, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Link2,
  MessageCircle,
  Upload,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { apiRequest } from '../lib/api';
import {
  SAMPLE_CSV_TEMPLATE,
  parseFreeformWhatsappList,
  parseSpreadsheetImport,
  type ParsedImportRow,
} from '../../shared/bulkImport';
import { buildWaMeUrl } from '../../shared/whatsapp';
import { PERFUME_LABELS } from '../../shared/types';

interface ClientOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => Promise<void>;
  notifyToast: (msg: string) => void;
  shopName?: string;
}

export function ClientOnboardingModal({
  open,
  onClose,
  onImported,
  notifyToast,
  shopName = 'SpacePet Banho & Tosa',
}: ClientOnboardingModalProps) {
  const [tab, setTab] = useState<'link' | 'whatsapp' | 'csv'>('link');
  const [invitePhone, setInvitePhone] = useState('');
  const [whatsappRaw, setWhatsappRaw] = useState('');
  const [csvRaw, setCsvRaw] = useState('');
  const [importing, setImporting] = useState(false);
  const captionId = useId();

  const intakeUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/cadastro` : 'https://spacepet-gestao.spacepetbanhoetosa.workers.dev/cadastro';

  const inviteMessage =
    `Olá! ✨ Aqui é a Valéria, da *${shopName}*.\n\n` +
    `Para deixar o banho e tosa do seu pet ainda mais personalizado (perfume, alergias, corte favorito e TaxiDog), criei nosso *Passaporte Digital rápido* (leva menos de 1 minuto):\n` +
    `${intakeUrl}\n\n` +
    `Assim que preencher, já me avisa por aqui que eu confirmo seu próximo horário! 🐾`;

  const previewRows: ParsedImportRow[] = useMemo(() => {
    if (tab === 'whatsapp') return parseFreeformWhatsappList(whatsappRaw);
    if (tab === 'csv') return parseSpreadsheetImport(csvRaw);
    return [];
  }, [tab, whatsappRaw, csvRaw]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notifyToast(`${label} copiado!`);
    } catch {
      notifyToast('Não foi possível copiar automaticamente — selecione o texto manualmente.');
    }
  };

  const downloadTemplateCsv = () => {
    const blob = new Blob([`\uFEFF${SAMPLE_CSV_TEMPLATE}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-clientes-spacepet.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notifyToast('Planilha modelo (.csv) baixada!');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvRaw(String(reader.result || ''));
      notifyToast(`Arquivo "${file.name}" carregado para pré-visualização!`);
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleConfirmImport = async () => {
    if (previewRows.length === 0) {
      notifyToast('Cole ou carregue ao menos 1 linha válida antes de importar.');
      return;
    }
    setImporting(true);
    try {
      const { data } = await apiRequest<{
        tutorsCreated: number;
        tutorsMerged: number;
        petsCreated: number;
      }>('POST', '/api/onboarding/import-batch', { rows: previewRows });

      await onImported();
      notifyToast(
        `Importação concluída: ${data?.petsCreated ?? previewRows.length} pet(s), ${data?.tutorsCreated ?? 0} novo(s) tutor(es) e ${data?.tutorsMerged ?? 0} agrupado(s)!`
      );
      setWhatsappRaw('');
      setCsvRaw('');
      onClose();
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Central de Auto-Cadastro & Importação em Lote"
      maxWidth={780}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Fechar
          </button>
          {tab !== 'link' ? (
            <button
              type="button"
              className="btn btn--primary"
              disabled={importing || previewRows.length === 0}
              onClick={() => void handleConfirmImport()}
            >
              <CheckCircle2 size={16} />
              {importing
                ? 'Importando...'
                : `Importar ${previewRows.length} pet(s) agora`}
            </button>
          ) : null}
        </>
      }
    >
      <div className="onboarding-tabs" role="tablist" aria-label="Canais de cadastro rápido">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'link'}
          className={`onboarding-tab ${tab === 'link' ? 'onboarding-tab--active' : ''}`}
          onClick={() => setTab('link')}
        >
          <Link2 size={15} /> Link Auto-Cadastro
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'whatsapp'}
          className={`onboarding-tab ${tab === 'whatsapp' ? 'onboarding-tab--active' : ''}`}
          onClick={() => setTab('whatsapp')}
        >
          <MessageCircle size={15} /> Colar WhatsApp / Caderno
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'csv'}
          className={`onboarding-tab ${tab === 'csv' ? 'onboarding-tab--active' : ''}`}
          onClick={() => setTab('csv')}
        >
          <FileSpreadsheet size={15} /> Planilha Excel / CSV
        </button>
      </div>

      {tab === 'link' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
            Os próprios tutores preenchem endereço (com CEP automático), preferências de perfume e
            alergias direto no celular — <strong>sem precisar do PIN da equipe</strong> e sem ver
            dados de outros clientes.
          </p>

          <div className="field">
            <label htmlFor="intake-share-url" className="field__label">
              Link público de auto-cadastro
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                id="intake-share-url"
                className="input"
                style={{ flex: '1 1 240px' }}
                readOnly
                value={intakeUrl}
              />
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => void copyText(intakeUrl, 'Link público')}
              >
                <Copy size={15} /> Copiar Link
              </button>
            </div>
          </div>

          <div className="field">
            <label htmlFor="intake-invite-msg" className="field__label">
              Mensagem pronta para Status do WhatsApp ou Lista de Transmissão
            </label>
            <textarea
              id="intake-invite-msg"
              className="textarea"
              rows={5}
              readOnly
              value={inviteMessage}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => void copyText(inviteMessage, 'Mensagem de convite')}
              >
                <Copy size={14} /> Copiar Texto Pronto
              </button>
            </div>
          </div>

          <div
            style={{
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <label htmlFor="intake-direct-phone" className="field__label">
              Enviar convite direto para um tutor
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                id="intake-direct-phone"
                type="tel"
                className="input"
                style={{ flex: '1 1 200px' }}
                placeholder="Ex.: (15) 99123-4567"
                value={invitePhone}
                onChange={(e) => setInvitePhone(e.target.value)}
              />
              <a
                href={buildWaMeUrl(invitePhone || '5515997415680', inviteMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--whatsapp"
              >
                <MessageCircle size={16} /> Abrir no WhatsApp
              </a>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'whatsapp' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
            Cole várias linhas direto de anotações ou conversas (1 pet por linha). O sistema detecta
            telefone, raça, bairro de Sorocaba, perfume e viagem solo automaticamente:
          </p>
          <div className="field">
            <label htmlFor="import-wa-raw" className="field__label">
              Lista livre (ex.: Tutor - Telefone - Pet - Raça - Bairro - Endereço - Cuidados)
            </label>
            <textarea
              id="import-wa-raw"
              className="textarea"
              rows={5}
              placeholder={
                'Juliana Prado - (15) 99123-4567 - Thor - Spitz Alemão - Campolim - Rua Comitre, 120 - sem perfume - ouvido sensível\nPedro Lima | 15 99888-7766 | Bolt | Golden | Santa Rosália | viagem solo'
              }
              value={whatsappRaw}
              onChange={(e) => setWhatsappRaw(e.target.value)}
            />
          </div>
        </div>
      ) : null}

      {tab === 'csv' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn btn--soft btn--sm" onClick={downloadTemplateCsv}>
              <Download size={15} /> Baixar Planilha Modelo (.csv)
            </button>

            <label className="btn btn--secondary btn--sm" style={{ cursor: 'pointer' }}>
              <Upload size={15} /> Carregar arquivo .CSV
              <input
                type="file"
                accept=".csv,.tsv,.txt,text/csv"
                className="visually-hidden"
                onChange={handleFileUpload}
              />
            </label>
          </div>

          <div className="field">
            <label htmlFor="import-csv-raw" className="field__label">
              Ou cole células copiadas direto do Excel / Google Sheets (tab, `;` ou `,`)
            </label>
            <textarea
              id="import-csv-raw"
              className="textarea"
              rows={5}
              placeholder={SAMPLE_CSV_TEMPLATE}
              value={csvRaw}
              onChange={(e) => setCsvRaw(e.target.value)}
            />
          </div>
        </div>
      ) : null}

      {tab !== 'link' && previewRows.length > 0 ? (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div id={captionId} style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--brand-primary)' }}>
            Pré-visualização ({previewRows.length} pet(s) prontos para importar · tutores repetidos
            pelo telefone serão agrupados automaticamente):
          </div>
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={captionId}
            className="table-wrapper"
          >
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Pet</th>
                  <th>Tutor</th>
                  <th>WhatsApp</th>
                  <th>Bairro</th>
                  <th>Perfume</th>
                  <th>Alertas</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, idx) => (
                  <tr key={`${row.tutorPhone}-${row.petName}-${idx}`}>
                    <th>
                      {row.petName}{' '}
                      <span style={{ fontWeight: 500, color: 'var(--ink-muted)' }}>
                        ({row.breed})
                      </span>
                    </th>
                    <td data-label="Tutor">{row.tutorName}</td>
                    <td data-label="WhatsApp" className="tabular">
                      {row.tutorPhone || '—'}
                    </td>
                    <td data-label="Bairro">{row.neighborhood}</td>
                    <td data-label="Perfume">{PERFUME_LABELS[row.perfumeLevel].short}</td>
                    <td data-label="Alertas">
                      {[...row.healthAlerts, row.soloRideRequired ? 'TaxiDog Solo' : '']
                        .filter(Boolean)
                        .join(', ') || 'Nenhum'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </ModalDialog>
  );
}
