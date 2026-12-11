"use client";
import { Component, type ReactNode } from "react";

/** Per-section error boundary: one settings section crashing must never
 * take down the whole page/nav. Shows a compact retry instead. */
export class SectionBoundary extends Component<
  { label: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="rounded-lg border border-border bg-surface-raised p-4 text-sm">
        <p className="font-semibold">{this.props.label} could not load.</p>
        <p className="mt-1 text-muted-foreground">Other sections still work. Try again, or pick another tab above.</p>
        <button type="button" onClick={() => this.setState({ failed: false })}
          className="mt-3 inline-flex min-h-10 items-center rounded-md border border-border-strong px-3 font-semibold hover:bg-surface">
          Try again
        </button>
      </div>
    );
  }
}
