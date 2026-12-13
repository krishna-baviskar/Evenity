export const LOADING_MESSAGES = {
  bootstrap: {
    initial: 'Preparing your experience…',
    fonts: 'Preparing typography…',
    route: 'Preparing view…',
  },
  auth: {
    verifying: 'Verifying your credentials…',
    registering: 'Creating your Evenity account…',
    google: 'Verifying Google sign-in…',
    customerEntrance: 'Entering your Evenity experience…',
    adminVerify: 'Verifying administrator privileges…',
    adminInit: 'Initializing Command Centre…',
    adminInventory: 'Loading operational inventory…',
  },
  discovery: {
    events: 'Curating live experiences…',
    refresh: 'Refreshing events…',
    search: 'Searching events…',
    filters: 'Filtering catalogue…',
    detectingLocation: 'Detecting your location…',
    citySwitching: 'Loading location experiences…',
  },
  venue: {
    architecture: 'Preparing venue architecture…',
    inventory: 'Loading seat inventory…',
    availability: 'Syncing live availability…',
    refresh: 'Updating seat availability…',
  },
  transaction: {
    review: 'Reviewing seat reservation…',
    payment: 'Verifying payment details…',
    issuing: 'Issuing demonstration tickets…',
    reconciling: 'Reconciling booking status…',
    cancelling: 'Cancelling reservation…',
    refunding: 'Restoring seat inventory…',
    preparingTicket: 'Preparing your ticket…',
  },
  admin: {
    publishing: 'Publishing event…',
    savingVenue: 'Saving seating layout…',
    updatingInventory: 'Updating seat inventory…',
  },
} as const;
