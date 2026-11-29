import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { authenticate } from '../middleware/auth.middleware';
import { sendSuccess } from '../utils/response';
import { AppError } from '../utils/errors';
import { env } from '../config/env';

export const UPLOAD_DIR = path.resolve(__dirname, '../..', env.UPLOAD_DIR);
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED: Record<string, string> = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/heic': '.heic', 'application/pdf': '.pdf',
};
const BY_EXT: Record<string, string> = { '.jpg': '.jpg', '.jpeg': '.jpg', '.png': '.png', '.webp': '.webp', '.heic': '.heic', '.pdf': '.pdf' };

/** Some clients (and React Native on Android) send application/octet-stream; fall back to the file extension. */
const extFor = (file: Express.Multer.File) =>
  ALLOWED[file.mimetype] ?? (file.mimetype === 'application/octet-stream' ? BY_EXT[path.extname(file.originalname).toLowerCase()] : undefined);

// Random names (not user-supplied) so files can't overwrite each other or be guessed.
// Local disk for development; swap for S3 in production.
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${crypto.randomBytes(16).toString('hex')}${extFor(file) ?? ''}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (extFor(file)) cb(null, true);
    else cb(new AppError('Only JPG, PNG, WEBP, HEIC images or PDF files are allowed', 400, 'VALIDATION_ERROR'));
  },
});

const router = Router();

router.post('/', authenticate, (req: Request, res: Response, next: NextFunction) => {
  upload.single('file')(req, res, (err: any) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') return next(new AppError('File must be 5 MB or smaller', 400, 'VALIDATION_ERROR'));
      return next(err);
    }
    if (!req.file) return next(new AppError('Attach a file in the "file" field', 400, 'VALIDATION_ERROR'));
    const url = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    return sendSuccess(res, { url, path: `/uploads/${req.file.filename}`, size: req.file.size, mime: req.file.mimetype }, 'Uploaded', 201);
  });
});

export default router;
