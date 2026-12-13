export interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

export interface GoogleAccountsId {
  initialize(config: {
    client_id: string;
    nonce?: string;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
    itp_support?: boolean;
    callback?: (response: GoogleCredentialResponse) => void;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number;
    },
  ): void;
  cancel?(): void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let pendingScriptLoad: Promise<GoogleAccountsId> | null = null;

export function resetGoogleIdentityLoaderForTest(): void {
  pendingScriptLoad = null;
}

export function generateClientNonce(): string {
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function readGoogleWebClientId(): string {
  const value = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  return typeof value === 'string' ? value.trim() : '';
}

export function loadGoogleIdentityScript(
  timeoutMs = 12_000,
): Promise<GoogleAccountsId> {
  const existingApi = window.google?.accounts?.id;
  if (existingApi) {
    return Promise.resolve(existingApi);
  }
  if (pendingScriptLoad) {
    return pendingScriptLoad;
  }

  pendingScriptLoad = new Promise<GoogleAccountsId>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GSI_SCRIPT_SRC}"]`,
    );
    const script = existingScript ?? document.createElement('script');

    function cleanup() {
      clearTimeout(timer);
      script.removeEventListener('load', handleLoad);
      script.removeEventListener('error', handleError);
    }

    function fail(reason: string) {
      cleanup();
      pendingScriptLoad = null;
      reject(new Error(reason));
    }

    function handleLoad() {
      const api = window.google?.accounts?.id;
      if (api) {
        cleanup();
        resolve(api);
      } else {
        fail('Google Identity Services did not initialize cleanly.');
      }
    }

    function handleError() {
      fail('Failed to load Google Identity Services script.');
    }

    const timer = setTimeout(() => {
      fail('Timed out loading Google Identity Services.');
    }, timeoutMs);

    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);

    if (!existingScript) {
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });

  return pendingScriptLoad;
}
