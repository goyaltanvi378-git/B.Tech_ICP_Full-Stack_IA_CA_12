/** "Aman Sharma" -> "A. S." */
const maskName = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => `${part[0].toUpperCase()}.`)
    .join(' ');

module.exports = { maskName };
