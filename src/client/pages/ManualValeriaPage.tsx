import React from 'react';
import {
  BookOpen,
  CalendarHeart,
  CheckCircle2,
  Gamepad2,
  Lock,
  Mic,
  PawPrint,
  Printer,
  Route as RouteIcon,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';

interface ManualSection {
  id: string;
  num: string;
  title: string;
  shortTitle: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  summary: string;
  steps: string[];
  tip?: string;
}

const MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'links-instalacao',
    num: '01',
    title: 'Links Oficiais & Instalação no Celular (App)',
    shortTitle: 'Links Oficiais',
    icon: Smartphone,
    summary:
      'Use os três endereços oficiais da SpacePet Banho & Tosa — um para a gestão interna e dois públicos para seus clientes.',
    steps: [
      'Painel da Equipe (Valéria): https://spacepet-gestao.spacepetbanhoetosa.workers.dev (protegido por login Google / PIN).',
      'Link de Auto-Cadastro do Cliente (público): /cadastro — mande no WhatsApp ou Status para o tutor preencher dados, CEP, perfume e alergias sozinho.',
      'Sala de Espera Virtual & Game SpacePet Odyssey (público): /espera — o tutor acompanha o banho ao vivo, manda recado e brinca com o avatar do pet.',
      'No Android (Chrome): abra o painel, toque nos 3 pontinhos → "Instalar aplicativo" ou "Adicionar à tela inicial". Ele abre em tela cheia e funciona até na van do TaxiDog sem sinal!',
      'WhatsApp oficial cadastrado: (15) 99741-5680 · Conta Google oficial: spacepetbanhoetosa@gmail.com.',
    ],
    tip: 'Fixe o ícone do app na tela inicial do celular e salve /cadastro e /espera como respostas rápidas no WhatsApp Business!',
  },
  {
    id: 'login-seguranca',
    num: '02',
    title: 'Login Facilitado Google & Segurança por PIN',
    shortTitle: 'Login Google',
    icon: Lock,
    summary:
      'Mantenha a agenda, contatos e financeiro protegidos contra curiosos sem precisar digitar senha toda hora.',
    steps: [
      'Sessão de 30 dias: ao entrar uma vez no celular ou computador, o sistema gera uma credencial segura (JWT assinado) válida por 30 dias.',
      'Entrada facilitada Google + Gerenciador de Senhas: na tela de entrada, o e-mail spacepetbanhoetosa@gmail.com já vem preenchido para que o Chrome/Android ofereça preenchimento automático com digital/biometria em 1 toque.',
      'Botão Oficial "Continuar com Google" (opcional, 60 segundos): em Estação & Ajustes → Login Facilitado Google, cole seu OAuth Web Client ID gratuito (.apps.googleusercontent.com) para ativar Google One Tap e sincronizar contatos direto pela API.',
      'PIN da Equipe: em Estação & Ajustes → Segurança & PIN, você cria ou troca um código de 4 a 12 caracteres (guardado como hash SHA-256).',
      'Para trocar de pessoa ou fechar o computador compartilhado, clique em "Bloquear Estação" no menu lateral.',
    ],
    tip: 'Os links públicos /cadastro e /espera nunca pedem PIN nem deixam clientes verem dados de outros tutores.',
  },
  {
    id: 'virada-migracao',
    num: '03',
    title: 'Virada para Operação Real & Migração de Contatos Google',
    shortTitle: 'Migrar Contatos',
    icon: Users,
    summary:
      'Saia dos dados de demonstração e traga sua agenda real de spacepetbanhoetosa@gmail.com em poucos minutos.',
    steps: [
      'Antes de limpar a demonstração, clique em Estação & Ajustes → "Exportar Backup Completo (.json)" se quiser guardar uma cópia de segurança.',
      'Clique em "Limpar Dados de Demonstração" e deixe marcada a opção de manter o catálogo de serviços/pacotes e deixar apenas "Valéria" na equipe inicial (você pode editar tudo depois).',
      'Clique em "Migrar Contatos Google" (em Ajustes ou em Tripulação / Pets).',
      'Na aba Google Contatos, clique em "1. Abrir Google Contatos" (já abre em spacepetbanhoetosa@gmail.com) → Exportar → "CSV do Google" (ou vCard .vcf no celular).',
      'Volte ao app, clique em "2. Carregar arquivo (.CSV ou .VCF)" — ou no Android use "Agenda do Celular (1 toque)".',
      'Use o filtro "Apenas contatos com telefone", desmarque contatos pessoais/fornecedores e edite o nome do Pet, Raça ou Bairro direto na tabela antes de clicar em "Importar selecionados".',
      'Contatos salvos como "Maria (Luna Shih Tzu)" ou com "Pet: Pipoca" nas notas já são separados automaticamente!',
    ],
    tip: 'Tutores repetidos com o mesmo número de telefone são agrupados automaticamente sem criar cadastro duplicado.',
  },
  {
    id: 'agenda-missoes',
    num: '04',
    title: 'Painel de Missões (Agenda) & Etapas ao Vivo',
    shortTitle: 'Agenda & Etapas',
    icon: CalendarHeart,
    summary:
      'Acompanhe cada pet do embarque até o pouso (entrega) e mantenha os tutores encantados sem esforço.',
    steps: [
      'Toque em "Lançar Missão" para agendar rapidamente escolhendo pet, horário, serviços, TaxiDog e observações de banho.',
      'Clique no botão de avanço rápido de cada card para mover o status na sequência: Na Órbita (Agendado) → TaxiDog a Caminho → Check-in → Banho Lunar → Secagem & Tosa → Pronto p/ Pouso → Missão Cumprida.',
      'Cada atualização de etapa reflete na hora na Sala de Espera Virtual (/espera) que o tutor acompanha pelo celular.',
      'Use os botões de WhatsApp em 1 toque para enviar confirmação, aviso de saída do TaxiDog ou o Boletim "Pet Pronto" já com a chave PIX.',
      'Clique no card para abrir o dossiê completo da missão e responder recados enviados pelo tutor na Sala de Espera.',
    ],
  },
  {
    id: 'jarvis-voz',
    num: '05',
    title: 'J.A.R.V.I.S. / S.T.E.L.L.A. — Copiloto por Voz Mãos-Livres',
    shortTitle: 'Voz J.A.R.V.I.S.',
    icon: Mic,
    summary:
      'Quando estiver com as mãos ocupadas na bancada secando ou tosando, ouça o resumo completo da operação em voz alta!',
    steps: [
      'No topo da tela Missões (ou no botão de áudio), escolha o modo: Rápido (~30s), Briefing Completo, Pendências ou Agenda.',
      'Use o microfone para perguntar naturalmente: "O que falta hoje?", "Quem está pronto?", "Qual o melhor horário livre?", "Quem falta pagar?" ou "Tem recados críticos?".',
      'O motor combina inteligência Cloudflare Workers AI em tempo real com leitura fiel dos dados da loja (zero invenção de horários ou valores).',
      'Personalize a voz em Estação & Ajustes → Assistente Virtual & Estúdio de Voz Gratuito.',
      'Vozes 100% nativas do Brasil (pt-BR Nativo, 24 kHz / 96 kbps): Antônio Barítono HD (J.A.R.V.I.S.), Antônio Comercial HD, Antônio Mordomo HD, Thalita DragonHD (S.T.E.L.L.A.), Thalita Suave HD e Francisca Studio HD.',
      'Precisa de voz offline dentro da van sem sinal? Baixe os modelos brasileiros Faber, Helena, Cadu, Jeff ou Edresson na aba "IA Piper ONNX".',
    ],
  },
  {
    id: 'fichas-pets',
    num: '06',
    title: 'Fichas de Pets, Fotos, Alergias & Nível de Perfume (0–3)',
    shortTitle: 'Fichas & Fotos',
    icon: PawPrint,
    summary:
      'Nunca mais esqueça a lâmina preferida, alergia de ouvido ou preferência de colônia de cada animalzinho.',
    steps: [
      'Abra "Tripulação (Pets)" e clique em qualquer card para expandir a ficha visual completa com foto, alergias, histórico e WhatsApp direto.',
      'Use o ícone de lápis para editar informações sem perder a visualização rápida.',
      'Envie fotos direto da câmera ou galeria — o app comprime automaticamente para carregar rápido até no 4G.',
      'Defina o Nível de Perfume com rigor: 0 = Zero Perfume (hipoalergênico / alérgicos e gatos), 1 = Brisa Suave, 2 = Clássico SpacePet, 3 = Intenso Estelar.',
      'Marque "Viagem Solo" para pets ansiosos, reativos ou idosos: o otimizador do TaxiDog reservará uma corrida exclusiva automaticamente.',
    ],
  },
  {
    id: 'taxidog-rotas',
    num: '07',
    title: 'Órbita TaxiDog & Rotas Inteligentes',
    shortTitle: 'Rotas TaxiDog',
    icon: RouteIcon,
    summary:
      'Economize combustível, reduza o tempo dos pets dentro da van e abra a rota pronta no Google Maps ou Waze.',
    steps: [
      'Ao agendar ou editar uma missão, selecione TaxiDog: Apenas Buscar, Apenas Levar ou Leva & Traz (Ida e Volta).',
      'Abra a aba "Órbita TaxiDog" para ver o mapa de Sorocaba com todas as ondas de coleta e entrega otimizadas por bairro.',
      'O sistema compara rota única vs. trajeto combinado e mostra a economia estimada em km, minutos e reais (com base no combustível e km/L configurados em Ajustes).',
      'Toque em "Abrir no Google Maps" para iniciar a navegação curva a curva direto no celular da van.',
      'Pets com alerta "Viagem Solo" nunca são misturados com outros animais no mesmo veículo.',
    ],
  },
  {
    id: 'pacotes-recorrencia',
    num: '08',
    title: 'Clube & Pacotes Mensais (Receita Previsível)',
    shortTitle: 'Pacotes',
    icon: Sparkles,
    summary:
      'Controle créditos de banhos semanais e quinzenais sem precisar riscar caderninho de papel.',
    steps: [
      'Na aba "Clube & Pacotes", cadastre ou ajuste os modelos de pacotes da loja (ex.: 4 banhos mensais, com ou sem TaxiDog e extras).',
      'Vincule um pacote ao tutor/pet escolhendo dia preferido, horário e status de pagamento (pago ou pendente).',
      'Ao finalizar um agendamento vinculado ao pacote, o sistema controla automaticamente os créditos consumidos e restantes.',
      'Fique de olho nos alertas de "Renovação": quando faltar 1 crédito ou o vencimento estiver próximo, mande a mensagem de renovação pronta no WhatsApp.',
    ],
  },
  {
    id: 'financeiro-caixa',
    num: '09',
    title: 'Dashboard Financeiro & Fechamento de Caixa',
    shortTitle: 'Financeiro',
    icon: Wallet,
    summary:
      'Visão clara de entradas, despesas, ticket médio, lucro líquido e quem ainda falta acertar o PIX.',
    steps: [
      'Abra "Caixa & Finanças" para ver faturamento do período, recebido vs. pendente, despesas, lucro líquido e margem.',
      'Confira o desempenho por tipo de serviço, forma de pagamento (PIX, cartão, dinheiro) e metas do banho e tosa.',
      'Registre saídas (shampoo/insumos, combustível do TaxiDog, manutenção, comissões e custos fixos) em poucos toques.',
      'Use a lista de pendências de pagamento para cobrar com educação via WhatsApp usando a chave PIX oficial configurada em Ajustes.',
      'Exporte um backup completo em JSON mensalmente em Estação & Ajustes → "Exportar Backup Completo".',
    ],
  },
  {
    id: 'espera-game',
    num: '10',
    title: 'Sala de Espera Virtual & Game SpacePet Odyssey (/espera)',
    shortTitle: 'Espera & Game',
    icon: Gamepad2,
    summary:
      'Transforme a espera do banho em diversão! Menos ansiedade no WhatsApp e mais indicação boca a boca.',
    steps: [
      'O tutor acessa /espera e informa o WhatsApp (ou abre o link direto enviado pela equipe) para acompanhar ao vivo cada etapa do pet.',
      'Pela própria página, o tutor pode enviar um recado rápido que aparece imediatamente no painel da Valéria.',
      'Enquanto espera, o tutor personaliza um avatar parecido com seu pet (raça, cor, acessório, bandana ou laço) e joga o SpacePet Odyssey — jogo de aventura e corrida com ranking!',
      'Incentive tutores a postarem o recorde no Instagram marcando a SpacePet para atrair novos clientes de Sorocaba gratuitamente.',
    ],
  },
];

