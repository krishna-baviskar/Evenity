# Source and configuration file reference

Entries are grouped by owning directory. Named exports identify entry points. Generated clients, binary artwork, private session history and build outputs are outside this source inventory.

## `.`

- [.prettierrc.json](../.prettierrc.json)
- [docker-compose.yml](../docker-compose.yml)
- [eslint.config.mjs](../eslint.config.mjs)
- [package-lock.json](../package-lock.json)
- [package.json](../package.json)
- [playwright.config.ts](../playwright.config.ts)
- [playwright.webgl.config.ts](../playwright.webgl.config.ts)
- [tsconfig.base.json](../tsconfig.base.json)
- [tsconfig.tools.json](../tsconfig.tools.json)
- [vercel.json](../vercel.json)
- [vitest.config.ts](../vitest.config.ts)
- [vitest.coverage.config.ts](../vitest.coverage.config.ts)
- [vitest.db.config.ts](../vitest.db.config.ts)

## `.github/workflows`

- [ci.yml](../.github/workflows/ci.yml)

## `apps/api`

- [package.json](../apps/api/package.json)
- [prisma.config.ts](../apps/api/prisma.config.ts)
- [tsconfig.build.json](../apps/api/tsconfig.build.json)
- [tsconfig.json](../apps/api/tsconfig.json)

## `apps/api/prisma`

- [schema.prisma](../apps/api/prisma/schema.prisma)

## `apps/api/prisma/migrations/20261211000000_create_users`

- [migration.sql](../apps/api/prisma/migrations/20261211000000_create_users/migration.sql)

## `apps/api/prisma/migrations/20261211000100_create_events`

- [migration.sql](../apps/api/prisma/migrations/20261211000100_create_events/migration.sql)

## `apps/api/prisma/migrations/20261211000200_index_upcoming_events`

- [migration.sql](../apps/api/prisma/migrations/20261211000200_index_upcoming_events/migration.sql)

## `apps/api/prisma/migrations/20261211000300_create_bookings`

- [migration.sql](../apps/api/prisma/migrations/20261211000300_create_bookings/migration.sql)

## `apps/api/prisma/migrations/20261211000400_add_assigned_seating`

- [migration.sql](../apps/api/prisma/migrations/20261211000400_add_assigned_seating/migration.sql)

## `apps/api/prisma/migrations/20261212000100_event_programme`

- [migration.sql](../apps/api/prisma/migrations/20261212000100_event_programme/migration.sql)

## `apps/api/prisma/migrations/20261212000200_account_favourites`

- [migration.sql](../apps/api/prisma/migrations/20261212000200_account_favourites/migration.sql)

## `apps/api/prisma/migrations/20261212000300_commercial_platform`

- [migration.sql](../apps/api/prisma/migrations/20261212000300_commercial_platform/migration.sql)

## `apps/api/prisma/migrations/20261213000100_google_oauth_identities`

- [migration.sql](../apps/api/prisma/migrations/20261213000100_google_oauth_identities/migration.sql)

## `apps/api/src`

- [app.ts](../apps/api/src/app.ts) — `createApp`
- [database.ts](../apps/api/src/database.ts) — `createDatabase`
- [index.mts](../apps/api/src/index.mts)
- [server.ts](../apps/api/src/server.ts)

## `apps/api/src/auth`

- [access.ts](../apps/api/src/auth/access.ts) — `identitySchema`, `AuthenticatedIdentity`, `createAuthentication`, `requireRoles`, `requireIdentity`
- [errors.ts](../apps/api/src/auth/errors.ts) — `EmailConflict`, `InvalidCredentials`, `AuthenticationRequired`, `InsufficientPermissions`, `RateLimitExceeded`
- [google.ts](../apps/api/src/auth/google.ts) — `GoogleAuthConfig`, `GoogleIdTokenClaims`, `GoogleIdTokenVerifier`, `googleLoginSchema`, `googleLinkSchema`
- [login-schema.ts](../apps/api/src/auth/login-schema.ts) — `loginSchema`, `LoginInput`
- [login.ts](../apps/api/src/auth/login.ts) — `login`
- [passwords.ts](../apps/api/src/auth/passwords.ts) — `hashPassword`, `verifyPassword`
- [provision-admin.ts](../apps/api/src/auth/provision-admin.ts) — `InvalidAdministratorInput`, `provisionAdministrator`
- [rate-limit.ts](../apps/api/src/auth/rate-limit.ts) — `limitAuthRequests`
- [register-customer.ts](../apps/api/src/auth/register-customer.ts) — `registerCustomer`
- [registration-schema.ts](../apps/api/src/auth/registration-schema.ts) — `normalizedEmail`, `passwordInput`, `registrationSchema`, `RegistrationInput`
- [router.ts](../apps/api/src/auth/router.ts) — `GoogleAuthRouterOptions`, `createAuthRouter`
- [tokens.ts](../apps/api/src/auth/tokens.ts) — `Clock`, `JwtConfig`, `readJwtConfig`, `createJwtService`
- [user-repository.ts](../apps/api/src/auth/user-repository.ts) — `NewUser`, `CredentialUser`, `findUserIdentity`, `findUserCredentials`, `createUser`

## `apps/api/src/bookings`

- [book-event.ts](../apps/api/src/bookings/book-event.ts) — `bookEvent`
- [booking-input.ts](../apps/api/src/bookings/booking-input.ts) — `bookingInput`, `cancellationInput`, `parseBookingId`
- [booking-repository.ts](../apps/api/src/bookings/booking-repository.ts) — `findPersonalBookings`, `findOwnedBookingEvent`, `lockOwnedBooking`, `sumConfirmedTickets`, `releaseBooking`
- [booking-view.ts](../apps/api/src/bookings/booking-view.ts) — `toBookingDetails`, `toBookingLifecycleDetails`, `toBookingEventDetails`
- [cancel-booking.ts](../apps/api/src/bookings/cancel-booking.ts) — `cancelBooking`
- [errors.ts](../apps/api/src/bookings/errors.ts) — `EventAlreadyStarted`, `InsufficientSeats`, `SeatUnavailable`, `BookingNotFound`, `BookingAlreadyCancelled`
- [holds.ts](../apps/api/src/bookings/holds.ts) — `DEFAULT_HOLD_DURATION_MS`, `expireStaleHolds`, `countActiveHeldTickets`, `createSeatHold`, `releaseSeatHold`
- [integrity-audit.ts](../apps/api/src/bookings/integrity-audit.ts) — `auditBookingIntegrity`
- [router.ts](../apps/api/src/bookings/router.ts) — `createBookingRouter`, `createPersonalBookingRouter`

