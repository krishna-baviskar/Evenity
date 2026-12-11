import type { ReactNode } from 'react';

import { Button } from './forms.tsx';

export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p className="message message-error" role="alert">
      {children}
    </p>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="message message-success" role="status">
      {children}
    </p>
  );
}

export function Status({
  children,
  tone,
}: {
  children: ReactNode;
  tone: 'success' | 'neutral';
}) {
  return <span className={'status status-' + tone}>{children}</span>;
}

export function Skeleton({ message }: { message: string }) {
  return (
    <div role="status" className="loading-state">
      <p>{message}</p>
      <div className="skeleton" aria-hidden="true" />
    </div>
  );
}

export function LoadError({
  message,
  retry,
}: {
  message: string;
  retry(): void;
}) {
  return (
    <div className="empty-state">
      <ErrorMessage>{message}</ErrorMessage>
      <Button className="button-secondary" onClick={retry}>
        Retry
      </Button>
    </div>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="empty-state">
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
  );
}
