// Wrapper de arranque para hosting que solo deja configurar un único
// archivo de entrada (sin comando de build propio, ni forma de encadenar
// comandos como en Docker/Render) — se llama index.js a propósito porque
// el panel de Hostinger vuelve a ese nombre por default aunque se intente
// cambiar. Genera el cliente de Prisma, compila TypeScript, aplica las
// migraciones pendientes, y recién ahí levanta el servidor — todo en un
// solo paso, sin depender de nada más del panel.
const { execSync } = require('child_process');

execSync('npx prisma generate', { stdio: 'inherit' });
execSync('npx tsc', { stdio: 'inherit' });
execSync('npx prisma migrate deploy', { stdio: 'inherit' });

require('./dist/server.js');
