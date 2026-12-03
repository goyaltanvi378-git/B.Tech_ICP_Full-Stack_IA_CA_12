import { useMemo, useState } from 'react';
import { ArrowDownUp, Check, Plus, X } from 'lucide-react';

/**
 * PropertyComparison
 *
 * Drop this component into a page and pass the properties to compare:
 * <PropertyComparison properties={properties} />
 *
 * Expected property fields: _id/id, name/title, location, pricePerShare,
 * minimumInvestment, expectedAnnualReturn, rentalYield, tenure, riskLevel.
 */
const money = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const percent = (value) =>
  value === undefined || value === null || value === ''
    ? '—'
    : `${Number(value).toFixed(1)}%`;

export default function PropertyComparison({ properties = [] }) {
  const [selectedIds, setSelectedIds] = useState([]);

  const available = useMemo(
    () => properties.filter((property) => property && (property._id || property.id)),
    [properties]
  );

  const selected = available.filter((property) =>
    selectedIds.includes(String(property._id || property.id))
  );

  const toggleProperty = (property) => {
    const id = String(property._id || property.id);
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length < 3
          ? [...current, id]
          : current
    );
  };

  const rows = [
    ['Location', (p) => p.location || p.city || '—'],
    ['Minimum investment', (p) => money(p.minimumInvestment)],
    ['Price per share', (p) => money(p.pricePerShare)],
    ['Expected annual return', (p) => percent(p.expectedAnnualReturn)],
    ['Rental yield', (p) => percent(p.rentalYield)],
    ['Investment tenure', (p) => p.tenure ? `${p.tenure} years` : '—'],
    ['Risk level', (p) => p.riskLevel || '—'],
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy">Compare properties</h2>
          <p className="mt-1 text-sm text-muted">
            Select up to three properties to compare their key details.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
          {selected.length}/3 selected
        </span>
      </div>

      {available.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
          Property data will appear here when you pass a properties array.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {available.map((property) => {
            const id = String(property._id || property.id);
            const active = selectedIds.includes(id);
            const disabled = !active && selected.length >= 3;
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => toggleProperty(property)}
                className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${
                  active
                    ? 'border-gold bg-amber-50/60'
                    : 'border-line bg-white hover:border-slate-300'
                } ${disabled ? 'cursor-not-allowed opacity-45' : ''}`}
              >
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                  active ? 'border-gold bg-gold text-white' : 'border-slate-300 text-transparent'
                }`}>
                  {active ? <Check size={13} /> : <Plus size={13} />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-navy">
                    {property.name || property.title || 'Untitled property'}
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted">
                    {property.location || property.city || 'Location not provided'}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {selected.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-navy">
              <ArrowDownUp size={16} /> Comparison
            </div>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-semibold text-muted hover:text-navy"
            >
              Clear all
            </button>
          </div>
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="w-40 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted">
                  Feature
                </th>
                {selected.map((property) => (
                  <th key={property._id || property.id} className="px-4 py-3 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-navy">
                        {property.name || property.title || 'Property'}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${property.name || property.title || 'property'}`}
                        onClick={() => toggleProperty(property)}
                        className="text-muted hover:text-red-600"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, getValue]) => (
                <tr key={label} className="border-b border-line last:border-0">
                  <th className="px-4 py-3 text-xs font-medium text-muted">{label}</th>
                  {selected.map((property) => (
                    <td key={property._id || property.id} className="px-4 py-3 font-medium text-navy">
                      {getValue(property)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-3 text-xs text-muted">
            Returns and yields are estimates supplied by the property data. They are not guaranteed.
          </p>
        </div>
      )}
    </section>
  );
}
