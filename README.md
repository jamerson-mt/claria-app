# ClarIA — Guia Passo a Passo para a Equipe

Plataforma educacional adaptativa voltada à **EJA**, com interface minimalista de alto contraste (**WCAG 2.2 AAA**), modos claro/escuro, pareamento de tablets em tempo real e assistente por voz (**ClarIA**).

Este guia explica, do zero, como subir o **App + Backend** usando **Docker** e testar todos os fluxos em poucos minutos.

---

## 1. Pré-requisitos

Você precisa apenas de:

1. **Docker Desktop** instalado e aberto ([baixar Docker Desktop](https://www.docker.com/products/docker-desktop/)).
2. As duas pastas do projeto **lado a lado** dentro da mesma pasta raiz:

```text
projetos/
├── claria-app/       <-- aplicativo (React Native / Expo Web + Docker Compose)
└── claria-backend/   <-- servidor (FastAPI + SQLite + Whisper + Gemini + ElevenLabs)
```

> **Dica:** antes de rodar os comandos, confirme que o ícone do **Docker Desktop** está verde/ativo na barra do sistema.

---

## 2. (Opcional) Configurar chaves de IA no Backend

A ClarIA funciona **mesmo sem nenhuma chave de API** (usando modo demonstração + reconhecimento de voz Whisper local).

Se quiser testar com a **IA completa** (respostas e comandos inteligentes do **Gemini** + voz neural **Layla** da **ElevenLabs**):

1. Entre na pasta `claria-backend/`.
2. Copie o arquivo `.env.example` e renomeie a cópia para `.env`:
   - **Windows (PowerShell):**
     ```powershell
     Copy-Item ..\claria-backend\.env.example ..\claria-backend\.env
     ```
   - **Linux / macOS:**
     ```bash
     cp ../claria-backend/.env.example ../claria-backend/.env
     ```
3. Abra `claria-backend/.env` e preencha as chaves desejadas:
   ```env
   GEMINI_API_KEY=sua_chave_do_google_ai_studio
   ELEVENLABS_API_KEY=sua_chave_da_elevenlabs
   ```
   > Não compartilhe seu arquivo `.env` no Git — ele já está ignorado automaticamente tanto no `.gitignore` quanto no `.dockerignore`.

---

## 3. Subir a ClarIA com Docker (1 comando)

Abra o terminal dentro da pasta **`claria-app`** e execute:

```bash
docker compose up --build
```

Na primeira execução, o Docker vai:
1. Montar a imagem do **Backend** (`claria-backend`) com Python 3.12, FastAPI e Faster-Whisper.
2. Gerar o build de produção web do **App** (`claria-app`) e publicá-lo no Nginx com proxy reverso automático para a API.
3. Criar o banco SQLite com **escola, turmas, professores e alunos de demonstração**.

Quando aparecer nos logs que os serviços estão prontos, acesse no navegador:

| Serviço | Endereço | Para que serve |
| --- | --- | --- |
| **Aplicativo ClarIA** | `http://localhost:8080` | Tela principal (Aluno, Professor e Gestão Escolar) |
| **Status da API / IA** | `http://localhost:8000/health` | Confirma quais adapters estão ativos (`gemini`, `elevenlabs`, `faster-whisper` ou `mock`) |
| **Documentação Swagger** | `http://localhost:8000/docs` | Endpoints interativos do backend |

> **Por que abrir em `localhost:8080`?** O navegador libera o uso do **microfone** automaticamente em `http://localhost:8080` e o Nginx já encaminha `/api/*` para o backend sem erro de CORS e sem precisar digitar IP.

---

## 4. Contas prontas para teste

O banco já nasce populado automaticamente com os seguintes acessos:

| Perfil | E-mail | Senha | O que vê |
| --- | --- | --- | --- |
| **Professora** | `professora@claria.edu.br` | `claria123` | Turmas A e B + chamada/pareamento ao vivo |
| **Professor** | `professor@claria.edu.br` | `claria123` | Turma B |
| **Gestão Escolar (Admin)** | `gestor@claria.edu.br` | `claria123` | Painel de turmas, matrículas e professores |
| **Aluno** | *Sem login* | *Sem senha* | Entra direto por pareamento de 2 dígitos com o professor |

---

## 5. Roteiro passo a passo para testar tudo

### Teste A — Tela inicial, tema e voz de entrada
1. Acesse `http://localhost:8080`.
2. Clique em **Ouvir** no canto superior esquerdo para testar a narração guiada com destaque em tempo real nos cartões.
3. Clique em **Ajustes** no canto superior direito e alterne entre **Tema Escuro** e **Tema Claro**.

### Teste B — Pareamento de Aluno + Professor em tempo real
Para simular os dois dispositivos no mesmo computador:

1. **Janela 1 (aba normal):** abra `http://localhost:8080`, clique em **Sou Professor**, faça login com `professora@claria.edu.br` / `claria123` e abra a **EJA — Turma A (Noite)**.
2. **Janela 2 (janela anônima):** abra `http://localhost:8080` e clique em **Sou Aluno**.
   - Vai aparecer um **número grande de 2 dígitos** aguardando liberação.
   - Toque no número ou em **Ouvir meu número** para escutá-lo em voz alta.
3. Volte para a **Janela 1 (Professor)**:
   - O número do tablet aparecerá automaticamente em **Tablets aguardando na sala**.
   - Clique no número do tablet e depois clique em um aluno (ex.: **Dona Maria** ou **Seu José**).
4. Volte para a **Janela 2 (Aluno)**:
   - A tela avança sozinha para o acolhimento/aula do aluno.
   - Experimente **recarregar a página (F5)**: como o aluno já está pareado, o app pula a tela inicial e retoma direto a sessão!

### Teste C — Assistente por voz, microfone flutuante e ajustes automáticos
Na janela do **Aluno**:
1. Na tela de **Ajustes / Calibragem**, ative **Ouvir a ClarIA** e **Falar com a ClarIA** (ou teste desativar **Ouvir** para confirmar o modo silencioso estrito).
2. Ao ativar **Falar com a ClarIA**, o botão flutuante do fone/microfone aparece sobre todas as telas do aluno.
3. Autorize o microfone no navegador e fale comandos naturais, por exemplo:
   - *"Aumenta a letra"* ou *"Quero ler maior"*
   - *"Muda para o tema claro"* / *"Volta para o tema escuro"*
   - *"Desativa o ouvir"* *(a ClarIA navega até Ajustes, altera a opção automaticamente e salva)*
   - *"Abrir ajustes"* / *"Voltar para o início"*
4. Ao parar de falar por ~1 segundo, o microfone conclui e envia a frase automaticamente (e entra em repouso após alguns segundos de silêncio para economizar bateria).

### Teste D — Gestão Escolar (Admin)
1. Em uma aba deslogada, clique em **Gestão escolar** no rodapé da tela inicial.
2. Entre com `gestor@claria.edu.br` / `claria123`.
3. Teste criar uma nova turma, cadastrar um professor ou matricular um aluno com sinais de dificuldade.

---

## 6. Comandos úteis do Docker

Todos executados dentro de `claria-app/`:

```bash
# Subir em segundo plano (libera o terminal)
docker compose up -d --build

# Acompanhar logs em tempo real
docker compose logs -f

# Parar os containers (mantém o banco e os caches salvos)
docker compose down

# Parar e ZERAR completamente o banco de dados (recria os dados de demonstração)
docker compose down -v
docker compose up --build
```

### Personalizar portas ou caminho do backend (opcional)
Se a porta `8080` ou `8000` já estiver em uso na sua máquina:

```powershell
# PowerShell
$env:CLARIA_APP_PORT=3000; $env:CLARIA_API_PORT=8001; docker compose up --build
```

```bash
# Linux / macOS
CLARIA_APP_PORT=3000 CLARIA_API_PORT=8001 docker compose up --build
```

---

## 7. Testar no celular ou gerar APK Android

### Opção 1 — Testar no celular via Expo Go (rápido na mesma rede Wi-Fi)
1. Deixe o backend rodando (via Docker na porta `8000` ou local).
2. Descubra o IP do seu PC na rede Wi-Fi (`ipconfig` no Windows / `ifconfig` no Mac/Linux).
3. Na pasta `claria-app`, rode:
   ```bash
   npm install
   npm start
   ```
4. Escaneie o QR Code no aplicativo **Expo Go**.
5. Se precisar apontar o servidor manualmente, toque em **Ajustes** na tela inicial do app e digite `http://<IP_DO_PC>:8000` → **Testar** → **Salvar endereço**.

### Opção 2 — Gerar `.apk` instalável para Android (Expo EAS Build)
O perfil `preview` já está pronto em `eas.json` para gerar um `.apk` instalável sem precisar instalar Android Studio:

```bash
cd claria-app
npx eas-cli login
npx eas-cli build -p android --profile preview
```

Ao final, o Expo fornece um link/QR Code direto para baixar e instalar o `.apk` nos celulares/tablets da equipe.

### Opção 3 — Gerar somente o build Web estático (`dist/`)
```bash
cd claria-app
npm install
npm run build:web
```

---

## 8. Rodar localmente sem Docker (Desenvolvimento)

**Terminal 1 — Backend:**
```bash
cd claria-backend
uv sync
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**Terminal 2 — App:**
```bash
cd claria-app
npm install
cp .env.example .env
npm run web   # ou npm start para Expo Go
```

**Verificações de qualidade:**
```bash
# No claria-app
npm run typecheck
npm run lint

# No claria-backend
uv run pytest
uv run ruff check app tests
```

---

## 9. Solução de problemas comuns

- **"Cannot connect to the Docker daemon" / erro ao rodar `docker compose`:** abra o **Docker Desktop**, aguarde ele iniciar completamente e execute o comando novamente.
- **Primeira transcrição de voz demorou alguns segundos:** na primeira vez que alguém usa o microfone dentro do Docker, o `faster-whisper` baixa o modelo `base` (~145 MB) para o volume `claria_whisper_cache`. Nas próximas vezes, fica instantâneo.
- **Microfone não funciona ao abrir pelo IP da rede (`http://192.168.x.x:8080`) no navegador:** navegadores bloqueiam microfone em HTTP fora de `localhost`. Use `http://localhost:8080` no PC ou teste via **Expo Go / APK** no celular (apontando para `http://<IP_DO_PC>:8000`).
- **Erro de porta ocupada (`port is already allocated`):** troque as portas usando `CLARIA_APP_PORT` e `CLARIA_API_PORT` (ver seção 6).
- **Quero ver qual IA está ativa:** abra `http://localhost:8000/health` no navegador e confira o campo `adapters`.
