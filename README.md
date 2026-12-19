# Sistema de Gestión Clínica

Aplicación web para la gestión de un consultorio/centro de salud: turnos, pacientes, historias clínicas y pagos, con control de acceso por roles.

Nació como una solución a medida para una profesional en particular, pensada desde el modelo de datos para poder crecer más adelante a un centro médico con varios profesionales y personal de recepción.

## Funcionalidades

- **Autenticación y roles**: Administrador, Profesional y Recepción, cada uno con permisos distintos.
- **Turnos**: agenda semanal/diaria/mensual, cambio de estado (programado, confirmado, en espera, finalizado, cancelado, etc.) y validaciones de horario.
- **Pacientes**: alta, edición, búsqueda y ficha con historial.
- **Historias Clínicas**: notas de evolución por consulta, con adjuntos y firma digital.
- **Pagos y Caja**: registro de cobros vinculados a turnos, con protección contra pagos duplicados o inconsistentes.
- **Equipo**: el Administrador puede dar de alta, editar y desactivar profesionales y personal de recepción.
- **Auditoría**: queda registro de las acciones importantes que hace cada usuario.

## Tecnologías

- **Backend**: Node.js, Express, Prisma (PostgreSQL), JWT.
- **Frontend**: React, Vite, TypeScript, Tailwind CSS, React Query.

## Estructura del repositorio

```
backend/    API REST (Express + Prisma)
frontend/   Aplicación web (React + Vite)
```

## Cómo levantar el proyecto en tu máquina

### Requisitos

- Node.js 20 o superior
- PostgreSQL corriendo localmente (o accesible por red)

### 1. Backend

```bash
cd backend
npm install
```

Crear un archivo `.env` dentro de `backend/` con:

```
DATABASE_URL="postgresql://usuario:password@localhost:5432/clinica_db?schema=public"
JWT_SECRET="una-clave-secreta-larga-y-unica"
PORT=3000
```

Crear la base de datos y aplicar el esquema:

```bash
npx prisma migrate dev
npx tsx prisma/seed.ts   # crea un centro médico y un usuario administrador de prueba
```

Levantar el servidor:

```bash
npm run dev
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Por defecto el frontend corre en `http://localhost:5173` y espera a la API en `http://localhost:3000/api`.

### Usuario de prueba (después de correr el seed)

El seed (`prisma/seed.ts`) crea un usuario administrador con usuario `psicologa` y una contraseña fija definida en ese mismo archivo, pensada solo para probar el sistema en tu máquina.

⚠️ **Importante**: si corriste el seed contra una base accesible desde internet (cualquier entorno de producción, incluida una demo), esa contraseña queda activa y real. Cambiala apenas puedas entrando como esa cuenta → **Equipo** → editar tu usuario → cargar una **Nueva Contraseña** — y no la publiques en ningún lado (ni en este README, ni en un repo público).

## Despliegue en producción

**Despliegue actual en vivo:** `https://clinica.jonaramdev.com`, con el método de la Opción B (Hostinger + Neon). Cualquier cambio en la rama `main` de `https://github.com/Jona727/clinica` se redespliega volviendo a correr el build desde el panel de Hostinger (no hace falta subir nada a mano).

### Opción A: VPS propio con Docker

Todo el proyecto (backend, base de datos y frontend) corre junto en un mismo servidor, con `docker-compose.yml`. Sin límites de tiempo de inactividad, con disco persistente de verdad (los adjuntos de Historias Clínicas no se pierden).

**Qué VPS elegir** (precios de referencia, confirmar al momento de contratar):
- **Hetzner Cloud** — la mejor relación precio/recursos del mercado, desde ~€5.49/mes (CX23: 2 vCPU, 4GB RAM). Es la opción más económica para lo que este proyecto necesita.
- **Hostinger VPS** — si preferís mantener todo en una sola cuenta/facturación ya que sos cliente de Hostinger. Sus planes de VPS (no confundir con el hosting compartido) sí corren Node.js sin restricciones.
- **DigitalOcean** — desde $4/mes, muy buena documentación y tutoriales para quien recién empieza con VPS.

Cualquiera alcanza de sobra para el uso de un consultorio: el plan más chico de cualquiera de los tres sirve. El mismo VPS puede alojar varios proyectos a la vez (ver más abajo), así que no hace falta contratar uno nuevo por cada proyecto futuro.

#### El proxy compartido (`deploy/proxy/`)

