import type { ViewQualityEvaluation } from '../view-quality.ts';

const factors = [
  ['distance', 'Distance'],
  ['horizontal', 'Alignment'],
  ['vertical', 'Eye level'],
  ['sightline', 'Sightline'],
] as const;

export function SeatViewQuality({
  seatId,
  quality,
}: {
  seatId: string | undefined;
  quality: ViewQualityEvaluation | undefined;
}) {
  return (
    <div className="cin-quality">
      <div className="cin-spectrum" />
      <div className="cin-spread">
        <small>0 · Limited</small>
        <small>Excellent · 100</small>
      </div>
      {quality && (
        <>
          <div className="cin-score">
            <strong>{seatId}</strong> <em>{quality.score}/100</em>
          </div>
          {factors.map(([key, label]) => (
            <div className="cin-factor" key={key}>
              <span>{label}</span>
              <meter
                aria-label={label}
                min={0}
                max={100}
                value={quality.factors[key]}
              />
              <span>{quality.factors[key]}</span>
            </div>
          ))}
        </>
      )}
      <small>Geometric view estimate</small>
    </div>
  );
}
