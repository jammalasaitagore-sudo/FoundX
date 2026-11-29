import multer from 'multer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Images are held in memory (max MAX_UPLOAD_MB) and pushed straight to
 * Supabase Storage, so nothing is written to the server's disk - which
 * matters on Render, where the filesystem is ephemeral.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.maxUploadMb * 1024 * 1024,
    files: 1,
    fields: 25,
  },
  fileFilter(_req, file, callback) {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      return callback(
        ApiError.badRequest(
          `Unsupported image type "${file.mimetype}". Use JPEG, PNG or WebP.`,
        ),
      );
    }
    callback(null, true);
  },
});

/** Accepts one optional file in the `image` field; JSON bodies pass through untouched. */
export const singleImage = upload.single('image');
