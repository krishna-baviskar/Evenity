export const LEGAL_EFFECTIVE_DATE = 'December 13, 2026';
export const LEGAL_LAST_UPDATED = 'December 13, 2026';
export const EVENITY_REPO_URL = 'https://github.com/krishna-baviskar/Evenity';

export function readConfiguredPrivacyEmail(): string {
  const raw = import.meta.env.VITE_PRIVACY_CONTACT_EMAIL;
  return typeof raw === 'string' ? raw.trim() : '';
}

export function LegalContactBlock({ context }: { readonly context: string }) {
  const configuredEmail = readConfiguredPrivacyEmail();

  return (
    <>
      <p>
        Evenity is operated as an independent demonstration and portfolio
        software project maintained via{' '}
        <a href={EVENITY_REPO_URL} target="_blank" rel="noopener noreferrer">
          github.com/krishna-baviskar/Evenity
        </a>
        .
      </p>
      {configuredEmail ? (
        <p>
          For {context}, contact the project operator at{' '}
          <a href={`mailto:${configuredEmail}`}>{configuredEmail}</a>.
        </p>
      ) : (
        <div className="ev-legal-callout">
          <p className="ev-legal-callout-title">
            Operator Contact Pending Publication Confirmation
          </p>
          <p>
            No dedicated operator email address is currently configured in the
            public runtime configuration for {context}. Before enabling formal
            public OAuth verification or commercial operation, the operator must
            publish a monitored privacy and support email address (for example
            via <code>VITE_PRIVACY_CONTACT_EMAIL</code>). Until then,
            maintainers can be reached through the project repository above.
          </p>
        </div>
      )}
    </>
  );
}
