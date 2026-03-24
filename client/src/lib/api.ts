const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH";
  body?: unknown;
  headers?: Record<string, string>;
};

async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}

export type MeResponse = {
  id: string;
  email: string;
  role: "admin" | "customer";
  fullName?: string;
  phone?: string;
  onboardingStep: number;
  onboardingCompleted: boolean;
};

export type Device = {
  id: string;
  brand: string;
  model: string;
  issueType: string;
  notes?: string;
};

export type Booking = {
  id: string;
  deviceId: string;
  slotStart: string;
  slotEnd: string;
  issueSummary: string;
  status: "pending" | "confirmed" | "in_progress" | "completed" | "cancelled";
};

export type BookingListResponse = {
  items: Booking[];
  total: number;
  page: number;
  pageSize: number;
};

export type AvailabilityCheckResponse = {
  available: boolean;
  requestedSlot: {
    slotStart: string;
    slotEnd: string;
  };
  conflicts: Array<{
    id: string;
    slotStart: string;
    slotEnd: string;
    status: Booking["status"];
  }>;
};

export function register(payload: {
  email: string;
  password: string;
  fullName?: string;
}) {
  return apiRequest("/auth/register", {
    method: "POST",
    body: payload,
  });
}

export function login(payload: { email: string; password: string }) {
  return apiRequest("/auth/login", {
    method: "POST",
    body: payload,
  });
}

export function logout() {
  return apiRequest("/auth/logout", {
    method: "POST",
  });
}

export function me() {
  return apiRequest<MeResponse>("/auth/me");
}

export function getOnboardingState() {
  return apiRequest<{
    onboardingStep: number;
    onboardingCompleted: boolean;
    profile: { fullName?: string; phone?: string };
    devices: Device[];
  }>("/onboarding/state");
}

export function startOnboarding() {
  return apiRequest("/onboarding/start", {
    method: "POST",
  });
}

export function saveOnboardingProfile(payload: {
  fullName?: string;
  phone?: string;
}) {
  return apiRequest("/onboarding/profile", {
    method: "PATCH",
    body: payload,
  });
}

export function completeOnboarding() {
  return apiRequest("/onboarding/complete", {
    method: "POST",
  });
}

export function addDevice(payload: {
  brand: string;
  model: string;
  issueType: string;
  notes?: string;
}) {
  return apiRequest<Device>("/devices", {
    method: "POST",
    body: payload,
  });
}

export function listDevices() {
  return apiRequest<Device[]>("/devices");
}

export function createBooking(
  payload: {
    deviceId: string;
    slotStart: string;
    slotEnd: string;
    issueSummary: string;
  },
  idempotencyKey: string,
) {
  return apiRequest<Booking>("/bookings", {
    method: "POST",
    body: payload,
    headers: {
      "Idempotency-Key": idempotencyKey,
    },
  });
}

export function listBookings(query?: {
  status?: Booking["status"];
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}) {
  const params = new URLSearchParams();

  if (query?.status) {
    params.set("status", query.status);
  }

  if (query?.from) {
    params.set("from", query.from);
  }

  if (query?.to) {
    params.set("to", query.to);
  }

  if (query?.page) {
    params.set("page", String(query.page));
  }

  if (query?.pageSize) {
    params.set("pageSize", String(query.pageSize));
  }

  const queryString = params.toString();
  return apiRequest<BookingListResponse>(
    queryString ? `/bookings?${queryString}` : "/bookings",
  );
}

export function checkBookingAvailability(payload: {
  deviceId: string;
  slotStart: string;
  slotEnd: string;
}) {
  const params = new URLSearchParams(payload).toString();
  return apiRequest<AvailabilityCheckResponse>(
    `/bookings/availability/check?${params}`,
  );
}

export function updateBookingStatus(
  bookingId: string,
  status: Booking["status"],
) {
  return apiRequest<Booking>(`/bookings/${bookingId}/status`, {
    method: "PATCH",
    body: { status },
  });
}

export function cancelBooking(bookingId: string) {
  return updateBookingStatus(bookingId, "cancelled");
}
