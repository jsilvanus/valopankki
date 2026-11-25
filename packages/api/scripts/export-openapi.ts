import { buildApp } from '../src/app.js';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const app = await buildApp();
  await app.ready();
  const spec = app.swagger();
  const outPath = path.resolve(__dirname, '../../../docs/openapi.json');
  fs.writeFileSync(outPath, JSON.stringify(spec, null, 2));
  console.log('OpenAPI spec generated at', outPath);
  await app.close();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
