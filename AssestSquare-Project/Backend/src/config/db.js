const mongoose = require('mongoose');
const env = require('./env');

async function connectDB() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri);

  // Money operations use multi-document transactions, which need a replica set.
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') {
    throw new Error('MongoDB must run as a replica set (use Atlas or `docker compose up -d`). See README.');
  }

  // Build collections and unique indexes before serving requests.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

module.exports = { connectDB };
