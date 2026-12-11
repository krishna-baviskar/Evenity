import { useEffect, useRef } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';

import RegisterPage from './auth/RegisterPage.tsx';
import { Notice } from './ui/feedback.tsx';

function LoginPage() {
  const { state } = useLocation();
  return (
    <section className="auth-panel">
      <h1>Sign in</h1>
      {state?.registered === true && (
        <Notice>Account created. Sign in to continue.</Notice>
      )}
      <Link to="/register" state={state}>
        Create an account
      </Link>
    </section>
  );
}

export function App() {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  useEffect(() => main.current?.focus(), [pathname]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <nav className="shell nav" aria-label="Main navigation">
          <Link className="wordmark" to="/">
            Evenity
          </Link>
          <div className="nav-links">
            <Link to="/login">Sign in</Link>
            <Link to="/register">Create account</Link>
          </div>
        </nav>
      </header>
      <main className="shell main" id="main" tabIndex={-1} ref={main}>
        <Routes>
          <Route path="/" element={<h1>Go Beyond. Go Live.</h1>} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LoginPage />} />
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
    </>
  );
}
