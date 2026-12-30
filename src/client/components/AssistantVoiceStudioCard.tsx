import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  RefreshCw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiRequest } from '../lib/api';
import {
  PIPER_PT_VOICES,
  deletePiperVoiceModel,
  downloadPiperVoiceModel,
} from '../lib/piperNeuralEngine';
import { useVoiceBriefingPlayer } from '../lib/voicePlayer';
import {
  CLOUD_NEURAL_VOICES,
  type AcousticProfileId,
  type AssistantConfig,
  type AssistantPersonaId,
  type AssistantVoiceEngine,
  type CloudVoiceId,
  type PiperVoiceId,
} from '../../shared/types';
import { JarvisOrbCanvas } from './JarvisOrbCanvas';

const PERSONA_OPTIONS: Array<{
  id: AssistantPersonaId;
  defaultName: string;
  title: string;
  desc: string;
}> = [
  {
    id: 'jarvis',
    defaultName: 'J.A.R.V.I.S.',
    title: 'J.A.R.V.I.S. (Oficial Tático)',
    desc: 'Estilo cinema sci-fi refinado, calmo, estratégico e analítico.',
  },
  {
    id: 'stella',
    defaultName: 'Stella',
    title: 'S.T.E.L.L.A. (Copiloto Executiva)',
    desc: 'Tom caloroso, ágil e carismático para o dia a dia da loja.',
  },
  {
    id: 'direto',
    defaultName: 'SpacePet',
    title: 'Direto (Objetivo)',
    desc: 'Leitura executiva enxuta, direto aos números e alertas.',
  },
];

const ENGINE_OPTIONS: Array<{
  id: AssistantVoiceEngine;
  title: string;
  desc: string;
}> = [
  {
    id: 'cloud_neural',
    title: 'Estúdio Neural 24 kHz HD (Recomendado)',
    desc: '6 vozes 100% nativas do Brasil (pt-BR) + 1 de Portugal (pt-PT) em 24 kHz / 96 kbps, zero download e cache na borda.',
  },
  {
    id: 'piper_local',
    title: 'Neural Local Offline (IA Piper ONNX)',
    desc: '5 vozes neurais reais em português que rodam 100% no navegador sem internet.',
  },
  {
    id: 'browser_native',
    title: 'Vozes Nativas do Aparelho',
    desc: 'Usa vozes instaladas no Android, iOS, Windows ou macOS.',
  },
];

const ACOUSTIC_OPTIONS: Array<{
  id: AcousticProfileId;
  title: string;
  desc: string;
}> = [
  {
    id: 'jarvis_hud',
    title: 'Cinema J.A.R.V.I.S. Holográfico',
    desc: 'Corpo barítono 135 Hz, ar de condensador e micro-ambiência limpa sem eco metálico.',
  },
  {
    id: 'cinema_commercial',
    title: 'Cinema & Comercial Master',
    desc: 'Locução encorpada de trailer e TV: graves presentes, de-esser suave e foco vocal.',
  },
  {
    id: 'studio_warm',
    title: 'Estúdio Natural Quente',
    desc: 'Timbre suave e confortável para briefings longos no fone ou celular.',
  },
  {
    id: 'pure',
    title: 'Original Puro',
    desc: 'Saída direta do motor neural 24 kHz sem equalização.',
  },
];