## `apps/api/src/catalogue`

- [catalogue-persistence.ts](../apps/api/src/catalogue/catalogue-persistence.ts) — `PlannedCatalogueEvent`, `BatchPersistSummary`, `persistPlannedEventsInBatches`, `readSyncBaselineCheckpoint`, `writeSyncBaselineCheckpoint`
- [check-catalogue.ts](../apps/api/src/catalogue/check-catalogue.ts) — `EXPECTED_TABLES`, `SUPPORTED_CATEGORIES`, `SUPPORTED_VENUE_TEMPLATES`, `CatalogueCheckOptions`, `CatalogueCheckReport`
- [cli-args.ts](../apps/api/src/catalogue/cli-args.ts) — `ParsedImportArgs`, `ParsedSyncArgs`, `parseImportArgs`, `parseSyncArgs`, `hasHelpFlag`
- [generate-demo-events.ts](../apps/api/src/catalogue/generate-demo-events.ts) — `LiveDemoCategory`, `DEMO_EVENT_QUOTAS`, `DemoLiveEventPlan`, `BuildDemoLiveEventsOptions`, `buildDemoLiveEventPlans`
- [generate-showtimes.ts](../apps/api/src/catalogue/generate-showtimes.ts) — `IST_SCREENING_SLOTS`, `IST_LIVE_EVENT_SLOTS`, `istDateString`, `addDaysToIstDate`, `istSlotToUtcDate`
- [generate-venues.ts](../apps/api/src/catalogue/generate-venues.ts) — `SUPPORTED_CITIES`, `SupportedCity`, `CITY_CODES`, `CatalogueHallPlan`, `CatalogueVenuePlan`
- [import-movies.ts](../apps/api/src/catalogue/import-movies.ts) — `MovieScreeningPlanOptions`, `MovieScreeningPlanResult`, `buildMovieScreeningPlans`, `CatalogueImportOptions`, `CatalogueImportPlanSummary`
- [pricing.ts](../apps/api/src/catalogue/pricing.ts) — `CatalogueCategory`, `computeCategoryPriceMinor`, `computeClassPrices`
- [safety.ts](../apps/api/src/catalogue/safety.ts) — `SanitizedDatabaseInfo`, `sanitizeDatabaseConnectionInfo`, `resolveProductionDatabaseUrl`, `SYNCABLE_EVENT_FIELDS`, `SyncableEventField`
- [synchronize-metadata.ts](../apps/api/src/catalogue/synchronize-metadata.ts) — `SynchronizeCatalogueOptions`, `SynchronizeCatalogueResult`, `synchronizeTmdbCatalogue`
- [venue-layouts.ts](../apps/api/src/catalogue/venue-layouts.ts) — `buildCinemaAssignedLayout`, `buildCinemaGeneralLayout`, `buildTheatreAssignedLayout`, `buildConcertAssignedLayout`, `buildConcertGeneralLayout`
- [verify-catalogue.ts](../apps/api/src/catalogue/verify-catalogue.ts) — `BookingIntegrityReport`, `CatalogueVerificationReport`, `verifyCatalogue`

## `apps/api/src/commands`

- [audit-bookings.ts](../apps/api/src/commands/audit-bookings.ts)
- [check-catalogue.ts](../apps/api/src/commands/check-catalogue.ts)
- [import-catalogue.ts](../apps/api/src/commands/import-catalogue.ts)
- [provision-admin.ts](../apps/api/src/commands/provision-admin.ts)
- [seed-repertoire.ts](../apps/api/src/commands/seed-repertoire.ts)
- [sync-catalogue.ts](../apps/api/src/commands/sync-catalogue.ts)
- [verify-catalogue.ts](../apps/api/src/commands/verify-catalogue.ts)

## `apps/api/src/commerce`

- [admin-operations.ts](../apps/api/src/commerce/admin-operations.ts) — `createAdminOperationsRouter`
- [checkout-payments.ts](../apps/api/src/commerce/checkout-payments.ts) — `SANDBOX_PAYMENT_PROVIDER`, `isSimulatedEventCode`, `assertDemonstrationPaymentAllowed`, `cancelCommercialOrderOnBookingCancel`, `createCheckoutRouter`
- [errors.ts](../apps/api/src/commerce/errors.ts) — `InsufficientStock`, `CouponNotEligible`, `CouponCodeConflict`, `OrderNotFound`, `PaymentNotFound`
- [food-coupons.ts](../apps/api/src/commerce/food-coupons.ts) — `createFoodRouter`, `calculateCouponDiscountMinor`, `createCouponRouter`
- [ticket-tokens.ts](../apps/api/src/commerce/ticket-tokens.ts) — `signPaymentVerification`, `verifyPaymentVerification`, `signWebhookPayload`, `verifyWebhookSignature`, `signTicketQrToken`
- [tickets-engagement.ts](../apps/api/src/commerce/tickets-engagement.ts) — `createTicketsRouter`, `createNotificationsRouter`, `readPublishedEventReviews`, `createEventReviewsRouter`

## `apps/api/src/events`

- [class-pricing.ts](../apps/api/src/events/class-pricing.ts) — `parseClassPrices`, `resolveSeatPriceMinor`
- [errors.ts](../apps/api/src/events/errors.ts) — `EventCodeConflict`, `EventNotFound`, `InventoryLimitExceeded`, `EventHasActiveBookings`, `VenueNotFound`
- [event-input.ts](../apps/api/src/events/event-input.ts) — `maxEventInteger`, `seatCountSchema`, `createEventSchema`, `EventCreation`, `addSeatsSchema`
- [event-lock.ts](../apps/api/src/events/event-lock.ts) — `LockedEvent`, `withActiveEvent`, `withEventTransaction`, `lockEvent`
- [event-repository.ts](../apps/api/src/events/event-repository.ts) — `createEvent`, `findUpcomingEvents`, `findPublicUpcomingEvents`, `findManagedEvents`, `updateEvent`
- [public-router.ts](../apps/api/src/events/public-router.ts) — `createPublicEventRouter`
- [router.ts](../apps/api/src/events/router.ts) — `createEventRouter`
- [showtimes.ts](../apps/api/src/events/showtimes.ts) — `scheduleShowtimesSchema`, `classPricingSchema`, `publicationStatusSchema`, `listEventShowtimes`, `scheduleEventShowtimes`
- [venue-seating.ts](../apps/api/src/events/venue-seating.ts) — `venueConfigurationSchema`, `VenueConfiguration`, `materializeSeats`, `configureEventVenue`, `replaceVenueSeats`

