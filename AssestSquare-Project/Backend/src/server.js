const env = require('./config/env');
const { connectDB } = require('./config/db');
const app = require('./app');

async function start() {
  await connectDB();
  app.listen(env.port, () => {
    console.log(`API running on http://localhost:${env.port}/api/v1 (payments: ${env.paymentMode})`);
  });
}

start().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
