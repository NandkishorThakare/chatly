import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

/** Extension -> allowed detected MIME types (verified against file magic bytes). */
export const EXT_RULES = {
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
  gif: ['image/gif'],
  webp: ['image/webp'],
  mp4: ['video/mp4'],
  webm: ['video/webm', 'audio/webm'],
  mov: ['video/quicktime'],
  mp3: ['audio/mpeg'],
  wav: ['audio/wav', 'audio/x-wav', 'audio/wave'],
  ogg: ['audio/ogg', 'video/ogg'],
  m4a: ['audio/mp4', 'audio/x-m4a'],
  pdf: ['application/pdf'],
  doc: ['application/x-ole-storage', 'application/msword', 'application/cdfv2'],
  docx: ['application/zip', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xls: ['application/x-ole-storage', 'application/vnd.ms-excel', 'application/cdfv2'],
  xlsx: ['application/zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ppt: ['application/x-ole-storage', 'application/vnd.ms-powerpoint', 'application/cdfv2'],
  pptx: ['application/zip', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  zip: ['application/zip', 'application/x-zip-compressed'],
  txt: ['text/plain', undefined],
  csv: ['text/csv', 'text/plain', undefined],
};

export const EXT_KIND = {
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  gif: 'image',
  webp: 'image',
  mp4: 'video',
  webm: 'video',
  mov: 'video',
  mp3: 'audio',
  wav: 'audio',
  ogg: 'audio',
  m4a: 'audio',
};

export const extOf = (filename = '') => path.extname(filename).slice(1).toLowerCase();

export const allowedExtensions = Object.keys(EXT_RULES);

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    const ext = extOf(file.originalname);
    if (!EXT_RULES[ext]) {
      return cb(
        new ApiError(
          400,
          `Unsupported file type${ext ? ` ".${ext}"` : ''}. You can share images (JPG, PNG, GIF, WebP), videos (MP4, WebM, MOV), audio (MP3, WAV, OGG, M4A), PDF, Word, Excel, PowerPoint, TXT, CSV and ZIP files.`
        )
      );
    }
    cb(null, true);
  },
});

/** Removes path components and control characters from an uploaded file name. */
export function sanitizeFileName(name = 'file') {
  const base = path.basename(String(name)).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (base || 'file').slice(0, 200);
}