## `apps/api/src/http`

- [cors.ts](../apps/api/src/http/cors.ts) — `createCors`
- [errors.ts](../apps/api/src/http/errors.ts) — `InvalidRequest`, `handleApiError`

## `apps/api/src/integrations/tmdb`

- [client.ts](../apps/api/src/integrations/tmdb/client.ts) — `TmdbConfigError`, `TmdbAuthError`, `TmdbNotFoundError`, `TmdbRateLimitError`, `TmdbValidationError`
- [images.ts](../apps/api/src/integrations/tmdb/images.ts) — `TmdbImageSelection`, `selectImageSizes`, `sanitizeTmdbImagePath`, `buildTmdbImageUrl`, `buildTmdbImageUrls`
- [normalizer.ts](../apps/api/src/integrations/tmdb/normalizer.ts) — `DEFAULT_TMDB_LANGUAGES`, `mapOriginalLanguage`, `deterministicMovieSeriesId`, `normalizeTmdbMovie`, `CinemaEventMetadata`
- [types.ts](../apps/api/src/integrations/tmdb/types.ts) — `tmdbConfigurationSchema`, `TmdbConfiguration`, `tmdbGenreSchema`, `tmdbGenreListSchema`, `TmdbGenre`

## `apps/api/src/venues`

- [router.ts](../apps/api/src/venues/router.ts) — `createVenueRouter`

## `apps/api/tests`

- [admin-provision.db.test.ts](../apps/api/tests/admin-provision.db.test.ts)
- [assigned-seating.db.test.ts](../apps/api/tests/assigned-seating.db.test.ts)
- [auth-access.test.ts](../apps/api/tests/auth-access.test.ts)
- [auth-google.db.test.ts](../apps/api/tests/auth-google.db.test.ts)
- [auth-google.test.ts](../apps/api/tests/auth-google.test.ts)
- [auth-login.db.test.ts](../apps/api/tests/auth-login.db.test.ts)
- [auth-registration.db.test.ts](../apps/api/tests/auth-registration.db.test.ts)
- [booking-cancellation-concurrency.db.test.ts](../apps/api/tests/booking-cancellation-concurrency.db.test.ts)
- [booking-cancellation.db.test.ts](../apps/api/tests/booking-cancellation.db.test.ts)
- [booking-history.db.test.ts](../apps/api/tests/booking-history.db.test.ts)
- [booking-input.test.ts](../apps/api/tests/booking-input.test.ts)
- [booking-integrity.db.test.ts](../apps/api/tests/booking-integrity.db.test.ts)
- [booking-storage.db.test.ts](../apps/api/tests/booking-storage.db.test.ts)
- [bookings-concurrency.db.test.ts](../apps/api/tests/bookings-concurrency.db.test.ts)
- [bookings.db.test.ts](../apps/api/tests/bookings.db.test.ts)
- [catalogue-cli.test.ts](../apps/api/tests/catalogue-cli.test.ts)
- [catalogue-demo-events.test.ts](../apps/api/tests/catalogue-demo-events.test.ts)
- [catalogue-import.db.test.ts](../apps/api/tests/catalogue-import.db.test.ts)
- [catalogue-venues-showtimes.test.ts](../apps/api/tests/catalogue-venues-showtimes.test.ts)
- [commercial-checkout-payments.db.test.ts](../apps/api/tests/commercial-checkout-payments.db.test.ts)
- [commercial-holds-showtimes.db.test.ts](../apps/api/tests/commercial-holds-showtimes.db.test.ts)
- [commercial-tickets-admin.db.test.ts](../apps/api/tests/commercial-tickets-admin.db.test.ts)
- [event-input.test.ts](../apps/api/tests/event-input.test.ts)
- [events-create.db.test.ts](../apps/api/tests/events-create.db.test.ts)
- [events-list.db.test.ts](../apps/api/tests/events-list.db.test.ts)
- [events-manage.db.test.ts](../apps/api/tests/events-manage.db.test.ts)
- [events-search.db.test.ts](../apps/api/tests/events-search.db.test.ts)
- [events.smoke.ts](../apps/api/tests/events.smoke.ts)
- [health.test.ts](../apps/api/tests/health.test.ts)
- [http-security.test.ts](../apps/api/tests/http-security.test.ts)
- [inventory.db.test.ts](../apps/api/tests/inventory.db.test.ts)
- [login.test.ts](../apps/api/tests/login.test.ts)
- [postgres.db.test.ts](../apps/api/tests/postgres.db.test.ts)
- [provision-admin.test.ts](../apps/api/tests/provision-admin.test.ts)
- [public-discovery-boundary.test.ts](../apps/api/tests/public-discovery-boundary.test.ts)
- [public-events.test.ts](../apps/api/tests/public-events.test.ts)
- [registration-schema.test.ts](../apps/api/tests/registration-schema.test.ts)
- [test-auth.ts](../apps/api/tests/test-auth.ts) — `testJwt`, `testClock`, `createAuthTestApp`
- [test-event-lock.ts](../apps/api/tests/test-event-lock.ts) — `contendForEvent`
- [test-events.ts](../apps/api/tests/test-events.ts) — `eventTime`, `eventInput`, `createEventTestContext`, `EventTestContext`
- [test-inventory.ts](../apps/api/tests/test-inventory.ts) — `expectInventory`
- [test-postgres.ts](../apps/api/tests/test-postgres.ts) — `testDatabase`, `connectTestPostgres`, `createMigratedTestDatabase`
- [tmdb-client.test.ts](../apps/api/tests/tmdb-client.test.ts)
- [tmdb-normalizer.test.ts](../apps/api/tests/tmdb-normalizer.test.ts)
- [tokens.test.ts](../apps/api/tests/tokens.test.ts)

## `apps/web`

