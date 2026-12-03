const mongoose = require('mongoose');

/**
 * Run `work(session)` inside a MongoDB transaction: everything commits or nothing does.
 * The driver retries automatically on write conflicts, so `work` must be safe to re-run.
 * Note: do not run queries in parallel (Promise.all) on the same session.
 */
async function withTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = { withTransaction };
