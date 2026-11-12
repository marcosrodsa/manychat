import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config/index.js';
import webhookRoutes from './routes/webhook.routes.js';
import rulesRoutes from './routes/rules.routes.js';
import logsRoutes from './routes/logs.routes.js';
import simulateRoutes from './routes/simulate.routes.js';
import healthRoutes from './routes/health.routes.js';
import accountsRoutes from './routes/accounts.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir frontend / dashboard estático com no-cache para HTML
const publicPath = path.join(__dirname, '../public');
app.use(express.static(publicPath, {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
  }
}));

// API Routes
app.use('/api/webhook', webhookRoutes);
app.use('/api/accounts', accountsRoutes);
app.use('/api/rules', rulesRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/simulate', simulateRoutes);
app.use('/api/health', healthRoutes);

// Rotas de conformidade Meta (LGPD / Privacy)
app.get(['/privacy', '/politica-de-privacidade'], (_req, res) => {
  res.sendFile(path.join(publicPath, 'privacy.html'));
});

app.get(['/data-deletion', '/exclusao-de-dados'], (_req, res) => {
  res.sendFile(path.join(publicPath, 'data-deletion.html'));
});

// Fallback para SPA
app.get('*', (_req, res) => {
  res.sendFile(path.join(publicPath, 'index.html'));
});

// Start Server
app.listen(config.port, () => {
  console.log(`
  ╔═══════════════════════════════════════════════════════════════════════╗
  ║                 MANYCHAT CLONE (COMMENT-TO-DM)                        ║
  ║                   Instagram & Facebook Automation                     ║
  ╠═══════════════════════════════════════════════════════════════════════╣
  ║  🚀 Dashboard:       http://localhost:${config.port}                           ║
  ║  📡 Webhook URL:     http://localhost:${config.port}/api/webhook               ║
  ║  🟢 Supabase:        ${config.supabase.url}                    ║
  ║  🟢 n8n:             ${config.n8n.url}                         ║
  ║  📋 Verify Token:    ${config.meta.verifyToken}           ║
  ╚═══════════════════════════════════════════════════════════════════════╝
  `);
});

export default app;