- [index.html](../apps/web/index.html)
- [package.json](../apps/web/package.json)
- [tsconfig.json](../apps/web/tsconfig.json)
- [vite.config.ts](../apps/web/vite.config.ts)

## `apps/web/public/evenity-scroll`

- [manifest.json](../apps/web/public/evenity-scroll/manifest.json)

## `apps/web/src`

- [App.tsx](../apps/web/src/App.tsx) — `App`
- [LandingPage.tsx](../apps/web/src/LandingPage.tsx) — `LandingContent`, `LandingExperience`
- [main.ts](../apps/web/src/main.ts)
- [style.css](../apps/web/src/style.css)
- [workspace.css](../apps/web/src/workspace.css)

## `apps/web/src/admin`

- [AdminEventsPage.tsx](../apps/web/src/admin/AdminEventsPage.tsx) — `AdminEventsPage`
- [AdminOperationsSuite.tsx](../apps/web/src/admin/AdminOperationsSuite.tsx) — `AdminOperationsSuite`
- [AuditoriumPreview.tsx](../apps/web/src/admin/AuditoriumPreview.tsx) — `AuditoriumPreview`
- [CommandDisplay.tsx](../apps/web/src/admin/CommandDisplay.tsx) — `CommandDisplay`
- [EventActionDialog.tsx](../apps/web/src/admin/EventActionDialog.tsx) — `EventAction`, `ActionFeedback`, `EventActionDialog`
- [EventEditorPage.tsx](../apps/web/src/admin/EventEditorPage.tsx) — `EventEditorPage`
- [api.ts](../apps/web/src/admin/api.ts) — `createEvent`, `updateEvent`, `configureEventVenue`, `addEventSeats`, `deleteEvent`
- [event-editor.css](../apps/web/src/admin/event-editor.css)
- [event-form.ts](../apps/web/src/admin/event-form.ts) — `editableEvent`, `newEvent`, `eventFormInput`, `changedEventFields`
- [venue-draft.ts](../apps/web/src/admin/venue-draft.ts) — `BlockEdits`, `VenueEdits`, `editorVenueBase`, `makeVenueDraft`

## `apps/web/src/auth`

- [AuthLayout.tsx](../apps/web/src/auth/AuthLayout.tsx) — `AuthDraft`, `AuthLayout`
- [GoogleSignInButton.tsx](../apps/web/src/auth/GoogleSignInButton.tsx) — `GoogleSignInButton`
- [LoginPage.tsx](../apps/web/src/auth/LoginPage.tsx) — `LoginPage`
- [RegisterPage.tsx](../apps/web/src/auth/RegisterPage.tsx) — `RegisterPage`
- [api.ts](../apps/web/src/auth/api.ts) — `publicUserSchema`, `login`, `createGoogleChallenge`, `loginWithGoogle`, `register`
- [auth.css](../apps/web/src/auth/auth.css)
- [google-gsi.ts](../apps/web/src/auth/google-gsi.ts) — `GoogleCredentialResponse`, `GoogleAccountsId`, `resetGoogleIdentityLoaderForTest`, `generateClientNonce`, `readGoogleWebClientId`
- [machine.ts](../apps/web/src/auth/machine.ts) — `mountMachine`
- [navigation.tsx](../apps/web/src/auth/navigation.tsx) — `resolveReturnTo`, `signedInDestination`, `RequireSession`
- [session.tsx](../apps/web/src/auth/session.tsx) — `AuthState`, `AuthProvider`, `useAuth`, `AccountApi`, `useOptionalAccountApi`

## `apps/web/src/bookings`

- [BookPage.tsx](../apps/web/src/bookings/BookPage.tsx) — `BookPage`
- [BookingExperiencePage.tsx](../apps/web/src/bookings/BookingExperiencePage.tsx) — `BookingExperiencePage`
- [CommercialCheckoutDialog.tsx](../apps/web/src/bookings/CommercialCheckoutDialog.tsx) — `CommercialCheckoutDialog`
- [DigitalPassDialog.tsx](../apps/web/src/bookings/DigitalPassDialog.tsx) — `DigitalPassDialog`
- [OffersPage.tsx](../apps/web/src/bookings/OffersPage.tsx) — `OffersPage`
- [TicketCard.tsx](../apps/web/src/bookings/TicketCard.tsx) — `TicketCard`
- [WalletPage.tsx](../apps/web/src/bookings/WalletPage.tsx) — `WalletPage`
- [api.ts](../apps/web/src/bookings/api.ts) — `bookEvent`, `listBookings`, `cancelBooking`
- [booking-state.ts](../apps/web/src/bookings/booking-state.ts) — `isUpcomingBooking`, `BookingReview`, `BookingState`, `bookingRejection`, `bookingMessage`
- [commerce-api.ts](../apps/web/src/bookings/commerce-api.ts) — `createHoldRequest`, `releaseHoldRequest`, `listFoodProducts`, `listCoupons`, `previewCouponRequest`
- [queries.ts](../apps/web/src/bookings/queries.ts) — `bookingHistory`, `readFreshHistory`
- [useBookingWorkflow.ts](../apps/web/src/bookings/useBookingWorkflow.ts) — `useBookingWorkflow`

## `apps/web/src/components/landing`

- [ChapterOverlay.tsx](../apps/web/src/components/landing/ChapterOverlay.tsx) — `ChapterOverlay`
- [ChapterProgress.tsx](../apps/web/src/components/landing/ChapterProgress.tsx) — `ChapterProgressRail`, `StoryFooterControls`
- [CinematicHero.tsx](../apps/web/src/components/landing/CinematicHero.tsx) — `CinematicHero`
- [EntertainmentCarousel.tsx](../apps/web/src/components/landing/EntertainmentCarousel.tsx) — `EntertainmentCarousel`
- [FinalCallToAction.tsx](../apps/web/src/components/landing/FinalCallToAction.tsx) — `FinalCallToAction`
- [FrameSequenceCanvas.tsx](../apps/web/src/components/landing/FrameSequenceCanvas.tsx) — `FrameSequenceCanvas`
- [LandingFAQ.tsx](../apps/web/src/components/landing/LandingFAQ.tsx) — `LandingFAQ`
- [LandingFooter.tsx](../apps/web/src/components/landing/LandingFooter.tsx) — `LandingFooter`
- [LandingNavigation.tsx](../apps/web/src/components/landing/LandingNavigation.tsx) — `LandingNavigation`
- [PlatformFeatures.tsx](../apps/web/src/components/landing/PlatformFeatures.tsx) — `PlatformFeatures`
- [ReliabilitySection.tsx](../apps/web/src/components/landing/ReliabilitySection.tsx) — `ReliabilitySection`
- [ScrollIndicator.tsx](../apps/web/src/components/landing/ScrollIndicator.tsx) — `ScrollIndicator`
- [ScrollStory.tsx](../apps/web/src/components/landing/ScrollStory.tsx) — `ScrollStory`
- [UpcomingEventsPreview.tsx](../apps/web/src/components/landing/UpcomingEventsPreview.tsx) — `UpcomingEventsPreview`
- [curatePreviewEvents.ts](../apps/web/src/components/landing/curatePreviewEvents.ts) — `LANDING_PREVIEW_LIMIT`, `deduplicatePreviewEvents`, `selectFeaturedPreviewEvents`

