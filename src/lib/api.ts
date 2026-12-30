import type {
  AdminOverview,
  Article,
  AuthStatus,
  BuddhistProfile,
  ContactMessage,
  DatabaseStatusInfo,
  EventRegistration,
  LifeStatus,
  MediaItem,
  MessageStatus,
  PrayerRequest,
  PrayerType,
  PublicBootstrap,
  PublicPrayerSummary,
  RegistrationStatus,
  SiteSettings,
  TempleEvent,
} from '../types.ts';

// Token kept strictly in JS memory (never written to localStorage/sessionStorage)
let sessionToken: string | null = null;

export function setSessionToken(token: string | null) {
  sessionToken = token;
}

export function getSessionToken(): string | null {
  return sessionToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const contentType = res.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Yêu cầu không thành công (${res.status}).`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  // Public
  getPublicBootstrap: () => request<PublicBootstrap>('/api/public/bootstrap'),
  sendContactMessage: (payload: {
    fullName: string;
    phone: string;
    email?: string;
    topic: string;
    message: string;
  }) =>
    request<{ id: string; message: string }>('/api/public/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  registerEvent: (payload: {
    eventId: string;
    fullName: string;
    phone: string;
    attendees: number;
    note?: string;
  }) =>
    request<{ id: string; message: string }>('/api/public/registrations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  registerBuddhist: (payload: {
    fullName: string;
    dharmaName?: string;
    phone: string;
    email?: string;
    birthYear?: number | null;
    address?: string;
    groupName?: string;
    hasTakenRefuge?: boolean;
    lifeStatus?: LifeStatus;
    deathLunarDate?: string;
    note?: string;
  }) =>
    request<{ id: string; message: string }>('/api/public/buddhists', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitPrayerRequest: (payload: {
    type: PrayerType;
    requesterName: string;
    phone: string;
    address?: string;
    namesList: string;
    note?: string;
    isPublic?: boolean;
  }) =>
    request<{ id: string; registrationCode: string; message: string }>('/api/public/prayers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  lookupPrayers: (q: string, type: 'all' | PrayerType = 'all') =>
    request<{ results: PublicPrayerSummary[] }>(
      `/api/public/prayers/lookup?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}`,
    ),
  updatePublicPrayer: (
    id: string,
    payload: {
      registrationCode: string;
      phone: string;
      requesterName?: string;
      namesList: string;
      isPublic?: boolean;
    },
  ) =>
    request<{ prayer: PublicPrayerSummary; message: string }>(
      `/api/public/prayers/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  // Auth
  getAuthStatus: () => request<AuthStatus>('/api/auth/status'),
  setupAdminPassword: (password: string) =>
    request<{ token: string; expiresAt: string; message: string }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  login: (password: string) =>
    request<{ token: string; expiresAt: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Admin CMS
  getOverview: () => request<AdminOverview>('/api/admin/overview'),
  updateSettings: (settings: Omit<SiteSettings, 'updatedAt'>) =>
    request<SiteSettings>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  createArticle: (payload: Omit<Article, 'id' | 'createdAt' | 'updatedAt' | 'readingTime' | 'slug'> & { slug?: string }) =>
    request<Article>('/api/admin/articles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateArticle: (
    id: string,
    payload: Omit<Article, 'id' | 'createdAt' | 'updatedAt' | 'readingTime' | 'slug'> & { slug?: string },
  ) =>
    request<Article>(`/api/admin/articles/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteArticle: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/articles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createEvent: (payload: Omit<TempleEvent, 'id' | 'createdAt' | 'updatedAt'>) =>
    request<TempleEvent>('/api/admin/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateEvent: (id: string, payload: Omit<TempleEvent, 'id' | 'createdAt' | 'updatedAt'>) =>
    request<TempleEvent>(`/api/admin/events/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteEvent: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/events/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  addExternalMedia: (payload: { title: string; category: string; caption: string; url: string }) =>
    request<MediaItem>('/api/admin/media/external', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  uploadMediaFile: (formData: FormData) =>
    request<MediaItem>('/api/admin/media/upload', {
      method: 'POST',
      body: formData,
    }),
  updateMedia: (
    id: string,
    payload: { title: string; category: string; caption: string; url?: string },
  ) =>
    request<MediaItem>(`/api/admin/media/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateMediaWithFile: (id: string, formData: FormData) =>
    request<MediaItem>(`/api/admin/media/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: formData,
    }),
  deleteMedia: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/media/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updateMessageStatus: (id: string, status: MessageStatus) =>
    request<ContactMessage>(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteMessage: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updateRegistrationStatus: (id: string, status: RegistrationStatus) =>
    request<EventRegistration>(`/api/admin/registrations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteRegistration: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/registrations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createBuddhist: (payload: Omit<BuddhistProfile, 'id' | 'createdAt' | 'updatedAt'>) =>
    request<BuddhistProfile>('/api/admin/buddhists', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateBuddhist: (id: string, payload: Omit<BuddhistProfile, 'id' | 'createdAt' | 'updatedAt'>) =>
    request<BuddhistProfile>(`/api/admin/buddhists/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteBuddhist: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/buddhists/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createPrayer: (
    payload: Omit<
      PrayerRequest,
      'id' | 'registrationCode' | 'pendingEdit' | 'createdAt' | 'updatedAt'
    > & {
      registrationCode?: string;
    },
  ) =>
    request<PrayerRequest>('/api/admin/prayers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePrayer: (
    id: string,
    payload: Omit<
      PrayerRequest,
      'id' | 'registrationCode' | 'pendingEdit' | 'createdAt' | 'updatedAt'
    > & {
      registrationCode?: string;
    },
  ) =>
    request<PrayerRequest>(`/api/admin/prayers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updatePrayerVisibility: (id: string, isPublic: boolean) =>
    request<PrayerRequest>(`/api/admin/prayers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPublic }),
    }),
  reviewPrayerEdit: (id: string, action: 'approve' | 'reject') =>
    request<PrayerRequest>(`/api/admin/prayers/${encodeURIComponent(id)}/review-edit`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  deletePrayer: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/prayers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getDatabaseStatus: () => request<DatabaseStatusInfo>('/api/admin/database/status'),

  clearCache: () =>
    request<{ ok: boolean; cacheVersion: string; clearedAt: string; message: string }>(
      '/api/admin/cache/clear',
      { method: 'POST' },
    ),

  downloadAuthenticatedFile: async (url: string, fallbackName: string) => {
    const headers = new Headers();
    headers.set('X-Requested-With', 'XMLHttpRequest');
    if (sessionToken) {
      headers.set('Authorization', `Bearer ${sessionToken}`);
    }
    const res = await fetch(url, { headers, credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) {
      throw new Error('Không thể tải tệp xuống. Vui lòng thử lại.');
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fallbackName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  },
};
