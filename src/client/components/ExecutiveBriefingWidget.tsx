import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  Clock,
  MessageSquareText,
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  Settings,
  SkipForward,
  Sparkles,
  Square,
  Truck,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  BRIEFING_MODE_META,
  QUICK_ASSISTANT_PROMPTS,
  answerAssistantQuery,
  buildCompactAiSnapshot,
  buildExecutiveBriefing,
  type AssistantConversationTurn,
  type AssistantQueryResult,
  type BriefingChapter,
  type BriefingMode,
  type SpokenSegment,
} from '../../shared/voiceBriefing';
import { formatBrl } from '../../shared/types';
import { getAuthHeaders } from '../lib/api';
import { useVoiceBriefingPlayer, type VoiceRate } from '../lib/voicePlayer';
import { JarvisOrbCanvas } from './JarvisOrbCanvas';

interface ExecutiveBriefingWidgetProps {
  onFilterStage?: (stage: 'todos' | 'em_curso' | 'prontos' | 'taxidog') => void;
}

const RATES: VoiceRate[] = [1, 1.25, 1.5];

export function ExecutiveBriefingWidget({ onFilterStage }: ExecutiveBriefingWidgetProps) {
  const { data, selectedDate, openMissionDetail, openNewMission, notifyToast } = useWorkspace();
  const navigate = useNavigate();
  const player = useVoiceBriefingPlayer();

  const [queryText, setQueryText] = useState('');
  const [lastReply, setLastReply] = useState<AssistantQueryResult | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [history, setHistory] = useState<AssistantConversationTurn[]>([]);

  const effectiveDate = selectedDate || data?.selectedDate || data?.todayIso || '';
  const cfg = player.assistantConfig;

  const briefing = useMemo(() => {
    if (!data) return null;
    return buildExecutiveBriefing({
      payload: data,
      selectedDate: effectiveDate,
      mode: player.mode,
      persona: cfg.persona,
      assistantName: cfg.assistantName,
      commanderTitle: cfg.commanderTitle,
    });
  }, [data, effectiveDate, player.mode, cfg.persona, cfg.assistantName, cfg.commanderTitle]);

  if (!data || !briefing) return null;

  const { headlineStats, chapters, tomorrowPetsPreview, upcomingDays, urgentPetItems } = briefing;
  const activeChapterId = player.status !== 'idle' ? player.activeSegment?.chapterId : undefined;
  const isSpeaking = player.status === 'playing';
  const isLoading = player.status === 'loading';
  const isPaused = player.status === 'paused';

  const operacaoCh = chapters.find((c) => c.id === 'operacao')!;
  const clientesCh = chapters.find((c) => c.id === 'clientes_alertas')!;
  const caixaCh = chapters.find((c) => c.id === 'caixa_pacotes')!;
  const calendarioCh = chapters.find((c) => c.id === 'calendario')!;

  const maxUpcomingCount = Math.max(1, ...upcomingDays.map((d) => d.count));
  const topSuggestion =
    data.smartSuggestions.find((s) => s.kind !== 'vizinhanca_rota') || data.smartSuggestions[0];

  const handleModeSelect = (nextMode: BriefingMode) => {
    const wasActive = player.status !== 'idle';
    player.setBriefingMode(nextMode);
    if (wasActive) {
      const rebuilt = buildExecutiveBriefing({
        payload: data,
        selectedDate: effectiveDate,
        mode: nextMode,
        persona: cfg.persona,
        assistantName: cfg.assistantName,
        commanderTitle: cfg.commanderTitle,
      });
      player.startBriefing(rebuilt.segments, 0);
    }
  };

  const handleSpeakChapter = (chapter: BriefingChapter) => {
    const existingIndex = briefing.segments.findIndex((s) => s.chapterId === chapter.id);
    if (player.mode === 'completo' && existingIndex >= 0) {
      player.startBriefing(briefing.segments, existingIndex);
      return;
    }
    const chapterSegments: SpokenSegment[] = chapter.spokenSentences.map((text, idx) => ({
      index: idx,
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      text,
    }));
    if (chapterSegments.length > 0) {
      player.startBriefing(chapterSegments, 0);
    } else {
      player.startBriefing(briefing.segments, 0);
    }
  };

  const handleAction = (action: {
    href?: string;
    appointmentId?: string;
    stageFilter?: 'todos' | 'em_curso' | 'prontos' | 'taxidog';
  }) => {
    if (action.appointmentId) {
      openMissionDetail(action.appointmentId);
      return;
    }
    if (action.stageFilter && onFilterStage) {
      onFilterStage(action.stageFilter);
      return;
    }
    if (action.href) {
      navigate(action.href);
    }
  };

  const finalizeAssistantReply = (cleanQuery: string, reply: AssistantQueryResult) => {
    setLastReply(reply);
    setHistory((prev) =>
      [
        ...prev,
        { role: 'user' as const, text: cleanQuery },
        {
          role: 'assistant' as const,
          text: reply.spokenLines.join(' '),
          focusedPetName: reply.focusedPetName,
          appointmentId: reply.appointmentId,
          intent: reply.intent,
        },
      ].slice(-6)
    );
    player.speakCustomSegments(reply.spokenLines, `${cfg.assistantName} · ${reply.title}`);
    if (reply.openNewMission) {
      openNewMission();
    } else if (reply.stageFilter && onFilterStage) {
      onFilterStage(reply.stageFilter);
    } else if (reply.href) {
      navigate(reply.href);
    }
  };

  const runAssistantQuery = async (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    setQueryText('');

    const localReply = answerAssistantQuery({
      query: clean,
      payload: data,
      selectedDate: effectiveDate,
      persona: cfg.persona,
      assistantName: cfg.assistantName,
      commanderTitle: cfg.commanderTitle,
      history,
    });

    // Zero-latency path for direct operational actions (new mission, explicit navigation)
    if (localReply.openNewMission || localReply.href) {
      finalizeAssistantReply(clean, localReply);
      return;
    }

    setIsThinking(true);
    let finalReply: AssistantQueryResult = localReply;
    try {
      const snapshot = buildCompactAiSnapshot(data, effectiveDate);
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3800);
      try {
        const resp = await fetch('/api/assistant/ask', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(),
          },
          body: JSON.stringify({
            query: clean,
            selectedDate: effectiveDate,
            persona: cfg.persona,
            assistantName: cfg.assistantName,
            commanderTitle: cfg.commanderTitle,
            snapshot,
            localResult: localReply,
            history,
          }),
          signal: controller.signal,
        });
        if (resp.ok) {
          const json = (await resp.json()) as { reply?: AssistantQueryResult };
          if (json?.reply?.spokenLines?.length) {
            finalReply = json.reply;
          }
        }
      } finally {
        window.clearTimeout(timeoutId);
      }
    } catch {
      finalReply = localReply;
    } finally {
      setIsThinking(false);
    }

    finalizeAssistantReply(clean, finalReply);
  };

  const handleMicCommand = async () => {
    try {
      const spoken = await player.listenForVoiceCommand();
      if (spoken) {
        void runAssistantQuery(spoken);
      } else {
        notifyToast('Não captei nenhum comando. Tente falar novamente.');
      }
    } catch (err) {
      notifyToast((err as Error).message);
    }
  };

  const progressPct =
    player.segments.length > 0 && player.activeIndex >= 0
      ? Math.round(((player.activeIndex + 1) / player.segments.length) * 100)
      : 0;

  return (
    <section
      className="briefing-cockpit"
      aria-labelledby="briefing-cockpit-heading"
    >
      {/* Hands-Free Voice Header with Holographic Jarvis Orb */}
      <div className="briefing-header">
        <div className="briefing-header__identity">
          <JarvisOrbCanvas
            size={68}
            status={player.status}
            isListening={player.isListening}
            isNativeEngine={cfg.engine === 'browser_native'}
            onClick={() => player.togglePlayPause(briefing.segments)}
            title={`Acionar ${cfg.assistantName}`}
          />
          <div className="briefing-header__intro">
            <div className="briefing-kicker">
              <span className="briefing-kicker__dot" aria-hidden="true" />
              <span>
                {cfg.assistantName} · {player.activeEngineLabel}
              </span>
            </div>
            <h2 id="briefing-cockpit-heading" className="briefing-title">
              {briefing.greeting} · Resumo de {briefing.dateLabel}
            </h2>
            <div className="briefing-quick-badges">
              <span className={`briefing-pill ${headlineStats.remainingCount > 0 ? 'briefing-pill--amber' : 'briefing-pill--ok'}`}>
                Faltam {headlineStats.remainingCount}
              </span>
              {headlineStats.readyCount > 0 ? (
                <span className="briefing-pill briefing-pill--coral">
                  {headlineStats.readyCount} pronto{headlineStats.readyCount === 1 ? '' : 's'} p/ entrega
                </span>
              ) : null}
              {headlineStats.unreadMessagesCount > 0 ? (
                <span className="briefing-pill briefing-pill--coral">
                  {headlineStats.unreadMessagesCount} recado{headlineStats.unreadMessagesCount === 1 ? '' : 's'}
                </span>
              ) : null}
              <span className="briefing-pill briefing-pill--info">
                Amanhã: {headlineStats.tomorrowCount} pet{headlineStats.tomorrowCount === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </div>

        <div className="briefing-controls">
          {!player.supported ? (
            <div className="briefing-fallback-note">
              <VolumeX size={16} />
              <span>Áudio indisponível neste navegador — resumo visual ativo.</span>
            </div>
          ) : (
            <>
              <div className="briefing-controls__main">
                <button
                  type="button"
                  id="btn-briefing-play-toggle"
                  className={`briefing-play-btn ${isSpeaking ? 'briefing-play-btn--active' : ''}`}
                  onClick={() => player.togglePlayPause(briefing.segments)}
                  aria-label={
                    isSpeaking
                      ? 'Pausar leitura em voz alta'
                      : isPaused
                        ? 'Continuar leitura em voz alta'
                        : isLoading
                          ? 'Cancelar síntese de áudio'
                          : 'Ouvir resumo completo do dia em voz alta'
                  }
                >
                  {isSpeaking ? (
                    <>
                      <span className="voice-wave" aria-hidden="true">
                        <span />
                        <span />
                        <span />
                        <span />
                      </span>
                      <Pause size={17} />
                      <span>Pausar</span>
                    </>
                  ) : isLoading ? (
                    <>
                      <span className="voice-wave" aria-hidden="true">
                        <span />
                        <span />
                        <span />
                      </span>
                      <span>
                        {player.downloadProgress != null
                          ? `IA ${player.downloadProgress}%`
                          : 'Conectando...'}
                      </span>
                    </>
                  ) : isPaused ? (
                    <>
                      <Play size={17} />
                      <span>Continuar</span>
                    </>
                  ) : (
                    <>
                      <Volume2 size={18} />
                      <span>
                        Ouvir Dia (~{briefing.estimatedDurationSeconds}s)
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="btn btn--secondary btn--sm briefing-ctrl-btn"
                  onClick={() => navigate('/ajustes#assistente-voz')}
                  title="Escolher voz neural, persona J.A.R.V.I.S. / Stella e timbre"
                >
                  <Settings size={15} />
                  <span>Voz</span>
                </button>

                {player.status !== 'idle' ? (
                  <>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm briefing-ctrl-btn"
                      onClick={player.nextSegment}
                      title="Próximo tópico"
                      aria-label="Próximo tópico"
                    >
                      <SkipForward size={15} />
                      <span>Tópico</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm briefing-ctrl-btn"
                      onClick={player.stopBriefing}
                      title="Parar leitura"
                      aria-label="Parar leitura"
                    >
                      <Square size={14} />
                      <span>Parar</span>
                    </button>
                  </>
                ) : null}
              </div>

              <div className="briefing-controls__options">
                <div className="briefing-mode-strip" role="group" aria-label="Modo do briefing em voz">
                  {BRIEFING_MODE_META.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`briefing-mode-chip ${player.mode === m.id ? 'briefing-mode-chip--active' : ''}`}
                      onClick={() => handleModeSelect(m.id)}
                      title={m.description}
                    >
                      {m.shortLabel}
                    </button>
                  ))}
                </div>

                <div className="briefing-rate-group" role="group" aria-label="Velocidade da voz">
                  {RATES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`briefing-rate-chip ${Math.abs(player.rate - r) < 0.08 ? 'briefing-rate-chip--active' : ''}`}
                      onClick={() => player.setVoiceRate(r)}
                      aria-pressed={Math.abs(player.rate - r) < 0.08}
                    >
                      {r}x
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Interactive Jarvis Voice Command & Quick Question HUD */}
      <div className="jarvis-command-bar">
        <form
          className="jarvis-command-form"
          onSubmit={(e) => {
            e.preventDefault();
            void runAssistantQuery(queryText);
          }}
        >
          {player.recognitionSupported ? (
            <button
              type="button"
              id="btn-jarvis-mic"
              className={`jarvis-mic-btn ${player.isListening ? 'jarvis-mic-btn--listening' : ''}`}
              onClick={() => void handleMicCommand()}
              title="Perguntar por voz com as mãos livres"
              aria-label="Falar comando para o assistente"
            >
              {player.isListening ? <MicOff size={16} /> : <Mic size={16} />}
              <span>{player.isListening ? 'Ouvindo...' : 'Falar'}</span>
            </button>
          ) : null}

          <input
            type="text"
            id="input-jarvis-query"
            className="jarvis-command-input"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={`Pergunte ao ${cfg.assistantName}: "Como está a Luna?" ou "Melhor horário livre?"`}
            aria-label={`Perguntar ao ${cfg.assistantName}`}
          />
          <button
            type="submit"
            className="btn btn--secondary btn--sm"
            disabled={!queryText.trim() || isThinking}
            aria-label="Enviar pergunta ao assistente"
          >
            <Send size={14} />
            {isThinking ? 'Analisando...' : 'Perguntar'}
          </button>
        </form>

        <div className="jarvis-prompt-chips" role="group" aria-label="Perguntas rápidas">
          {QUICK_ASSISTANT_PROMPTS.map((item) => (
            <button
              key={item.label}
              type="button"
              className="briefing-action-chip"
              onClick={() => void runAssistantQuery(item.query)}
              disabled={isThinking}
            >
              {item.label}
            </button>
          ))}
        </div>

        {lastReply ? (
          <div className="jarvis-reply-card" role="status" aria-live="polite">
            <div className="jarvis-reply-card__head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong>
                  {cfg.assistantName} · {lastReply.title}
                </strong>
                <span className={`jarvis-engine-badge ${lastReply.engineSource === 'workers_ai_llm' ? 'jarvis-engine-badge--llm' : ''}`}>
                  {lastReply.engineSource === 'workers_ai_llm' ? 'IA Neural' : 'Tático Instantâneo'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {lastReply.appointmentId ? (
                  <button
                    type="button"
                    className="briefing-action-chip"
                    onClick={() => openMissionDetail(lastReply.appointmentId!)}
                  >
                    Abrir ficha
                  </button>
                ) : null}
                <button
                  type="button"
                  className="briefing-action-chip"
                  onClick={() => setLastReply(null)}
                >
                  Fechar
                </button>
              </div>
            </div>
            <p className="jarvis-reply-card__text">{lastReply.spokenLines.join(' ')}</p>
            {lastReply.suggestedFollowUps && lastReply.suggestedFollowUps.length > 0 ? (
              <div className="jarvis-followups" role="group" aria-label="Sugestões de acompanhamento">
                {lastReply.suggestedFollowUps.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    className="jarvis-followup-chip"
                    disabled={isThinking}
                    onClick={() => void runAssistantQuery(chip.query)}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Live Teleprompter Subtitle Bar */}
      {player.status !== 'idle' && (player.activeSegment || player.loadingMessage) ? (
        <div className="briefing-teleprompter" role="status" aria-live="polite">
          <div className="briefing-teleprompter__top">
            <strong>
              {player.loadingMessage || player.activeSegment?.chapterTitle || cfg.assistantName}
            </strong>
            <span>
              {player.segments.length > 0
                ? `${Math.max(1, player.activeIndex + 1)} / ${player.segments.length} · `
                : ''}
              {isLoading ? 'Preparando áudio...' : isPaused ? 'Pausado' : player.activeEngineLabel}
            </span>
          </div>
          {player.activeSegment ? (
            <p className="briefing-teleprompter__text">{player.activeSegment.text}</p>
          ) : null}
          <div className="briefing-teleprompter__track" aria-hidden="true">
            <div
              className="briefing-teleprompter__fill"
              style={{
                width: `${
                  player.downloadProgress != null && isLoading
                    ? player.downloadProgress
                    : progressPct
                }%`,
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Condensed Zero-Scroll 4-Card Executive Overview */}
      <div className="briefing-grid">
        {/* Card 1: Operação & O Que Falta */}
        <article
          className={`briefing-card ${activeChapterId === 'operacao' ? 'briefing-card--speaking' : ''}`}
        >
          <div className="briefing-card__head">
            <span className="briefing-card__title">
              <Clock size={15} />
              Operação &amp; O Que Falta
            </span>
            <button
              type="button"
              className="briefing-mini-speak"
              onClick={() => handleSpeakChapter(operacaoCh)}
              disabled={!player.supported}
              title="Ouvir só operação"
              aria-label="Ouvir capítulo de operação"
            >
              <Volume2 size={14} />
            </button>
          </div>
          <div className="briefing-counters">
            <div className="briefing-counter">
              <strong>{headlineStats.remainingCount}</strong>
              <span>A iniciar</span>
            </div>
            <div className="briefing-counter">
              <strong>{headlineStats.inProgressCount}</strong>
              <span>Bancada</span>
            </div>
            <div className="briefing-counter briefing-counter--highlight">
              <strong>{headlineStats.readyCount}</strong>
              <span>Prontos</span>
            </div>
            <div className="briefing-counter">
              <strong>{headlineStats.deliveredCount}</strong>
              <span>Entregues</span>
            </div>
          </div>
          <p className="briefing-card__note">
            {headlineStats.estimatedFinishTime
              ? `Término previsto: ~${headlineStats.estimatedFinishTime}`
              : operacaoCh.headline}
          </p>
          <div className="briefing-card__actions">
            {onFilterStage && (headlineStats.remainingCount > 0 || headlineStats.inProgressCount > 0) ? (
              <button
                type="button"
                className="briefing-action-chip"
                onClick={() => onFilterStage('em_curso')}
              >
                Filtrar em curso
              </button>
            ) : null}
            {onFilterStage && headlineStats.readyCount > 0 ? (
              <button
                type="button"
                className="briefing-action-chip briefing-action-chip--warn"
                onClick={() => onFilterStage('prontos')}
              >
                Ver prontos
              </button>
            ) : null}
          </div>
        </article>

        {/* Card 2: Clientes, Alertas & Recados */}
        <article
          className={`briefing-card ${clientesCh.severity === 'urgente' ? 'briefing-card--urgent' : ''} ${activeChapterId === 'clientes_alertas' ? 'briefing-card--speaking' : ''}`}
        >
          <div className="briefing-card__head">
            <span className="briefing-card__title">
              <AlertTriangle size={15} />
              Alertas &amp; Recados
            </span>
            <button
              type="button"
              className="briefing-mini-speak"
              onClick={() => handleSpeakChapter(clientesCh)}
              disabled={!player.supported}
              title="Ouvir alertas e recados"
              aria-label="Ouvir capítulo de alertas e recados"
            >
              <Volume2 size={14} />
            </button>
          </div>
          <div className="briefing-card__stat-line">
            <span className={`briefing-stat-tag ${headlineStats.unreadMessagesCount > 0 ? 'briefing-stat-tag--coral' : ''}`}>
              <MessageSquareText size={13} />
              {headlineStats.unreadMessagesCount} recado{headlineStats.unreadMessagesCount === 1 ? '' : 's'}
            </span>
            <span className={`briefing-stat-tag ${headlineStats.criticalCareCount > 0 ? 'briefing-stat-tag--amber' : ''}`}>
              {headlineStats.criticalCareCount} cuidado{headlineStats.criticalCareCount === 1 ? '' : 's'}
            </span>
          </div>
          {urgentPetItems.length > 0 ? (
            <div className="briefing-chip-list">
              {urgentPetItems.slice(0, 3).map((item, idx) => (
                <button
                  key={`${item.appointmentId}-${idx}`}
                  type="button"
                  className={`briefing-pet-chip ${item.severity === 'urgente' ? 'briefing-pet-chip--urgent' : ''}`}
                  onClick={() => openMissionDetail(item.appointmentId)}
                  title={`${item.time} · ${item.reason}`}
                >
                  <strong>{item.petName}</strong> · {item.reason}
                </button>
              ))}
            </div>
          ) : (
            <p className="briefing-card__note">
              Nenhum recado de tutor ou cuidado especial pendente hoje.
            </p>
          )}
        </article>

        {/* Card 3: TaxiDog, Caixa & Pacotes */}
        <article
          className={`briefing-card ${caixaCh.severity === 'urgente' ? 'briefing-card--urgent' : ''} ${activeChapterId === 'taxidog' || activeChapterId === 'caixa_pacotes' ? 'briefing-card--speaking' : ''}`}
        >
          <div className="briefing-card__head">
            <span className="briefing-card__title">
              <Wallet size={15} />
              TaxiDog, Caixa &amp; Pacotes
            </span>
            <button
              type="button"
              className="briefing-mini-speak"
              onClick={() => handleSpeakChapter(caixaCh)}
              disabled={!player.supported}
              title="Ouvir caixa e pacotes"
              aria-label="Ouvir capítulo de caixa e pacotes"
            >
              <Volume2 size={14} />
            </button>
          </div>
          <div className="briefing-kv-list">
            <div className="briefing-kv">
              <span><Truck size={13} /> TaxiDog pendente</span>
              <strong>{headlineStats.pendingTaxiPickups} col. · {headlineStats.pendingTaxiDropoffs} entr.</strong>
            </div>
            <div className="briefing-kv">
              <span>A receber hoje</span>
              <strong>{formatBrl(headlineStats.pendingReceivablesCents)}</strong>
            </div>
            <div className="briefing-kv">
              <span>Contas (3 dias) / Pacotes</span>
              <strong>{headlineStats.dueExpensesCount} conta{headlineStats.dueExpensesCount === 1 ? '' : 's'} · {headlineStats.expiringPackagesCount} pac.</strong>
            </div>
          </div>
          <div className="briefing-card__actions">
            <button
              type="button"
              className="briefing-action-chip"
              onClick={() => navigate('/rotas')}
            >
              TaxiDog
            </button>
            <button
              type="button"
              className="briefing-action-chip"
              onClick={() => navigate('/financeiro')}
            >
              Caixa
            </button>
            {headlineStats.expiringPackagesCount > 0 ? (
              <button
                type="button"
                className="briefing-action-chip briefing-action-chip--warn"
                onClick={() => navigate('/pacotes')}
              >
                Pacotes ({headlineStats.expiringPackagesCount})
              </button>
            ) : null}
          </div>
        </article>

        {/* Card 4: Calendário & Informativos */}
        <article
          className={`briefing-card ${activeChapterId === 'calendario' ? 'briefing-card--speaking' : ''}`}
        >
          <div className="briefing-card__head">
            <span className="briefing-card__title">
              <CalendarDays size={15} />
              Calendário &amp; Amanhã
            </span>
            <button
              type="button"
              className="briefing-mini-speak"
              onClick={() => handleSpeakChapter(calendarioCh)}
              disabled={!player.supported}
              title="Ouvir calendário e informativos"
              aria-label="Ouvir capítulo de calendário"
            >
              <Volume2 size={14} />
            </button>
          </div>
          <div className="briefing-tomorrow-row">
            <strong>Amanhã: {headlineStats.tomorrowCount} pet{headlineStats.tomorrowCount === 1 ? '' : 's'}</strong>
            {tomorrowPetsPreview[0] ? (
              <span>
                1º: {tomorrowPetsPreview[0].time} {tomorrowPetsPreview[0].petName}
              </span>
            ) : (
              <span>Agenda aberta</span>
            )}
          </div>
          <div className="briefing-week-bars" aria-label="Ocupação dos próximos 6 dias">
            {upcomingDays.map((day) => {
              const heightPct = day.count === 0 ? 12 : Math.max(22, Math.round((day.count / maxUpcomingCount) * 100));
              return (
                <div
                  key={day.iso}
                  className={`briefing-week-bar ${day.isTomorrow ? 'briefing-week-bar--tomorrow' : ''}`}
                  title={`${day.label}: ${day.count} pet(s)`}
                >
                  <div className="briefing-week-bar__track">
                    <div className="briefing-week-bar__fill" style={{ height: `${heightPct}%` }} />
                  </div>
                  <span className="briefing-week-bar__count">{day.count}</span>
                  <span className="briefing-week-bar__dow">{day.shortDow}</span>
                </div>
              );
            })}
          </div>
          {topSuggestion ? (
            <p className="briefing-card__note briefing-card__note--sug">
              <Sparkles size={12} /> {topSuggestion.title}
            </p>
          ) : null}
        </article>
      </div>

      {/* Collapsible Full Executive Digest (No headings inside summary for a11y) */}
      <details className="briefing-details">
        <summary className="briefing-details__summary">
          <span>
            <strong>Ver resumo completo dos 5 setores</strong> · {briefing.segments.length} tópicos falados
          </span>
          <ChevronDown size={16} className="briefing-details__chevron" aria-hidden="true" />
        </summary>
        <div className="briefing-details__body">
          {chapters.map((ch) => (
            <div
              key={ch.id}
              className={`briefing-chapter-row ${activeChapterId === ch.id ? 'briefing-chapter-row--active' : ''}`}
            >
              <div className="briefing-chapter-row__head">
                <div className="briefing-chapter-row__title-wrap">
                  <span className={`briefing-dot briefing-dot--${ch.severity}`} aria-hidden="true" />
                  <strong>{ch.title}</strong>
                  <span className="briefing-chapter-badge">{ch.badge}</span>
                </div>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={!player.supported}
                  onClick={() => handleSpeakChapter(ch)}
                >
                  <Volume2 size={14} />
                  Ouvir setor
                </button>
              </div>
              <ul className="briefing-chapter-list">
                {ch.visualBullets.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              {ch.actions.length > 0 ? (
                <div className="briefing-card__actions">
                  {ch.actions.map((action, idx) => (
                    <button
                      key={`${ch.id}-act-${idx}`}
                      type="button"
                      className="briefing-action-chip"
                      onClick={() => handleAction(action)}
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
