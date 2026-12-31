export type ArticleStatus = 'published' | 'draft';
export type EventStatus = 'upcoming' | 'completed';
export type MessageStatus = 'unread' | 'read' | 'resolved';
export type RegistrationStatus = 'pending' | 'confirmed' | 'cancelled';
export type MediaSourceType = 'local' | 'upload' | 'external';

export interface SiteSettings {
  templeName: string;
  tagline: string;
  heroKicker: string;
  heroHeadline: string;
  heroSubtitle: string;
  heroImage: string;
  heroCaption: string;
  aboutTitle: string;
  aboutParagraphs: string[];
  aboutImage: string;
  aboutCaption: string;
  quoteText: string;
  quoteAuthor: string;
  openingHours: string;
  lunarScheduleNote: string;
  address: string;
  phone: string;
  email: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankBranch: string;
  offeringNote: string;
  seoTitle: string;
  seoDescription: string;
  seoImage: string;
  updatedAt: string;
}

export interface Article {
  id: string;
  title: string;
  slug: string;
  category: string;
  author: string;
  publishedAt: string;
  readingTime: number;
  status: ArticleStatus;
  featured: boolean;
  excerpt: string;
  content: string;
  imageUrl: string;
  imageCaption: string;
  createdAt: string;
  updatedAt: string;
}

export interface TempleEvent {
  id: string;
  title: string;
  slug: string;
  category: string;
  solarDate: string;
  lunarDate: string;
  timeRange: string;
  location: string;
  summary: string;
  description: string;
  imageUrl: string;
  allowRegistration: boolean;
  capacity: number;
  status: EventStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MediaItem {
  id: string;
  title: string;
  category: string;
  caption: string;
  url: string;
  sourceType: MediaSourceType;
  createdAt: string;
}

export interface ContactMessage {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  topic: string;
  message: string;
  status: MessageStatus;
  createdAt: string;
}

export interface EventRegistration {
  id: string;
  eventId: string;
  eventTitle: string;
  fullName: string;
  phone: string;
  attendees: number;
  note: string;
  status: RegistrationStatus;
  createdAt: string;
}

export type PrayerType = 'cau_an' | 'cau_sieu';
export type LifeStatus = 'living' | 'deceased';

export interface BuddhistProfile {
  id: string;
  fullName: string;
  dharmaName: string;
  phone: string;
  email: string;
  birthYear: number | null;
  address: string;
  groupName: string;
  hasTakenRefuge: boolean;
  lifeStatus: LifeStatus;
  deathLunarDate: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrayerEditDraft {
  requesterName: string;
  namesList: string;
  isPublic: boolean;
  submittedAt: string;
}

export interface PrayerRequest {
  id: string;
  registrationCode: string;
  type: PrayerType;
  requesterName: string;
  phone: string;
  address: string;
  namesList: string;
  note: string;
  isPublic: boolean;
  pendingEdit: PrayerEditDraft | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicPrayerSummary {
  id: string;
  registrationCode: string;
  type: PrayerType;
  requesterName: string;
  namesList: string;
  isPublic: boolean;
  hasPendingEdit: boolean;
  pendingEditSubmittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseStatusInfo {
  driver: 'json' | 'mysql';
  connected: boolean;
  hostConfigured: boolean;
  targetDescription: string;
  checkedAt: string;
  message: string;
  counts: {
    articles: number;
    publishedArticles: number;
    events: number;
    upcomingEvents: number;
    media: number;
    messages: number;
    unreadMessages: number;
    registrations: number;
    buddhists: number;
    pendingRefuge: number;
    prayers: number;
    cauAnPrayers: number;
    cauSieuPrayers: number;
    pendingPrayerEdits: number;
  };
}

export interface PublicBootstrap {
  settings: SiteSettings;
  articles: Article[];
  events: TempleEvent[];
  media: MediaItem[];
}

export interface AdminOverview {
  status: DatabaseStatusInfo;
  settings: SiteSettings;
  articles: Article[];
  events: TempleEvent[];
  media: MediaItem[];
  messages: ContactMessage[];
  registrations: EventRegistration[];
  buddhists: BuddhistProfile[];
  prayers: PrayerRequest[];
}

export interface AuthStatus {
  needsSetup: boolean;
  authMode: 'env' | 'claimed';
  authenticated: boolean;
}
