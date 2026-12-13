import { LOADING_MESSAGES } from '../../lib/loading/index.ts';
import { useAppearance } from '../../ui/Appearance.tsx';
import { BrandLoadingIndicator } from './BrandLoadingIndicator.tsx';
import { CommandCentreLoader } from './CommandCentreLoader.tsx';
import {
  EventsPageSkeleton,
  TicketWalletSkeleton,
} from './LoadingSkeletons.tsx';
import { VenueLoadingScreen } from './VenueLoadingScreen.tsx';

export function RouteLoadingFallback({
  pathname,
}: {
  readonly pathname: string;
}) {
  const { light } = useAppearance();

  if (/^\/(book|events)\/[^/]+/i.test(pathname)) {
    return (
      <VenueLoadingScreen
        message={LOADING_MESSAGES.venue.architecture}
        stage={LOADING_MESSAGES.venue.inventory}
      />
    );
  }

  if (/^\/bookings/i.test(pathname)) {
    return <TicketWalletSkeleton />;
  }

  if (/^\/admin/i.test(pathname)) {
    return (
      <CommandCentreLoader
        message={LOADING_MESSAGES.auth.adminInit}
        stage={LOADING_MESSAGES.auth.adminInventory}
      />
    );
  }

  if (/^\/(events|book|favourites|offers)\/?$/i.test(pathname)) {
    return <EventsPageSkeleton />;
  }

  if (/^\/(privacy-policy|terms-and-conditions)\/?$/i.test(pathname)) {
    return (
      <div
        className="shell"
        style={{ paddingBlock: '3rem' }}
        role="status"
        aria-live="polite"
      >
        <BrandLoadingIndicator
          message="Loading legal document…"
          light={light}
        />
      </div>
    );
  }

  return (
    <div
      className="shell"
      style={{ paddingBlock: '2.5rem' }}
      role="status"
      aria-live="polite"
    >
      <BrandLoadingIndicator message="Preparing view…" light={light} />
    </div>
  );
}
