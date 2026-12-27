# SpacePet Banho & Tosa — Central de Missões

Aplicativo completo (Portal Web + PWA Android offline-first) construído sob medida para a operação do **SpacePet Banho & Tosa** (Sorocaba - SP), projetado para operar **100% gratuito** sobre o Cloudflare Free Tier (Workers + Static Assets + D1 SQLite + Cron Triggers) e mapas abertos (OpenStreetMap + OSRM + Waze/Google Maps).

## Pilares Principais

1. **Controle de Missões (Agenda Lúdica & Humanizada)**
   - Acompanhamento visual em 7 estágios (`Na Órbita` → `TaxiDog` → `Check-in` → `Banho Lunar` → `Secagem & Tosa` → `Pronto p/ Pouso` → `Missão Cumprida`).
   - Recorrência semanal/quinzenal automática para assinantes de pacotes fixos.
   - **Boletim Espacial** do banho (humor do pet, condição da pelagem, nível de perfume aplicado e recado carinhoso da equipe).

2. **Passaportes Astronautas (Tutores & Pets)**
   - Cadastro completo com porte, pelagem, peso, temperamento, **nível de perfume (0 = Hipoalergênico/Zero a 3 = Intenso Estelar)**, acessório favorito, alertas de saúde/manejo, padrão de lâminas e exigência de viagem solo no TaxiDog.
   - Geocodificação gratuita em Sorocaba via OpenStreetMap Nominatim para posicionamento automático no mapa de rotas.

3. **Alimentação Fluida no Android, WhatsApp Híbrido & Lembretes**
   - **Captura Rápida (Voz `pt-BR` + Colar do WhatsApp + Android `share_target`)**: interpreta mensagens em linguagem natural e preenche pet, data, horário, serviços, perfume e TaxiDog em 1 toque.
   - **Central WhatsApp Híbrida**: disparo gratuito imediato via `wa.me` com mensagens humanizadas prontas, e suporte nativo opcional à Meta WhatsApp Business Cloud API.
   - **Offline-First + Alertas Push**: cache local de leitura, fila automática de sincronização offline (`outbox`) para áreas sem sinal na rota do TaxiDog e notificações nativas do navegador.

4. **Clube Órbita (Pacotes) & Controle Financeiro**
   - Planos de assinatura com barra visual de créditos consumidos/restantes, datas de vencimento, renovação em 1 toque e geração automática da agenda recorrente.
   - Fluxo de caixa (entradas de serviços/pacotes/TaxiDog, contas a receber com PIX, saídas de cosméticos, manutenção e combustível).

5. **Radar Estelar & Otimizador Logístico TaxiDog (Solver VRPTW)**
   - **Radar Estelar**: identifica pets fora do ciclo ideal de banho, oportunidades de encaixe aproveitando rotas do TaxiDog no mesmo bairro (*Vizinhança em Órbita*), renovações de pacote e upsell de hidratação.
   - **Decisão Logística Completa**: compara **Trajeto Combinado / Híbrido (2-opt + Or-opt com janelas de horário, capacidade de caixas, tempo máximo a bordo e isolamento de pets reativos)** contra **Rotas Únicas Dedicadas**, calculando distância, tempo, litros de combustível e custo operacional total, com abertura direta no **Google Maps (múltiplas paradas)** e **Waze**.

## Comandos Principais

```bash
# Instalar dependências
npm install

# Gerar tipos do Cloudflare Worker e preparar banco D1 local
npm run cf-typegen
npm run db:migrate:local
npm run db:seed:local

# Iniciar ambiente de desenvolvimento (Vite + Cloudflare workerd em http://localhost:5173)
npm run dev

# Executar testes automatizados (solver VRPTW, parser NLP WhatsApp e motor de insights)
npm test

# Validar tipagem TypeScript e gerar bundle de produção
npm run build
```

## Publicação Gratuita na Cloudflare (Produção)

1. Crie uma conta gratuita na Cloudflare (sem necessidade de cartão para Workers + D1).
2. Crie o banco D1 remoto:
   ```bash
   npx wrangler d1 create spacepet-db
   ```
   Copie o `database_id` retornado para `wrangler.jsonc`.
3. Aplique a migração remota e publique:
   ```bash
   npm run db:migrate:remote
   npm run deploy
   ```
4. *(Opcional)* Para restringir acesso externo gratuitamente para até 50 membros da equipe, ative o **Cloudflare Zero Trust Access** no domínio do Worker (login com código por e-mail ou conta Google) e configure `CF_ACCESS_TEAM_DOMAIN` e `CF_ACCESS_AUD` via `npx wrangler secret put`.
