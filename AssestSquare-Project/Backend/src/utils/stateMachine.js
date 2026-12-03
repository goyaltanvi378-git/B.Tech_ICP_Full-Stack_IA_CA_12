const ApiError = require('./ApiError');
const { TRANSITIONS } = require('./constants');

const canTransition = (from, to) => (TRANSITIONS[from] || []).includes(to);

function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw ApiError.conflict(`Cannot move property from ${from} to ${to}`, 'ILLEGAL_TRANSITION');
  }
}

module.exports = { canTransition, assertTransition };
