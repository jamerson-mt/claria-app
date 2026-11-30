# ClarIA App (`claria-app`)

Aplicativo oficial da plataforma educacional adaptativa **ClarIA**, desenvolvido com **React Native**, **Expo (SDK 58)**, **Expo Router** e **TypeScript**, com design **minimalista editorial** e **acessibilidade nativa WCAG 2.2 AAA (>= 7:1)**.

Integrado diretamente ao **`claria-backend`** (FastAPI) nos módulos `access` (gestão escolar, turmas, matrículas e pareamento em tempo real) e `agent` (calibragem inicial, ciclo MAPE-K e síntese de voz).

---

## Fluxos Implementados

### 1. Tela Inicial (`src/app/index.tsx`)
Entrada limpa e direta para escolha do papel do dispositivo:
- **Sou Aluno (Tablet da Sala)**: entrada sem login, alvos táteis >= 56–64px.
- **Sou Professor (Celular / Uma Mão)**: acesso autenticado às turmas em que o docente foi incluído.
- **Gestão Escolar (Administrador — MVP)**: acesso discreto no rodapé para gestão da escola.

### 2. Acesso do Aluno — Tablet Compartilhado (`src/app/student/`)
- **Espera e Pareamento (`index.tsx`)**: registra o dispositivo na turma via `POST /api/v1/access/tablets/register`, exibe o código de 2 dígitos em destaque editorial, oferece leitura em voz alta (*"Ouvir meu número"*) e acompanha em tempo real a liberação pelo professor.
- **Acolhimento Nominal (`welcome.tsx`)**: ao ser liberado, saúda o estudante pelo nome preferido em texto e voz.
- **Calibragem Inicial (`calibration.tsx`)**: permite escolher preferências (*Ouvir*, *Ler Maior*, *Falar*) com ajuste imediato de tipografia/contraste e sincronização com `POST /api/v1/agent/calibrate` e `POST /api/v1/access/students/{id}/calibration`.
- **Sessão Pronta (`session.tsx`)**: exibe o perfil adaptado ativo e prepara o hub para os módulos pedagógicos.

### 3. Acesso do Professor (`src/app/teacher/`)
- **Login (`login.tsx`)**: autenticação por e-mail/senha (`POST /api/v1/access/auth/login`).
- **Minhas Turmas (`classes.tsx`)**: lista apenas as turmas atribuídas ao professor pela gestão escolar, com indicadores ao vivo de presença e tablets aguardando.
- **Chamada ao Vivo e Dificuldades (`class/[id].tsx`)**: pareamento em 2 toques (código do tablet → aluno), desvínculo com rotação automática de código e **Bottom Sheet de Sinais IA / Dificuldades** (`PATCH /api/v1/access/classrooms/{id}/students/{id}/difficulties`).

### 4. Gestão Escolar — MVP (`src/app/admin/`)
- **Login (`login.tsx`)** e **Painel da Escola (`index.tsx`)**: visão consolidada de turmas, matrículas e corpo docente, permitindo criar turmas, cadastrar professores, vincular professores a turmas e matricular alunos com sinais iniciais.

---

## Arquitetura e Padrão de Pastas

```text
claria-app/
├── app.json
├── package.json
├── tsconfig.json
├── .env.example
├── assets/
└── src/
    ├── app/                      # Rotas (Expo Router — file-based)
    │   ├── _layout.tsx           # Fontes, SafeArea, ThemeProvider, AuthProvider, StudentSessionProvider
    │   ├── index.tsx             # Tela inicial de seleção de acesso
    │   ├── student/              # Fluxo do Tablet do Aluno
    │   ├── teacher/              # Fluxo do Professor (Login, Turmas, Chamada ao Vivo)
    │   └── admin/                # MVP da Gestão Escolar
    ├── components/
    │   ├── ui/                   # Design System ClarIA (Button, Card, Badge, Input, BottomSheet, PulseDot...)
    │   └── feedback/             # ConnectionBanner com configuração rápida da URL do servidor
    ├── features/
    │   ├── access/               # Tipos e cliente HTTP do módulo Access (/api/v1/access/*)
    │   ├── agent/                # Tipos e cliente HTTP do módulo Agent (/api/v1/agent/*)
    │   ├── auth/                 # Contexto de sessão autenticada (Bearer token)
    │   ├── student/              # Contexto do tablet compartilhado e utilitários PT-BR
    │   └── speech/               # Engine unificada de voz (áudio neural do backend + fallback expo-speech PT-BR)
    ├── services/                 # apiClient, storage cross-platform e resolução da URL do backend
    └── theme/                    # Tokens WCAG 2.2 AAA e ThemeContext adaptativo
```

