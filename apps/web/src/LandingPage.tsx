import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useAuth } from './auth/session.tsx';
import { EntertainmentCarousel } from './components/landing/EntertainmentCarousel.tsx';
import { FinalCallToAction } from './components/landing/FinalCallToAction.tsx';
import { LandingFAQ } from './components/landing/LandingFAQ.tsx';
import { LandingFooter } from './components/landing/LandingFooter.tsx';
import { LandingNavigation } from './components/landing/LandingNavigation.tsx';
import { PlatformFeatures } from './components/landing/PlatformFeatures.tsx';
import { ReliabilitySection } from './components/landing/ReliabilitySection.tsx';
import { ScrollStory } from './components/landing/ScrollStory.tsx';
import { UpcomingEventsPreview } from './components/landing/UpcomingEventsPreview.tsx';
import { listPublicEvents } from './events/api.ts';
import {
  useReducedMotion,
  type MotionOverride,
} from './hooks/useReducedMotion.ts';
import './styles/landing.css';
import { useAppearance } from './ui/Appearance.tsx';
import { RouteBoundary } from './ui/RouteBoundary.tsx';

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
}

export function LandingContent({
  reducedMotion,
  onChangeMotion,
}: {
  readonly reducedMotion: boolean;
  readonly onChangeMotion: (mode: MotionOverride) => void;
}) {
  const { session } = useAuth();
  const isAuthenticated = Boolean(session);
  const primaryDestination =
    session?.user.role === 'ADMIN' ? '/admin' : '/events';

  const [manualFetchEnabled, setManualFetchEnabled] = useState(
    () => !isJsdomEnvironment(),
  );

  const publicEventsQuery = useQuery({
    queryKey: ['public-upcoming-events'],
    queryFn: ({ signal }) => listPublicEvents(signal),
    enabled: manualFetchEnabled,
    staleTime: 15_000,
  });

  useEffect(() => {
    document.title = 'Evenity — Experience It Before You Book It';
  }, []);

  const publishedEvents = publicEventsQuery.data?.events ?? [];

  return (
    <>
      <ScrollStory
        reducedMotion={reducedMotion}
        onChangeMotion={onChangeMotion}
        isAuthenticated={isAuthenticated}
        primaryDestination={primaryDestination}
      />
      <UpcomingEventsPreview
        events={publishedEvents}
        isLoading={manualFetchEnabled && publicEventsQuery.isLoading}
        isFetching={publicEventsQuery.isFetching}
        isError={publicEventsQuery.isError}
        onRefresh={() => {
          if (!manualFetchEnabled) {
            setManualFetchEnabled(true);
          } else {
            void publicEventsQuery.refetch();
          }
        }}
      />
      <EntertainmentCarousel />
      <PlatformFeatures />
      <ReliabilitySection />
      <LandingFAQ />
      <FinalCallToAction
        isAuthenticated={isAuthenticated}
        primaryDestination={primaryDestination}
      />
    </>
  );
}

export default function LandingExperience({
  mainRef,
}: {
  readonly mainRef?: React.RefObject<HTMLElement | null> | undefined;
}) {
  const { light } = useAppearance();
  const { reducedMotion, setMotionOverride } = useReducedMotion();

  return (
    <div
      className="ev-landing-root"
      data-landing-theme={light ? 'light' : 'dark'}
    >
      <LandingNavigation
        reducedMotion={reducedMotion}
        onToggleMotion={setMotionOverride}
      />
      <main className="landing-main" id="main" tabIndex={-1} ref={mainRef}>
        <RouteBoundary key="/">
          <LandingContent
            reducedMotion={reducedMotion}
            onChangeMotion={setMotionOverride}
          />
        </RouteBoundary>
      </main>
      <LandingFooter />
    </div>
  );
}
