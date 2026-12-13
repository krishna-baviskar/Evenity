import {
  LegalContactBlock,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_LAST_UPDATED,
} from './legalContact.tsx';
import { LegalPageLayout, type LegalSection } from './LegalPageLayout.tsx';

const PRIVACY_SECTIONS: readonly LegalSection[] = [
  {
    id: 'introduction',
    number: '4.1',
    title: 'Introduction and Scope',
    content: (
      <>
        <p>
          <strong>Evenity</strong> (<em>Go Beyond. Go Live.</em>) is an
          interactive entertainment discovery, 3D venue exploration, and
          demonstration ticket-booking web application hosted at{' '}
          <a href="https://eveniity.vercel.app">eveniity.vercel.app</a>.
        </p>
        <p>
          This Privacy Policy explains how personal and technical data is
          collected, verified, stored, used, and protected when you browse
          public event pages, register an account, authenticate with email and
          password or Google Sign-In, reserve seats in demonstration venues, or
          submit reviews.
        </p>
        <p>
          Evenity is currently operated as an independent engineering and
          portfolio demonstration platform rather than a commercial box office.
          References to &ldquo;we&rdquo; or &ldquo;the operator&rdquo; refer to
          the maintainer(s) operating this demonstration deployment.
        </p>
      </>
    ),
  },
  {
    id: 'information-collected',
    number: '4.2',
    title: 'Information We Collect',
    content: (
      <>
        <p>
          We collect only the information strictly necessary to operate
          Evenity&apos;s authentication, event discovery, and demonstration
          booking workflows:
        </p>
        <h3>Mandatory Account Information</h3>
        <ul>
          <li>
            <strong>Identity &amp; contact details:</strong> Your full name and
            email address (normalized to lowercase) plus an internally generated
            UUID account identifier and account role (<code>CUSTOMER</code> by
            default, or <code>ADMIN</code> provisioned solely through server CLI
            tooling).
          </li>
          <li>
            <strong>Authentication credentials:</strong> For email/password
            accounts, a salted Argon2id password hash (your plaintext password
            is never stored or logged). For Google-only accounts, password
            hashes remain unset (<code>null</code>), and we store your federated{' '}
            <code>GOOGLE</code> provider identifier and verified external Google
            subject identifier (<code>sub</code>).
          </li>
        </ul>
        <h3>Optional Profile &amp; Discovery Preferences</h3>
        <ul>
          <li>
            <strong>Google profile picture reference:</strong> An HTTPS image
            URL provided by Google Sign-In when present in your verified ID
            token.
          </li>
          <li>
            <strong>Browser-stored UX preferences:</strong> Selected city,
            light/dark appearance preference, 3D rendering mode, reduced-motion
            override, recent event search terms, and recently viewed event
            identifiers (stored locally in your browser as described in{' '}
            <a href="#cookies-storage">Section 4.6</a>).
          </li>
          <li>
            <strong>Optional browser geolocation check:</strong> If you
            explicitly click &ldquo;Detect my location&rdquo; inside the city
            selector, your browser requests device coordinates strictly locally
            to match the nearest supported city. Evenity does not transmit or
            store GPS coordinates on our backend servers.
          </li>
        </ul>
        <h3>Booking, Ticketing &amp; Engagement Records</h3>
        <ul>
          <li>
            <strong>Reservations &amp; seat inventory:</strong> Temporary seat
            holds, confirmed or cancelled bookings, selected seat identifiers,
            booking timestamps, cancellation timestamps, and unit/total INR
            amounts recorded in paise.
          </li>
          <li>
            <strong>Demonstration checkout &amp; tickets:</strong> Simulated
            commercial orders, optional food add-ons, promotional coupon
            redemptions, sandbox payment adapter states (no real payment card
            numbers are collected or stored by Evenity), issued digital ticket
            codes, HMAC-signed verification tokens, and ticket check-in
            timestamps.
          </li>
          <li>
            <strong>Favourites, reviews &amp; notifications:</strong> Saved
            event favourites, ratings (1–5 stars) and text reviews tied to
            confirmed bookings, review report counters, and account
            notifications.
          </li>
        </ul>
        <h3>Technical &amp; Security Metadata</h3>
        <ul>
          <li>
            <strong>Connection &amp; security records:</strong> Source socket IP
            addresses evaluated temporarily in server memory to rate-limit
            authentication attempts (registration, password login, and Google
            authentication endpoints), SHA-256 hashes of single-use OAuth
            challenge nonces, audit logs, and request-UUID diagnostic logs that
            exclude credentials.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'google-sign-in',
    number: '4.3',
    title: 'Google Sign-In and Google User Data',
    content: (
      <>
        <p>
          Evenity offers an optional <strong>Continue with Google</strong> flow
          powered by the official Google Identity Services SDK (
          <code>https://accounts.google.com/gsi/client</code>) on the Login and
          Signup pages whenever Google Sign-In is configured by the operator.
        </p>
        <h3>Google Data Requested and Received</h3>
        <p>
          Evenity requests only standard identity claims (<code>openid</code>,{' '}
          <code>email</code>, and <code>profile</code>) via the Google ID token
          verification flow:
        </p>
        <ul>
          <li>
            Unique Google account subject identifier (<code>sub</code>).
          </li>
          <li>
            Verified Google email address and verification flag (
            <code>email_verified</code>).
          </li>
          <li>
            Display name (<code>name</code>).
          </li>
          <li>
            Optional HTTPS profile picture URL (<code>picture</code>).
          </li>
        </ul>
        <p>
          We do <strong>not</strong> request access to Gmail messages, Google
          Drive files, contacts, calendars, or any unrelated Google services.
        </p>
        <h3>How Google Data Is Verified, Used, and Stored</h3>
        <ul>
          <li>
            Every Google ID token is verified server-side via Google&apos;s
            official <code>google-auth-library</code> (<code>OAuth2Client</code>
            ) checking cryptographic signature, Google issuer, configured client
            audience (<code>GOOGLE_CLIENT_ID</code>), token expiration, verified
            email status, and a single-use cryptographic challenge nonce to
            guard against token replay and login CSRF.
          </li>
          <li>
            Verified Google identity data is used solely to register new{' '}
            <code>CUSTOMER</code> accounts (administrator roles can never be
            granted via Google Sign-In), authenticate returning Google-linked
            accounts via your immutable Google <code>sub</code> identifier, link
            an existing customer account only after password ownership
            verification, and populate your Evenity profile name and optional
            avatar reference.
          </li>
          <li>
            Evenity exchanges the verified Google credential for Evenity&apos;s
            own short-lived HS256 session JWT. Google ID tokens are never used
            as Evenity API session tokens, and Evenity does <strong>not</strong>{' '}
            store raw Google ID tokens, Google OAuth access tokens, or Google
            refresh tokens.
          </li>
          <li>
            Google user data is never sold, rented, used for targeted
            advertising, or combined for unrelated commercial profiling.
          </li>
        </ul>
        <div className="ev-legal-callout">
          <p className="ev-legal-callout-title">
            Google API Services User Data Policy &amp; Limited Use
          </p>
          <p>
            Evenity&apos;s use of information received from Google Identity
            Services is intended to adhere to the{' '}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google API Services User Data Policy
            </a>
            , including Limited Use requirements, and operates subject to{' '}
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google&apos;s Privacy Policy
            </a>
            .
          </p>
        </div>
        <h3>Disconnecting Your Google Account</h3>
        <p>
          You can revoke Evenity&apos;s access from your{' '}
          <a
            href="https://myaccount.google.com/connections"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google Account Permissions
          </a>{' '}
          page at any time. Revoking access prevents future Google Sign-Ins to
          Evenity unless re-authorized, but it does <strong>not</strong>{' '}
          automatically delete your existing Evenity account record, bookings,
          or review history in our database; see{' '}
          <a href="#privacy-rights">Section 4.10</a> to request deletion. Where
          Google Sign-In database schema updates are awaiting final deployment
          on production infrastructure, the Google authentication option remains
          inactive until operator activation completes.
        </p>
      </>
    ),
  },
  {
    id: 'how-information-is-used',
    number: '4.4',
    title: 'How Information Is Used',
    content: (
      <>
        <p>We process collected data solely for concrete platform functions:</p>
        <ul>
          <li>
            Authenticating users, maintaining in-memory sessions, and enforcing
            customer vs. administrator authorization boundaries.
          </li>
          <li>
            Creating and managing demonstration ticket holds, confirmed seat
            assignments, cancellations, digital passes, and sandbox checkout
            orders.
          </li>
          <li>
            Delivering location-aware event discovery, saved favourites, and
            account notifications.
          </li>
          <li>
            Preventing brute-force abuse, seat inventory manipulation, duplicate
            account creation, replay attacks, and cross-site request forgery.
          </li>
          <li>
            Diagnosing technical errors using request-scoped UUID logs without
            logging passwords or OAuth tokens.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'storage-infrastructure',
    number: '4.5',
    title: 'Data Storage and Infrastructure Providers',
    content: (
      <>
        <p>
          Evenity relies on hosted cloud infrastructure providers to serve the
          website and persist demonstration application records:
        </p>
        <ul>
          <li>
            <strong>Vercel:</strong> Serves the React SPA static assets and
            executes the Express 5 serverless API endpoints.
          </li>
          <li>
            <strong>Neon PostgreSQL:</strong> Stores persistent application
            tables (accounts, federated OAuth subject links, venues, halls,
            events, seats, bookings, digital tickets, reviews, and audit logs)
            in regional PostgreSQL infrastructure (currently AWS{' '}
            <code>ap-southeast-1</code>).
          </li>
          <li>
            <strong>Google Identity Services:</strong> Processes interactive
            Google sign-in prompts directly with Google when you click
            &ldquo;Continue with Google&rdquo;; backend verification fetches
            Google&apos;s public signing certificates.
          </li>
          <li>
            <strong>The Movie Database (TMDB):</strong> Used strictly
            offline/via backend administrative CLI commands to retrieve public
            movie metadata and artwork references. Customer personal information
            is <strong>never</strong> sent to TMDB.
          </li>
        </ul>
        <p>
          Because cloud hosting, CDN nodes, and authentication services may
          process network traffic across international regions, personal data
          may cross national borders subject to each infrastructure
          provider&apos;s published privacy commitments:
        </p>
        <ul>
          <li>
            <a
              href="https://vercel.com/legal/privacy-policy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Vercel Privacy Policy
            </a>
          </li>
          <li>
            <a
              href="https://neon.tech/privacy-policy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Neon Privacy Policy
            </a>
          </li>
          <li>
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Privacy Policy
            </a>
          </li>
          <li>
            <a
              href="https://www.themoviedb.org/privacy-policy"
              target="_blank"
              rel="noopener noreferrer"
            >
              TMDB Privacy Policy
            </a>
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'cookies-storage',
    number: '4.6',
    title: 'Cookies and Browser Storage',
    content: (
      <>
        <p>
          Evenity minimizes client-side persistence and does{' '}
          <strong>not</strong> deploy third-party analytics trackers, behavioral
          advertising cookies, or cross-site tracking pixels.
        </p>
        <ul>
          <li>
            <strong>Authentication session storage:</strong> Evenity keeps your
            active HS256 JWT access token strictly in React application memory
            and sets <code>credentials: &apos;omit&apos;</code> on API requests.
            Tokens are not written to <code>localStorage</code>,{' '}
            <code>sessionStorage</code>, or authentication cookies, so closing
            the tab or reloading the page starts cleanly signed out.
          </li>
          <li>
            <strong>Essential preference storage (localStorage):</strong>{' '}
            Evenity stores interface preferences locally using keys{' '}
            <code>evenity.internal.appearance</code> (theme),{' '}
            <code>evenity.internal.experience</code> (3D rendering mode),{' '}
            <code>evenity.landing.motion</code> (reduced-motion toggle),{' '}
            <code>evenity.city.&lt;accountId&gt;</code> (chosen city),{' '}
            <code>evenity.search.&lt;accountId&gt;</code> (recent searches), and{' '}
            <code>evenity.viewed.&lt;accountId&gt;</code> (recently viewed event
            IDs).
          </li>
          <li>
            <strong>Google Identity Services browser state:</strong> When Google
            Sign-In is active on Login or Signup pages, Google&apos;s script may
            read or set browser storage/cookies within its own iframe/popup
            origin to render the official button and handle Google login state.
          </li>
        </ul>
        <p>
          You can clear stored preferences at any time through your
          browser&apos;s site-data or storage settings without affecting saved
          PostgreSQL bookings.
        </p>
      </>
    ),
  },
  {
    id: 'data-sharing',
    number: '4.7',
    title: 'Data Sharing and Disclosure',
    content: (
      <>
        <p>We do not sell personal information or share it for advertising.</p>
        <ul>
          <li>
            <strong>Infrastructure &amp; runtime operators:</strong> Hosting
            (Vercel) and managed PostgreSQL (Neon) receive data solely as
            required to serve requests and persist application records.
          </li>
          <li>
            <strong>Public display on the platform:</strong> If you submit an
            event review after a confirmed booking, your account display name
            and review text appear publicly on that event&apos;s details view.
          </li>
          <li>
            <strong>Administrative &amp; legal compliance:</strong> Authorized
            Evenity administrators can inspect event capacity, booking
            summaries, and check-in status within Command Centre. Data may also
            be disclosed where required by valid legal process or to investigate
            fraud, security incidents, or abuse.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'data-security',
    number: '4.8',
    title: 'Data Security',
    content: (
      <>
        <p>
          We apply layered application and infrastructure safeguards grounded in
          the current implementation:
        </p>
        <ul>
          <li>
            HTTPS transport on Vercel production and TLS-encrypted Neon
            PostgreSQL connections.
          </li>
          <li>
            Argon2id password hashing with per-account salts and constant-time
            login mitigation against account enumeration.
          </li>
          <li>
            Server-signed HS256 JWT bearer tokens verified with issuer,
            audience, expiration, and server-side user/role lookup on protected
            routes.
          </li>
          <li>
            Role-based authorization guards separating <code>CUSTOMER</code> and
            CLI-provisioned <code>ADMIN</code> capabilities.
          </li>
          <li>
            Strict Zod request schema validation, <code>no-store</code>{' '}
            authentication headers, request origin/CSRF checks, and IP-windowed
            rate limiting.
          </li>
          <li>
            Isolation between runtime secrets and frontend bundles (API
            credentials remain server-side only).
          </li>
        </ul>
        <p>
          No software system or network transmission can guarantee absolute
          security; please use strong unique passwords and sign out after using
          shared devices.
        </p>
      </>
    ),
  },
  {
    id: 'data-retention',
    number: '4.9',
    title: 'Data Retention',
    content: (
      <>
        <ul>
          <li>
            <strong>Single-use OAuth challenges:</strong> Expiring nonces expire
            after 10 minutes and are automatically pruned from{' '}
            <code>oauth_challenges</code> after 24 hours past expiry upon
            subsequent challenge generation.
          </li>
          <li>
            <strong>In-memory sessions &amp; rate-limit windows:</strong> JWT
            sessions live only in browser memory (default 15-minute token
            lifetime); authentication rate-limit counters reset every 60
            seconds.
          </li>
          <li>
            <strong>Account, booking &amp; audit records:</strong> Account rows,
            linked OAuth subject records, booking histories, issued tickets,
            reviews, and audit logs remain stored in PostgreSQL until deleted by
            operator administrative action. Referential constraints protect
            booking records from accidental cascading deletion.
          </li>
        </ul>
        <p className="ev-legal-inline-note">
          <strong>Operator Policy Note:</strong> No automated time-based purge
          cron is currently configured for dormant customer accounts or
          historical demonstration bookings. Establishing a formal retention
          schedule remains an operator decision prior to full commercial launch.
        </p>
      </>
    ),
  },
  {
    id: 'privacy-rights',
    number: '4.10',
    title: 'Your Privacy Rights and Requests',
    content: (
      <>
        <p>
          Depending on applicable data-protection law (including India&apos;s
          Digital Personal Data Protection framework and general privacy
          rights), you may request access to your stored personal information,
          correction of inaccurate account details, disconnection of Google
          Sign-In, or erasure of your account.
        </p>
        <ul>
          <li>
            <strong>Immediate in-app actions:</strong> Signed-in users can view
            reservations and digital passes under <em>My Bookings</em>, cancel
            eligible future bookings, manage favourites, and clear browser
            preferences via browser storage controls.
          </li>
          <li>
            <strong>Google disconnection:</strong> Revoke Evenity anytime via{' '}
            <a
              href="https://myaccount.google.com/connections"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Account Permissions
            </a>
            .
          </li>
          <li>
            <strong>Manual operator requests:</strong> Evenity does not
            currently expose an automated self-service &ldquo;Delete
            Account&rdquo; button. Account closure, data export, or personal
            data deletion requests require manual operator handling via our
            contact details in <a href="#contact-privacy">Section 4.15</a>.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'childrens-privacy',
    number: '4.11',
    title: 'Children’s Privacy',
    content: (
      <>
        <p>
          Evenity is not directed toward young children and does not knowingly
          collect personal information from individuals below the applicable
          minimum digital-consent age in their jurisdiction (for example, age 13
          or higher under Google Identity requirements, or under 18 where
          verifiable parental consent is required by law).
        </p>
        <p>
          Evenity does not perform automated identity-document or age
          verification during signup. If an operator learns that personal data
          of an ineligible minor was submitted without required authorization,
          the record can be removed manually upon verified request.
        </p>
      </>
    ),
  },
  {
    id: 'third-party-links',
    number: '4.12',
    title: 'Third-Party Services and External Links',
    content: (
      <>
        <p>
          Movie event listings may link to external YouTube trailer URLs or load
          authorized poster/backdrop imagery hosted on TMDB&apos;s CDN (
          <code>image.tmdb.org</code>), and login pages load Google&apos;s
          authentication script when configured. When you interact with external
          services or follow outbound links, those third-party services apply
          their own privacy policies and terms outside Evenity&apos;s control.
        </p>
      </>
    ),
  },
  {
    id: 'demonstration-disclosure',
    number: '4.13',
    title: 'Demonstration Platform Disclosure',
    content: (
      <>
        <div className="ev-legal-callout">
          <p className="ev-legal-callout-title">
            Simulated Venues, Screenings, Pricing, and Sandbox Checkout
          </p>
          <p>
            Movie titles, synopses, cast credits, and artwork may come from The
            Movie Database (TMDB). All Evenity venue names, auditorium layouts,
            screening showtimes, live-event lineups, INR pricing, seat holds,
            and issued tickets are <strong>simulated demonstration data</strong>
            . Reservation workflows do not issue commercial admission, and
            backend guards explicitly block non-sandbox payment providers on{' '}
            <code>DEMO-*</code> events. Never enter real bank or payment card
            credentials during demonstration checkout.
          </p>
        </div>
      </>
    ),
  },
  {
    id: 'policy-changes',
    number: '4.14',
    title: 'Changes to This Privacy Policy',
    content: (
      <>
        <p>
          We may update this Privacy Policy as Evenity&apos;s technical
          architecture or legal compliance requirements evolve. Updated versions
          take effect upon publication on{' '}
          <a href="https://eveniity.vercel.app/privacy-policy">
            /privacy-policy
          </a>{' '}
          with a revised &ldquo;Last Updated&rdquo; date above. Where material
          changes affect existing users and a verified contact channel is
          available, we will provide notice appropriately.
        </p>
      </>
    ),
  },
  {
    id: 'contact-privacy',
    number: '4.15',
    title: 'Contact Information',
    content: (
      <LegalContactBlock context="privacy inquiries, Google OAuth data questions, or account deletion requests" />
    ),
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      eyebrow="Legal · Data Privacy & Google User Data"
      description="Evenity Privacy Policy explaining account collection, Google Identity Services usage under Google API Limited Use rules, browser storage, Neon/Vercel hosting, and demonstration disclosures."
      intro="How Evenity handles authentication credentials, Google Identity Services profile claims, browser preferences, and demonstration booking data with clarity and restraint."
      canonicalPath="/privacy-policy"
      effectiveDate={LEGAL_EFFECTIVE_DATE}
      lastUpdated={LEGAL_LAST_UPDATED}
      companionLink={{
        to: '/terms-and-conditions',
        label: 'Read Terms & Conditions',
      }}
      sections={PRIVACY_SECTIONS}
    />
  );
}
