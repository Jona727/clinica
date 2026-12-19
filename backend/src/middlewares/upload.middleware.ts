import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

// Nombre de archivo final: UUID + extensión fija según el mimetype validado.
// Se ignora por completo el nombre original (podría traer "../" u otros
// caracteres pensados para escribir fuera de la carpeta de uploads).
const EXTENSION_POR_MIMETYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'application/pdf': '.pdf'
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const extension = EXTENSION_POR_MIMETYPE[file.mimetype] || '';
    cb(null, `${crypto.randomUUID()}${extension}`);
  }
});

const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedMimeTypes = Object.keys(EXTENSION_POR_MIMETYPE);
  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Tipo de archivo no permitido. Solo se aceptan imagenes JPG/PNG y documentos PDF.'));
  }
};

export const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter
});

