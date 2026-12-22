import { buildApp } from './app.js';
import { assertAuthConfig } from './auth.js';
import { assertImageBackendReady } from './imageBackend.js';
import { startValopankkiDiscovery, type DiscoveryHandle } from './discovery.js';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';

const app = await buildApp();

// Fastify rejects addHook once the server is listening, so the hook is registered before listen.
let discovery: DiscoveryHandle | null = null;
app.addHook('onClose', async () => {
  await discovery?.stop();
});

try {
  // Refuse to start with mock test tokens outside development and test.
  assertAuthConfig();
  // Fail at start-up, not on the first upload, if WORK_BACKEND cannot work here.
  await assertImageBackendReady();
  await app.listen({ port, host });
  discovery = await startValopankkiDiscovery();
} catch (error) {
  // Logged as JSON through Fastify's logger (stdout), so start-up failures reach Loki.
  app.log.fatal({ err: error }, 'Valopankki API failed to start');
  process.exit(1);
}
