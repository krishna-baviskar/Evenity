import {
  EVENITY_REPO_URL,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_LAST_UPDATED,
  LegalContactBlock,
} from './legalContact.tsx';
import { LegalPageLayout, type LegalSection } from './LegalPageLayout.tsx';

const TERMS_SECTIONS: readonly LegalSection[] = [
  {
    id: 'acceptance',
    number: '5.1',
    title: 'Introduction and Acceptance',
    content: (
      <>
        <p>
          These Terms and Conditions (&ldquo;Terms&rdquo;) govern your access to
          and use of <strong>Evenity</strong> (<em>Go Beyond. Go Live.</em>),
          accessible at{' '}
          <a href="https://eveniity.vercel.app">eveniity.vercel.app</a>. By
          creating an Evenity account, signing in through email and password or
          Google Sign-In, reserving demonstration seats, or submitting reviews,
          you agree to these Terms.
        </p>
        <p>
          Simply browsing public informational pages does not imply consent to
          unrelated personal data processing; data practices are explained
          separately in our <a href="/privacy-policy">Privacy Policy</a>.
        </p>
      </>
    ),
  },
  {
    id: 'about-evenity',
    number: '5.2',
    title: 'About Evenity',
    content: (
      <>
        <p>
          Evenity is an independent software engineering and portfolio
          demonstration application built for entertainment discovery,
          interactive 3D auditorium and stadium sightline exploration,
          assigned-seat and general-admission demo booking, booking management,
          and digital demonstration pass generation.
        </p>
        <p>
          Evenity is <strong>not</strong> a licensed commercial ticketing
          marketplace or venue operator, and demonstration listings do not grant
          entry to physical cinemas, theatres, concerts, or conferences.
        </p>
      </>
    ),
  },
  {
    id: 'registration-eligibility',
    number: '5.3',
    title: 'Account Registration and Eligibility',
    content: (
      <>
        <ul>
          <li>
            <strong>Registration methods:</strong> Eligible users may register a{' '}
            <code>CUSTOMER</code> account using name, email, and a strong
            password (minimum 15 characters) or via{' '}
            <strong>Continue with Google</strong> where enabled.
          </li>
          <li>
            <strong>Role boundaries:</strong> Public registration and Google
            authentication exclusively grant customer privileges.{' '}
            <code>ADMIN</code> accounts are provisioned only through controlled
            backend CLI tooling and cannot be created or linked via Google
            Sign-In.
          </li>
          <li>
            <strong>Security &amp; accuracy:</strong> You agree to provide
            accurate registration details, safeguard your credentials, and
            notify the operator if you suspect unauthorized access. You must
            meet the minimum legal age required in your jurisdiction to form an
            online account or use Google Sign-In.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'event-information',
    number: '5.4',
    title: 'Event Information and Availability',
    content: (
      <>
        <p>
          Event entries combine genuine public film metadata sourced via The
          Movie Database (TMDB) with deterministically generated demonstration
          screenings and original fictional live events (such as concerts,
          comedy, theatre, musicals, conferences, and performing arts).
        </p>
        <ul>
          <li>
            External movie metadata (titles, synopses, credits, runtimes, or
            artwork) may change or be incomplete upstream.
          </li>
          <li>
            Displayed Indian city venues, auditorium layouts, dates, IST
            showtimes, and ticket counts are simulated within Evenity&apos;s
            PostgreSQL inventory and carry no real-world scheduling guarantee.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'booking-holds',
    number: '5.5',
    title: 'Booking and Seat Reservations',
    content: (
      <>
        <p>
          Seat reservations follow Evenity&apos;s transactional booking rules:
        </p>
        <ul>
          <li>
            <strong>Seat holds:</strong> Placing tickets on hold temporarily
            reserves capacity or specific seats for a default{' '}
            <strong>5-minute</strong> window (300 seconds), capped at up to 2
            active holds and 10 held tickets per user per event.
          </li>
          <li>
            <strong>Expiration &amp; contention:</strong> Once a hold expires,
            those seats automatically return to public availability. If two
            users compete for identical inventory concurrently, PostgreSQL row
            locks admit only valid non-overlapping reservations.
          </li>
          <li>
            <strong>Confirmation:</strong> Confirmed bookings atomically reduce
            available event capacity and lock assigned seat records to your
            booking reference.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'pricing-payments',
    number: '5.6',
    title: 'Ticket Pricing and Demonstration Payments',
    content: (
      <>
        <p>
          All ticket prices, optional food add-ons, and coupon discounts are
          calculated on the server in integer INR paise using authoritative
          database snapshots (currently with zero platform convenience fee).
        </p>
        <div className="ev-legal-callout">
          <p className="ev-legal-callout-title">
            Simulated Transactions Only — No Live Card Processing
          </p>
          <p>
            Evenity is not a licensed payment processor or financial
            intermediary. Fictional demonstration listings (<code>DEMO-*</code>)
            permit only sandbox authorization or reservation-only checkout; live
            payment providers are rejected server-side with HTTP 403. You must{' '}
            <strong>not</strong> enter real credit card, debit card, or banking
            credentials anywhere on Evenity.
          </p>
        </div>
      </>
    ),
  },
  {
    id: 'cancellation-refunds',
    number: '5.7',
    title: 'Cancellation and Refunds',
    content: (
      <>
        <ul>
          <li>
            <strong>Eligibility:</strong> Confirmed bookings may be cancelled by
            the owning customer strictly <strong>before</strong> the
            event&apos;s scheduled start timestamp (<code>startsAt</code>),
            provided the event has not been removed by an administrator.
          </li>
          <li>
            <strong>Inventory restoration:</strong> Valid cancellations commit
            the status as <code>CANCELLED</code>, restore seats to the
            event&apos;s available capacity, and release assigned seats back to
            inventory.
          </li>
          <li>
            <strong>Simulated refunds:</strong> Any refund state recorded on a
            sandbox checkout order is purely a simulated database state
            transition; no actual money moves, and statutory consumer rights
            remain unaffected where mandatory law applies.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'digital-tickets',
    number: '5.8',
    title: 'Digital Tickets and Admission',
    content: (
      <>
        <p>
          Confirmed bookings generate demonstration digital passes under{' '}
          <em>My Bookings</em> containing ticket codes, seat labels, and
          HMAC-signed verification QR payloads supporting Evenity&apos;s in-app
          check-in workflow.
        </p>
        <p>
          Do not attempt to duplicate, forge, or present Evenity demonstration
          tickets at physical theatres, arenas, or venues — they carry zero
          real-world admission validity.
        </p>
      </>
    ),
  },
  {
    id: 'user-responsibilities',
    number: '5.9',
    title: 'Acceptable Use and User Responsibilities',
    content: (
      <>
        <p>You agree not to misuse Evenity or interfere with its operation:</p>
        <ul>
          <li>
            Do not attempt unauthorized access to admin routes, other user
            accounts, or backend APIs.
          </li>
          <li>
            Do not automate bulk seat holds, scrape content abusively, bypass
            rate limits, or disrupt PostgreSQL/serverless availability.
          </li>
          <li>
            Do not upload malicious scripts, impersonate real performers or
            administrators, or post unlawful, abusive, or deceptive review
            content.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'intellectual-property',
    number: '5.10',
    title: 'Intellectual Property and Third-Party Attribution',
    content: (
      <>
        <p>
          Evenity&apos;s original brand identity, navigation design, 3D venue
          geometries, booking workflows, animations, and repository source code
          (
          <a href={EVENITY_REPO_URL} target="_blank" rel="noopener noreferrer">
            github.com/krishna-baviskar/Evenity
          </a>
          ) remain the property of Evenity&apos;s creator and contributors,
          alongside open-source packages governed by their respective licenses.
        </p>
        <p>
          Film titles, overviews, cast/crew data, posters, and backdrops remain
          the intellectual property of their respective studios and copyright
          holders and are displayed solely as external metadata retrieved via
          the TMDB API. Google trademarks and branding belong to Google LLC. We
          claim no ownership over third-party marks or film assets.
        </p>
        <div className="ev-legal-tmdb-lockup">
          <img
            src="/attribution/tmdb-logo.svg"
            alt="TMDB"
            width={92}
            height={12}
          />
          <span>
            This product uses the TMDB API but is not endorsed or certified by
            TMDB.
          </span>
        </div>
      </>
    ),
  },
  {
    id: 'user-content',
    number: '5.11',
    title: 'User-Generated Content',
    content: (
      <>
        <p>
          Customers with a confirmed booking for an event may submit one star
          rating and written review for that event, and users may report
          submitted reviews. You remain responsible for the legality and
          accuracy of any content you post.
        </p>
        <p>
          The operator reserves the right to hide, moderate, or delete reviews
          that contain spam, harassment, unlawful material, or abusive language.
          No continuous automated pre-moderation pipeline is claimed beyond
          boundary validation and operator moderation tools.
        </p>
      </>
    ),
  },
  {
    id: 'third-party-integrations',
    number: '5.12',
    title: 'Third-Party Integrations',
    content: (
      <>
        <p>
          Evenity integrates with Google Identity Services (authentication),
          TMDB (movie metadata and artwork URLs), YouTube links (trailers),
          Vercel (hosting), and Neon (PostgreSQL database). None of these
          integrations imply sponsorship, official partnership, or endorsement
          of Evenity by those third parties.
        </p>
      </>
    ),
  },
  {
    id: 'service-availability',
    number: '5.13',
    title: 'Service Availability',
    content: (
      <>
        <p>
          As a demonstration platform operating on hosted cloud tiers, Evenity
          may experience scheduled maintenance, serverless cold starts, external
          API outages (such as TMDB or Google endpoints), database downtime, or
          quota limits. Uninterrupted availability is not guaranteed.
        </p>
      </>
    ),
  },
  {
    id: 'warranties',
    number: '5.14',
    title: 'Disclaimer of Warranties',
    content: (
      <>
        <p>
          Evenity and all demonstration listings are provided on an &ldquo;as
          is&rdquo; and &ldquo;as available&rdquo; demonstration basis without
          warranties of commercial fitness, real-world event accuracy, or
          continuous uptime, except where warranty exclusions are prohibited by
          mandatory applicable law.
        </p>
      </>
    ),
  },
  {
    id: 'liability',
    number: '5.15',
    title: 'Limitation of Liability',
    content: (
      <>
        <p>
          To the maximum extent permitted by applicable law, the Evenity
          operator is not liable for indirect, incidental, or consequential
          damages arising from use of this free demonstration platform,
          temporary outages, or reliance on simulated event data. Nothing in
          these Terms excludes or limits liability that cannot legally be
          excluded under applicable mandatory law (such as fraud or statutory
          consumer rights).
        </p>
      </>
    ),
  },
  {
    id: 'suspension-termination',
    number: '5.16',
    title: 'Account Suspension and Termination',
    content: (
      <>
        <p>
          The operator may disable an account (<code>disabledAt</code>) to
          mitigate suspected security compromise, abuse, or policy violations,
          which blocks both password and Google login and invalidates active
          bearer sessions. Because Evenity is a demonstration application, you
          may stop using the service anytime or request manual account closure
          through <a href="#contact-terms">Section 5.19</a>.
        </p>
      </>
    ),
  },
  {
    id: 'governing-law',
    number: '5.17',
    title: 'Governing Law and Dispute Resolution',
    content: (
      <>
        <p>
          Event demonstration catalogues and INR currency conventions reflect an
          Indian demonstration context. However, no incorporated business entity
          or exclusive court jurisdiction has been designated for this portfolio
          release; applicable mandatory consumer and data-protection laws in
          your jurisdiction are preserved.
        </p>
        <p className="ev-legal-inline-note">
          <strong>Operator Legal Review Note:</strong> Before launching
          commercial operations or binding contractual terms, confirm the exact
          operating legal entity, governing law clause, and jurisdiction venue
          with qualified legal counsel.
        </p>
      </>
    ),
  },
  {
    id: 'terms-changes',
    number: '5.18',
    title: 'Changes to These Terms',
    content: (
      <>
        <p>
          We may revise these Terms periodically to reflect new platform
          features or compliance updates. Updated Terms are published at{' '}
          <a href="https://eveniity.vercel.app/terms-and-conditions">
            /terms-and-conditions
          </a>{' '}
          with the updated revision date displayed at the top of the page.
        </p>
      </>
    ),
  },
  {
    id: 'contact-terms',
    number: '5.19',
    title: 'Contact Information',
    content: (
      <LegalContactBlock context="questions regarding these Terms or platform misuse reports" />
    ),
  },
];

export default function TermsConditionsPage() {
  return (
    <LegalPageLayout
      title="Terms and Conditions"
      eyebrow="Legal · Terms of Service & Demonstration Rules"
      description="Evenity Terms and Conditions covering demonstration ticketing, 5-minute seat holds, sandbox-only checkout, cancellation rules, intellectual property, TMDB attribution, and Google Sign-In."
      intro="Clear, grounded terms describing how Evenity works as an interactive demonstration platform — from 5-minute seat holds and sandbox checkout to third-party metadata attribution."
      canonicalPath="/terms-and-conditions"
      effectiveDate={LEGAL_EFFECTIVE_DATE}
      lastUpdated={LEGAL_LAST_UPDATED}
      companionLink={{
        to: '/privacy-policy',
        label: 'Read Privacy Policy',
      }}
      sections={TERMS_SECTIONS}
    />
  );
}
