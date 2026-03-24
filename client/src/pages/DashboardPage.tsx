import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  addDevice,
  cancelBooking,
  checkBookingAvailability,
  completeOnboarding,
  createBooking,
  getOnboardingState,
  listBookings,
  logout,
  me,
  saveOnboardingProfile,
  startOnboarding,
  updateBookingStatus,
} from '../lib/api';

import type {
  AvailabilityCheckResponse,
  Booking,
  BookingListResponse,
  Device,
  MeResponse,
} from '../lib/api';

function normalizeBookingsResponse(
  payload: BookingListResponse | Booking[],
  fallbackPage: number,
  fallbackPageSize: number,
): BookingListResponse {
  if (Array.isArray(payload)) {
    return {
      items: payload,
      total: payload.length,
      page: fallbackPage,
      pageSize: fallbackPageSize,
    };
  }

  return {
    items: Array.isArray(payload.items) ? payload.items : [],
    total: typeof payload.total === 'number' ? payload.total : 0,
    page: typeof payload.page === 'number' ? payload.page : fallbackPage,
    pageSize:
      typeof payload.pageSize === 'number'
        ? payload.pageSize
        : fallbackPageSize,
  };
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<MeResponse | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [deviceBrand, setDeviceBrand] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [deviceIssueType, setDeviceIssueType] = useState('');
  const [deviceNotes, setDeviceNotes] = useState('');
  const [bookingDeviceId, setBookingDeviceId] = useState('');
  const [bookingIssue, setBookingIssue] = useState('');
  const [bookingStart, setBookingStart] = useState('');
  const [bookingEnd, setBookingEnd] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [availability, setAvailability] =
    useState<AvailabilityCheckResponse | null>(null);
  const [bookingStatusFilter, setBookingStatusFilter] =
    useState<Booking['status'] | ''>('');
  const [bookingFromFilter, setBookingFromFilter] = useState('');
  const [bookingToFilter, setBookingToFilter] = useState('');
  const [bookingPagination, setBookingPagination] = useState<{
    total: number;
    page: number;
    pageSize: number;
  }>({ total: 0, page: 1, pageSize: 25 });

  const activeDeviceOptions = useMemo(
    () => devices.map((d) => ({ id: d.id, label: `${d.brand} ${d.model}` })),
    [devices],
  );

  async function loadAll(options?: {
    status?: Booking['status'] | '';
    from?: string;
    to?: string;
    page?: number;
  }) {
    setError('');
    try {
      const currentUser = await me();
      const state = await getOnboardingState();
      const effectiveStatus = options?.status ?? bookingStatusFilter;
      const effectiveFrom = options?.from ?? bookingFromFilter;
      const effectiveTo = options?.to ?? bookingToFilter;
      const effectivePage = options?.page ?? bookingPagination.page;

      const query: Parameters<typeof listBookings>[0] = {
        page: effectivePage,
        pageSize: bookingPagination.pageSize,
      };

      if (effectiveStatus) {
        query.status = effectiveStatus;
      }

      if (effectiveFrom) {
        query.from = new Date(effectiveFrom).toISOString();
      }

      if (effectiveTo) {
        query.to = new Date(effectiveTo).toISOString();
      }

      const rawBookings = (await listBookings(query)) as BookingListResponse | Booking[];
      const userBookings = normalizeBookingsResponse(
        rawBookings,
        effectivePage,
        bookingPagination.pageSize,
      );

      setUser(currentUser);
      setProfileName(state.profile.fullName ?? currentUser.fullName ?? '');
      setProfilePhone(state.profile.phone ?? currentUser.phone ?? '');
      setDevices(state.devices);
      setBookings(userBookings.items);
      setBookingPagination((prev) => ({
        ...prev,
        total: userBookings.total,
        page: userBookings.page,
        pageSize: userBookings.pageSize,
      }));

      if (state.devices.length > 0 && !bookingDeviceId) {
        setBookingDeviceId(state.devices[0].id);
      }
    } catch {
      navigate('/login');
    }
  }

  function handleApplyFilters(event: FormEvent) {
    event.preventDefault();
    setBookingPagination((prev) => ({ ...prev, page: 1 }));
    void loadAll({ page: 1 });
  }

  function handleResetFilters() {
    setBookingStatusFilter('');
    setBookingFromFilter('');
    setBookingToFilter('');
    setBookingPagination((prev) => ({ ...prev, page: 1 }));
    void loadAll({ status: '', from: '', to: '', page: 1 });
  }

  function handlePageChange(nextPage: number) {
    if (nextPage < 1) {
      return;
    }

    const maxPage = Math.max(1, Math.ceil(bookingPagination.total / bookingPagination.pageSize));
    if (nextPage > maxPage) {
      return;
    }

    setBookingPagination((prev) => ({ ...prev, page: nextPage }));
    void loadAll({ page: nextPage });
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleStartOnboarding() {
    setMessage('');
    setError('');
    try {
      await startOnboarding();
      await loadAll();
      setMessage('Onboarding started');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start onboarding');
    }
  }

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    try {
      await saveOnboardingProfile({ fullName: profileName, phone: profilePhone });
      await loadAll();
      setMessage('Profile saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile');
    }
  }

  async function handleCompleteOnboarding() {
    setMessage('');
    setError('');
    try {
      await completeOnboarding();
      await loadAll();
      setMessage('Onboarding completed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete onboarding');
    }
  }

  async function handleAddDevice(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    try {
      await addDevice({
        brand: deviceBrand,
        model: deviceModel,
        issueType: deviceIssueType,
        notes: deviceNotes || undefined,
      });
      setDeviceBrand('');
      setDeviceModel('');
      setDeviceIssueType('');
      setDeviceNotes('');
      await loadAll();
      setMessage('Device added');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add device');
    }
  }

  async function handleCreateBooking(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');

    try {
      const idempotencyKey = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      await createBooking(
        {
          deviceId: bookingDeviceId,
          issueSummary: bookingIssue,
          slotStart: new Date(bookingStart).toISOString(),
          slotEnd: new Date(bookingEnd).toISOString(),
        },
        idempotencyKey,
      );
      setBookingIssue('');
      setBookingStart('');
      setBookingEnd('');
      setAvailability(null);
      await loadAll();
      setMessage('Booking created');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create booking');
    }
  }

  async function handleCancelBooking(bookingId: string) {
    setMessage('');
    setError('');
    try {
      await cancelBooking(bookingId);
      await loadAll();
      setMessage('Booking cancelled');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel booking');
    }
  }

  async function handleCheckAvailability(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    setAvailability(null);

    try {
      const result = await checkBookingAvailability({
        deviceId: bookingDeviceId,
        slotStart: new Date(bookingStart).toISOString(),
        slotEnd: new Date(bookingEnd).toISOString(),
      });
      setAvailability(result);
      setMessage(result.available ? 'Requested slot is available' : 'Requested slot has conflicts');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to check availability');
    }
  }

  async function handleUpdateStatus(bookingId: string, status: Booking['status']) {
    setMessage('');
    setError('');
    try {
      await updateBookingStatus(bookingId, status);
      await loadAll();
      setMessage(`Booking updated to ${status}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update booking status');
    }
  }

  function getNextAdminStatuses(status: Booking['status']): Booking['status'][] {
    switch (status) {
      case 'pending':
        return ['confirmed', 'cancelled'];
      case 'confirmed':
        return ['in_progress', 'cancelled'];
      case 'in_progress':
        return ['completed', 'cancelled'];
      default:
        return [];
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {user ? `${user.email} (${user.role})` : 'Loading user...'}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/" className="rounded-lg border border-border px-3 py-2 text-sm">Home</Link>
          <button onClick={handleLogout} className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
            Logout
          </button>
        </div>
      </header>

      {message ? <p className="mt-4 rounded-lg bg-secondary p-3 text-sm">{message}</p> : null}
      {error ? <p className="mt-4 rounded-lg bg-destructive/15 p-3 text-sm text-destructive">{error}</p> : null}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border p-5">
          <h2 className="text-lg font-semibold">Onboarding Profile</h2>
          <div className="mt-3 flex gap-2">
            <button onClick={handleStartOnboarding} className="rounded-lg border border-border px-3 py-2 text-sm">
              Start
            </button>
            <button onClick={handleCompleteOnboarding} className="rounded-lg border border-border px-3 py-2 text-sm">
              Complete
            </button>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
            <input
              placeholder="Full name"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2"
            />
            <input
              placeholder="Phone"
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2"
            />
            <button className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">Save profile</button>
          </form>
        </div>

        <div className="rounded-2xl border border-border p-5">
          <h2 className="text-lg font-semibold">Register Device</h2>
          <form onSubmit={handleAddDevice} className="mt-4 space-y-3">
            <input
              required
              placeholder="Brand"
              value={deviceBrand}
              onChange={(e) => setDeviceBrand(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2"
            />
            <input
              required
              placeholder="Model"
              value={deviceModel}
              onChange={(e) => setDeviceModel(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2"
            />
            <input
              required
              placeholder="Issue type"
              value={deviceIssueType}
              onChange={(e) => setDeviceIssueType(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2"
            />
            <textarea
              placeholder="Notes"
              value={deviceNotes}
              onChange={(e) => setDeviceNotes(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2"
            />
            <button className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">Add device</button>
          </form>

          <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
            {devices.length === 0 ? <li>No devices yet</li> : null}
            {devices.map((d) => (
              <li key={d.id}>{d.brand} {d.model} - {d.issueType}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-border p-5">
        <h2 className="text-lg font-semibold">Create Booking</h2>
        <form className="mt-4 grid gap-3 lg:grid-cols-2">
          <select
            required
            value={bookingDeviceId}
            onChange={(e) => setBookingDeviceId(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2"
          >
            <option value="">Select device</option>
            {activeDeviceOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>

          <input
            required
            type="text"
            placeholder="Issue summary"
            value={bookingIssue}
            onChange={(e) => setBookingIssue(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2"
          />

          <input
            required
            type="datetime-local"
            value={bookingStart}
            onChange={(e) => setBookingStart(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2"
          />

          <input
            required
            type="datetime-local"
            value={bookingEnd}
            onChange={(e) => setBookingEnd(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2"
          />

          <button
            onClick={handleCheckAvailability}
            disabled={!bookingDeviceId || !bookingStart || !bookingEnd}
            className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-60"
          >
            Check availability
          </button>

          <button
            onClick={handleCreateBooking}
            disabled={!bookingDeviceId || !bookingIssue || !bookingStart || !bookingEnd}
            className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-60"
          >
            Create booking
          </button>
        </form>

        {availability ? (
          <div className="mt-4 rounded-lg border border-border p-3 text-sm">
            <p className="font-medium">
              {availability.available ? 'Available' : 'Not available'}
            </p>
            {availability.conflicts.length > 0 ? (
              <ul className="mt-2 space-y-1 text-muted-foreground">
                {availability.conflicts.map((conflict) => (
                  <li key={conflict.id}>
                    {new Date(conflict.slotStart).toLocaleString()} - {new Date(conflict.slotEnd).toLocaleString()} ({conflict.status})
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="mt-6 rounded-2xl border border-border p-5">
        <h2 className="text-lg font-semibold">My Bookings</h2>
        <form onSubmit={handleApplyFilters} className="mt-4 grid gap-3 md:grid-cols-4">
          <select
            value={bookingStatusFilter}
            onChange={(e) => setBookingStatusFilter(e.target.value as Booking['status'] | '')}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            <option value="pending">pending</option>
            <option value="confirmed">confirmed</option>
            <option value="in_progress">in_progress</option>
            <option value="completed">completed</option>
            <option value="cancelled">cancelled</option>
          </select>
          <input
            type="datetime-local"
            value={bookingFromFilter}
            onChange={(e) => setBookingFromFilter(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            type="datetime-local"
            value={bookingToFilter}
            onChange={(e) => setBookingToFilter(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button className="rounded-lg border border-border px-3 py-2 text-sm">Apply</button>
            <button type="button" onClick={handleResetFilters} className="rounded-lg border border-border px-3 py-2 text-sm">Reset</button>
          </div>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2">Booking ID</th>
                <th className="py-2">Device</th>
                <th className="py-2">Slot</th>
                <th className="py-2">Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id} className="border-b border-border/70">
                  <td className="py-3 pr-3">{booking.id.slice(0, 8)}</td>
                  <td className="py-3 pr-3">{booking.deviceId.slice(0, 8)}</td>
                  <td className="py-3 pr-3">
                    {new Date(booking.slotStart).toLocaleString()} - {new Date(booking.slotEnd).toLocaleString()}
                  </td>
                  <td className="py-3 pr-3">{booking.status}</td>
                  <td className="py-3 pr-3">
                    {booking.status === 'pending' || booking.status === 'confirmed' ? (
                      <button
                        onClick={() => handleCancelBooking(booking.id)}
                        className="rounded-md border border-border px-2 py-1 text-xs"
                      >
                        Cancel
                      </button>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                    {user?.role === 'admin' ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {getNextAdminStatuses(booking.status).map((nextStatus) => (
                          <button
                            key={`${booking.id}-${nextStatus}`}
                            onClick={() => handleUpdateStatus(booking.id, nextStatus)}
                            className="rounded-md border border-border px-2 py-1 text-xs"
                          >
                            {nextStatus}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-muted-foreground">No bookings yet.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <p>
            Showing page {bookingPagination.page} of {Math.max(1, Math.ceil(bookingPagination.total / bookingPagination.pageSize))} ({bookingPagination.total} total)
          </p>
          <div className="flex gap-2">
            <button onClick={() => handlePageChange(bookingPagination.page - 1)} className="rounded-md border border-border px-2 py-1">Prev</button>
            <button onClick={() => handlePageChange(bookingPagination.page + 1)} className="rounded-md border border-border px-2 py-1">Next</button>
          </div>
        </div>
      </section>
    </main>
  );
}
