import { ChevronDown } from 'lucide-react';

export function ScrollIndicator({
  onAdvance,
}: {
  readonly onAdvance: () => void;
}) {
  return (
    <button
      type="button"
      className="ev-scroll-indicator"
      onClick={onAdvance}
      aria-label="Scroll to experience Evenity"
    >
      <span className="ev-scroll-indicator-line" aria-hidden="true" />
      <span className="ev-scroll-indicator-text">
        Scroll to experience Evenity
      </span>
      <ChevronDown
        size={15}
        className="ev-scroll-indicator-chevron"
        aria-hidden="true"
      />
    </button>
  );
}
