import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';

// Configurar variables de entorno
dotenv.config();

const app = express();

// Hostinger (y Render) corren la app detrás de un proxy inverso: sin esto,
// req.ip devuelve la IP interna del proxy en vez de la del usuario real,
// lo que rompe tanto el rate limiting por IP como la IP guardada en
// AuditoriaLog.
app.set('trust proxy', 1);

// Middlewares
// Frontend y backend viven en el mismo origen en producción (el backend
// sirve el build del frontend), así que no hace falta CORS abierto. Si se
// configura FRONTEND_URL (por ejemplo para desarrollo con Vite en otro
// puerto, o un frontend en otro dominio), se restringe a ese origen.
app.use(cors(process.env.FRONTEND_URL ? { origin: process.env.FRONTEND_URL } : undefined));
app.use(express.json());
// Los adjuntos de historias clínicas son confidenciales: se sirven solo vía
// /api/historias-clinicas/adjuntos/:filename (requiere login y respeta las
// mismas reglas de confidencialidad que el resto de la historia clínica).

// Rutas (placeholder)
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'API funcionando correctamente.' });
});

import authRoutes from './routes/auth.routes';
import pacientesRoutes from './routes/pacientes.routes';

// app.use('/api/auth', authRoutes);
// app.use('/api/pacientes', pacientesRoutes);
import profesionalesRoutes from './routes/profesionales.routes';
import turnosRoutes from './routes/turnos.routes';
import hcRoutes from './routes/historiasClinicas.routes';
import pagosRoutes from './routes/pagos.routes';
import usuariosRoutes from './routes/usuarios.routes';
import auditoriaRoutes from './routes/auditoria.routes';
import derivacionesRoutes from './routes/derivaciones.routes';
import asistenteRoutes from './routes/asistente.routes';

app.use('/api/auth', authRoutes);
app.use('/api/pacientes', pacientesRoutes);
app.use('/api/profesionales', profesionalesRoutes);
app.use('/api/turnos', turnosRoutes);
app.use('/api/historias-clinicas', hcRoutes);
app.use('/api/pagos', pagosRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/auditoria', auditoriaRoutes);
app.use('/api/derivaciones', derivacionesRoutes);
app.use('/api/asistente', asistenteRoutes);

// Sirve el build del frontend (React/Vite) desde el mismo backend, para no
// necesitar un segundo subdominio ni configurar CORS entre dos orígenes.
// Se arma con "npm run build:frontend" (ver package.json) y se commitea
// el resultado — en este hosting no hay forma de compilar el frontend por
// separado durante el deploy, así que se compila una vez acá y se sube ya
// compilado.
const frontendPublicPath = path.join(__dirname, '../public');
app.use(express.static(frontendPublicPath));
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(frontendPublicPath, 'index.html'));
});

export default app;
