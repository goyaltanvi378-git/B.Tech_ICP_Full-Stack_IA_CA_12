const total = (rows, field) => rows.reduce((sum, r) => sum + (r[field] || 0), 0);

/** Group rows by month: [{ month: 'YYYY-MM', amount }] (ready for Recharts) */
function monthlySeries(rows, field) {
  const months = new Map();
  for (const row of rows) {
    const month = row.createdAt.toISOString().slice(0, 7);
    months.set(month, (months.get(month) || 0) + row[field]);
  }
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, amount]) => ({ month, amount }));
}

module.exports = { total, monthlySeries };
