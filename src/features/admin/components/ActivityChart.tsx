export function ActivityChart({ points }: { points: { day: string; attempts: number }[] }) {
  const width = 800; const height = 240; const pad = 48;
  const maximum = Math.max(1, ...points.map(point => point.attempts));
  const span = width - pad * 2;
  const step = span / Math.max(1, points.length);
  return <figure className="space-y-3">
    <figcaption className="font-bold">المحاولات اليومية</figcaption>
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="رسم عدد المحاولات لكل يوم" style={{ direction: 'ltr' }}>
      {[0, .5, 1].map(fraction => <g key={fraction}>
        <line x1={pad} x2={width - pad} y1={height - pad - fraction * (height - 2 * pad)} y2={height - pad - fraction * (height - 2 * pad)} stroke="#e2e8f0" />
        <text x={pad - 8} y={height - pad - fraction * (height - 2 * pad) + 5} textAnchor="end" fill="#475569" fontSize="14">{Math.round(maximum * fraction)}</text>
      </g>)}
      {points.map((point, index) => {
        const barHeight = point.attempts / maximum * (height - pad * 2);
        const x = pad + index * step + step * .18;
        return <g key={point.day}>
          <title>{point.day}: {point.attempts} محاولة</title>
          <rect x={x} y={height - pad - barHeight} width={Math.max(1, step * .64)} height={barHeight} rx="3" fill="#4f46e5" />
          {(points.length <= 7 || index % 3 === 0 || index === points.length - 1) && <text x={x + step * .32} y={height - 20} textAnchor="middle" fill="#475569" fontSize="13">{point.day.slice(5)}</text>}
        </g>;
      })}
    </svg>
    {!points.some(point => point.attempts > 0) && <p className="text-sm text-slate-500">لا توجد محاولات في الفترة المعروضة.</p>}
    <details className="text-sm"><summary className="cursor-pointer">عرض أرقام الرسم</summary><ul>{points.map(point => <li key={point.day}>{point.day}: {point.attempts}</li>)}</ul></details>
  </figure>;
}
