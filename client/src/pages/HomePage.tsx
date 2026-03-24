import { Link } from 'react-router-dom';

export function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-6">
      <div className="w-full rounded-3xl border border-border bg-card p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Phone Repair Booking</p>
        <h1 className="mt-3 text-3xl font-semibold">API v1 Interactive Test UI</h1>
        <p className="mt-3 text-muted-foreground">
          Use these pages to test auth, onboarding, devices, and bookings against the backend.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/register" className="rounded-xl bg-primary px-4 py-2 text-primary-foreground">
            Register
          </Link>
          <Link to="/login" className="rounded-xl border border-border px-4 py-2">
            Login
          </Link>
          <Link to="/dashboard" className="rounded-xl border border-border px-4 py-2">
            Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
