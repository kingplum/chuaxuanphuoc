import type {
  Article,
  BuddhistProfile,
  ContactMessage,
  DatabaseStatusInfo,
  EventRegistration,
  MediaItem,
  MediaSourceType,
  MessageStatus,
  PrayerRequest,
  PrayerType,
  PublicPrayerSummary,
  RegistrationStatus,
  SiteSettings,
  TempleDatabase,
  TempleEvent,
} from '../types.ts';

export interface StorageAdapter {
  readonly driver: 'json' | 'mysql';
  init(): Promise<void>;
  reload(): Promise<void>;
  getStatus(): Promise<DatabaseStatusInfo>;

  // Auth credential fallback hash (used only if process.env.ADMIN_PASSWORD is unset)
  getAdminPasswordHash(): Promise<string | null>;
  setAdminPasswordHash(hash: string): Promise<void>;

  // Site settings
  getSettings(): Promise<SiteSettings>;
  updateSettings(settings: Omit<SiteSettings, 'updatedAt'>): Promise<SiteSettings>;

  // Articles
  listArticles(includeDrafts?: boolean): Promise<Article[]>;
  getArticleById(id: string): Promise<Article | null>;
  getArticleBySlug(slug: string, includeDrafts?: boolean): Promise<Article | null>;
  createArticle(data: Omit<Article, 'id' | 'createdAt' | 'updatedAt'>): Promise<Article>;
  updateArticle(id: string, data: Omit<Article, 'id' | 'createdAt' | 'updatedAt'>): Promise<Article | null>;
  deleteArticle(id: string): Promise<boolean>;

  // Events
  listEvents(): Promise<TempleEvent[]>;
  getEventById(id: string): Promise<TempleEvent | null>;
  getEventBySlug(slug: string): Promise<TempleEvent | null>;
  createEvent(data: Omit<TempleEvent, 'id' | 'createdAt' | 'updatedAt'>): Promise<TempleEvent>;
  updateEvent(id: string, data: Omit<TempleEvent, 'id' | 'createdAt' | 'updatedAt'>): Promise<TempleEvent | null>;
  deleteEvent(id: string): Promise<boolean>;

  // Media
  listMedia(): Promise<MediaItem[]>;
  getMediaById(id: string): Promise<MediaItem | null>;
  createMedia(data: Omit<MediaItem, 'id' | 'createdAt'>): Promise<MediaItem>;
  updateMedia(
    id: string,
    data: {
      title: string;
      category: string;
      caption: string;
      url?: string;
      sourceType?: MediaSourceType;
    },
  ): Promise<MediaItem | null>;
  deleteMedia(id: string): Promise<MediaItem | null>;

  // Contact messages
  listMessages(): Promise<ContactMessage[]>;
  createMessage(data: Omit<ContactMessage, 'id' | 'status' | 'createdAt'>): Promise<ContactMessage>;
  updateMessageStatus(id: string, status: MessageStatus): Promise<ContactMessage | null>;
  deleteMessage(id: string): Promise<boolean>;

  // Event registrations
  listRegistrations(): Promise<EventRegistration[]>;
  createRegistration(data: Omit<EventRegistration, 'id' | 'status' | 'createdAt'>): Promise<EventRegistration>;
  updateRegistrationStatus(id: string, status: RegistrationStatus): Promise<EventRegistration | null>;
  deleteRegistration(id: string): Promise<boolean>;

  // Buddhists directory
  listBuddhists(): Promise<BuddhistProfile[]>;
  createBuddhist(data: Omit<BuddhistProfile, 'id' | 'createdAt' | 'updatedAt'>): Promise<BuddhistProfile>;
  updateBuddhist(
    id: string,
    data: Omit<BuddhistProfile, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<BuddhistProfile | null>;
  deleteBuddhist(id: string): Promise<boolean>;

  // Prayer requests (Cầu an / Cầu siêu)
  listPrayers(): Promise<PrayerRequest[]>;
  lookupPublicPrayers(query: string, type?: PrayerType | 'all'): Promise<PublicPrayerSummary[]>;
  createPrayer(
    data: Omit<PrayerRequest, 'id' | 'registrationCode' | 'pendingEdit' | 'createdAt' | 'updatedAt'> & {
      registrationCode?: string;
    },
  ): Promise<PrayerRequest>;
  updatePrayer(
    id: string,
    data: Omit<PrayerRequest, 'id' | 'registrationCode' | 'pendingEdit' | 'createdAt' | 'updatedAt'> & {
      registrationCode?: string;
    },
  ): Promise<PrayerRequest | null>;
  updatePrayerVisibility(id: string, isPublic: boolean): Promise<PrayerRequest | null>;
  submitPublicPrayerEditDraft(
    id: string,
    verification: { registrationCode: string; phoneDigits: string },
    draft: { requesterName?: string; namesList: string; isPublic?: boolean },
  ): Promise<PublicPrayerSummary | null>;
  reviewPrayerEditDraft(
    id: string,
    action: 'approve' | 'reject',
  ): Promise<PrayerRequest | null>;
  deletePrayer(id: string): Promise<boolean>;

  // Export snapshot (excludes adminPasswordHash for safety)
  exportPublicSnapshot(): Promise<Omit<TempleDatabase, 'adminPasswordHash'>>;
}
