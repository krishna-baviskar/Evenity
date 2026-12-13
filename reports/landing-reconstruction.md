# Evenity — Cinematic Scroll-Driven Landing Page Reconstruction Evidence

## 1. Modified & Added Source Files

### Active Route & HTML Entry

- [`apps/web/index.html`](../apps/web/index.html) — Title (`Evenity — Experience It Before You Book It`), description, Open Graph & Twitter card metadata, and SVG favicon reference.
- [`apps/web/public/favicon.svg`](../apps/web/public/favicon.svg) — Champagne-gold ticket mark on obsidian badge.
- [`apps/web/src/App.tsx`](../apps/web/src/App.tsx) — Connects `/` to `LandingExperienceShell` and `LandingContent` with top-level semantic `banner`, `main#main`, and `contentinfo` landmarks while preserving all existing customer, administrator, and auth routes unchanged.
- [`apps/web/src/LandingPage.tsx`](../apps/web/src/LandingPage.tsx) — Public landing orchestrator with lazy-loaded 3D venue showcase boundary.
- [`apps/web/src/styles/landing.css`](../apps/web/src/styles/landing.css) — Complete dark & light theme design tokens, typography (`Manrope`, `Inter`, `JetBrains Mono`), pinned scroll-story layout, and desktop/tablet/mobile/reduced-motion breakpoints.

### Scroll Engine & Bounded Frame Cache (`apps/web/src/lib/landing/`)

- [`storyChapters.ts`](../apps/web/src/lib/landing/storyChapters.ts) — Authoritative 7-chapter story configuration (`1..240`), scroll weights, dwell ratios, status badges, and reduced-motion keyframes.
- [`scrollMapping.ts`](../apps/web/src/lib/landing/scrollMapping.ts) — Progress clamping, hyphenated filename formatter (`frame-0001.webp`..`frame-0240.webp`), Vite base-path asset resolver, monotonic piecewise weighted scroll-to-frame mapper, and chapter jump calculator.
- [`frameCache.ts`](../apps/web/src/lib/landing/frameCache.ts) — Bounded LRU cache (`12` decoded frames on desktop, `6` on mobile) with active-frame protection and `ImageBitmap.close()` disposal.
- [`frameLoader.ts`](../apps/web/src/lib/landing/frameLoader.ts) — Concurrency-capped (`maxConcurrency: 4` desktop / `3` mobile), request-deduplicating, direction-prioritized frame loader with stale-queue cancellation and missing-frame fallback.
- [`canvasRenderer.ts`](../apps/web/src/lib/landing/canvasRenderer.ts) — DPR-capped (`2.0` desktop, `1.5` mobile) aspect-ratio-preserving 2D canvas renderer.

### Hooks (`apps/web/src/hooks/`)

- [`useFrameSequence.ts`](../apps/web/src/hooks/useFrameSequence.ts) — Ref-driven `requestAnimationFrame` canvas scheduler, `ResizeObserver` backing-store sync, `IntersectionObserver` offscreen pause & cache trim, and React StrictMode cleanup.
- [`useScrollStory.ts`](../apps/web/src/hooks/useScrollStory.ts) — Lazy GSAP `ScrollTrigger` (`scrub: true`, `invalidateOnRefresh: true`) + geometry scroll synchronization updating CSS progress variables without per-frame React state updates.
- [`useReducedMotion.ts`](../apps/web/src/hooks/useReducedMotion.ts) — Tracks `prefers-reduced-motion: reduce` alongside an explicit user-selectable header/banner motion override.

### Presentation Components (`apps/web/src/components/landing/`)

