import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { ensureCustomerCodeBackfill, getDb } from './server/db/database.ts';
import { seedDatabaseIfEmpty } from './server/db/seed.ts';
import adminAuthRoutes from './server/routes/adminAuth.ts';
import adminEmployeeRoutes from './server/routes/adminEmployees.ts';
import adminCatalogRoutes from './server/routes/adminCatalog.ts';
import adminOrderRoutes from './server/routes/adminOrders.ts';
import adminCrmMarketingRoutes from './server/routes/adminCrmMarketing.ts';
import adminBillingRoutes from './server/routes/adminBilling.ts';
import adminSubscriptionRoutes from './server/routes/adminSubscriptions.ts';
import storePublicRoutes from './server/routes/storePublic.ts';
import customerPortalRoutes from './server/routes/customerPortal.ts';

async function startServer() {
  // Initialize SQLite schema & seed data once
  const db = getDb();
  seedDatabaseIfEmpty();
  ensureCustomerCodeBackfill(db);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Prevent browser/proxy caching of authenticated or dynamic API payloads
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Public Storefront & Customer Account APIs (strictly separated from Admin APIs)
  app.use('/api/store', storePublicRoutes);
  app.use('/api/customer', customerPortalRoutes);

  // Separate Administrative Backend APIs (Authentication + RBAC enforced per route)
  app.use('/api/admin/auth', adminAuthRoutes);
  app.use('/api/admin', adminEmployeeRoutes);
  app.use('/api/admin', adminCatalogRoutes);
  app.use('/api/admin', adminOrderRoutes);
  app.use('/api/admin', adminCrmMarketingRoutes);
  app.use('/api/admin', adminBillingRoutes);
  app.use('/api/admin', adminSubscriptionRoutes);

  // Reject unmatched /api/* calls cleanly with JSON
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const allowedHosts = ['localhost', '127.0.0.1'];
    if (process.env.APP_URL) {
      try {
        allowedHosts.push(new URL(process.env.APP_URL).hostname);
      } catch {
        // ignore invalid APP_URL
      }
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(500).send('Production build missing. Run npm run build first.');
      }
    });
  }

  // Global error safety net (always returns clean JSON for /api/* routes)
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    console.error('Unhandled Express error:', err);
    if (req.path.startsWith('/api')) {
      res.status(500).json({ error: 'Internal server error.' });
      return;
    }
    res.status(500).send('Internal server error.');
  });

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Novo Production Commerce & Admin Server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
