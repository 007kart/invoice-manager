import { formatCompact, niceMax, ticks } from "@/lib/chart";
import { formatMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

const W = 720;
const H = 260;
const PAD = { top: 12, right: 8, bottom: 28, left: 44 };

/** Revenue and approved expenses for each month, as paired bars. The selected month is highlighted. */
export function MonthChart({ series, currency, selected }) {
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const max = niceMax(Math.max(1, ...series.flatMap((m) => [m.revenueMinor, m.expensesMinor])));
  const y = (value) => PAD.top + plotH - (value / max) * plotH;
  const slot = plotW / series.length;
  const barW = Math.min(14, slot / 2 - 3);

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="chart-title chart-desc" className="h-auto w-full">
        <title id="chart-title">Revenue and expenses by month</title>
        <desc id="chart-desc">
          Paired bars for the last {series.length} months. The full figures are in the table below the chart.
        </desc>
        {ticks(max).map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth="1" />
            <text x={PAD.left - 6} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill="#64748b">
              {formatCompact(t, currency)}
            </text>
          </g>
        ))}
        {series.map((m, i) => {
          const center = PAD.left + slot * i + slot / 2;
          const active = m.month === selected;
          return (
            <g key={m.month} opacity={active ? 1 : 0.7}>
              <rect x={center - barW - 1} y={y(m.revenueMinor)} width={barW} height={Math.max(0, PAD.top + plotH - y(m.revenueMinor))} rx="2" fill="#0f766e" />
              <rect x={center + 1} y={y(m.expensesMinor)} width={barW} height={Math.max(0, PAD.top + plotH - y(m.expensesMinor))} rx="2" fill="#d97706" />
              <text x={center} y={H - 9} textAnchor="middle" fontSize="10" fontWeight={active ? 700 : 400} fill={active ? "#0f172a" : "#64748b"}>
                {formatMonth(m.month).split(" ")[0]}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm bg-teal-700" /> Revenue (invoiced)
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-600" /> Approved expenses
        </span>
      </figcaption>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-slate-600">Show the figures as a table</summary>
        <table className="mt-2 w-full text-left text-sm">
          <thead>
            <tr className="text-slate-500">
              <th className="py-1 font-medium">Month</th>
              <th className="py-1 text-right font-medium">Revenue</th>
              <th className="py-1 text-right font-medium">Expenses</th>
              <th className="py-1 text-right font-medium">Net</th>
            </tr>
          </thead>
          <tbody>
            {series.map((m) => (
              <tr key={m.month} className="border-t border-slate-100">
                <td className="py-1">{formatMonth(m.month)}</td>
                <td className="py-1 text-right tabular-nums">{formatMoney(m.revenueMinor, currency)}</td>
                <td className="py-1 text-right tabular-nums">{formatMoney(m.expensesMinor, currency)}</td>
                <td className="py-1 text-right tabular-nums">{formatMoney(m.netMinor, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
