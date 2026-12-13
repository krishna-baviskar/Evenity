import '../../styles/loading.css';
import { EvenityTicketMark } from './EvenityTicketMark.tsx';

interface BrandLoadingIndicatorProps {
  readonly message?: string;
  readonly size?: 'sm' | 'md';
  readonly light?: boolean;
  readonly className?: string;
}

export function BrandLoadingIndicator({
  message,
  size = 'sm',
  light = false,
  className,
}: BrandLoadingIndicatorProps) {
  const iconSize = size === 'sm' ? 18 : 24;

  return (
    <span className={'ev-inline-loader' + (className ? ` ${className}` : '')}>
      <span className="ev-inline-ticket-pulse" aria-hidden="true">
        <EvenityTicketMark size={iconSize} light={light} />
      </span>
      {message ? <span>{message}</span> : null}
    </span>
  );
}