---

## Padrões de Design (WCAG 2.2 AAA)

- **Superfícies:** `#050B14` (canvas) e `#0F172A` (cartões), com bordas sutis `rgba(255,255,255,0.08)`.
- **Contraste >= 7:1:** texto primário `#FFFFFF`, secundário `#94A3B8` / `#A6B6CB`.
- **Zero vermelho punitivo:** atenção e validação utilizam âmbar acolhedor (`#F59E0B` / `#FBBF24`); confirmação e presença utilizam esmeralda (`#10B981` / `#34D399`); ação principal em ciano (`#22D3EE`).
- **Tipografia:** `Plus Jakarta Sans` (títulos), `Inter` (corpo) e `Atkinson Hyperlegible` (modo adaptado/ampliado).
- **Alvos táteis:** >= 56px (64px CTA) para o aluno e >= 48px para professor e gestão.

---

## Como Executar

### 1. Subir o `claria-backend`

```bash
cd ../claria-backend
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Na primeira inicialização, o backend cria automaticamente o banco local com contas de desenvolvimento:
- **Gestão Escolar (Admin):** `gestor@claria.edu.br` / `claria123`
- **Professora (Turmas A e B):** `professora@claria.edu.br` / `claria123`
- **Professor (Turma B):** `professor@claria.edu.br` / `claria123`

### 2. Subir o `claria-app`

```bash
npm install
cp .env.example .env
npm run web      # ou npm run android / npm run ios / npm start
```

> Ao testar em celular ou tablet físico via Expo Go, você pode apontar a URL do backend no `.env` (`EXPO_PUBLIC_API_URL=http://<SEU_IP_LOCAL>:8000`) ou diretamente pelo botão discreto **Servidor** na tela inicial do app.

### 3. Rodar tudo com Docker (Teste Rápido da Equipe)

Com as pastas `claria-app` e `claria-backend` lado a lado e o Docker Desktop aberto:

```bash
cd claria-app
docker compose up --build
```

- **Aplicativo ClarIA (Web):** `http://localhost:8080` (com proxy interno para o backend, sem CORS e sem configurar IP).
- **API / Documentação Swagger:** `http://localhost:8000/docs` e `http://localhost:8000/health`.
- **Modo IA completa (opcional):** preencha `GEMINI_API_KEY` e `ELEVENLABS_API_KEY` em `../claria-backend/.env` antes de subir. Sem `.env`, o sistema sobe normalmente em modo demonstração/híbrido com Whisper local.
- **Dica para testar pareamento na equipe:** abra `http://localhost:8080` em uma aba normal como **Professor** (`professora@claria.edu.br` / `claria123`) e em uma janela anônima como **Aluno**.

### 4. Gerar Build de Produção

**Build Web estático (`dist/`):**
```bash
npm run build:web
```

**Build Android (`.apk` instalável via Expo EAS):**
```bash
npx eas-cli login
npx eas-cli build -p android --profile preview
```

> No app instalado em celular/tablet, caso o backend esteja em Docker no PC da rede local, basta abrir **Ajustes** na tela inicial do app e informar `http://<IP_DO_PC>:8000`.

### 5. Verificações de Qualidade

```bash
npm run typecheck
npm run lint
```
