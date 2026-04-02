import '../utils/load-dotenv-defaults.js';

import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import figlet from 'figlet';
import { Server } from 'socket.io';
import { router as scheduledRunsRouter } from '../backend/routes/scheduled-runs-routes.js';
import { router as uiTestBatchRouter } from '../backend/routes/ui-test-batch-routes.js';
import { router as uiTestInfoV2Router } from '../backend/routes/ui-test-info-routes.js';
import { router as uiTestResultsV2Router } from '../backend/routes/ui-test-results-routes.js';
import { router as failsenseRouter } from '../backend/routes/failsense-routes.js';
import { router as userPreferencesRouter } from '../backend/routes/user-preferences-routes.js';
import adminUsersRouter from '../routes/admin-users-routes.js';
import apiTestResultsRouter from '../routes/api-test-routes.js';
import authRouter from '../routes/auth-routes.js';
// Routers
import uiTestResultsRouter from '../routes/ui-test-routes.js';
import { startTaskStatusSync } from '../testify-frontend/services/task-status-sync.js';
import initializeSocket from '../testify-frontend/utils/socketHandler.js';
import { authenticate } from '../utils/auth-middleware.js';
import {
  LogCategory,
  logError,
  logInfo,
  logSuccess,
} from '../utils/log-util.js';
import { router as adminProductAssignmentRouter } from './routes/product-assignment-route.js';
import { startCronScheduler } from './services/cron-scheduler.js';
import { startFailSenseDailySummaryScheduler } from './services/failsense-daily-summary.js';
import { startUi20BatchSlackWatchScheduler } from './services/ui20-batch-slack-watch.js';

// Environment config
const PORT = process.env.BACKEND_PORT!;
const isProduction = process.env.NODE_ENV === 'production';
const DIST_PATH = process.env.DIST_PATH || '/app/dist';
const FRONTEND_HOST = process.env.FRONTEND_HOST!;

// Start Consumers (if prod)
if (process.env.USE_SQS === 'true') {
  logInfo(
    LogCategory.APP,
    `Starting application in ${process.env.NODE_ENV} mode on port ${PORT}`,
  );

  const { apiTestInfoConsumer } = await import('../consumers/api-test-info.js');
  const { apiTestResultsConsumer } = await import(
    '../consumers/api-test-results.js'
  );
  const { uiTestInfoConsumer } = await import('../consumers/ui-test-info.js');
  const { uiTestResultsConsumer } = await import(
    '../consumers/ui-test-results.js'
  );
  const { uiTestInfoV2Consumer } = await import(
    './consumers/ui-test-info-v2.js'
  );
  const { uiTestResultsV2Consumer } = await import(
    './consumers/ui-test-results-v2.js'
  );

  apiTestInfoConsumer.start();
  apiTestResultsConsumer.start();
  uiTestInfoConsumer.start();
  uiTestResultsConsumer.start();
  uiTestInfoV2Consumer.start();
  uiTestResultsV2Consumer.start();
}

// Start Task Status Sync
startTaskStatusSync();

// Start Cron Scheduler
startCronScheduler();
startFailSenseDailySummaryScheduler();
startUi20BatchSlackWatchScheduler();

// Initialize Express App
const app = express();
const server = createServer(app);

// CORS Configuration
const corsOptions = {
  origin: [FRONTEND_HOST],
  credentials: true,
  optionsSuccessStatus: 200,
};

export const io = new Server(server, {
  cors: {
    origin: [FRONTEND_HOST],
    credentials: true,
  },
});

// Middleware
app.use(cors(corsOptions));
app.use(cookieParser());
app.use(express.json());

// Health Check
app.get('/health', (_req: Request, res: Response) =>
  res.status(200).json({ status: 'ok' }),
);

// API Routes
app.use('/ui-test-results', uiTestResultsRouter);
app.use('/api-test-results', apiTestResultsRouter);
app.use('/ui-tests/test-batches', uiTestBatchRouter);
app.use('/ui-tests/test-results', uiTestResultsV2Router);
app.use('/ui-tests/test-info', uiTestInfoV2Router);
app.use('/scheduled-runs-temp', scheduledRunsRouter);
app.use('/failsense', failsenseRouter);
app.use('/me', userPreferencesRouter);
app.use('/auth', authRouter);
app.use('/admin', authenticate, adminUsersRouter);
app.use(
  '/admin/product-assignment',
  authenticate,
  adminProductAssignmentRouter,
);

// Static file serving (production)
if ((isProduction || process.env.SERVE_STATIC) && existsSync(DIST_PATH)) {
  logInfo(
    LogCategory.APP,
    `Serving static files from ${DIST_PATH} with caching enabled`,
  );

  app.use(
    express.static(DIST_PATH, {
      index: false,
      etag: true,
      lastModified: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.js'))
          res.setHeader('Content-Type', 'application/javascript');
        else if (filePath.endsWith('.css'))
          res.setHeader('Content-Type', 'text/css');
        else if (filePath.endsWith('.svg'))
          res.setHeader('Content-Type', 'image/svg+xml');
        res.setHeader('Cache-Control', 'public, max-age=31536000');
      },
    }),
  );

  // React Router catch-all
  app.get(
    /^(?!\/api-test-results|\/ui-test-results|\/ui-tests\/test-batches|\/ui-tests\/test-results|\/ui-tests\/test-info|\/scheduled-runs-temp|\/failsense|\/me|\/auth|\/admin|\/health).*$/,
    (_req: Request, res: Response) => {
      const indexPath = path.join(DIST_PATH, 'index.html');
      if (existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Not Found');
      }
    },
  );
} else {
  logInfo(
    LogCategory.APP,
    `Static files not served; running in API-only mode on port ${PORT}`,
  );
}

// Unhandled request logging
app.use((req: Request, _res: Response, next: NextFunction) => {
  logError(
    LogCategory.APP,
    `Unhandled request: ${req.method} ${req.url} from ${req.ip}`,
  );
  next();
});

initializeSocket(io);

console.log(
  '\n#######################################################################',
);
figlet.text('SDET Analytics', (err, data) => {
  if (err) {
    logError(LogCategory.APP, 'Error generating figlet.');
    console.dir(err);
  } else {
    console.log(data);
  }
  console.log(
    '#######################################################################\n',
  );

  server.listen(PORT, () => {
    logSuccess(LogCategory.APP, `Server successfully running on port ${PORT}`);
  });
});