const DAILY_CHECKLIST = [
  { when: 'Ao abrir a loja', text: 'Ouça o Briefing Rápido do J.A.R.V.I.S./S.T.E.L.L.A. (30s) para revisar o dia, alertas de saúde e coletas.' },
  { when: 'Manhã (TaxiDog)', text: 'Confira a aba Órbita TaxiDog, verifique viagens solo e abra a rota otimizada no Google Maps.' },
  { when: 'Na bancada', text: 'Avance cada card (Check-in → Banho → Secagem/Tosa → Pronto!) e confirme o Nível de Perfume (0–3).' },
  { when: 'Retirada / Entrega', text: 'Envie o Boletim "Pronto!" no WhatsApp com a chave PIX e marque o pagamento como Pago ao receber.' },
  { when: 'Fechamento do dia', text: 'Revise pendências de PIX, lance combustível/insumos no Financeiro e ouça a previsão de amanhã.' },
  { when: '1x por semana / mês', text: 'Em Estação & Ajustes, clique em "Exportar Backup Completo (.json)" para guardar uma cópia segura no Google Drive.' },
];

export function ManualValeriaPage() {
  return (
    <div className="manual-page" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Hero Header */}
      <section
        className="surface-card manual-hero"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
          background:
            'linear-gradient(135deg, rgba(14, 116, 144, 0.16) 0%, rgba(18, 91, 140, 0.12) 100%)',
          border: '1px solid rgba(14, 165, 233, 0.3)',
        }}
      >
        <div style={{ flex: '1 1 320px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <BookOpen size={22} color="var(--brand-primary)" />
            <span className="badge badge--mint">Guia Oficial da Gestão</span>
          </div>
          <h1 tabIndex={-1} style={{ fontSize: '1.68rem', marginBottom: 6 }}>
            Manual Completo da Valéria · SpacePet Banho &amp; Tosa
          </h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.94rem', margin: 0, lineHeight: 1.55 }}>
            Preparado especialmente para <strong>Valéria Ladeira da Costa</strong> · WhatsApp{' '}
            <strong>(15) 99741-5680</strong> · Conta oficial{' '}
            <strong>spacepetbanhoetosa@gmail.com</strong>. Tudo explicado passo a passo, em
            linguagem simples, para consultar no celular ou imprimir.
          </p>
        </div>

        <button
          type="button"
          className="btn btn--primary manual-no-print"
          onClick={() => window.print()}
        >
          <Printer size={16} />
          Imprimir / Salvar em PDF
        </button>
      </section>

      {/* Quick Chapter Index */}
      <nav
        className="surface-card manual-no-print"
        aria-label="Índice do Manual da Valéria"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
      >
        {MANUAL_SECTIONS.map((sec) => (
          <a
            key={sec.id}
            href={`#${sec.id}`}
            className="btn btn--soft btn--sm"
            style={{
              textDecoration: 'none',
              whiteSpace: 'normal',
              maxWidth: '100%',
              textAlign: 'left',
            }}
          >
            <strong>{sec.num}</strong> {sec.shortTitle}
          </a>
        ))}
        <a href="#rotina-diaria" className="btn btn--secondary btn--sm" style={{ textDecoration: 'none' }}>
          Checklist Diário
        </a>
      </nav>

      {/* Manual Chapters */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {MANUAL_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          return (
            <section
              key={sec.id}
              id={sec.id}
              className="surface-card manual-section"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                scrollMarginTop: 88,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    background: 'rgba(14, 165, 233, 0.14)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Icon size={20} color="var(--brand-primary)" />
                </span>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--brand-primary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Capítulo {sec.num}
                  </span>
                  <h2 style={{ fontSize: '1.14rem', margin: 0 }}>{sec.title}</h2>
                </div>
              </div>

              <p style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: '0.91rem', lineHeight: 1.55 }}>
                {sec.summary}
              </p>

              <ol style={{ margin: 0, paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 7, fontSize: '0.9rem', lineHeight: 1.55 }}>
                {sec.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>

              {sec.tip ? (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: 'rgba(16, 185, 129, 0.1)',
                    border: '1px solid rgba(16, 185, 129, 0.28)',
                    fontSize: '0.85rem',
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Dica de ouro da Valéria:</strong> {sec.tip}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      {/* Daily Routine Checklist */}
      <section
        id="rotina-diaria"
        className="surface-card manual-section"
        style={{ display: 'flex', flexDirection: 'column', gap: 12, scrollMarginTop: 88 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <CheckCircle2 size={22} color="var(--brand-mint)" />
          <h2 style={{ fontSize: '1.18rem', margin: 0 }}>
            Checklist Diário de Bolso da Valéria
          </h2>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 10,
          }}
        >
          {DAILY_CHECKLIST.map((item) => (
            <div
              key={item.when}
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <strong style={{ fontSize: '0.84rem', color: 'var(--brand-primary)' }}>
                {item.when}
              </strong>
              <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                {item.text}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
