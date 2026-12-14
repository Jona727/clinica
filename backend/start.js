// Wrapper de arranque para hosting que ejecuta un único archivo de entrada
// (sin forma de encadenar comandos como en Docker/Render). Aplica las
// migraciones pendientes de Prisma antes de levantar el servidor compilado.
const { execSync } = require('child_process');

execSync('npx prisma migrate deploy', { stdio: 'inherit' });

require('./dist/server.js');
