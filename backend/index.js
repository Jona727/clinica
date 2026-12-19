// Wrapper de arranque para hosting que solo deja configurar un único
// archivo de entrada — se llama index.js a propósito porque el panel de
// Hostinger vuelve a ese nombre por default aunque se intente cambiar.
//
// El build ("npm run build") ya corre "prisma generate" y "tsc" antes de
// llegar acá, así que esto solo necesita aplicar las migraciones
// pendientes contra la base y arrancar el servidor ya compilado.
//
// Importante: el proceso que ejecuta este archivo NO tiene "npx"/"npm" en
// su PATH (aunque el paso de build sí), así que se invoca el binario de
// Prisma por su ruta absoluta dentro de node_modules, con el mismo
// ejecutable de Node que ya está corriendo este script — sin pasar por
// una shell ni depender de ningún PATH.
const { execFileSync } = require('child_process');
const path = require('path');

const prismaCli = path.join(__dirname, 'node_modules', '.bin', 'prisma');
execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], { stdio: 'inherit' });

require('./dist/server.js');
