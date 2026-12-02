const count = 36;
const strokes = Array.from({ length: count }, (_, index) => {
  const angle = index * (360 / count);
  return angle;
});

export function ScoreRing({ value }: { value: number | null }) {
  const filled = value === null ? 0 : Math.round(value * count / 100);
  return <div className="score-ring">
    <svg viewBox="0 0 106 106" aria-hidden="true">
      {strokes.map((angle, index) => <line key={angle} x1="53" x2="53" y1="5" y2="12" transform={`rotate(${angle} 53 53)`} stroke={index < filled ? 'var(--app-metric)' : 'var(--app-track)'} strokeWidth="3.5" strokeLinecap="round" />)}
    </svg>
    <strong>{value ?? '—'}</strong>
    <small>из 100</small>
  </div>;
}