- [`LandingNavigation.tsx`](../apps/web/src/components/landing/LandingNavigation.tsx) — Fixed 72px header, section scroll-spy, theme & motion controls, role-aware auth actions (`Sign In` / `Get Started` vs `Events` / `My Bookings` vs `Command Centre`), and keyboard-accessible mobile drawer (`Escape` dismissal).
- [`CinematicHero.tsx`](../apps/web/src/components/landing/CinematicHero.tsx) & [`ScrollIndicator.tsx`](../apps/web/src/components/landing/ScrollIndicator.tsx) — Immediate first-viewport hero narrative over Frame `0001`.
- [`ScrollStory.tsx`](../apps/web/src/components/landing/ScrollStory.tsx), [`FrameSequenceCanvas.tsx`](../apps/web/src/components/landing/FrameSequenceCanvas.tsx), [`ChapterOverlay.tsx`](../apps/web/src/components/landing/ChapterOverlay.tsx), [`ChapterProgress.tsx`](../apps/web/src/components/landing/ChapterProgress.tsx) — Pinned 240-frame product film stage, right-edge chapter rail (`01..07`), `Skip product tour`, and static reduced-motion 7-chapter storyboard.
- [`EntertainmentCarousel.tsx`](../apps/web/src/components/landing/EntertainmentCarousel.tsx) — 6-category horizontal carousel (`Cinema`, `Concerts`, `Theatre`, `Comedy`, `Musicals`, `Conferences`) preserving `?category=` across sign-in.
- [`InteractiveVenueShowcase.tsx`](../apps/web/src/components/landing/InteractiveVenueShowcase.tsx) — Lazy-mounted read-only Three.js demonstration auditorium (`Cinema`, `Concerts`, `Theatre`, `Conferences`) with `Venue Overview`, `Seat View`, `View Quality` geometric scoring, sample seat presets, `Reset Camera`, and non-WebGL architectural fallback.
- [`PlatformFeatures.tsx`](../apps/web/src/components/landing/PlatformFeatures.tsx) — Editorial 5-pillar capability breakdown (`Discover`, `Explore`, `Choose`, `Reserve`, `Manage`) + workspace commercial ledger.
- [`ReliabilitySection.tsx`](../apps/web/src/components/landing/ReliabilitySection.tsx), [`LandingFAQ.tsx`](../apps/web/src/components/landing/LandingFAQ.tsx), [`FinalCallToAction.tsx`](../apps/web/src/components/landing/FinalCallToAction.tsx), [`LandingFooter.tsx`](../apps/web/src/components/landing/LandingFooter.tsx).

### Tests

- [`apps/web/tests/landing-scroll-engine.test.ts`](../apps/web/tests/landing-scroll-engine.test.ts) — Unit tests for filename formatting, base URLs, clamping, monotonic forward/backward scroll mapping, chapter weights, LRU cache eviction + `ImageBitmap.close()`, request deduplication, concurrency cap, missing-frame fallback, and reduced-motion keyframes.
- [`apps/web/tests/landing-experience.test.tsx`](../apps/web/tests/landing-experience.test.tsx) — Integration tests for dark/light theme toggle, reduced-motion storyboard, FAQ accordion, mobile drawer `Escape` dismissal, and customer vs. admin header destinations.
- [`apps/web/tests/landing.test.tsx`](../apps/web/tests/landing.test.tsx) & [`apps/web/tests/spatial-booking-dashboard.test.tsx`](../apps/web/tests/spatial-booking-dashboard.test.tsx).
- [`tests/webgl-e2e/landing-cinematic.spec.ts`](../tests/webgl-e2e/landing-cinematic.spec.ts) — End-to-end Chromium/Edge WebGL verification, `axe-core` WCAG 2.1 AA audits, CDP telemetry, responsive screenshots, and scroll-sequence video capture.

---

## 2. Public Asset Paths & Verified Frame Count

- **Manifest**: `/evenity-scroll/manifest.json` (`apps/web/public/evenity-scroll/manifest.json`)
- **Provenance README**: `/evenity-scroll/README.txt`
- **Desktop Full HD Sequence**: `/evenity-scroll/frames/frame-0001.webp` → `/evenity-scroll/frames/frame-0240.webp` (**240 verified frames**, `1920 × 1080`, 16:9 WebP, 0 missing files)
- **Mobile Responsive Sequence**: `/evenity-scroll/frames-mobile/frame-0001.webp` → `/evenity-scroll/frames-mobile/frame-0240.webp` (**240 verified frames**, `960 × 540`, 16:9 Lanczos downscale, `6.89 MB` total)
- **Supporting Editorial Assets**: `/programme/comedy.webp`, `/programme/musicals.webp`

---

## 3. Final Chapter-to-Frame Mapping

