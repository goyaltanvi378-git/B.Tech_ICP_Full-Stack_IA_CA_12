const multer = require('multer');
const ApiError = require('../utils/ApiError');
const { ALLOWED_MIME } = require('../services/upload.service');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) =>
    ALLOWED_MIME.includes(file.mimetype)
      ? cb(null, true)
      : cb(ApiError.badRequest('Only jpg, png, webp or pdf files are allowed', 'INVALID_FILE')),
});

module.exports = upload;
