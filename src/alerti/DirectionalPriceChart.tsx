import { useMemo } from "react";
import { Icon } from "../components/Icon";

type Observation = {
  price: string | number | null;
  currency: string | null;
  in_stock: boolean | null;
  observed_at: string;
};

function formatPrice(value: number, currency: string | null) {
  if (currency && /^[A-Z]{3}$/.test(currency)) {
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(value); }
    catch { /* Use a neutral number if the currency code is unsupported. */ }
  }
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export default function DirectionalPriceChart({ observations, currency }: { observations: Observation[]; currency: string | null }) {
  const points = useMemo(() => observations
    .filter(item => item.price !== null && Number.isFinite(Number(item.price)))
    .map(item => ({ time: new Date(item.observed_at).getTime(), price: Number(item.price) }))
    .filter(item => Number.isFinite(item.time))
    .sort((a, b) => a.time - b.time), [observations]);

  if (!points.length) return <div className="alerti-price-chart__empty"><Icon name="chart" size={22} /><span>No price observations in this period.</span><small>Price history appears after successful monitoring runs.</small></div>;
  if (points.length === 1) return <div className="alerti-price-chart__empty"><Icon name="chart" size={22} /><strong>{formatPrice(points[0].price, currency)}</strong><span>One observation recorded.</span><small>A second observation is needed to show price movement.</small></div>;

  const width = 760, height = 270, left = 68, right = 18, top = 18, bottom = 42;
  const min = Math.min(...points.map(point => point.price));
  const max = Math.max(...points.map(point => point.price));
  const spread = max - min || Math.max(Math.abs(max) * 0.04, 1);
  const low = Math.max(0, min - spread * 0.18);
  const high = max + spread * 0.18;
  const baseline = height - bottom;
  const x = (index: number) => left + (index / (points.length - 1)) * (width - left - right);
  const y = (price: number) => top + ((high - price) / (high - low)) * (height - top - bottom);
  const direction = (index: number) => points[index + 1].price < points[index].price ? "down" : points[index + 1].price > points[index].price ? "up" : "flat";
  const labels = [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return <div className="alerti-price-chart alerti-price-chart--directional">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Price history chart. Red segments indicate price decreases; green segments indicate increases.">
      {[0, 1, 2, 3].map(step => {
        const value = high - ((high - low) * step / 3);
        const yy = top + ((height - top - bottom) * step / 3);
        return <g key={step}><line x1={left} x2={width - right} y1={yy} y2={yy} className="alerti-chart-grid" /><text x={left - 10} y={yy + 4} textAnchor="end" className="alerti-chart-label">{formatPrice(value, currency)}</text></g>;
      })}
      {points.slice(0, -1).map((point, index) => {
        const next = points[index + 1];
        const tone = direction(index);
        const color = tone === "down" ? "#dc5555" : tone === "up" ? "#239968" : "#91a099";
        const x1 = x(index), x2 = x(index + 1), y1 = y(point.price), y2 = y(next.price);
        return <g key={`${point.time}-${index}`}>
          <path d={`M ${x1} ${y1} L ${x2} ${y2} L ${x2} ${baseline} L ${x1} ${baseline} Z`} fill={color} opacity=".105" />
          <path d={`M ${x1} ${y1} L ${x2} ${y2}`} fill="none" stroke={color} strokeWidth="2.7" strokeLinecap="round" />
        </g>;
      })}
      {points.map((point, index) => {
        const tone = index === points.length - 1 ? direction(index - 1) : direction(index);
        const color = tone === "down" ? "#dc5555" : tone === "up" ? "#239968" : "#91a099";
        return <circle key={`${point.time}-dot-${index}`} cx={x(index)} cy={y(point.price)} r={points.length > 60 ? 2.4 : 3.8} fill="#fff" stroke={color} strokeWidth="2"><title>{formatPrice(point.price, currency)} · {new Date(point.time).toLocaleString()}</title></circle>;
      })}
      {labels.map((pointIndex, index) => <text key={pointIndex} x={x(pointIndex)} y={height - 12} textAnchor={index === 0 ? "start" : index === 2 ? "end" : "middle"} className="alerti-chart-label">{new Date(points[pointIndex].time).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</text>)}
    </svg>
    <div className="alerti-price-chart__legend"><span><i className="is-down" /> Price decreased</span><span><i className="is-up" /> Price increased</span></div>
  </div>;
}
