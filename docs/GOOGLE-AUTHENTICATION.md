# Google sign-in and account linking

Configure the public Vite client ID and matching API audience. The browser requests a challenge before presenting the Google control. The API verifies the ID token and consumes the challenge. Provider identity is keyed by subject. Linking an existing account requires a signed-in request. See the [operator setup and failure cases](GOOGLE-AUTH.md).

```mermaid
sequenceDiagram
  participant Browser
  participant API
  participant Google
  Browser->>API: Request challenge
  API-->>Browser: Challenge and nonce
  Browser->>Google: Sign in with nonce
  Google-->>Browser: ID token
  Browser->>API: Submit challenge and credential
  API-->>Browser: Evenity session after verification
```

## Implementation

- [GoogleSignInButton.tsx](../apps/web/src/auth/GoogleSignInButton.tsx)
- [google.ts](../apps/api/src/auth/google.ts)

[Documentation index](README.md)
