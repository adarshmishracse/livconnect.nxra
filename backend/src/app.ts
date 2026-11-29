import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { env } from './config/env';
import { errorHandler } from './middleware/error.middleware';
import { logger } from './utils/logger';

import authRoutes from './routes/auth.routes';
import meRoutes from './routes/me.routes';
import notificationsRoutes from './routes/notifications.routes';
import supportRoutes from './routes/support.routes';
import filesRoutes, { UPLOAD_DIR } from './routes/files.routes';
import helpRoutes from './routes/help.routes';
import founderRoutes from './routes/founder.routes';
import ownerRoutes from './routes/owner';

/**
 * Librarian, student and receipt routers are maintained separately; load whichever module exists so
 * one router being mid-change never takes the whole API down.
 */
function optionalRouter(candidates: string[]): express.Router | null {
  for (const c of candidates) {
    try {
      const mod = require(c);
      const r = mod?.default ?? mod;
      if (typeof r === 'function') return r;
    } catch (err: any) {
      if (err?.code !== 'MODULE_NOT_FOUND' || !String(err.message).includes(c.replace('./', ''))) {
        logger.error(`Failed to load router ${c}`, { error: err?.message });
      }
    }
  }
  return null;
}

export function createApp() {
  const app = express();
  // Hosted behind one reverse proxy (e.g. Render): use the real client IP for rate limiting.
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1);

  // Dev only: everything except API/preview is proxied to the Expo web server so the
  // phone-frame preview can iframe it from the same origin. Mounted before helmet so
  // its CSP doesn't block Metro's dev bundle.
  if (env.NODE_ENV === 'development') {
    app.use(createProxyMiddleware({
      target: 'http://localhost:8081',
      ws: true,
      pathFilter: (path) => !/^\/(api|health|preview|uploads)(\/|$)/.test(path),
      on: {
        error: (_err, _req, res: any) => {
          if (res.writeHead) res.writeHead(502, { 'Content-Type': 'text/plain' }).end('Expo dev server is not running on :8081');
        },
      },
    }));
  }

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin: (origin, callback) => {
      const origins = env.CORS_ORIGINS.split(',').map(o => o.trim());
      if (!origin || origins.some(o => origin.startsWith(o.replace(/\*$/, '')))) {
        callback(null, true);
      } else {
        callback(null, true); // Allow all in dev
      }
    },
    credentials: true
  }));
  app.use(compression());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));
  }

  const limiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api/auth', limiter);

  app.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

  // Mobile preview page
  app.get('/preview', (_req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.send(PREVIEW_HTML);
  });

  // Uploaded files have random 32-hex names; served read-only.
  app.use('/uploads', express.static(UPLOAD_DIR, { index: false, maxAge: '7d' }), (_req, res) => res.status(404).json({ success: false, error: { message: 'File not found', code: 'NOT_FOUND' } }));

  app.use('/api/auth', authRoutes);
  app.use('/api/me', meRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/support', supportRoutes);
  app.use('/api/files', filesRoutes);
  app.use('/api/help', helpRoutes);
  app.use('/api/founder', founderRoutes);
  app.use('/api/owner', ownerRoutes);

  const librarian = optionalRouter(['./routes/librarian', './routes/librarian.routes']);
  if (librarian) app.use('/api/librarian', librarian);
  const student = optionalRouter(['./routes/student', './routes/student.routes']);
  if (student) app.use('/api/student', student);
  const receipts = optionalRouter(['./routes/receipts.routes', './routes/receipts']);
  if (receipts) app.use('/api/payments', receipts);

  app.use(errorHandler);
  return app;
}

