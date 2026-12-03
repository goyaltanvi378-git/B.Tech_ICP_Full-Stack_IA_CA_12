// Stores a file on Cloudinary when configured, otherwise in ./uploads (development fallback).
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

/** Check the real file content, not only the MIME type sent by the client */
function looksValid(buffer, mime) {
  const head = buffer.subarray(0, 12);
  if (mime === 'image/jpeg') return head[0] === 0xff && head[1] === 0xd8;
  if (mime === 'image/png') return head.subarray(1, 4).toString() === 'PNG';
  if (mime === 'image/webp') return head.subarray(8, 12).toString() === 'WEBP';
  if (mime === 'application/pdf') return head.subarray(0, 4).toString() === '%PDF';
  return false;
}

async function uploadToCloudinary(file) {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'fractional-estate';
  const signature = crypto
    .createHash('sha1')
    .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
    .digest('hex');
  const form = new FormData();
  form.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
  Object.entries({ api_key: apiKey, timestamp, folder, signature }).forEach(([k, v]) => form.append(k, String(v)));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
    method: 'POST',
    body: form,
  });
  if (!response.ok) throw new ApiError(502, 'UPLOAD_FAILED', 'File upload failed');
  const body = await response.json();
  return { url: body.secure_url, publicId: body.public_id, name: file.originalname };
}

async function storeFile(file) {
  if (!looksValid(file.buffer, file.mimetype)) {
    throw ApiError.badRequest('Only valid jpg, png, webp or pdf files are allowed', 'INVALID_FILE');
  }
  if (env.cloudinary.cloudName) return uploadToCloudinary(file);
  const filename = `${crypto.randomUUID()}.${EXTENSIONS[file.mimetype]}`;
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOAD_DIR, filename), file.buffer);
  return { url: `${env.serverUrl}/uploads/${filename}`, publicId: filename, name: file.originalname };
}

module.exports = { storeFile, UPLOAD_DIR, ALLOWED_MIME: Object.keys(EXTENSIONS) };
