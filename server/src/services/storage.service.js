import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

let cloudinaryReady = false;

function useCloudinary() {
  if (env.storageDriver !== 'cloudinary') return false;
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new ApiError(500, 'Image storage is not configured on the server');
  }
  if (!cloudinaryReady) {
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
    cloudinaryReady = true;
  }
  return true;
}

const safeFolder = (folder) => (/^[a-z0-9_-]{1,32}$/i.test(String(folder)) ? String(folder) : 'chat');

/**
 * Stores an uploaded buffer either in Cloudinary (production) or on local disk
 * (default for development). Returns a URL and a storage identifier.
 */
export async function uploadBuffer(buffer, { folder = 'chat', ext = 'bin', kind = 'file' } = {}) {
  const dirName = safeFolder(folder);

  if (useCloudinary()) {
    const resourceType = kind === 'image' ? 'image' : kind === 'video' || kind === 'audio' ? 'video' : 'raw';
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: `chatly/${dirName}`, resource_type: resourceType, unique_filename: true, overwrite: false },
        (error, result) => {
          if (error || !result) return reject(new ApiError(502, 'Upload failed. Please try again.'));
          resolve({ url: result.secure_url, publicId: result.public_id });
        }
      );
      stream.end(buffer);
    });
  }

  const dir = path.join(env.uploadDir, dirName);
  await fs.mkdir(dir, { recursive: true });
  const fileName = `${Date.now().toString(36)}-${crypto.randomUUID()}.${ext}`;
  await fs.writeFile(path.join(dir, fileName), buffer, { mode: 0o640 });
  return { url: `/uploads/${dirName}/${fileName}`, publicId: `local:${dirName}/${fileName}` };
}
