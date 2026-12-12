import { useState } from 'react';
import { z } from 'zod';

const historyIds = z.array(z.uuid()).max(20);

export function useViewingHistory(accountId: string) {
  const key = 'evenity.viewed.' + accountId;
  const [ids, setIds] = useState<string[]>(() => {
    try {
      return historyIds.parse(
        JSON.parse(window.localStorage.getItem(key) ?? '[]'),
      );
    } catch {
      return [];
    }
  });

  function store(next: string[]) {
    setIds(next);
    try {
      if (next.length) window.localStorage.setItem(key, JSON.stringify(next));
      else window.localStorage.removeItem(key);
    } catch {
      /* The current visit works when browser storage is unavailable. */
    }
  }
  return {
    ids,
    record(id: string) {
      store([id, ...ids.filter((previous) => previous !== id)].slice(0, 20));
    },
    clear() {
      store([]);
    },
  };
}