export function AssistantVoiceStudioCard() {
  const { refresh, notifyToast } = useWorkspace();
  const player = useVoiceBriefingPlayer();
  const cfg = player.assistantConfig;

  const [saving, setSaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState<PiperVoiceId | null>(null);
  const [downloadPct, setDownloadPct] = useState<number>(0);
  const [downloadLabel, setDownloadLabel] = useState<string>('');

  useEffect(() => {
    void player.refreshCachedPiperVoices();
    if (window.location.hash === '#assistente-voz') {
      requestAnimationFrame(() => {
        document.getElementById('assistente-voz')?.scrollIntoView({ behavior: 'smooth' });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patch = (next: Partial<AssistantConfig>) => {
    player.updateAssistantConfig(next);
  };

  const buildSampleLine = (persona = cfg.persona, name = cfg.assistantName) =>
    persona === 'jarvis'
      ? `Sistemas da estação online, ${cfg.commanderTitle}. Aqui é o ${name}. Locução neural brasileira de alta definição calibrada e pronta para o seu comando.`
      : persona === 'stella'
        ? `Olá, ${cfg.commanderTitle}! Aqui é a ${name}. Esta é uma prévia da minha voz neural brasileira de estúdio na estação SpacePet.`
        : `Olá, ${cfg.commanderTitle}. Teste de locução em Português do Brasil concluído. Central SpacePet pronta para o briefing.`;

  const handlePersonaChange = (persona: AssistantPersonaId) => {
    const meta = PERSONA_OPTIONS.find((p) => p.id === persona);
    const recommendedCloud: CloudVoiceId =
      persona === 'stella'
        ? 'thalita_stella_hd'
        : persona === 'direto'
          ? 'antonio_comercial_hd'
          : 'antonio_jarvis_hd';
    patch({
      persona,
      assistantName: meta?.defaultName || cfg.assistantName,
      cloudVoiceId: recommendedCloud,
      cloudLangVariant: 'pt-BR',
      ...(persona === 'stella'
        ? { piperVoiceId: 'pt_BR-helena-medium' }
        : persona === 'jarvis'
          ? { piperVoiceId: 'pt_BR-faber-medium' }
          : {}),
    });
  };

  const handlePreviewCloudActor = (voiceId: CloudVoiceId) => {
    const meta = CLOUD_NEURAL_VOICES.find((v) => v.id === voiceId);
    const nextLang = meta?.xmlLang === 'pt-PT' ? 'pt-PT' : 'pt-BR';
    patch({
      engine: 'cloud_neural',
      cloudVoiceId: voiceId,
      cloudLangVariant: nextLang,
    });
    const sample =
      meta?.gender === 'Feminina'
        ? buildSampleLine('stella', cfg.persona === 'stella' ? cfg.assistantName : 'Stella')
        : buildSampleLine('jarvis', cfg.assistantName);
    player.speakCustomSegments([sample], `Prévia · ${meta?.label || 'Studio HD'}`);
  };

  const handleTestVoice = () => {
    if (player.status !== 'idle') {
      player.stopBriefing();
      return;
    }
    player.speakCustomSegments([buildSampleLine()], `Prévia · ${cfg.assistantName}`);
  };

  const handleSaveConfig = async () => {
    setSaving(true);
    try {
      await apiRequest('PUT', '/api/settings', {
        assistantConfig: player.assistantConfig,
      });
      await refresh(true);
      notifyToast('Configurações de voz e assistente salvas na estação!');
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPiper = async (voiceId: PiperVoiceId) => {
    setDownloadingId(voiceId);
    setDownloadPct(0);
    setDownloadLabel('Preparando download...');
    try {
      await downloadPiperVoiceModel(voiceId, (pct, label) => {
        setDownloadPct(pct);
        setDownloadLabel(label);
      });
      await player.refreshCachedPiperVoices();
      patch({ engine: 'piper_local', piperVoiceId: voiceId });
      notifyToast('Voz neural baixada e salva para uso offline!');
    } catch (err) {
      notifyToast((err as Error).message);
    } finally {
      setDownloadingId(null);
      setDownloadPct(0);
      setDownloadLabel('');
    }
  };

  const handleDeletePiper = async (voiceId: PiperVoiceId) => {
    try {
      await deletePiperVoiceModel(voiceId);
      await player.refreshCachedPiperVoices();
      notifyToast('Modelo neural removido do cache local.');
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  return (
    <section
      id="assistente-voz"
      className="surface-card voice-studio-card"
      aria-labelledby="voice-studio-heading"
    >
      <div className="voice-studio-head">
        <div className="voice-studio-identity">
          <JarvisOrbCanvas
            size={84}
            status={player.status}
            isListening={player.isListening}
            isNativeEngine={cfg.engine === 'browser_native'}
            onClick={handleTestVoice}
            title={`Testar voz de ${cfg.assistantName}`}
          />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Sparkles size={18} color="var(--brand-primary)" />
              <h2 id="voice-studio-heading" style={{ fontSize: '1.12rem', margin: 0 }}>
                Assistente Virtual &amp; Estúdio de Voz Gratuito
              </h2>
            </div>
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.86rem', margin: '4px 0 0' }}>
              Personalize a persona ({cfg.assistantName}), escolha entre voz neural instantânea,
              IA local offline (Piper VITS) ou vozes nativas do aparelho e ajuste o timbre acústico.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            id="btn-test-assistant-voice"
            className={`btn ${player.status !== 'idle' ? 'btn--soft' : 'btn--secondary'}`}
            onClick={handleTestVoice}
          >
            {player.status !== 'idle' ? <Square size={15} /> : <Volume2 size={16} />}
            {player.status !== 'idle' ? 'Parar Prévia' : 'Testar Voz Agora'}
          </button>

          <button
            type="button"
            id="btn-save-assistant-voice"
            className="btn btn--primary"
            disabled={saving}
            onClick={() => void handleSaveConfig()}
          >
            <Save size={16} />
            {saving ? 'Salvando...' : 'Salvar Voz na Estação'}
          </button>
        </div>
      </div>

      {/* Persona selection */}
      <fieldset className="voice-studio-fieldset">
        <legend className="voice-studio-legend">Personalidade do Assistente</legend>
        <div className="voice-studio-options">
          {PERSONA_OPTIONS.map((opt) => (
            <label
              key={opt.id}
              className={`voice-radio-card ${cfg.persona === opt.id ? 'voice-radio-card--selected' : ''}`}
            >
              <input
                type="radio"
                name="assistantPersona"
                value={opt.id}
                checked={cfg.persona === opt.id}
                onChange={() => handlePersonaChange(opt.id)}
              />
              <span>
                <span className="voice-radio-card__title">{opt.title}</span>
                <span className="voice-radio-card__desc">{opt.desc}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="form-grid" style={{ paddingTop: 4 }}>
          <label className="field">
            <span className="field__label">Nome do Assistente</span>
            <input
              type="text"
              className="input"
              maxLength={32}
              value={cfg.assistantName}
              onChange={(e) => patch({ assistantName: e.target.value })}
              placeholder="Ex.: J.A.R.V.I.S."
            />
          </label>
          <label className="field">
            <span className="field__label">Como chamar a gestora</span>
            <input
              type="text"
              className="input"
              maxLength={48}
              value={cfg.commanderTitle}
              onChange={(e) => patch({ commanderTitle: e.target.value })}
              placeholder="Ex.: Comandante Valéria"
            />
          </label>
        </div>
      </fieldset>

      {/* Voice engine selection */}
      <fieldset className="voice-studio-fieldset">
        <legend className="voice-studio-legend">Motor de Voz (100% Gratuito)</legend>
        <div className="voice-studio-options">
          {ENGINE_OPTIONS.map((opt) => (
            <label
              key={opt.id}
              className={`voice-radio-card ${cfg.engine === opt.id ? 'voice-radio-card--selected' : ''}`}
            >
              <input
                type="radio"
                name="assistantEngine"
                value={opt.id}
                checked={cfg.engine === opt.id}
                onChange={() => patch({ engine: opt.id })}
              />
              <span>
                <span className="voice-radio-card__title">{opt.title}</span>
                <span className="voice-radio-card__desc">{opt.desc}</span>
              </span>
            </label>
          ))}
        </div>

        {/* Cloud Neural 24 kHz HD Voice Actors */}
        {cfg.engine === 'cloud_neural' ? (
          <div className="voice-piper-list">
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Todas as vozes marcadas como <strong>pt-BR Nativo</strong> usam modelos neurais
              brasileiros autênticos (24 kHz / 96 kbps, zero sotaque estrangeiro). Para mais 4
              timbres masculinos brasileiros (Faber, Cadu, Jeff e Edresson), use a aba{' '}
              <strong>Neural Local Offline (IA Piper ONNX)</strong>.
            </p>
            <div className="voice-cloud-grid">
              {CLOUD_NEURAL_VOICES.map((actor) => {
                const isSelected = cfg.cloudVoiceId === actor.id;
                return (
                  <div
                    key={actor.id}
                    className={`voice-cloud-card ${isSelected ? 'voice-cloud-card--selected' : ''}`}
                  >
                    <label className="voice-cloud-card__label">
                      <input
                        type="radio"
                        name="cloudVoiceId"
                        value={actor.id}
                        checked={isSelected}
                        onChange={() =>
                          patch({
                            cloudVoiceId: actor.id,
                            cloudLangVariant: actor.xmlLang === 'pt-PT' ? 'pt-PT' : 'pt-BR',
                          })
                        }
                      />
                      <span>
                        <span className="voice-cloud-card__head">
                          <span className="voice-radio-card__title">{actor.label}</span>
                          <span
                            className={`voice-locale-badge ${
                              actor.xmlLang === 'pt-PT'
                                ? 'voice-locale-badge--pt'
                                : 'voice-locale-badge--br'
                            }`}
                          >
                            {actor.localeBadge}
                          </span>
                          <span className="voice-actor-tag">{actor.tag}</span>
                        </span>
                        <span className="voice-radio-card__desc">
                          {actor.gender} · {actor.desc}
                        </span>
                      </span>
                    </label>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm voice-actor-preview-btn"
                      onClick={() => handlePreviewCloudActor(actor.id)}
                      aria-label={`Ouvir prévia da voz ${actor.label}`}
                    >
                      <Volume2 size={14} />
                      Ouvir
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Piper Local ONNX Neural Voices */}
        {cfg.engine === 'piper_local' ? (
          <div className="voice-piper-list">
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
              Cada modelo neural é baixado uma única vez para o navegador (OPFS) e funciona mesmo
              sem internet na van do TaxiDog.
            </p>
            {PIPER_PT_VOICES.map((voice) => {
              const isCached = player.cachedPiperVoices.includes(voice.id);
              const isSelected = cfg.piperVoiceId === voice.id;
              const isDownloading = downloadingId === voice.id;
              return (
                <div
                  key={voice.id}
                  className={`voice-piper-row ${isSelected ? 'voice-piper-row--selected' : ''}`}
                >
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', flex: '1 1 240px' }}>
                    <input
                      type="radio"
                      name="piperVoiceId"
                      value={voice.id}
                      checked={isSelected}
                      onChange={() => patch({ piperVoiceId: voice.id })}
                      style={{ marginTop: 4, accentColor: '#0284c7' }}
                    />
                    <span>
                      <span className="voice-radio-card__title">
                        {voice.label} · {voice.gender}
                      </span>
                      <span className="voice-radio-card__desc">
                        {voice.profile}{' '}
                        {isCached ? (
                          <strong style={{ color: '#059669' }}>· Salva offline ✓</strong>
                        ) : (
                          `· Download ~${voice.approxMb} MB`
                        )}
                      </span>
                    </span>
                  </label>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {isCached ? (
                      <>
                        <span className="badge badge--mint">
                          <CheckCircle2 size={13} /> Offline pronta
                        </span>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          style={{ color: 'var(--brand-coral)' }}
                          onClick={() => void handleDeletePiper(voice.id)}
                          title="Remover modelo do cache local"
                        >
                          <Trash2 size={14} />
                          Remover
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={downloadingId !== null}
                        onClick={() => void handleDownloadPiper(voice.id)}
                      >
                        <Download size={14} />
                        {isDownloading ? `Baixando ${downloadPct}%` : 'Baixar p/ Offline'}
                      </button>
                    )}
                  </div>

                  {isDownloading ? (
                    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                        {downloadLabel}
                      </span>
                      <div className="voice-progress-bar">
                        <div
                          className="voice-progress-bar__fill"
                          style={{ width: `${downloadPct}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {/* Native OS Voices Select */}
        {cfg.engine === 'browser_native' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label htmlFor="native-voice-select" className="field__label">
              Escolha a voz instalada neste dispositivo
            </label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                id="native-voice-select"
                name="nativeVoiceUri"
                className="voice-select-native"
                style={{ flex: '1 1 280px' }}
                value={cfg.nativeVoiceUri}
                onChange={(e) => patch({ nativeVoiceUri: e.target.value })}
              >
                <option value="">Automática (Melhor voz pt-BR detectada)</option>
                {player.availableNativeVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.isRecommended ? '[Neural/Natural] ' : ''}
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  player.refreshNativeVoices();
                  notifyToast('Lista de vozes do dispositivo atualizada.');
                }}
              >
                <RefreshCw size={15} />
                Atualizar
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              Dica: no Edge desktop ou Android Chrome, procure vozes com &ldquo;Natural&rdquo;,
              &ldquo;Online&rdquo; ou &ldquo;Google Português do Brasil&rdquo;.
            </p>
          </div>
        ) : null}
      </fieldset>

      {/* Acoustic DSP mastering & fine-tuning */}
      <fieldset className="voice-studio-fieldset">
        <legend className="voice-studio-legend">Masterização Acústica &amp; Ajustes Finos</legend>
        <div className="voice-studio-options">
          {ACOUSTIC_OPTIONS.map((opt) => (
            <label
              key={opt.id}
              className={`voice-radio-card ${cfg.acousticProfile === opt.id ? 'voice-radio-card--selected' : ''}`}
            >
              <input
                type="radio"
                name="acousticProfile"
                value={opt.id}
                checked={cfg.acousticProfile === opt.id}
                onChange={() => patch({ acousticProfile: opt.id })}
              />
              <span>
                <span className="voice-radio-card__title">{opt.title}</span>
                <span className="voice-radio-card__desc">{opt.desc}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="voice-range-row">
          <label className="field">
            <span className="field__label">Velocidade da fala: {cfg.rate.toFixed(2)}x</span>
            <input
              type="range"
              name="voiceRate"
              min={0.9}
              max={1.5}
              step={0.05}
              value={cfg.rate}
              onChange={(e) => patch({ rate: Number(e.target.value) })}
            />
          </label>
          <label className="field">
            <span className="field__label">Tom / Timbre: {cfg.pitch.toFixed(2)}</span>
            <input
              type="range"
              name="voicePitch"
              min={0.85}
              max={1.15}
              step={0.02}
              value={cfg.pitch}
              onChange={(e) => patch({ pitch: Number(e.target.value) })}
            />
          </label>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={cfg.chimesEnabled}
            onChange={(e) => patch({ chimesEnabled: e.target.checked })}
            style={{ width: 18, height: 18, accentColor: '#0284c7' }}
          />
          Ativar sons sutis de telemetria HUD (chimes ao iniciar, ouvir e concluir)
        </label>
      </fieldset>
    </section>
  );
}
