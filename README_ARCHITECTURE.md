# LIVE GLOBAL — Arquitetura, Instalação e Publicação

Plataforma internacional de transmissões ao vivo multiplataforma com streaming WebRTC em tempo real, economia virtual auditável, internacionalização (PT/EN/ES) e painel administrativo completo.

## 1. Arquitetura Executável (Ambiente Web + Backend Tempo Real)

- **Frontend Web**: React 19, TypeScript, Tailwind CSS v4 (tema escuro `#070812` com azul `#3B82F6` e roxo `#8B5CF6`), WebRTC P2P (`RTCPeerConnection`), cliente WebSocket e SDK Firebase Auth + Firestore.
- **Backend & Tempo Real (`server.ts`)**: Express + `ws` (WebSocket Hub em `/ws` na porta `3000`), verificação criptográfica de tokens JWT via `firebase-admin` (`verifyIdToken`), limitador de taxa anti-spam (`SlidingWindowRateLimiter`) e tradução em tempo real (`/api/translate`) via `@google/genai` (`gemini-4-hydrogen`).
- **Banco de Dados & Segurança**: Cloud Firestore com `firebase-blueprint.json` e regras endurecidas (`firestore.rules`) cobrindo isolamento de PII (`/users/{userId}/private`), imutabilidade financeira (`/wallet_transactions`), trava de estado terminal de salas e RBAC administrativo.

## 2. Estrutura Multiplataforma & Infraestrutura Corporativa

- `multiplatform/shared/`: Modelos de domínio compartilhados em **Kotlin Multiplatform** e regras de repasse 70/30.
- `multiplatform/androidApp/`: Ponto de entrada **Android Jetpack Compose** alinhado ao tema escuro.
- `multiplatform/backend-springboot/`: Controlador REST **Kotlin + Spring Boot 3** com anotações `@PreAuthorize`.
- `infra/db/schema.sql`: Esquema relacional **PostgreSQL 16** completo.
- `infra/docker-compose.yml`: Stack local com PostgreSQL, Redis, LiveKit SFU e MinIO (compatível com S3).
- `infra/k8s/live-global-deployment.yaml`: Deployment, Service e HPA para escalabilidade horizontal no **Kubernetes**.

## 3. Instalação e Testes Automatizados

```bash
# Instalar dependências
npm install

# Executar verificação de tipos, segurança das regras e testes unitários/WebSocket
npm run lint
npx eslint firestore.rules
npm test

# Iniciar servidor full-stack (desenvolvimento)
npm run dev

# Build de produção
npm run build
npm start
```

## 4. Variáveis de Ambiente

Configure as variáveis privadas no painel de segredos ou arquivo `.env` local (consulte `.env.example`):

- `GEMINI_API_KEY`: Tradução de mensagens ao vivo no servidor.
- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`: Opcionais para conectar a um cluster SFU LiveKit dedicado em produção.
- `S3_BUCKET_NAME`, `S3_REGION`: Opcionais para gravações VOD e avatares em armazenamento compatível com S3.
