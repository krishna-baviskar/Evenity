import { useSyncExternalStore } from 'react';

const preferences = new Map<string, string>();
const change = 'evenity-city-change';

function subscribe(update: () => void) {
  window.addEventListener(change, update);
  window.addEventListener('storage', update);
  return () => {
    window.removeEventListener(change, update);
    window.removeEventListener('storage', update);
  };
}

export function useCityPreference(accountId: string) {
  const key = 'evenity.city.' + accountId;
  const city = useSyncExternalStore(subscribe, () => {
    try {
      return window.localStorage.getItem(key)?.slice(0, 100) ?? null;
    } catch {
      return preferences.get(key) ?? null;
    }
  });
  function choose(value: string) {
    preferences.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* Session only. */
    }
    window.dispatchEvent(new Event(change));
  }
  return { city, choose };
}
