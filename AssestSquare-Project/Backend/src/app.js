const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const routes = require('./routes');
const { sanitize } = require('./middlewares/security');
const { notFound, errorHandler } = require('./middlewares/error');
const { UPLOAD_DIR } = require('./services/upload.service');

const app = express();
app.set('trust proxy', env.trustProxy);

// cross-origin resource policy lets the frontend display locally uploaded images
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: env.clientUrls, credentials: true }));
app.use(express.json({ limit: '200kb' }));
app.use(sanitize);
app.use('/uploads', express.static(UPLOAD_DIR));

app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