const PREVIEW_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>LivConnect — Mobile Preview</title>
<style>
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html,body{
  width:100%;height:100vh;
  background:#09090b;
  display:flex;align-items:center;justify-content:center;
  font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
  overflow:hidden;
}
.wrap{display:flex;flex-direction:column;align-items:center;gap:10px}
.lbl{color:#3f3f46;font-size:10px;letter-spacing:2px;text-transform:uppercase;font-family:monospace}
.phone{
  width:393px;height:852px;
  background:#000;
  border-radius:50px;
  box-shadow:
    inset 0 0 0 1.5px #2a2a2a,
    0 0 0 1px #000,
    0 0 0 4px #1a1a1a,
    0 50px 130px rgba(0,0,0,.95),
    0 0 80px rgba(59,130,246,.06);
  display:flex;flex-direction:column;
  overflow:hidden;
  position:relative;
  flex-shrink:0;
}
/* Power button */
.phone::before{
  content:'';position:absolute;right:-4px;top:170px;
  width:4px;height:65px;background:#1c1c1c;border-radius:0 3px 3px 0;
  box-shadow:0 90px 0 #1c1c1c;
}
/* Volume */
.phone::after{
  content:'';position:absolute;left:-4px;top:140px;
  width:4px;height:44px;background:#1c1c1c;border-radius:3px 0 0 3px;
  box-shadow:0 62px 0 #1c1c1c;
}
.bar{
  flex-shrink:0;height:50px;background:#000;
  display:flex;align-items:flex-end;justify-content:space-between;
  padding:0 22px 10px;position:relative;
}
.bar::after{
  content:'';position:absolute;top:14px;left:50%;transform:translateX(-50%);
  width:12px;height:12px;background:#111;border-radius:50%;
  box-shadow:0 0 0 1.5px #222;
}
.time{color:#fff;font-size:14px;font-weight:600;letter-spacing:.2px}
.icons{display:flex;align-items:center;gap:5px}
.screen{
  flex:1;
  position:relative;
  overflow:hidden;
  /* iframe fills this exactly — no escaping possible */
}
iframe{
  position:absolute;
  top:0;left:0;
  width:100%;height:100%;
  border:none;
  background:#fff;
}
.nav{
  flex-shrink:0;height:28px;background:#000;
  display:flex;align-items:center;justify-content:center;
}
.pill{width:134px;height:5px;background:rgba(255,255,255,.2);border-radius:100px}
/* reload hint */
.hint{
  color:#27272a;font-size:10px;text-align:center;
  letter-spacing:.5px;margin-top:4px;
}

@media(max-height:960px){
  .phone{
    height:calc(100vh - 70px);
    width:calc((100vh - 70px) * .4614);
    border-radius:40px;
  }
}
</style>
</head>
<body>
<div class="wrap">
  <span class="lbl">LivConnect &nbsp;·&nbsp; Live Mobile Preview</span>
  <div class="phone">
    <div class="bar">
      <span class="time" id="clk">9:41</span>
      <div class="icons">
        <svg width="17" height="12" viewBox="0 0 17 12">
          <rect x="0" y="4" width="3" height="8" rx="1" fill="white" opacity=".35"/>
          <rect x="4.5" y="2.5" width="3" height="9.5" rx="1" fill="white" opacity=".6"/>
          <rect x="9" y="1" width="3" height="11" rx="1" fill="white" opacity=".8"/>
          <rect x="13.5" y="0" width="3" height="12" rx="1" fill="white"/>
        </svg>
        <svg width="16" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round">
          <path d="M5 12.55a11 11 0 0114.08 0"/>
          <path d="M1.42 9a16 16 0 0121.16 0"/>
          <path d="M8.53 16.11a6 6 0 016.95 0"/>
          <circle cx="12" cy="20" r="1" fill="white"/>
        </svg>
        <svg width="27" height="13" viewBox="0 0 27 13" fill="none">
          <rect x=".5" y=".5" width="22" height="12" rx="3.5" stroke="white" stroke-opacity=".4"/>
          <rect x="1.5" y="1.5" width="18" height="10" rx="2.5" fill="white"/>
          <path d="M24 4.5v4a2.5 2.5 0 000-4z" fill="white" fill-opacity=".5"/>
        </svg>
      </div>
    </div>
    <div class="screen">
      <iframe id="app" src="/"></iframe>
    </div>
    <div class="nav"><div class="pill"></div></div>
  </div>
  <div class="hint">Auto-reloads with every file save &nbsp;⚡</div>
</div>
<script>
  // Live clock
  function tick(){
    const d=new Date();
    const h=d.getHours()%12||12;
    const m=String(d.getMinutes()).padStart(2,'0');
    document.getElementById('clk').textContent=h+':'+m;
  }
  tick(); setInterval(tick,30000);
</script>
</body>
</html>`;

