import type {
  GeneratedSeat,
  GeneratedVenueLayout,
  Vec3,
} from '../venue-engine.ts';

export function BookedSeatPlan({
  layout,
  bookedSeats,
  activeSeat,
}: {
  layout: GeneratedVenueLayout;
  bookedSeats: readonly string[];
  activeSeat: GeneratedSeat | undefined;
}) {
  const { dimensions, focalGeometry } = layout.config;
  const focalLabel =
    focalGeometry.kind === 'curved-screen'
      ? 'Screen'
      : focalGeometry.kind === 'stadium-field'
        ? 'Field'
        : 'Stage';
  function position([x, , z]: Vec3) {
    return {
      left: 50 + (x / dimensions.width) * 100 + '%',
      top: 50 + (z / dimensions.depth) * 100 + '%',
    };
  }
  return (
    <figure className="cin-plan">
      <figcaption>2D seating plan</figcaption>
      <div
        className="cin-plan-map"
        role="img"
        aria-label={
          activeSeat
            ? '2D seating plan, booked seat ' +
              activeSeat.id +
              ', row ' +
              activeSeat.rowLabel +
              ', ' +
              activeSeat.blockLabel
            : '2D venue plan for general admission'
        }
      >
        <span
          className="cin-plan-screen"
          style={{
            ...position(focalGeometry.position),
            width:
              Math.min(95, (focalGeometry.width / dimensions.width) * 100) +
              '%',
          }}
        >
          {focalLabel}
        </span>
        {layout.zones.map((zone) => (
          <span
            className="cin-plan-zone"
            key={zone.id}
            style={position(zone.previewEye)}
          >
            {zone.label}
          </span>
        ))}
        {layout.seats.map((s) => (
          <i
            key={s.id}
            data-booked={bookedSeats.includes(s.id)}
            style={{
              ...position(s.position),
              width: (s.seatWidth / dimensions.width) * 100 + '%',
              height: (0.7 / dimensions.depth) * 100 + '%',
            }}
          />
        ))}
        {activeSeat && (
          <span
            className="cin-plan-marker"
            style={position(activeSeat.position)}
          >
            {activeSeat.id}
          </span>
        )}
      </div>
    </figure>
  );
}
