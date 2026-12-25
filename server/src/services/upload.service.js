import { fileTypeFromBuffer } from 'file-type';
import { ApiError } from '../utils/ApiError.js';
import { EXT_RULES, EXT_KIND, extOf, sanitizeFileName } from '../middleware/upload.js';
import { uploadBuffer } from './storage.service.js';

const TEXT_FALLBACK = { txt: 'text/plain', csv: 'text/csv' };

/**
 * Validates an uploaded file using both its extension and real content
 * (magic bytes), then stores it. Returns metadata ready to attach to a message.
 */
export async function validateAndStoreFile(file, { folder = 'chat', imagesOnly = false } = {}) {
  if (!file || !file.buffer) throw new ApiError(400, 'No file was uploaded');

  const ext = extOf(file.originalname);
  const allowed = EXT_RULES[ext];
  if (!allowed) throw new ApiError(400, 'This file type is not allowed');

  const kind = EXT_KIND[ext] || 'file';
  if (imagesOnly && kind !== 'image') {
    throw new ApiError(400, 'Please choose an image file (JPG, PNG, GIF or WebP)');
  }

  const detected = await fileTypeFromBuffer(file.buffer);
  const detectedMime = detected?.mime;
  if (!allowed.includes(detectedMime)) {
    throw new ApiError(400, 'The file content does not match its extension. Please upload a valid file.');
  }

  const stored = await uploadBuffer(file.buffer, { folder, ext, kind });
  const messageType =
    kind === 'image' ? 'image' : kind === 'video' ? (detectedMime === 'audio/webm' ? 'audio' : 'video') : kind === 'audio' ? 'audio' : 'file';

  return {
    url: stored.url,
    publicId: stored.publicId,
    name: sanitizeFileName(file.originalname),
    size: file.size,
    mimeType: detectedMime || TEXT_FALLBACK[ext] || 'application/octet-stream',
    kind,
    ext,
    messageType,
  };
}
