import { useId } from 'react';
import type { TrendPoint } from './types';

export function TrendChart({ points }: { points: TrendPoint[] }) {
  const title = useId();
  const description = useId();
  const width = 720; const height = 250;
  const start = 50; const end = 696; const top = 20; const bottom = 206;
  const maximum = Math.max(1, ...points.map(point => point.attempts));
  const x = (index: number) => points.length <= 1 ? (start + end) / 2 : start + index / (points.length - 1) * (end - start);
  const y = (value: number) => bottom - value / maximum * (bottom - top);
  const labels = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])].filter(index => index >= 0);
  return <figure className="results-chart">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${title} ${description}`}>
      <title id={title}>المحاولات اليومية</title>
      <desc id={description}>عدد المحاولات لكل يوم، بما فيه الأيام بدون نشاط. المحور الرأسي يبدأ من صفر. التفاصيل الرقمية في الجدول أسفل الرسم.</desc>
      {[0, 0.5, 1].map(fraction => <g key={fraction}>
        <line x1={start} x2={end} y1={y(maximum * fraction)} y2={y(maximum * fraction)} stroke="#e2e8f0" />
        <text x={start - 12} y={y(maximum * fraction) + 4} textAnchor="end" fontSize="12" fill="#475569">{Math.round(maximum * fraction)}</text>
      </g>)}
      <polyline points={points.map((point, index) => `${x(index)},${y(point.attempts)}`).join(' ')} fill="none" stroke="#4f46e5" strokeWidth="3" strokeLinejoin="round" />
      {points.length <= 62 && points.map((point, index) => <circle key={point.date} cx={x(index)} cy={y(point.attempts)} r="3.5" fill="#4f46e5">
        <title>{point.date}: {point.attempts} محاولة</title>
      </circle>)}
      {labels.map(index => <text key={index} x={x(index)} y={232} textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'} fontSize="12" fill="#475569">{points[index]?.date}</text>)}
    </svg>
    <figcaption className="text-xs text-slate-500 mt-2">التجميع اليومي بتوقيت UTC. عدد المحاولات، وليس عدد الطلاب.</figcaption>
  </figure>;
}
