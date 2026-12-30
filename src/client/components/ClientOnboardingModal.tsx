import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  MessageCircle,
  Search,
  Smartphone,
  Upload,
  Users,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiRequest } from '../lib/api';
import { requestGoogleAccessToken } from '../lib/googleIdentity';
import {
  SAMPLE_CSV_TEMPLATE,
  convertRawContactsToImportRows,
  parseAnyContactFile,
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

interface EditableImportItem {
  key: string;
  selected: boolean;
  row: ParsedImportRow;
}

interface NavigatorWithContacts extends Navigator {
  contacts?: {
    select: (
      properties: string[],
      options?: { multiple?: boolean }
    ) => Promise<
      Array<{
        name?: string[];
        tel?: string[];
        email?: string[];
        address?: Array<{ formatted?: string; addressLine?: string[] }>;
      }>
    >;
  };
}

export function ClientOnboardingModal({
  open,
  onClose,
  onImported,
  notifyToast,
  shopName = 'SpacePet Banho & Tosa',
}: ClientOnboardingModalProps) {
  const { googleClientId, primaryGoogleEmail } = useWorkspace();
  const [tab, setTab] = useState<'google' | 'link' | 'whatsapp' | 'csv'>('google');
  const [invitePhone, setInvitePhone] = useState('');
  const [whatsappRaw, setWhatsappRaw] = useState('');
  const [csvRaw, setCsvRaw] = useState('');
  const [googleItems, setGoogleItems] = useState<EditableImportItem[]>([]);
  const [manualItems, setManualItems] = useState<EditableImportItem[]>([]);
  const [onlyWithPhone, setOnlyWithPhone] = useState(true);
  const [searchFilter, setSearchFilter] = useState('');
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [importing, setImporting] = useState(false);
  const captionId = useId();

  const targetGoogleEmail = primaryGoogleEmail || 'spacepetbanhoetosa@gmail.com';
  const intakeUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/cadastro`
      : 'https://spacepet-gestao.spacepetbanhoetosa.workers.dev/cadastro';

  const supportsContactPicker =
    typeof navigator !== 'undefined' &&
    'contacts' in navigator &&
    typeof (navigator as NavigatorWithContacts).contacts?.select === 'function';

  const inviteMessage =
    `Olá! ✨ Aqui é a Valéria, da *${shopName}*.\n\n` +
    `Para deixar o banho e tosa do seu pet ainda mais personalizado (perfume, alergias, corte favorito e TaxiDog), criei nosso *Passaporte Digital rápido* (leva menos de 1 minuto):\n` +
    `${intakeUrl}\n\n` +
    `Assim que preencher, já me avisa por aqui que eu confirmo seu próximo horário! 🐾`;

  // Recompute manual items when WhatsApp or CSV textarea changes
  useEffect(() => {
    if (tab === 'whatsapp') {
      const parsed = parseFreeformWhatsappList(whatsappRaw);
      setManualItems(
        parsed.map((row, idx) => ({
          key: `wa-${idx}-${row.tutorPhone}-${row.petName}`,
          selected: true,
          row,
        }))
      );
    } else if (tab === 'csv') {
      const parsed = parseSpreadsheetImport(csvRaw);
      setManualItems(
        parsed.map((row, idx) => ({
          key: `csv-${idx}-${row.tutorPhone}-${row.petName}`,
          selected: true,
          row,
        }))
      );
    }
  }, [tab, whatsappRaw, csvRaw]);

  const activeItems = tab === 'google' ? googleItems : manualItems;
  const setActiveItems = tab === 'google' ? setGoogleItems : setManualItems;

  const visibleItems = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return activeItems.filter((item) => {
      if (tab === 'google' && onlyWithPhone && !item.row.tutorPhone) return false;
      if (!q) return true;
      return (
        item.row.tutorName.toLowerCase().includes(q) ||
        item.row.petName.toLowerCase().includes(q) ||
        item.row.tutorPhone.toLowerCase().includes(q) ||
        item.row.breed.toLowerCase().includes(q) ||
        item.row.neighborhood.toLowerCase().includes(q)
      );
    });
  }, [activeItems, tab, onlyWithPhone, searchFilter]);

  const selectedToImport = useMemo(
    () =>
      activeItems.filter(
        (item) => item.selected && (!(tab === 'google' && onlyWithPhone) || Boolean(item.row.tutorPhone))
      ),
    [activeItems, tab, onlyWithPhone]
  );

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

  const handleGoogleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const parsed = parseAnyContactFile(content);
      setGoogleItems(
        parsed.map((row, idx) => ({
          key: `gc-${idx}-${row.tutorPhone}-${row.tutorName}`,
          selected: true,
          row,
        }))
      );
      setSearchFilter('');
      if (parsed.length === 0) {
        notifyToast('Nenhum contato válido encontrado no arquivo. Confira se é .csv ou .vcf do Google.');
      } else {
        const withPhone = parsed.filter((r) => Boolean(r.tutorPhone)).length;
        notifyToast(`${parsed.length} contato(s) carregado(s) (${withPhone} com telefone)!`);
      }
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  const handleAndroidContactPicker = async () => {
    const nav = navigator as NavigatorWithContacts;
    if (!nav.contacts?.select) {
      notifyToast('Seletor nativo disponível apenas no Chrome Android.');
      return;
    }
    try {
      const picked = await nav.contacts.select(['name', 'tel', 'email', 'address'], {
        multiple: true,
      });
      if (!picked.length) return;
      const converted = convertRawContactsToImportRows(
        picked.map((c) => ({
          name: c.name?.[0] || '',
          phone: c.tel?.[0] || '',
          email: c.email?.[0] || '',
          address:
            c.address?.[0]?.formatted || c.address?.[0]?.addressLine?.join(', ') || '',
        }))
      );
      setGoogleItems(
        converted.map((row, idx) => ({
          key: `and-${Date.now()}-${idx}-${row.tutorPhone}`,
          selected: true,
          row,
        }))
      );
      setOnlyWithPhone(false);
      notifyToast(`${converted.length} contato(s) selecionado(s) do celular!`);
    } catch {
      notifyToast('Seleção de contatos cancelada.');
    }
  };

  const handleDirectGooglePeopleSync = async () => {
    if (!googleClientId) {
      notifyToast('Configure o Google Client ID em Ajustes para puxar direto via API.');
      return;
    }
    setSyncingGoogle(true);
    try {
      const accessToken = await requestGoogleAccessToken({
        clientId: googleClientId,
        scope: 'https://www.googleapis.com/auth/contacts.readonly',
        hint: targetGoogleEmail,
      });
      const res = await fetch(
        'https://people.googleapis.com/v1/people/me/connections?personFields=names,phoneNumbers,emailAddresses,addresses,biographies&pageSize=1000',
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!res.ok) {
        throw new Error(
          `Falha ao ler Google Contatos (${res.status}). Confirme se a People API está ativada no Google Cloud.`
        );
      }
      const data = (await res.json()) as {
        connections?: Array<{
          names?: Array<{ displayName?: string }>;
          phoneNumbers?: Array<{ value?: string; canonicalForm?: string }>;
          emailAddresses?: Array<{ value?: string }>;
          addresses?: Array<{ formattedValue?: string }>;
          biographies?: Array<{ value?: string }>;
        }>;
      };
      const raw = (data.connections || []).map((p) => ({
        name: p.names?.[0]?.displayName || '',
        phone: p.phoneNumbers?.map((ph) => ph.canonicalForm || ph.value || '').join(' ::: ') || '',
        email: p.emailAddresses?.[0]?.value || '',
        address: p.addresses?.[0]?.formattedValue || '',
        notes: p.biographies?.[0]?.value || '',
      }));
      const converted = convertRawContactsToImportRows(raw);
      setGoogleItems(
        converted.map((row, idx) => ({
          key: `papi-${idx}-${row.tutorPhone}-${row.tutorName}`,
          selected: Boolean(row.tutorPhone),
          row,
        }))
      );
      notifyToast(`${converted.length} contato(s) sincronizado(s) de ${targetGoogleEmail}!`);
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setSyncingGoogle(false);
    }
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
    e.target.value = '';
  };

  const updateItemField = (
    key: string,
    patch: Partial<Pick<ParsedImportRow, 'petName' | 'tutorName' | 'breed' | 'neighborhood'>>
  ) => {
    setActiveItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, row: { ...item.row, ...patch } } : item))
    );
  };

  const toggleItem = (key: string) => {
    setActiveItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, selected: !item.selected } : item))
    );
  };

  const setAllVisibleSelected = (checked: boolean) => {
    const visibleKeys = new Set(visibleItems.map((i) => i.key));
    setActiveItems((prev) =>
      prev.map((item) => (visibleKeys.has(item.key) ? { ...item, selected: checked } : item))
    );
  };

  const handleConfirmImport = async () => {
    if (selectedToImport.length === 0) {
      notifyToast('Selecione ao menos 1 contato válido antes de importar.');
      return;
    }
    setImporting(true);
    try {
      const payloadRows = selectedToImport.map((i) => i.row);
      const { data } = await apiRequest<{
        tutorsCreated: number;
        tutorsMerged: number;
        petsCreated: number;
      }>('POST', '/api/onboarding/import-batch', { rows: payloadRows });

      await onImported();
      notifyToast(
        `Migração concluída: ${data?.petsCreated ?? payloadRows.length} pet(s), ${data?.tutorsCreated ?? 0} novo(s) tutor(es) e ${data?.tutorsMerged ?? 0} agrupado(s)!`
      );
      setWhatsappRaw('');
      setCsvRaw('');
      setGoogleItems([]);
      setManualItems([]);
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
      title="Central de Migração Google Contatos & Auto-Cadastro"
      maxWidth={880}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Fechar
          </button>
          {tab !== 'link' ? (
            <button
              type="button"
              className="btn btn--primary"
              disabled={importing || selectedToImport.length === 0}
              onClick={() => void handleConfirmImport()}
            >
              <CheckCircle2 size={16} />
              {importing
                ? 'Importando...'
                : `Importar ${selectedToImport.length} selecionado(s) agora`}
            </button>
          ) : null}
        </>
      }
    >
      <div className="onboarding-tabs" role="tablist" aria-label="Canais de cadastro rápido">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'google'}
          className={`onboarding-tab ${tab === 'google' ? 'onboarding-tab--active' : ''}`}
          onClick={() => setTab('google')}
        >
          <Users size={15} /> Google Contatos
        </button>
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
          <MessageCircle size={15} /> Colar WhatsApp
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

      {tab === 'google' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              padding: 14,
              borderRadius: 14,
              background: 'rgba(14, 165, 233, 0.08)',
              border: '1px solid rgba(14, 165, 233, 0.28)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <strong style={{ fontSize: '0.94rem' }}>
              Passo a passo rápido para migrar de <code>{targetGoogleEmail}</code> (30 segundos):
            </strong>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: '0.86rem', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
              <li>
                Clique no botão abaixo para abrir o Google Contatos já na conta{' '}
                <strong>{targetGoogleEmail}</strong>.
              </li>
              <li>
                No menu esquerdo ou topo direito, clique em <strong>Exportar</strong> → escolha{' '}
                <strong>CSV do Google</strong> (ou <strong>vCard / .vcf</strong> no celular).
              </li>
              <li>
                Volte aqui e clique em <strong>Carregar arquivo (.CSV ou .VCF)</strong> para
                revisar, desmarcar contatos pessoais e editar o nome dos pets antes de importar!
              </li>
            </ol>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 2 }}>
              <a
                href={`https://contacts.google.com/?authuser=${encodeURIComponent(targetGoogleEmail)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--secondary btn--sm"
              >
                <ExternalLink size={15} /> 1. Abrir Google Contatos
              </a>

              <label className="btn btn--primary btn--sm" style={{ cursor: 'pointer' }}>
                <Upload size={15} /> 2. Carregar arquivo (.CSV ou .VCF)
                <input
                  type="file"
                  accept=".csv,.vcf,.tsv,.txt,text/csv,text/vcard,text/x-vcard"
                  className="visually-hidden"
                  onChange={handleGoogleFileUpload}
                />
              </label>

              {supportsContactPicker ? (
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => void handleAndroidContactPicker()}
                >
                  <Smartphone size={15} /> Agenda do Celular (1 toque)
                </button>
              ) : null}

              {googleClientId ? (
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  disabled={syncingGoogle}
                  onClick={() => void handleDirectGooglePeopleSync()}
                >
                  <Users size={15} />{' '}
                  {syncingGoogle ? 'Sincronizando...' : 'Puxar direto via API Google'}
                </button>
              ) : null}
            </div>

            {!googleClientId ? (
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                Dica: o arquivo <code>.csv</code> / <code>.vcf</code> funciona imediatamente sem
                configurar API. Se quiser puxar contatos em 1 clique direto da nuvem Google, cole
                seu Client ID em <strong>Estação &amp; Ajustes → Login Facilitado Google</strong>.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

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

      {tab !== 'link' && activeItems.length > 0 ? (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div id={captionId} style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--brand-primary)' }}>
              Pré-visualização: {selectedToImport.length} de {activeItems.length} selecionado(s) ·
              edite Pet, Raça ou Bairro direto na tabela
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setAllVisibleSelected(true)}
              >
                Marcar visíveis
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setAllVisibleSelected(false)}
              >
                Desmarcar visíveis
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--ink-muted)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="search"
                className="input"
                style={{ width: '100%', paddingLeft: 32, minHeight: 36, fontSize: '0.84rem' }}
                placeholder="Filtrar por nome, pet ou telefone..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
              />
            </div>

            {tab === 'google' ? (
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={onlyWithPhone}
                  onChange={(e) => setOnlyWithPhone(e.target.checked)}
                />
                Apenas contatos com telefone
              </label>
            ) : null}
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby={captionId}
            className="table-wrapper"
            style={{ maxHeight: 360, overflowY: 'auto' }}
          >
            <table className="responsive-table">
              <thead>
                <tr>
                  <th style={{ width: 38 }}>Sel.</th>
                  <th>Pet</th>
                  <th>Tutor</th>
                  <th>Raça</th>
                  <th>WhatsApp</th>
                  <th>Bairro</th>
                  <th>Perfume / Alertas</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item) => {
                  const { row } = item;
                  return (
                    <tr key={item.key} style={{ opacity: item.selected ? 1 : 0.55 }}>
                      <td data-label="Selecionar">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          aria-label={`Importar ${row.tutorName}`}
                          onChange={() => toggleItem(item.key)}
                        />
                      </td>
                      <td data-label="Pet">
                        <input
                          type="text"
                          className="input"
                          style={{ minHeight: 32, padding: '4px 8px', fontSize: '0.82rem', minWidth: 112 }}
                          value={row.petName}
                          aria-label={`Nome do pet de ${row.tutorName}`}
                          onChange={(e) => updateItemField(item.key, { petName: e.target.value })}
                        />
                      </td>
                      <td data-label="Tutor">
                        <input
                          type="text"
                          className="input"
                          style={{ minHeight: 32, padding: '4px 8px', fontSize: '0.82rem', minWidth: 130 }}
                          value={row.tutorName}
                          aria-label={`Nome do tutor ${row.tutorName}`}
                          onChange={(e) => updateItemField(item.key, { tutorName: e.target.value })}
                        />
                      </td>
                      <td data-label="Raça">
                        <input
                          type="text"
                          className="input"
                          style={{ minHeight: 32, padding: '4px 8px', fontSize: '0.82rem', minWidth: 100 }}
                          value={row.breed}
                          aria-label={`Raça do pet de ${row.tutorName}`}
                          onChange={(e) => updateItemField(item.key, { breed: e.target.value })}
                        />
                      </td>
                      <td data-label="WhatsApp" className="tabular" style={{ fontSize: '0.82rem' }}>
                        {row.tutorPhone || '—'}
                      </td>
                      <td data-label="Bairro">
                        <input
                          type="text"
                          className="input"
                          style={{ minHeight: 32, padding: '4px 8px', fontSize: '0.82rem', minWidth: 115 }}
                          value={row.neighborhood}
                          aria-label={`Bairro de ${row.tutorName}`}
                          onChange={(e) =>
                            updateItemField(item.key, { neighborhood: e.target.value })
                          }
                        />
                      </td>
                      <td data-label="Perfume / Alertas" style={{ fontSize: '0.78rem' }}>
                        {PERFUME_LABELS[row.perfumeLevel].short}
                        {[...row.healthAlerts, row.soloRideRequired ? 'Solo' : ''].length > 0
                          ? ` · ${[...row.healthAlerts, row.soloRideRequired ? 'Solo' : ''].join(', ')}`
                          : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </ModalDialog>
  );
}
