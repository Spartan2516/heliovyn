import { Component, type ReactNode } from 'react';

/** Keeps a failure in one part from leaving a blank page. Saved rooms are not affected. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="failure">
        <h1>Heliovyn ran into a problem</h1>
        <p>Your saved rooms are still on this device. Reload the page to carry on.</p>
        <button
          type="button"
          className="button button-solid"
          onClick={() => {
            location.reload();
          }}
        >
          Reload
        </button>
      </main>
    );
  }
}
