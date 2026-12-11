import { Component, type ReactNode } from 'react';

import { Button } from './forms.tsx';

export class RouteBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="empty-state">
        <h1>We could not open this page</h1>
        <p role="alert">
          Reload the page or choose a destination from the navigation.
        </p>
        <Button
          className="button-secondary"
          onClick={() => window.location.reload()}
        >
          Reload page
        </Button>
      </section>
    );
  }
}
