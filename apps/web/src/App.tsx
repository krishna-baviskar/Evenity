import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';

import AdminEventsPage from './admin/AdminEventsPage.tsx';
import EventEditorPage from './admin/EventEditorPage.tsx';
import LoginPage from './auth/LoginPage.tsx';
import RegisterPage from './auth/RegisterPage.tsx';
import { RequireSession } from './auth/navigation.tsx';
import { AuthProvider } from './auth/session.tsx';
import BookPage from './bookings/BookPage.tsx';
import WalletPage from './bookings/WalletPage.tsx';
import EventsPage from './events/EventsPage.tsx';
import LandingPage from './LandingPage.tsx';
import { retryRead } from './lib/server-state.ts';
import { Footer } from './ui/Footer.tsx';
import { Navigation } from './ui/Navigation.tsx';

function AppRoutes() {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (pathname !== previousPath.current) main.current?.focus();
    previousPath.current = pathname;
  }, [pathname]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Navigation />
      <main className="shell main" id="main" tabIndex={-1} ref={main}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireSession />}>
            <Route path="/events" element={<EventsPage />} />
            <Route path="/book/:eventId" element={<BookPage />} />
            <Route path="/events/:eventId" element={<BookPage />} />
            <Route path="/bookings" element={<WalletPage />} />
          </Route>
          <Route element={<RequireSession adminOnly />}>
            <Route path="/admin" element={<AdminEventsPage />} />
            <Route path="/admin/events" element={<AdminEventsPage />} />
            <Route path="/admin/events/new" element={<EventEditorPage />} />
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
      </main>
      <Footer />
    </>
  );
}

export function App() {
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
        <AppRoutes />
      </AuthProvider>
    </QueryClientProvider>
  );
}