## `apps/web/src/components/loading`

- [AuthEntranceTransition.tsx](../apps/web/src/components/loading/AuthEntranceTransition.tsx) — `AuthEntranceTransition`
- [BrandLoadingIndicator.tsx](../apps/web/src/components/loading/BrandLoadingIndicator.tsx) — `BrandLoadingIndicator`
- [CinematicSplashScreen.tsx](../apps/web/src/components/loading/CinematicSplashScreen.tsx) — `PointerOffsetInput`, `clampSplashPointerOffset`, `CinematicSplashScreenProps`, `CinematicSplashScreen`
- [CommandCentreLoader.tsx](../apps/web/src/components/loading/CommandCentreLoader.tsx) — `CommandCentreLoader`
- [EvenityTicketMark.tsx](../apps/web/src/components/loading/EvenityTicketMark.tsx) — `EvenityTicketMark`
- [InitialBrandFallback.tsx](../apps/web/src/components/loading/InitialBrandFallback.tsx) — `InitialBrandFallback`
- [LoadingErrorState.tsx](../apps/web/src/components/loading/LoadingErrorState.tsx) — `LoadingErrorState`
- [LoadingProgress.tsx](../apps/web/src/components/loading/LoadingProgress.tsx) — `LoadingProgress`
- [LoadingSkeletons.tsx](../apps/web/src/components/loading/LoadingSkeletons.tsx) — `EventHeroSkeleton`, `SpotlightCardSkeleton`, `EventPosterSkeleton`, `EventsPageSkeleton`, `SearchResultsSkeleton`
- [RouteLoadingFallback.tsx](../apps/web/src/components/loading/RouteLoadingFallback.tsx) — `RouteLoadingFallback`
- [RouteTransition.tsx](../apps/web/src/components/loading/RouteTransition.tsx) — `RouteTransition`
- [SplashTicketScene.tsx](../apps/web/src/components/loading/SplashTicketScene.tsx) — `SplashTicketSceneProps`, `SplashTicketScene`
- [TicketEmblem3D.tsx](../apps/web/src/components/loading/TicketEmblem3D.tsx) — `TicketEmblem3DProps`, `TicketEmblem3D`
- [VenueAssemblyScene.tsx](../apps/web/src/components/loading/VenueAssemblyScene.tsx) — `VenueVisualKind`, `VenueAssemblyScene`
- [VenueLoadingScreen.tsx](../apps/web/src/components/loading/VenueLoadingScreen.tsx) — `mapCategoryToVenueKind`, `VenueLoadingScreen`

## `apps/web/src/events`

- [CityChooser.tsx](../apps/web/src/events/CityChooser.tsx) — `CityChooser`
- [DiscoveryCollections.tsx](../apps/web/src/events/DiscoveryCollections.tsx) — `Collection`, `DiscoveryCollections`
- [DiscoveryTools.tsx](../apps/web/src/events/DiscoveryTools.tsx) — `filterGroups`, `DiscoveryTools`
- [EventCard.tsx](../apps/web/src/events/EventCard.tsx) — `EventCard`
- [EventDetailsButton.tsx](../apps/web/src/events/EventDetailsButton.tsx) — `EventDetailsButton`
- [EventReviewsSection.tsx](../apps/web/src/events/EventReviewsSection.tsx) — `EventReviewsSection`
- [EventVenuePreview.tsx](../apps/web/src/events/EventVenuePreview.tsx) — `EventVenuePreview`
- [EventsPage.tsx](../apps/web/src/events/EventsPage.tsx) — `EventsPage`
- [FeaturedEvents.tsx](../apps/web/src/events/FeaturedEvents.tsx) — `FeaturedEvents`
- [SearchForm.tsx](../apps/web/src/events/SearchForm.tsx) — `SearchForm`
- [api.ts](../apps/web/src/events/api.ts) — `eventInteger`, `eventSchema`, `listEvents`, `searchEvents`, `fetchEventSeatMap`
- [availability.ts](../apps/web/src/events/availability.ts) — `eventAvailability`
- [city-preference.ts](../apps/web/src/events/city-preference.ts) — `useCityPreference`
- [discovery-tools.css](../apps/web/src/events/discovery-tools.css)
- [discovery.css](../apps/web/src/events/discovery.css)
- [event-artwork.ts](../apps/web/src/events/event-artwork.ts) — `eventArtwork`
- [poster-wall.css](../apps/web/src/events/poster-wall.css)
- [queries.ts](../apps/web/src/events/queries.ts) — `discoveryEvents`, `favouriteEvents`, `managedEvents`, `useEventSeatMap`, `useEventShowtimes`
- [search-input.ts](../apps/web/src/events/search-input.ts) — `filterNames`, `FilterValues`, `FilterErrors`, `readFilters`, `searchFilters`
- [viewing-history.ts](../apps/web/src/events/viewing-history.ts) — `useViewingHistory`

## `apps/web/src/hooks`

- [useFrameSequence.ts](../apps/web/src/hooks/useFrameSequence.ts) — `FrameSequenceController`, `useFrameSequence`
- [useReducedMotion.ts](../apps/web/src/hooks/useReducedMotion.ts) — `MotionOverride`, `useReducedMotion`
- [useScrollStory.ts](../apps/web/src/hooks/useScrollStory.ts) — `ScrollStoryBinding`, `useScrollStory`

