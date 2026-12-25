import { validateAndStoreFile } from '../services/upload.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** POST /api/uploads — validates and stores a single attachment (multipart field "file"). */
export const uploadFile = asyncHandler(async (req, res) => {
  const file = await validateAndStoreFile(req.file, { folder: 'chat' });
  res.status(201).json({ file });
});