Este proyecto está pensado para convivir con otros en el mismo VPS. Por eso el `docker-compose.yml` **no** expone el puerto 80 directamente — en su lugar, hay un [Caddy](https://caddyfile.com/) compartido que es el único que escucha los puertos 80/443 de todo el servidor, y reparte el tráfico a cada proyecto según el dominio con el que entraron. Caddy además consigue y renueva el certificado HTTPS de cada dominio automáticamente, sin configuración extra.

`deploy/proxy/` **no es parte de este proyecto** — es infraestructura del VPS. Se instala **una sola vez por servidor**, en una carpeta aparte (no dentro del clone de ningún repo), por ejemplo `/opt/proxy`.

**Primera vez en un VPS nuevo (una sola vez, sirve para todos los proyectos futuros):**

1. Instalar Docker: seguir la [guía oficial](https://docs.docker.com/engine/install/ubuntu/) (o el instalador rápido: `curl -fsSL https://get.docker.com | sh`).
2. Copiar la carpeta `deploy/proxy/` del repo a `/opt/proxy` en el VPS (o clonar el repo y copiarla de ahí).
3. En `/opt/proxy/Caddyfile`, cambiar `clinica.tudominio.com` por tu dominio o subdominio real.
4. `cd /opt/proxy && docker compose up -d`. Esto crea la red compartida `proxy-net` y deja a Caddy escuchando los puertos 80/443.

**Primera vez con este proyecto (clinica):**

1. Clonar el repo en el VPS: `git clone <url-del-repo> && cd clinica`.
2. Copiar `.env.example` a `.env` en la raíz y completar `DB_PASSWORD` y `JWT_SECRET` con valores propios (`openssl rand -base64 48` genera uno bueno para el segundo).
3. Levantar todo: `docker compose up -d --build`. El servicio `web` se conecta solo a la red `proxy-net` (tiene que existir de antes, por eso el paso anterior va primero) con el nombre fijo `clinica-web`, que es al que ya apunta el Caddyfile.
4. Cargar los datos iniciales (**solo la primera vez**): `docker compose exec backend npx tsx prisma/seed.ts`. Después, entrar con el usuario de prueba (ver sección de arriba) y **cambiar esa contraseña de inmediato**, antes de compartir la URL con nadie.
5. Apuntar el DNS del dominio/subdominio (registro tipo A) a la IP del VPS. En un par de minutos, Caddy ya sirve el sitio con HTTPS solo.

**Para sumar un proyecto nuevo más adelante:** en su propio `docker-compose.yml`, seguir el mismo patrón que el de este repo — el servicio "puerta de entrada" (el que sirve el frontend) sin `ports:`, con `container_name` propio y único, conectado a la red externa `proxy-net`. Después, agregar un bloque nuevo en `/opt/proxy/Caddyfile` con su dominio apuntando a ese nombre, y `docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile` (no hace falta reiniciar nada).

**Aislamiento:** el backend y la base de datos de cada proyecto **no** se conectan a `proxy-net` — solo el contenedor `web`. Ni el proxy compartido ni otros proyectos del mismo VPS pueden alcanzarlos directamente.

**Después de la primera vez:** para actualizar tras un cambio en el código, en el VPS: `git pull && docker compose up -d --build`. Las migraciones de Prisma se aplican solas en cada arranque del backend.

Se probó localmente la arquitectura completa (proxy compartido + los tres contenedores del proyecto, con login de punta a punta pasando por Caddy, y confirmando que el backend y la base no son alcanzables desde la red del proxy) antes de dejarlo documentado acá.

### Opción B: Hostinger (hosting compartido, Web App de Node.js) + Neon (base de datos) — método actualmente en producción

El backend sirve también el frontend ya compilado desde el mismo origen (no hace falta un segundo subdominio ni configurar CORS). La base de datos vive en Neon porque **PostgreSQL no está disponible en hosting compartido/Cloud de Hostinger, solo en sus planes VPS** — por eso es un esquema híbrido.

Requiere un plan Hostinger que soporte "Web Apps" de Node.js (Premium o superior).

1. **Base de datos en Neon:** cuenta gratis en [neon.com](https://neon.com) (sin tarjeta), crear un proyecto, copiar la *connection string* (`DATABASE_URL`).
2. **Compilar el frontend como parte del backend:** antes de desplegar, correr en la raíz del repo `npm run build:frontend` — compila `frontend/` y copia el resultado a `backend/public/`, que es lo que Express sirve como archivos estáticos (con fallback de SPA para las rutas de React Router). Hace falta commitear esa carpeta `backend/public/` porque Hostinger solo construye el directorio `backend/`.
3. **Crear el sitio en hPanel:** Sitios web → Crear sitio → **Web App** (no PHP/WordPress) → elegir dominio o subdominio propio (un subdominio se crea como sitio aparte, no como subcarpeta) → Implementar desde **"URL del repositorio público"** (`https://github.com/Jona727/clinica`, rama `main`) — evita necesitar login de GitHub.
4. **Configuración de build:**
   - Directorio root: `backend`
   - Comando de compilación: lo que ofrezca el desplegable (lee los scripts del `package.json` de la raíz del repo, no el de `backend/`, aunque el directorio root esté en `backend`) — con el `build` agregado en el `package.json` raíz alcanza.
   - Archivo de entrada: `index.js` (el campo tiende a resetearse a este valor igual, así que el entry point del backend se llama así directamente)
   - Variables de entorno: `DATABASE_URL` (Neon), `JWT_SECRET` (una clave larga, por ejemplo con `openssl rand -base64 48`), `ANTHROPIC_API_KEY` (opcional, solo si se usa el asistente de IA)
5. Cargar los datos iniciales una sola vez por SSH (los datos de acceso están en hPanel → Avanzado → Acceso SSH): `cd` hasta la carpeta `nodejs` dentro de `~/domains/<tudominio>/hbuilds/current/` y correr `node node_modules/.bin/tsx prisma/seed.ts`. Después, entrar con el usuario de prueba (ver sección de arriba) y **cambiar esa contraseña de inmediato**, antes de compartir la URL con nadie.

Después del primer despliegue, cada vez que haya cambios en `main` hay que volver a correr el build desde el panel de Hostinger (no es automático como en Render).

**Nota técnica:** el proceso en runtime de Hostinger no tiene `npx`/`npm` en el `PATH`, aunque el paso de build sí. Por eso `backend/index.js` ejecuta los binarios de Prisma con rutas absolutas (`execFileSync(process.execPath, [...])`) en vez de `npx`, para no depender del `PATH` del shell.

#### Alternativa ya retirada: Render + Neon

Se usó Render (backend + frontend, con `render.yaml`) como alternativa gratuita antes de migrar a Hostinger. Quedó retirada porque el plan gratuito de Render "duerme" con la inactividad y no tiene disco persistente (los adjuntos de Historias Clínicas se perderían en cada redeploy). El archivo `render.yaml` se mantiene en el repo por si en algún momento hiciera falta volver a usarlo, pero no es el método recomendado.