## `apps/web/src/legal`

- [LegalPageLayout.tsx](../apps/web/src/legal/LegalPageLayout.tsx) — `LegalSection`, `LegalPageLayout`
- [PrivacyPolicyPage.tsx](../apps/web/src/legal/PrivacyPolicyPage.tsx) — `PrivacyPolicyPage`
- [TermsConditionsPage.tsx](../apps/web/src/legal/TermsConditionsPage.tsx) — `TermsConditionsPage`
- [legalContact.tsx](../apps/web/src/legal/legalContact.tsx) — `LEGAL_EFFECTIVE_DATE`, `LEGAL_LAST_UPDATED`, `EVENITY_REPO_URL`, `readConfiguredPrivacyEmail`, `LegalContactBlock`

## `apps/web/src/lib`

- [http.ts](../apps/web/src/lib/http.ts) — `ApiError`, `outcomeUncertain`, `request`
- [money.ts](../apps/web/src/lib/money.ts) — `parseRupees`, `multiplyPaise`, `asRupeeInput`, `formatInr`
- [numbers.ts](../apps/web/src/lib/numbers.ts) — `maxEventInteger`, `parseWholeNumber`
- [server-state.ts](../apps/web/src/lib/server-state.ts) — `accountKey`, `eventKey`, `bookingKey`, `refreshQueries`, `retryRead`
- [time.tsx](../apps/web/src/lib/time.tsx) — `timeZone`, `toLocalInput`, `localToUtc`, `Time`, `useStartClock`

## `apps/web/src/lib/landing`

- [canvasRenderer.ts](../apps/web/src/lib/landing/canvasRenderer.ts) — `CanvasDrawRect`, `computeAspectFitRect`, `syncCanvasBackingStore`, `drawDecodedFrameToCanvas`
- [frameCache.ts](../apps/web/src/lib/landing/frameCache.ts) — `ClosableFrameResource`, `BoundedFrameCache`
- [frameLoader.ts](../apps/web/src/lib/landing/frameLoader.ts) — `DecodedFrame`, `FrameDecoder`, `createBrowserFrameDecoder`, `selectDisplayableFrame`, `buildPriorityWindow`
- [scrollMapping.ts](../apps/web/src/lib/landing/scrollMapping.ts) — `clampProgress`, `frameFromLinearProgress`, `formatFrameFilename`, `resolveFrameUrl`, `resolveLandingAssetUrl`
- [storyChapters.ts](../apps/web/src/lib/landing/storyChapters.ts) — `TOTAL_FRAME_COUNT`, `SOURCE_FRAME_WIDTH`, `SOURCE_FRAME_HEIGHT`, `ChapterAction`, `ChapterOverlayPosition`

## `apps/web/src/lib/loading`

- [index.ts](../apps/web/src/lib/loading/index.ts)
- [loadingContext.tsx](../apps/web/src/lib/loading/loadingContext.tsx) — `LoadingContextValue`, `LoadingProvider`, `useLoading`, `useTrackLoading`
- [loadingMessages.ts](../apps/web/src/lib/loading/loadingMessages.ts) — `LOADING_MESSAGES`
- [loadingState.ts](../apps/web/src/lib/loading/loadingState.ts) — `normalizeProgress`, `resolveBlockingOperation`, `shouldShowStartupSplash`
- [loadingTypes.ts](../apps/web/src/lib/loading/loadingTypes.ts) — `LoadingLayer`, `LOADING_LAYER_PRIORITY`, `BLOCKING_LAYERS`, `LoadingOperationInput`, `LoadingOperation`

## `apps/web/src/spatial`

- [AdminVenueBuilder.tsx](../apps/web/src/spatial/AdminVenueBuilder.tsx) — `AdminVenueBuilder`
- [AuthEntrancePortal.tsx](../apps/web/src/spatial/AuthEntrancePortal.tsx) — `AuthEntrancePortal`
- [AuthPortalWebglCanvas.tsx](../apps/web/src/spatial/AuthPortalWebglCanvas.tsx) — `PortalDoorState`, `AuthPortalWebglCanvas`
- [BookedVenue.tsx](../apps/web/src/spatial/BookedVenue.tsx) — `BookedVenue`
- [InlineVenueStage3D.tsx](../apps/web/src/spatial/InlineVenueStage3D.tsx) — `InlineVenueStage3D`
- [PostBookingExperience3D.tsx](../apps/web/src/spatial/PostBookingExperience3D.tsx) — `PostBookingExperience3D`
- [TicketRevealWebglCanvas.tsx](../apps/web/src/spatial/TicketRevealWebglCanvas.tsx) — `TicketRevealWebglCanvas`
- [VenueBookingExplorer.tsx](../apps/web/src/spatial/VenueBookingExplorer.tsx) — `BookingSeatingMode`, `VenueBookingExplorer`
- [VenueStageSurface.tsx](../apps/web/src/spatial/VenueStageSurface.tsx) — `VenueStageSurfaceProps`, `VenueStageSurface`
- [VenueWebglCanvas.tsx](../apps/web/src/spatial/VenueWebglCanvas.tsx) — `VenueWebglCanvasProps`, `VenueWebglCanvas`
- [camera-engine.ts](../apps/web/src/spatial/camera-engine.ts)
- [camera-math.ts](../apps/web/src/spatial/camera-math.ts) — `CameraMode`, `CameraTargetRequest`, `clampToVenueBounds`, `resolveCameraTargetPose`, `computeCameraTransitionDuration`
- [experience-mode.tsx](../apps/web/src/spatial/experience-mode.tsx) — `ExperienceMode`, `ExperiencePreference`, `ExperienceModeContextValue`, `detectWebglSupport`, `ExperienceModeProvider`
- [inventory-layout.ts](../apps/web/src/spatial/inventory-layout.ts) — `isAdditionalSeat`, `withInventoryRows`
- [published-layout.ts](../apps/web/src/spatial/published-layout.ts) — `publishedLayout`
- [smart-seat-finder.ts](../apps/web/src/spatial/smart-seat-finder.ts) — `SeatFinderPreference`, `SeatFinderRequest`, `SeatRecommendation`, `recommendSeats`
- [venue-engine.ts](../apps/web/src/spatial/venue-engine.ts) — `Vec3`, `VenueType`, `SeatingClassId`, `SeatStyle`, `HeatmapMode`
- [venue-resolver.ts](../apps/web/src/spatial/venue-resolver.ts) — `usesAuditorium`, `auditoriumTemplate`, `inferVenueTypeFromCategory`, `resolveVenueTemplate`, `resolveVenueConfigForEvent`
- [venue-templates.ts](../apps/web/src/spatial/venue-templates.ts) — `CONCERT_VENUE_CONFIG`, `THEATRE_VENUE_CONFIG`, `SPORTS_VENUE_CONFIG`, `CONFERENCE_VENUE_CONFIG`, `FESTIVAL_VENUE_CONFIG`
- [view-quality.ts](../apps/web/src/spatial/view-quality.ts) — `ViewQualityBand`, `ViewQualityFactors`, `ViewQualityEvaluation`, `VIEW_QUALITY_DISCLAIMER`, `scoreToBand`

