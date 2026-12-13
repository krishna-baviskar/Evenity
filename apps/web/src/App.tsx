import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Link,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router-dom';

import AuthLayout from './auth/AuthLayout.tsx';
import LoginPage from './auth/LoginPage.tsx';
import RegisterPage from './auth/RegisterPage.tsx';
import { RequireSession } from './auth/navigation.tsx';
import { AuthProvider, useAuth } from './auth/session.tsx';
import { AuthEntranceTransition } from './components/loading/AuthEntranceTransition.tsx';
import { CinematicSplashScreen } from './components/loading/CinematicSplashScreen.tsx';
import { RouteLoadingFallback } from './components/loading/RouteLoadingFallback.tsx';
import { RouteTransition } from './components/loading/RouteTransition.tsx';
import LandingExperience from './LandingPage.tsx';
import {
  LOADING_MESSAGES,
  LoadingProvider,
  shouldShowStartupSplash,
  useLoading,
} from './lib/loading/index.ts';
import { retryRead } from './lib/server-state.ts';
import { ExperienceModeProvider } from './spatial/experience-mode.tsx';
import { AppearanceProvider } from './ui/Appearance.tsx';
import { Footer } from './ui/Footer.tsx';
import { Navigation } from './ui/Navigation.tsx';
import { RouteBoundary } from './ui/RouteBoundary.tsx';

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
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const { state: authState } = useAuth();
  const expiredRedirectedRef = useRef(false);
  const authPage = /^\/(login|register)\/?$/i.test(pathname);
  const landingPage = pathname === '/';
  const privacyPage = /^\/privacy-policy\/?$/i.test(pathname);
  const termsPage = /^\/terms-and-conditions\/?$/i.test(pathname);
  const navigationType = useNavigationType();
  const previousPath = useRef(pathname);
  const main = useRef<HTMLElement>(null);
  const pageContent = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (authState.stage !== 'SESSION_EXPIRED') {
      expiredRedirectedRef.current = false;
      return;
    }
    if (!expiredRedirectedRef.current && !authPage) {
      expiredRedirectedRef.current = true;
      navigate('/login', {
        replace: true,
        state: { returnTo: pathname + search + hash },
      });
    }
  }, [authState.stage, authPage, navigate, pathname, search, hash]);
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
      <Suspense fallback={<RouteLoadingFallback pathname={pathname} />}>
        <RouteTransition routeKey={pathname}>
          <RouteBoundary key={pathname}>
            {privacyPage ? <PrivacyPolicyPage /> : <TermsConditionsPage />}
          </RouteBoundary>
        </RouteTransition>
      </Suspense>
    );
  }

  if (landingPage) {
    return (
      <>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <LandingExperience mainRef={main} />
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
          <RouteTransition routeKey={authPage ? 'auth' : pathname}>
            <RouteBoundary key={authPage ? 'auth' : pathname}>
              <Suspense fallback={<RouteLoadingFallback pathname={pathname} />}>
                <Routes>
                  <Route element={<AuthLayout />}>
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/login" element={<LoginPage />} />
                  </Route>
                  <Route path="/events" element={<EventsPage />} />
                  <Route element={<RequireSession />}>
                    <Route
                      path="/favourites"
                      element={<EventsPage favouritesOnly />}
                    />
                    <Route path="/offers" element={<OffersPage />} />
                    <Route
                      path="/book"
                      element={<EventsPage choosingEvent />}
                    />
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
          </RouteTransition>
        </main>
        {!authPage && <Footer />}
      </div>
    </>
  );
}

function StartupSplashCoordinator() {
  const { pathname } = useLocation();
  const { operations, hasCompletedInitialSplash, markInitialSplashComplete } =
    useLoading();
  const isJsdom =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
  const [heroReady, setHeroReady] = useState(
    () => isJsdom || pathname !== '/' || typeof Image === 'undefined',
  );
  const [progress, setProgress] = useState<number | null>(() =>
    pathname === '/' && !isJsdom ? 35 : null,
  );

  const routePending = operations.some((op) => op.layer === 'bootstrap');

  useLayoutEffect(() => {
    if (isJsdom || hasCompletedInitialSplash || pathname !== '/') {
      setHeroReady(true);
      return;
    }

    let cancelled = false;
    const preloader = new Image();
    preloader.decoding = 'async';
    preloader.src = '/evenity-scroll/frames/frame-0001.webp';

    const finish = () => {
      if (cancelled) return;
      setProgress(100);
      setHeroReady(true);
    };

    if (preloader.complete) {
      finish();
    } else {
      setProgress(65);
      preloader.onload = finish;
      preloader.onerror = finish;
    }

    const fonts = document.fonts;
    if (fonts?.ready) {
      void fonts.ready.then(() => {
        if (!cancelled && !heroReady) {
          setProgress((prev) => (prev !== null && prev < 85 ? 85 : prev));
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [isJsdom, hasCompletedInitialSplash, pathname, heroReady]);

  const active = shouldShowStartupSplash({
    hasCompletedInitialSplash,
    initialReady: pathname !== '/',
    pathname,
    reducedMotion:
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    isTestEnv: isJsdom,
  });

  if (!active) return null;

  const ready = heroReady && !routePending;

  return (
    <CinematicSplashScreen
      ready={ready}
      message={
        routePending
          ? LOADING_MESSAGES.bootstrap.route
          : heroReady
            ? LOADING_MESSAGES.bootstrap.initial
            : LOADING_MESSAGES.bootstrap.fonts
      }
      progress={progress}
      onExited={markInitialSplashComplete}
    />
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
            <LoadingProvider>
              <StartupSplashCoordinator />
              <AuthEntranceTransition />
              <AppRoutes />
            </LoadingProvider>
          </AppearanceProvider>
        </ExperienceModeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
