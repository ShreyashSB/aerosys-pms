import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import compression from 'compression';
import { AppModule } from './app.module.js';
import { ensureFirstAdmin } from './auth/first-admin.js';
import { loadEnv } from './config/env.js';
import { runMigrations } from './db/migrate.js';

// The figures engine (engine/) reads "today" from the local clock, as the browser does; make that India time.
process.env.TZ ??= 'Asia/Kolkata';

async function bootstrap() {
  // Local development reads apps/api/.env; on Render the host sets real environment variables.
  if (existsSync('.env')) process.loadEnvFile('.env');
  const env = loadEnv();

  if (env.MIGRATE_ON_START) {
    await runMigrations(env.DATABASE_URL);
  }
  if (env.FIRST_ADMIN_EMAIL && env.FIRST_ADMIN_NAME && env.FIRST_ADMIN_PASSWORD) {
    const created = await ensureFirstAdmin(env.DATABASE_URL, { name: env.FIRST_ADMIN_NAME, email: env.FIRST_ADMIN_EMAIL, password: env.FIRST_ADMIN_PASSWORD });
    if (created) console.log(`Created the first Management login for ${env.FIRST_ADMIN_EMAIL}`);
  }

  const app = await NestFactory.create(AppModule);
  // Every route lives under /api, e.g. GET /api/health.
  app.setGlobalPrefix('api');
  // Gzip responses: the web app loads whole lists (daily logs with attendance, BOQ lines), which shrink 4 to 5 times.
  app.use(compression());
  // Allow the React app (a different origin) to call the API from the browser.
  app.enableCors({ origin: env.WEB_ORIGIN.split(',').map((o) => o.trim()), credentials: true });
  // Run OnApplicationShutdown hooks (closing the DB pool) when the host stops the container.
  app.enableShutdownHooks();

  await app.listen(env.PORT, '0.0.0.0');
  console.log(`API listening on http://localhost:${env.PORT}/api`);
}
await bootstrap();