## `apps/web/src/spatial/cinema`

- [BookedAuditorium.tsx](../apps/web/src/spatial/cinema/BookedAuditorium.tsx) — `BookedAuditorium`
- [BookedSeatPlan.tsx](../apps/web/src/spatial/cinema/BookedSeatPlan.tsx) — `BookedSeatPlan`
- [CinemaBooking.tsx](../apps/web/src/spatial/cinema/CinemaBooking.tsx) — `CinemaBooking`
- [CinemaCanvas.tsx](../apps/web/src/spatial/cinema/CinemaCanvas.tsx) — `CinemaCanvas`
- [CinemaEventInfo.tsx](../apps/web/src/spatial/cinema/CinemaEventInfo.tsx) — `Schedule`, `CinemaEventInfo`
- [CinemaInterior.tsx](../apps/web/src/spatial/cinema/CinemaInterior.tsx) — `textileGrain`, `CinemaInterior`
- [CinemaSeats.tsx](../apps/web/src/spatial/cinema/CinemaSeats.tsx) — `CinemaSeats`
- [HallCamera.tsx](../apps/web/src/spatial/cinema/HallCamera.tsx) — `HallCamera`
- [HallPreview.tsx](../apps/web/src/spatial/cinema/HallPreview.tsx) — `HallPreview`
- [ProjectionScreen.tsx](../apps/web/src/spatial/cinema/ProjectionScreen.tsx) — `ProjectionScreen`
- [ReservationDialogs.tsx](../apps/web/src/spatial/cinema/ReservationDialogs.tsx) — `ReservationDialogs`
- [SeatComparisonDialog.tsx](../apps/web/src/spatial/cinema/SeatComparisonDialog.tsx) — `SeatComparisonDialog`
- [SeatPanel.tsx](../apps/web/src/spatial/cinema/SeatPanel.tsx) — `classColors`, `SeatPanel`
- [SeatViewQuality.tsx](../apps/web/src/spatial/cinema/SeatViewQuality.tsx) — `SeatViewQuality`
- [cinema-layout.ts](../apps/web/src/spatial/cinema/cinema-layout.ts) — `createCinemaLayout`, `arrangeCinemaBanks`
- [cinema.css](../apps/web/src/spatial/cinema/cinema.css)

## `apps/web/src/spatial/components`

- [AisleLights.tsx](../apps/web/src/spatial/components/AisleLights.tsx) — `AisleLights`
- [BalconyStructure.tsx](../apps/web/src/spatial/components/BalconyStructure.tsx) — `BalconyStructure`
- [CameraController.tsx](../apps/web/src/spatial/components/CameraController.tsx) — `CameraController`
- [CameraHudControls.tsx](../apps/web/src/spatial/components/CameraHudControls.tsx) — `CameraHudControls`
- [HeatmapModeControl.tsx](../apps/web/src/spatial/components/HeatmapModeControl.tsx) — `HeatmapModeControl`
- [LightingRig.tsx](../apps/web/src/spatial/components/LightingRig.tsx) — `LightingRig`
- [RiserDeck.tsx](../apps/web/src/spatial/components/RiserDeck.tsx) — `RiserDeck`
- [ScreenDisplay.tsx](../apps/web/src/spatial/components/ScreenDisplay.tsx) — `ScreenDisplay`
- [SeatPreviewRenderer.tsx](../apps/web/src/spatial/components/SeatPreviewRenderer.tsx) — `SeatPreviewRenderer`
- [SeatingBlockInstanced.tsx](../apps/web/src/spatial/components/SeatingBlockInstanced.tsx) — `SeatingBlockInstanced`
- [SmartSeatFinderPanel.tsx](../apps/web/src/spatial/components/SmartSeatFinderPanel.tsx) — `SmartSeatFinderPanel`
- [StageEffects.tsx](../apps/web/src/spatial/components/StageEffects.tsx) — `StageEffects`
- [StageStructure.tsx](../apps/web/src/spatial/components/StageStructure.tsx) — `StageStructure`
- [VenueInfoOverlay.tsx](../apps/web/src/spatial/components/VenueInfoOverlay.tsx) — `VenueInfoOverlay`
- [VenueShell.tsx](../apps/web/src/spatial/components/VenueShell.tsx) — `VenueShell`

## `apps/web/src/styles`

- [landing.css](../apps/web/src/styles/landing.css)
- [legal.css](../apps/web/src/styles/legal.css)
- [loading.css](../apps/web/src/styles/loading.css)

## `apps/web/src/ui`

- [Appearance.tsx](../apps/web/src/ui/Appearance.tsx) — `AppearanceProvider`, `useAppearance`
- [CustomerNavigation.tsx](../apps/web/src/ui/CustomerNavigation.tsx) — `CustomerNavigation`
- [Dialog.tsx](../apps/web/src/ui/Dialog.tsx) — `Dialog`, `ConfirmationDialog`
- [Footer.tsx](../apps/web/src/ui/Footer.tsx) — `Footer`
- [Navigation.tsx](../apps/web/src/ui/Navigation.tsx) — `Navigation`
- [NotificationBell.tsx](../apps/web/src/ui/NotificationBell.tsx) — `NotificationBell`
- [RouteBoundary.tsx](../apps/web/src/ui/RouteBoundary.tsx) — `RouteBoundary`
- [customer-navigation.css](../apps/web/src/ui/customer-navigation.css)
- [feedback.tsx](../apps/web/src/ui/feedback.tsx) — `ErrorMessage`, `Notice`, `Status`, `Skeleton`, `LoadError`
- [forms.tsx](../apps/web/src/ui/forms.tsx) — `Input`, `Button`, `Select`, `focusField`, `QuantitySelector`

