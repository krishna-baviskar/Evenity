interface EvenityTicketMarkProps {
  readonly size?: number;
  readonly light?: boolean;
  readonly className?: string;
}

/**
 * Official Evenity notched-ticket emblem matching apps/web/public/favicon.svg.
 */
export function EvenityTicketMark({
  size = 38,
  light = false,
  className,
}: EvenityTicketMarkProps) {
  const stroke = light ? '#845316' : '#D8B477';
  const fill = light ? 'rgba(255, 255, 255, 0.92)' : '#151E27';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <g transform="translate(14 16) rotate(-12 18 16)">
        <path
          d="M4 6C4 3.79086 5.79086 2 8 2H28C30.2091 2 32 3.79086 32 6V11.5C29.5147 11.5 27.5 13.5147 27.5 16C27.5 18.4853 29.5147 20.5 32 20.5V26C32 28.2091 30.2091 30 28 30H8C5.79086 30 4 28.2091 4 26V20.5C6.48528 20.5 8.5 18.4853 8.5 16C8.5 13.5147 6.48528 11.5 4 11.5V6Z"
          stroke={stroke}
          strokeWidth="2.6"
          fill={fill}
        />
        <line
          x1="14"
          y1="8"
          x2="14"
          y2="24"
          stroke={stroke}
          strokeWidth="2"
          strokeDasharray="3 3"
        />
      </g>
    </svg>
  );
}
