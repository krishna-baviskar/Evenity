# Password authentication

Registration validates the public payload and creates a customer with an Argon2id password hash. Password login looks up the account, verifies the hash and issues a time-limited signed bearer token. The authentication middleware verifies the token and resolves the current identity before protected handlers run. Administrators are provisioned separately.

```mermaid
sequenceDiagram
  participant Browser
  participant API
  participant DB
  Browser->>API: Register customer
  API->>DB: Persist user and password hash
  Browser->>API: Submit login credentials
  API->>DB: Look up account
  API-->>Browser: Signed token after verification
  Browser->>API: Protected request with bearer token
```

## Implementation

- [register-customer.ts](../apps/api/src/auth/register-customer.ts)
- [login.ts](../apps/api/src/auth/login.ts)
- [tokens.ts](../apps/api/src/auth/tokens.ts)
- [access.ts](../apps/api/src/auth/access.ts)

[Documentation index](README.md)