## `apps/web/tests`

- [admin-auditorium.test.ts](../apps/web/tests/admin-auditorium.test.ts)
- [admin-edit.test.tsx](../apps/web/tests/admin-edit.test.tsx)
- [admin-inventory.test.tsx](../apps/web/tests/admin-inventory.test.tsx)
- [auth-shell.test.tsx](../apps/web/tests/auth-shell.test.tsx)
- [booking-fixtures.ts](../apps/web/tests/booking-fixtures.ts) — `confirmation`, `historyEntry`
- [booking.test.tsx](../apps/web/tests/booking.test.tsx)
- [camera-preview.test.tsx](../apps/web/tests/camera-preview.test.tsx)
- [cinema-layout.test.ts](../apps/web/tests/cinema-layout.test.ts)
- [cinema-reservation.test.tsx](../apps/web/tests/cinema-reservation.test.tsx)
- [classic-seat-inventory.test.tsx](../apps/web/tests/classic-seat-inventory.test.tsx)
- [commercial-ui-3d.test.tsx](../apps/web/tests/commercial-ui-3d.test.tsx)
- [customer-navigation.test.tsx](../apps/web/tests/customer-navigation.test.tsx)
- [discovery-collections.test.tsx](../apps/web/tests/discovery-collections.test.tsx)
- [discovery-venue-loading.test.tsx](../apps/web/tests/discovery-venue-loading.test.tsx)
- [discovery.test.tsx](../apps/web/tests/discovery.test.tsx)
- [event-fixtures.ts](../apps/web/tests/event-fixtures.ts) — `concert`
- [google-auth.test.tsx](../apps/web/tests/google-auth.test.tsx)
- [landing-experience.test.tsx](../apps/web/tests/landing-experience.test.tsx)
- [landing-header.test.tsx](../apps/web/tests/landing-header.test.tsx)
- [landing-preview-curation.test.tsx](../apps/web/tests/landing-preview-curation.test.tsx)
- [landing-scroll-engine.test.ts](../apps/web/tests/landing-scroll-engine.test.ts)
- [landing.test.tsx](../apps/web/tests/landing.test.tsx)
- [legal-pages.test.tsx](../apps/web/tests/legal-pages.test.tsx)
- [loading-architecture.test.tsx](../apps/web/tests/loading-architecture.test.tsx)
- [money.test.ts](../apps/web/tests/money.test.ts)
- [public-events-access.test.tsx](../apps/web/tests/public-events-access.test.tsx)
- [register-errors.test.tsx](../apps/web/tests/register-errors.test.tsx)
- [registration.test.tsx](../apps/web/tests/registration.test.tsx)
- [render-app.tsx](../apps/web/tests/render-app.tsx) — `customer`, `admin`, `mockApi`, `apiError`, `deferred`
- [route-auth-loading.test.tsx](../apps/web/tests/route-auth-loading.test.tsx)
- [route-errors.test.tsx](../apps/web/tests/route-errors.test.tsx)
- [search.test.tsx](../apps/web/tests/search.test.tsx)
- [session.test.tsx](../apps/web/tests/session.test.tsx)
- [spatial-booking-dashboard.test.tsx](../apps/web/tests/spatial-booking-dashboard.test.tsx)
- [stage-g-experiences.test.tsx](../apps/web/tests/stage-g-experiences.test.tsx)
- [transaction-wallet-admin-loading.test.tsx](../apps/web/tests/transaction-wallet-admin-loading.test.tsx)
- [venue-engine.test.tsx](../apps/web/tests/venue-engine.test.tsx)
- [venue-templates.test.ts](../apps/web/tests/venue-templates.test.ts)
- [view-quality-finder.test.tsx](../apps/web/tests/view-quality-finder.test.tsx)
- [wallet-seat-view.test.tsx](../apps/web/tests/wallet-seat-view.test.tsx)
- [wallet.test.tsx](../apps/web/tests/wallet.test.tsx)

## `packages/contracts`

- [package.json](../packages/contracts/package.json)
- [tsconfig.json](../packages/contracts/tsconfig.json)

## `packages/contracts/src`

- [cities.js](../packages/contracts/src/cities.js) — city catalogue runtime module
- [cities.d.ts](../packages/contracts/src/cities.d.ts) — `cityAliases`, `canonicalCity`, `citySpellings`
- [index.d.ts](../packages/contracts/src/index.d.ts) — `HealthResponse`, `BookingMode`, `PublicationStatus`, `PublicUser`, `LoginInput`

## `scripts`

- [export-codex-history.ps1](../scripts/export-codex-history.ps1)
- [render-cinema-matte.mjs](../scripts/render-cinema-matte.mjs)

## `tests/e2e`

- [auth-journey.spec.ts](../tests/e2e/auth-journey.spec.ts)
- [auth-viewport.spec.ts](../tests/e2e/auth-viewport.spec.ts)
- [discovery-evidence.spec.ts](../tests/e2e/discovery-evidence.spec.ts)
- [evenity.spec.ts](../tests/e2e/evenity.spec.ts)
- [navbar-discovery.spec.ts](../tests/e2e/navbar-discovery.spec.ts)
- [public-events-access.spec.ts](../tests/e2e/public-events-access.spec.ts)
- [publication-flow.ts](../tests/e2e/publication-flow.ts) — `verifyPublication`
- [publication.spec.ts](../tests/e2e/publication.spec.ts)
- [system.ts](../tests/e2e/system.ts) — `sampleConcert`, `test`, `bearer`, `open`, `signIn`

## `tests/webgl-e2e`

- [cinema-gate.spec.ts](../tests/webgl-e2e/cinema-gate.spec.ts)
- [commercial-journey.spec.ts](../tests/webgl-e2e/commercial-journey.spec.ts)
- [landing-cinematic.spec.ts](../tests/webgl-e2e/landing-cinematic.spec.ts)
- [phase7-webgl.spec.ts](../tests/webgl-e2e/phase7-webgl.spec.ts)
- [publication.spec.ts](../tests/webgl-e2e/publication.spec.ts)

[Documentation index](README.md)
