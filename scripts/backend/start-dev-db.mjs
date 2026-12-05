// Levanta la base de desarrollo del backend (PostgreSQL de compose.dev.yml) y espera a que esté sana.
// La usan scripts/start-with-backend.ps1 (npm start) y playwright.config.ts antes de `dotnet run`.
// Uso: node scripts/backend/start-dev-db.mjs [ruta-del-backend]
// Sin ruta, usa ABA_BACKEND_PATH o el repo hermano ../a.b.a-back.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendPath = path.resolve(
  process.argv[2] ?? process.env.ABA_BACKEND_PATH ?? path.join(here, '..', '..', '..', 'a.b.a-back')
);
const composeFile = path.join(backendPath, 'compose.dev.yml');

if (!existsSync(composeFile)) {
  console.error(`No se encontró ${composeFile}. Revisa la ruta del backend (ABA_BACKEND_PATH).`);
  process.exit(1);
}

const docker = spawnSync('docker', ['info'], { stdio: 'ignore' });
if (docker.error || docker.status !== 0) {
  console.error(
    'Docker no está abierto. Abre Docker Desktop y vuelve a intentar: el backend guarda sus datos en ' +
      'el PostgreSQL de compose.dev.yml.'
  );
  process.exit(1);
}

const up = spawnSync('docker', ['compose', '-f', composeFile, 'up', '-d', '--wait'], { stdio: 'inherit' });
process.exit(up.status ?? 1);
