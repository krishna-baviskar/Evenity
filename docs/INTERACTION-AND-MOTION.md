# Interaction and motion

Landing scroll progress maps to story chapters and frames. Frame loading, caching and drawing are separate from chapter navigation. Reduced-motion preferences feed the experience mode. Discovery uses ordinary links and buttons, including compact guest controls at narrow widths.

## Implementation

- [useScrollStory.ts](../apps/web/src/hooks/useScrollStory.ts)
- [frameCache.ts](../apps/web/src/lib/landing/frameCache.ts)
- [useReducedMotion.ts](../apps/web/src/hooks/useReducedMotion.ts)
- [CustomerNavigation.tsx](../apps/web/src/ui/CustomerNavigation.tsx)

[Documentation index](README.md)