| Chapter           | Indicator          | Frames      | Scroll Weight | Dwell | Status                                      |
| ----------------- | ------------------ | ----------- | ------------- | ----- | ------------------------------------------- |
| `discover`        | `01 / DISCOVER`    | `0001–0039` | `15%`         | `0%`  | `available`                                 |
| `choose-event`    | `02 / PERSONALIZE` | `0040–0081` | `17%`         | `0%`  | `available`                                 |
| `enter-venue`     | `03 / IMMERSE`     | `0082–0096` | `10%`         | `22%` | `available`                                 |
| `experience-seat` | `04 / EXPERIENCE`  | `0097–0132` | `22%`         | `15%` | `available`                                 |
| `make-it-yours`   | `05 / PERSONALIZE` | `0133–0173` | `14%`         | `0%`  | `preview` (`Product Preview`)               |
| `reserve`         | `06 / RESERVE`     | `0174–0201` | `12%`         | `0%`  | `preview` (`Illustrative Checkout Preview`) |
| `go-live`         | `07 / GO LIVE`     | `0202–0240` | `10%`         | `24%` | `available`                                 |

---

## 4. Captured Screenshots, Video Recording & Measured Telemetry

All browser captures are saved under [`docs/screenshots/landing-reconstruction/`](../docs/screenshots/landing-reconstruction/):

- **Scroll-Sequence Video Recording (Forward, Stationary Hold & Reverse)**: [`scroll-story-forward-and-reverse.webm`](../docs/screenshots/landing-reconstruction/scroll-story-forward-and-reverse.webm)
- **Desktop & Laptop Viewports**: `01-desktop-hero-1920x1080.png`, `02-laptop-hero-1366x768.png`, `03-laptop-hero-1280x720.png`, `04-desktop-hero-1440x900.png`
- **All 7 Synchronized Story Chapters**: `05-chapter-01-discover.png` through `11-chapter-07-digital-ticket-240.png` (`recordedForwardFrames: [1, 21, 59, 91, 116, 153, 188, 240]`)
- **Stationary Frame Proof**: Sampled at `t = 0ms`, `300ms`, and `600ms` at progress `0.52` → `116 === 116 === 116` (recorded in [`performance-metrics.json`](../docs/screenshots/landing-reconstruction/performance-metrics.json))
- **Light & Dark Appearances**: `12-light-theme-chapter-04.png` (verifying theme switch preserves exact scroll & frame `116`), `20-light-theme-hero-1440x900.png`, `21-light-theme-categories.png`
- **Platform & 3D Sections**: `13-entertainment-categories.png`, `14-interactive-3d-seat-view.png`, `15-interactive-3d-view-quality.png`, `16-platform-capabilities.png`, `18-reliability-and-faq.png`, `19-final-cta-and-footer.png`
- **Tablet, Mobile & Reduced Motion**: `22-tablet-portrait-820x1180.png`, `23-mobile-hero-390x844.png`, `24-mobile-chapter-04-390x844.png`, `25-mobile-navigation-drawer.png`, `26-reduced-motion-storyboard.png`

### Measured Browser Performance (`performance-metrics.json`)

- **Startup Frame Network Requests (before scrolling)**: `7` requests (Frame `0001` + bounded window, preventing a 240-request startup flood)
- **Cumulative Layout Shift (`CLS`) across full tour, 3D demo & theme toggle**: `0.0006`
- **Chromium JS Heap Used (after full 240-frame scrub + live Three.js WebGL demo)**: `20.71 MB` (`47.51 MB` total allocated)
- **DOM Node Count**: `2,535`

---

## 5. Product Preview vs. Available Functionality Distinction

- **Frame Sequence Footage (`0001–0240`)**: Explicitly badged `Product Preview` — AI-generated illustrative demonstration sequence, never represented as a verified capture of live production inventory.
- **Refreshments & Checkout (`Chapters 05 & 06`)**: Badged `Product Preview` and `Illustrative Checkout Preview`. Authenticated Evenity routes implement food add-ons, coupons, 5-minute seat holds, and row-locked reservations, while payment verification runs strictly via Evenity's deterministic HMAC sandbox adapter (`SANDBOX_TEST_ONLY` — live card and Apple Pay collection shown in the illustrative footage are not active).
- **Digital Pass (`Chapter 07` & Final CTA)**: Authenticated bookings issue signed digital passes, printable views, `.ics` calendar exports, and admin atomic QR check-in (`POST /api/admin/check-in/scan`), whereas Apple Wallet `.pkpass` provisioning is not enabled and the QR code inside `frame-0240.webp` is labeled an illustrative specimen.
