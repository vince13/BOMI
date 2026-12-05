"use client";
export default function ErrorState({ reset }: { error: Error; reset: () => void }) {
  return (
    <main role="alert">
      <h1>Workspace unavailable</h1>
      <p>No records or success are being claimed. Try again; details are redacted.</p>
      <button onClick={reset}>Retry</button>
    </main>
  );
}
