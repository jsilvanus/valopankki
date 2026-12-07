import { buildApp } from './app.js';
import { assertImageBackendReady } from './imageBackend.js';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';

const app = await buildApp();

try {
  // Fail at start-up, not on the first upload, if WORK_BACKEND cannot work here.
  await assertImageBackendReady();
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
