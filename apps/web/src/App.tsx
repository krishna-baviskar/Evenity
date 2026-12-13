import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, lazy, useLayoutEffect, useRef, useState } from 'react';
import {
  Link,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from 'react-router-dom';

import AuthLayout from './auth/AuthLayout.tsx';
import LoginPage from './auth/LoginPage.tsx';
import RegisterPage from './auth/RegisterPage.tsx';
import { RequireSession } from './auth/navigation.tsx';
import { AuthProvider } from './auth/session.tsx';
import { retryRead } from './lib/server-state.ts';
import { ExperienceModeProvider } from './spatial/experience-mode.tsx';
import { AppearanceProvider } from './ui/Appearance.tsx';
import { Footer } from './ui/Footer.tsx';
import { Navigation } from './ui/Navigation.tsx';
import { RouteBoundary } from './ui/RouteBoundary.tsx';
import { Skeleton } from './ui/feedback.tsx';

const LandingExperience = lazy(() => import('./LandingPage.tsx'));
const PrivacyPolicyPage = lazy(() => import('./legal/PrivacyPolicyPage.tsx'));
const TermsConditionsPage = lazy(
  () => import('./legal/TermsConditionsPage.tsx'),
);
const EventsPage = lazy(() => import('./events/EventsPage.tsx'));
const BookPage = lazy(() => import('./bookings/BookPage.tsx'));
const WalletPage = lazy(() => import('./bookings/WalletPage.tsx'));
const OffersPage = lazy(() => import('./bookings/OffersPage.tsx'));
const BookingExperiencePage = lazy(
  () => import('./bookings/BookingExperiencePage.tsx'),
);
const AdminEventsPage = lazy(() => import('./admin/AdminEventsPage.tsx'));
const EventEditorPage = lazy(() => import('./admin/EventEditorPage.tsx'));

function AppRoutes() {
  const { pathname, hash } = useLocation();
  const authPage = /^\/(login|register)\/?$/i.test(pathname);
  const landingPage = pathname === '/';
  const privacyPage = /^\/privacy-policy\/?$/i.test(pathname);
  const termsPage = /^\/terms-and-conditions\/?$/i.test(pathname);
  const navigationType = useNavigationType();
  const previousPath = useRef(pathname);
  const main = useRef<HTMLElement>(null);
  const pageContent = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (pathname !== previousPath.current && hash !== '#event-search') {
      main.current?.focus({ preventScroll: true });
      if (navigationType !== 'POP') {
        document.documentElement.scrollTop = 0;
        if (pageContent.current) pageContent.current.scrollTop = 0;
      }
    }
    previousPath.current = pathname;
  }, [pathname, hash, navigationType]);

  if (privacyPage || termsPage) {
    return (
      <Suspense fallback={<Skeleton message="Loading legal document…" />}>
        <RouteBoundary key={pathname}>
          {privacyPage ? <PrivacyPolicyPage /> : <TermsConditionsPage />}
        </RouteBoundary>
      </Suspense>
    );
  }

  if (landingPage) {
    return (
      <>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <Suspense
          fallback={
            <main className="landing-main" id="main" tabIndex={-1} ref={main}>
              <section aria-label="Evenity">
                <h1>Don’t just book it. Experience it.</h1>
              </section>
            </main>
          }
        >
          <LandingExperience mainRef={main} />
        </Suspense>
      </>
    );
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {!authPage && <Navigation />}
      <div
        className={authPage ? 'auth-page' : 'page-content'}
        ref={pageContent}
      >
        <main
          className={authPage ? 'auth-main' : 'shell main'}
          id="main"
          tabIndex={-1}
          ref={main}
        >
          <RouteBoundary key={authPage ? 'auth' : pathname}>
            <Suspense fallback={<Skeleton message="Loading page…" />}>
              <Routes>
                <Route element={<AuthLayout />}>
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/login" element={<LoginPage />} />
                </Route>
                <Route element={<RequireSession />}>
                  <Route
                    path="/favourites"
                    element={<EventsPage favouritesOnly />}
                  />
                  <Route path="/offers" element={<OffersPage />} />
                  <Route path="/events" element={<EventsPage />} />
                  <Route path="/book" element={<EventsPage choosingEvent />} />
                  <Route path="/book/:eventId" element={<BookPage />} />
                  <Route path="/events/:eventId" element={<BookPage />} />
                  <Route path="/bookings" element={<WalletPage />} />
                  <Route
                    path="/bookings/:bookingId/experience"
                    element={<BookingExperiencePage />}
                  />
                </Route>
                <Route element={<RequireSession adminOnly />}>
                  <Route path="/admin" element={<AdminEventsPage />} />
                  <Route path="/admin/events" element={<AdminEventsPage />} />
                  <Route
                    path="/admin/events/new"
                    element={<EventEditorPage />}
                  />
                  <Route
                    path="/admin/events/:id/edit"
                    element={<EventEditorPage />}
                  />
                </Route>
                <Route
                  path="*"
                  element={
                    <section>
                      <h1>Page not found</h1>
                      <Link to="/">Back to Evenity</Link>
                    </section>
                  }
                />
              </Routes>
            </Suspense>
          </RouteBoundary>
        </main>
        {!authPage && <Footer />}
      </div>
    </>
  );
}

export function App({
  webglSupportedOverride,
}: {
  webglSupportedOverride?: boolean;
} = {}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: retryRead, retryDelay: 250 },
          mutations: { retry: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>
        <ExperienceModeProvider
          {...(webglSupportedOverride !== undefined
            ? { webglSupported: webglSupportedOverride }
            : {})}
        >
          <AppearanceProvider>
            <AppRoutes />
          </AppearanceProvider>
        </ExperienceModeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
