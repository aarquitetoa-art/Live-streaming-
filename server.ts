import dotenv from 'dotenv';
import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth, type AuthRequest } from './src/server/auth.ts';
import { SlidingWindowRateLimiter } from './src/server/rateLimiter.ts';
import { createSignalingHub } from './src/server/signalingHub.ts';
import { translateMessageText } from './src/server/translator.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.use(express.json({ limit: '1mb' }));

const translateLimiter = new SlidingWindowRateLimiter(30, 60_000);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'live-global-api',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/rtc/config', (_req, res) => {
  res.json({
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
    livekitUrlConfigured: Boolean(process.env.LIVEKIT_URL),
    mode: process.env.LIVEKIT_URL ? 'livekit-sfu' : 'webrtc-mesh-signaling',
  });
});

app.post('/api/translate', requireAuth, async (req: AuthRequest, res) => {
  const uid = req.user?.uid ?? 'anonymous';
  if (!translateLimiter.allow(uid)) {
    res.status(429).json({ error: 'Translation rate limit reached. Please wait a moment.' });
    return;
  }

  const { text, targetLang } = req.body ?? {};
  if (typeof text !== 'string' || typeof targetLang !== 'string') {
    res.status(400).json({ error: 'Fields text and targetLang are required strings.' });
    return;
  }

  try {
    const translatedText = await translateMessageText(text, targetLang);
    res.json({ translatedText, targetLang });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Translation failed';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 400;
    res.status(status).json({ error: message });
  }
});

app.get('/api/blueprints/summary', (_req, res) => {
  res.json({
    platforms: ['Android (Compose)', 'iOS (Compose/SwiftUI)', 'Desktop (Compose JVM)', 'Web (React + Next.js Blueprint)'],
    backend: 'Kotlin + Spring Boot 3 (WebFlux, Security, PostgreSQL, Redis, LiveKit, S3)',
    infrastructure: ['Docker', 'Docker Compose', 'Kubernetes Deployment & Service', 'PostgreSQL DDL'],
    paths: [
      'multiplatform/shared/src/commonMain/kotlin/com/liveglobal/domain/Models.kt',
      'multiplatform/androidApp/src/main/kotlin/com/liveglobal/android/MainActivity.kt',
      'multiplatform/backend-springboot/src/main/kotlin/com/liveglobal/api/LiveRoomController.kt',
      'infra/docker-compose.yml',
      'infra/k8s/live-global-deployment.yaml',
      'infra/db/schema.sql',
      'README_ARCHITECTURE.md',
    ],
  });
});

const httpServer = createServer(app);
createSignalingHub(httpServer);

if (process.env.NODE_ENV !== 'production') {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  const distPath = path.resolve(__dirname, 'dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`LIVE GLOBAL server listening on http://0.0.0.0:${PORT}`);
});
