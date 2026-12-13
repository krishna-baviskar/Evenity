# Accessibility checks

Verify keyboard activation and visible focus in discovery, modal close and focus restoration, associated form labels, and error feedback. Check registration and login at narrow portrait and short landscape sizes. Exercise the Classic seat-selection path with WebGL disabled. Existing tests cover specific interactions rather than certifying the entire app.

## Implementation

- [Dialog.tsx](../apps/web/src/ui/Dialog.tsx)
- [forms.tsx](../apps/web/src/ui/forms.tsx)
- [auth-viewport.spec.ts](../tests/e2e/auth-viewport.spec.ts)
- [navbar-discovery.spec.ts](../tests/e2e/navbar-discovery.spec.ts)
- [playwright.config.ts](../playwright.config.ts)

[Documentation index](README.md)
