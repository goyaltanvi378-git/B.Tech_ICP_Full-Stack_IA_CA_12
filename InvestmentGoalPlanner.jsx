import { useMemo, useState } from 'react';
import { Calculator, Target } from 'lucide-react';

const currency = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);

/**
 * InvestmentGoalPlanner
 *
 * Standalone planning calculator. It does not place orders or promise returns.
 * Example: <InvestmentGoalPlanner />
 */
export default function InvestmentGoalPlanner() {
  const [goal, setGoal] = useState('1000000');
  const [monthly, setMonthly] = useState('10000');
  const [annualRate, setAnnualRate] = useState('8');
  const [years, setYears] = useState('5');

  const result = useMemo(() => {
    const target = Math.max(0, Number(goal) || 0);
    const contribution = Math.max(0, Number(monthly) || 0);
    const rate = Math.max(0, Number(annualRate) || 0) / 1200;
    const months = Math.max(0, Math.min(100, Number(years) || 0)) * 12;

    if (!months || !contribution) {
      return { invested: contribution * months, estimated: contribution * months, gap: target };
    }

    const invested = contribution * months;
    const estimated = rate === 0
      ? invested
      : contribution * ((Math.pow(1 + rate, months) - 1) / rate) * (1 + rate);
    return {
      invested,
      estimated,
      gap: Math.max(0, target - estimated),
    };
  }, [goal, monthly, annualRate, years]);

  const progress = Number(goal) > 0
    ? Math.min(100, (result.estimated / Number(goal)) * 100)
    : 0;

  const fields = [
    {
      label: 'Target amount',
      value: goal,
      setValue: setGoal,
      min: 1,
      step: 10000,
      suffix: 'INR',
    },
    {
      label: 'Monthly contribution',
      value: monthly,
      setValue: setMonthly,
      min: 0,
      step: 500,
      suffix: 'INR / month',
    },
    {
      label: 'Illustrative annual return',
      value: annualRate,
      setValue: setAnnualRate,
      min: 0,
      max: 30,
      step: 0.5,
      suffix: '%',
    },
    {
      label: 'Time horizon',
      value: years,
      setValue: setYears,
      min: 1,
      max: 40,
      step: 1,
      suffix: 'years',
    },
  ];

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-amber-50 p-3 text-gold-dark">
          <Calculator size={21} />
        </span>
        <div>
          <h2 className="text-xl font-bold text-navy">Investment goal planner</h2>
          <p className="mt-1 text-sm text-muted">
            Explore how regular contributions could build toward a target.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((field) => (
            <label key={field.label} className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                {field.label}
              </span>
              <div className="relative">
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  value={field.value}
                  onChange={(event) => field.setValue(event.target.value)}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2.5 pr-24 text-sm text-navy outline-none transition focus:border-gold focus:ring-2 focus:ring-amber-100"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">
                  {field.suffix}
                </span>
              </div>
            </label>
          ))}
        </div>

        <div className="rounded-xl bg-slate-50 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-navy">
            <Target size={17} /> Projection
          </div>
          <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted">
            Estimated future value
          </p>
          <p className="mt-1 text-2xl font-bold text-navy">{currency(result.estimated)}</p>

          <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-gold transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted">
            <span>{progress.toFixed(0)}% of target</span>
            <span>Target: {currency(Number(goal) || 0)}</span>
          </div>

          <div className="mt-5 space-y-3 border-t border-slate-200 pt-4 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted">Total contributions</span>
              <strong className="text-navy">{currency(result.invested)}</strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted">Potential shortfall</span>
              <strong className="text-navy">{currency(result.gap)}</strong>
            </div>
          </div>
        </div>
      </div>

      <p className="mt-5 text-xs leading-5 text-muted">
        Illustrative calculation only, using monthly contributions and a constant assumed
        return. Actual property investments can perform differently, returns are not guaranteed,
        and fees, taxes, liquidity and market risk are not included.
      </p>
    </section>
  );
}
