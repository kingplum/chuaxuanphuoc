import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createSeedDatabase } from '../seed.ts';
import {
  extractCodeNumericSuffix,
  extractPrayerSuffixNumber,
  normalizePhoneDigits,
  normalizePrayerCode,
  normalizeSearchText,
  slugifyVietnamese,
} from '../validation.ts';
import type {
  Article,
  BuddhistProfile,
  ContactMessage,
  DatabaseStatusInfo,
  EventRegistration,
  MediaItem,
  MediaSourceType,
  MessageStatus,
  PrayerEditDraft,
  PrayerRequest,
  PrayerType,
  PublicPrayerSummary,
  RegistrationStatus,
  SiteSettings,
  TempleDatabase,
  TempleEvent,
} from '../types.ts';
import type { StorageAdapter } from './interface.ts';

export class JsonStorageAdapter implements StorageAdapter {
  readonly driver = 'json' as const;
  private readonly filePath: string;
  private data: TempleDatabase | null = null;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(customFilePath?: string) {
    this.filePath = customFilePath
      ? path.resolve(customFilePath)
      : path.resolve(process.cwd(), 'data', 'temple-db.json');
  }

  async init(): Promise<void> {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (fs.existsSync(this.filePath)) {
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<TempleDatabase>;
      const seed = createSeedDatabase();
      this.data = {
        version: parsed.version ?? seed.version,
        adminPasswordHash: parsed.adminPasswordHash ?? null,
        settings: { ...seed.settings, ...(parsed.settings ?? {}) },
        articles: Array.isArray(parsed.articles) ? parsed.articles : seed.articles,
        events: Array.isArray(parsed.events)
          ? (() => {
              const usedSlugs = new Set<string>(
                (Array.isArray(parsed.articles) ? parsed.articles : seed.articles).map((a) => a.slug),
              );
              return parsed.events.map((ev, idx) => {
                const rawSlug = typeof ev.slug === 'string' ? ev.slug.trim() : '';
                let slug = rawSlug || slugifyVietnamese(ev.title) || `phat-su-${idx + 1}`;
                if (usedSlugs.has(slug)) {
                  slug = `${slug}-${ev.id.replace(/[^a-zA-Z0-9]/g, '').slice(-4) || idx + 1}`;
                }
                usedSlugs.add(slug);
                return { ...ev, slug };
              });
            })()
          : seed.events,
        media: Array.isArray(parsed.media) ? parsed.media : seed.media,
        messages: Array.isArray(parsed.messages) ? parsed.messages : seed.messages,
        registrations: Array.isArray(parsed.registrations) ? parsed.registrations : seed.registrations,
        buddhists: Array.isArray(parsed.buddhists)
          ? parsed.buddhists.map((b) => ({
              ...b,
              lifeStatus: b.lifeStatus === 'deceased' ? 'deceased' : 'living',
              deathLunarDate: b.lifeStatus === 'deceased' ? (b.deathLunarDate ?? '') : '',
            }))
          : seed.buddhists,
        prayers: Array.isArray(parsed.prayers)
          ? (() => {
              let caSeq = 0;
              let csSeq = 0;
              const usedCodes = new Set<string>();
              return parsed.prayers.map((p) => {
                const rawCode =
                  typeof p.registrationCode === 'string' && p.registrationCode.trim()
                    ? p.registrationCode.trim().toUpperCase()
                    : '';
                let code = '';
                if (rawCode) {
                  const canonical = normalizePrayerCode(rawCode);
                  if (!usedCodes.has(canonical)) {
                    code = canonical;
                  } else if (!usedCodes.has(rawCode)) {
                    code = rawCode;
                  }
                }
                if (!code) {
                  const prefix = p.type === 'cau_sieu' ? 'CS-' : 'CA-';
                  do {
                    if (p.type === 'cau_sieu') {
                      csSeq += 1;
                      code = `${prefix}${csSeq}`;
                    } else {
                      caSeq += 1;
                      code = `${prefix}${caSeq}`;
                    }
                  } while (usedCodes.has(code));
                }
                usedCodes.add(code);
                const rawPending = p.pendingEdit;
                const pendingEdit: PrayerEditDraft | null =
                  rawPending &&
                  typeof rawPending === 'object' &&
                  typeof rawPending.namesList === 'string' &&
                  rawPending.namesList.trim()
                    ? {
                        requesterName:
                          typeof rawPending.requesterName === 'string' && rawPending.requesterName.trim()
                            ? rawPending.requesterName
                            : p.requesterName,
                        namesList: rawPending.namesList,
                        isPublic:
                          typeof rawPending.isPublic === 'boolean'
                            ? rawPending.isPublic
                            : Boolean(p.isPublic),
                        submittedAt:
                          typeof rawPending.submittedAt === 'string' && rawPending.submittedAt
                            ? rawPending.submittedAt
                            : p.updatedAt ?? p.createdAt,
                      }
                    : null;
                return {
                  id: p.id,
                  registrationCode: code,
                  type: p.type === 'cau_sieu' ? 'cau_sieu' : 'cau_an',
                  requesterName: p.requesterName,
                  phone: p.phone,
                  address: p.address ?? '',
                  namesList: p.namesList,
                  note: p.note ?? '',
                  isPublic: Boolean(p.isPublic),
                  pendingEdit,
                  createdAt: p.createdAt,
                  updatedAt: p.updatedAt ?? p.createdAt,
                };
              });
            })()
          : seed.prayers,
      };
      const hadLegacyCodes =
        Array.isArray(parsed.prayers) &&
        parsed.prayers.some((p, i) => {
          const prev = typeof p.registrationCode === 'string' ? p.registrationCode.trim() : '';
          return prev !== this.data?.prayers[i]?.registrationCode;
        });
      const hadMissingEventSlugs =
        Array.isArray(parsed.events) &&
        parsed.events.some((ev, i) => {
          const prev = typeof ev.slug === 'string' ? ev.slug.trim() : '';
          return !prev || prev !== this.data?.events[i]?.slug;
        });
      if (hadLegacyCodes || hadMissingEventSlugs) {
        await this.persist();
      }
    } else {
      this.data = createSeedDatabase();
      await this.persist();
    }
  }

  async reload(): Promise<void> {
    await this.writeChain;
    await this.init();
  }

  private getDb(): TempleDatabase {
    if (!this.data) {
      throw new Error('JSON storage has not been initialized.');
    }
    return this.data;
  }

  private persist(): Promise<void> {
    this.writeChain = this.writeChain.then(async () => {
      const db = this.getDb();
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
      fs.renameSync(tmpPath, this.filePath);
    });
    return this.writeChain;
  }

  async getStatus(): Promise<DatabaseStatusInfo> {
    const db = this.getDb();
    const hostConfigured = Boolean(process.env.DB_HOST?.trim());
    return {
      driver: 'json',
      connected: true,
      hostConfigured,
      targetDescription: 'data/temple-db.json (lưu trữ tạm trên máy chủ)',
      checkedAt: new Date().toISOString(),
      message: hostConfigured
        ? 'Đang chạy chế độ JSON. Phát hiện biến DB_HOST — đặt DB_DRIVER=mysql để chuyển sang MySQL/MariaDB.'
        : 'Đang hoạt động ổn định với kho JSON cục bộ, sẵn sàng xuất sao lưu và chuyển lên CloudPanel MySQL/MariaDB.',
      counts: {
        articles: db.articles.length,
        publishedArticles: db.articles.filter((a) => a.status === 'published').length,
        events: db.events.length,
        upcomingEvents: db.events.filter((e) => e.status === 'upcoming').length,
        media: db.media.length,
        messages: db.messages.length,
        unreadMessages: db.messages.filter((m) => m.status === 'unread').length,
        registrations: db.registrations.length,
        buddhists: db.buddhists.filter((b) => b.hasTakenRefuge).length,
        pendingRefuge: db.buddhists.filter((b) => !b.hasTakenRefuge).length,
        prayers: db.prayers.length,
        cauAnPrayers: db.prayers.filter((p) => p.type === 'cau_an').length,
        cauSieuPrayers: db.prayers.filter((p) => p.type === 'cau_sieu').length,
        pendingPrayerEdits: db.prayers.filter((p) => Boolean(p.pendingEdit)).length,
      },
    };
  }

  async getAdminPasswordHash(): Promise<string | null> {
    return this.getDb().adminPasswordHash;
  }

  async setAdminPasswordHash(hash: string): Promise<void> {
    this.getDb().adminPasswordHash = hash;
    await this.persist();
  }

  async getSettings(): Promise<SiteSettings> {
    return { ...this.getDb().settings };
  }

  async updateSettings(settings: Omit<SiteSettings, 'updatedAt'>): Promise<SiteSettings> {
    const updated: SiteSettings = {
      ...settings,
      updatedAt: new Date().toISOString(),
    };
    this.getDb().settings = updated;
    await this.persist();
    return { ...updated };
  }

  async listArticles(includeDrafts = false): Promise<Article[]> {
    const items = this.getDb().articles;
    const filtered = includeDrafts ? items : items.filter((a) => a.status === 'published');
    return [...filtered].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  async getArticleById(id: string): Promise<Article | null> {
    return this.getDb().articles.find((a) => a.id === id) ?? null;
  }

  async getArticleBySlug(slug: string, includeDrafts = false): Promise<Article | null> {
    const clean = slug.trim();
    if (!clean) return null;
    const found = this.getDb().articles.find((a) => a.slug === clean);
    if (!found) return null;
    if (!includeDrafts && found.status !== 'published') return null;
    return found;
  }

  async createArticle(data: Omit<Article, 'id' | 'createdAt' | 'updatedAt'>): Promise<Article> {
    const now = new Date().toISOString();
    const db = this.getDb();
    let uniqueSlug = data.slug;
    if (db.articles.some((a) => a.slug === uniqueSlug)) {
      uniqueSlug = `${data.slug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    const article: Article = {
      ...data,
      slug: uniqueSlug,
      id: `art-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now,
    };
    if (article.featured) {
      db.articles.forEach((a) => {
        a.featured = false;
      });
    }
    db.articles.unshift(article);
    await this.persist();
    return article;
  }

  async updateArticle(
    id: string,
    data: Omit<Article, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<Article | null> {
    const db = this.getDb();
    const idx = db.articles.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    if (data.featured) {
      db.articles.forEach((a) => {
        if (a.id !== id) a.featured = false;
      });
    }
    const existing = db.articles[idx];
    let uniqueSlug = data.slug;
    if (db.articles.some((a) => a.id !== id && a.slug === uniqueSlug)) {
      uniqueSlug = `${data.slug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    const updated: Article = {
      ...existing,
      ...data,
      slug: uniqueSlug,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    db.articles[idx] = updated;
    await this.persist();
    return updated;
  }

  async deleteArticle(id: string): Promise<boolean> {
    const db = this.getDb();
    const before = db.articles.length;
    db.articles = db.articles.filter((a) => a.id !== id);
    if (db.articles.length === before) return false;
    await this.persist();
    return true;
  }

  async listEvents(): Promise<TempleEvent[]> {
    return [...this.getDb().events].sort((a, b) => a.solarDate.localeCompare(b.solarDate));
  }

  async getEventById(id: string): Promise<TempleEvent | null> {
    return this.getDb().events.find((e) => e.id === id) ?? null;
  }

  async getEventBySlug(slug: string): Promise<TempleEvent | null> {
    const clean = slug.trim();
    if (!clean) return null;
    return this.getDb().events.find((e) => e.slug === clean) ?? null;
  }

  async createEvent(data: Omit<TempleEvent, 'id' | 'createdAt' | 'updatedAt'>): Promise<TempleEvent> {
    const now = new Date().toISOString();
    const db = this.getDb();
    let uniqueSlug = data.slug || slugifyVietnamese(data.title) || `phat-su-${Date.now()}`;
    if (
      db.events.some((e) => e.slug === uniqueSlug) ||
      db.articles.some((a) => a.slug === uniqueSlug)
    ) {
      uniqueSlug = `${uniqueSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    const event: TempleEvent = {
      ...data,
      slug: uniqueSlug,
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now,
    };
    db.events.push(event);
    await this.persist();
    return event;
  }

  async updateEvent(
    id: string,
    data: Omit<TempleEvent, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<TempleEvent | null> {
    const db = this.getDb();
    const idx = db.events.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    const existing = db.events[idx];
    let uniqueSlug = data.slug || slugifyVietnamese(data.title) || existing.slug;
    if (
      db.events.some((e) => e.id !== id && e.slug === uniqueSlug) ||
      db.articles.some((a) => a.slug === uniqueSlug)
    ) {
      uniqueSlug = `${uniqueSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    const updated: TempleEvent = {
      ...existing,
      ...data,
      slug: uniqueSlug,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    db.events[idx] = updated;
    await this.persist();
    return updated;
  }

  async deleteEvent(id: string): Promise<boolean> {
    const db = this.getDb();
    const before = db.events.length;
    db.events = db.events.filter((e) => e.id !== id);
    if (db.events.length === before) return false;
    await this.persist();
    return true;
  }

  async listMedia(): Promise<MediaItem[]> {
    return [...this.getDb().media].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getMediaById(id: string): Promise<MediaItem | null> {
    return this.getDb().media.find((m) => m.id === id) ?? null;
  }

  async createMedia(data: Omit<MediaItem, 'id' | 'createdAt'>): Promise<MediaItem> {
    const item: MediaItem = {
      ...data,
      id: `med-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    this.getDb().media.unshift(item);
    await this.persist();
    return item;
  }

  async updateMedia(
    id: string,
    data: {
      title: string;
      category: string;
      caption: string;
      url?: string;
      sourceType?: MediaSourceType;
    },
  ): Promise<MediaItem | null> {
    const db = this.getDb();
    const idx = db.media.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    const existing = db.media[idx];
    const updated: MediaItem = {
      ...existing,
      title: data.title,
      category: data.category,
      caption: data.caption,
      url: data.url ?? existing.url,
      sourceType: data.sourceType ?? existing.sourceType,
    };
    db.media[idx] = updated;
    await this.persist();
    return updated;
  }

  async deleteMedia(id: string): Promise<MediaItem | null> {
    const db = this.getDb();
    const item = db.media.find((m) => m.id === id) ?? null;
    if (!item) return null;
    db.media = db.media.filter((m) => m.id !== id);
    await this.persist();
    return item;
  }

  async listMessages(): Promise<ContactMessage[]> {
    return [...this.getDb().messages].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createMessage(
    data: Omit<ContactMessage, 'id' | 'status' | 'createdAt'>,
  ): Promise<ContactMessage> {
    const message: ContactMessage = {
      ...data,
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      status: 'unread',
      createdAt: new Date().toISOString(),
    };
    this.getDb().messages.unshift(message);
    await this.persist();
    return message;
  }

  async updateMessageStatus(id: string, status: MessageStatus): Promise<ContactMessage | null> {
    const item = this.getDb().messages.find((m) => m.id === id);
    if (!item) return null;
    item.status = status;
    await this.persist();
    return item;
  }

  async deleteMessage(id: string): Promise<boolean> {
    const db = this.getDb();
    const before = db.messages.length;
    db.messages = db.messages.filter((m) => m.id !== id);
    if (db.messages.length === before) return false;
    await this.persist();
    return true;
  }

  async listRegistrations(): Promise<EventRegistration[]> {
    return [...this.getDb().registrations].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createRegistration(
    data: Omit<EventRegistration, 'id' | 'status' | 'createdAt'>,
  ): Promise<EventRegistration> {
    const reg: EventRegistration = {
      ...data,
      id: `reg-${crypto.randomUUID().slice(0, 8)}`,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.getDb().registrations.unshift(reg);
    await this.persist();
    return reg;
  }

  async updateRegistrationStatus(
    id: string,
    status: RegistrationStatus,
  ): Promise<EventRegistration | null> {
    const item = this.getDb().registrations.find((r) => r.id === id);
    if (!item) return null;
    item.status = status;
    await this.persist();
    return item;
  }

  async deleteRegistration(id: string): Promise<boolean> {
    const db = this.getDb();
    const before = db.registrations.length;
    db.registrations = db.registrations.filter((r) => r.id !== id);
    if (db.registrations.length === before) return false;
    await this.persist();
    return true;
  }

  async listBuddhists(): Promise<BuddhistProfile[]> {
    return [...this.getDb().buddhists].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createBuddhist(
    data: Omit<BuddhistProfile, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<BuddhistProfile> {
    const now = new Date().toISOString();
    const profile: BuddhistProfile = {
      ...data,
      id: `bd-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now,
    };
    this.getDb().buddhists.unshift(profile);
    await this.persist();
    return profile;
  }

  async updateBuddhist(
    id: string,
    data: Omit<BuddhistProfile, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<BuddhistProfile | null> {
    const db = this.getDb();
    const idx = db.buddhists.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    const existing = db.buddhists[idx];
    const updated: BuddhistProfile = {
      ...existing,
      ...data,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    db.buddhists[idx] = updated;
    await this.persist();
    return updated;
  }

  async deleteBuddhist(id: string): Promise<boolean> {
    const db = this.getDb();
    const before = db.buddhists.length;
    db.buddhists = db.buddhists.filter((b) => b.id !== id);
    if (db.buddhists.length === before) return false;
    await this.persist();
    return true;
  }

  async listPrayers(): Promise<PrayerRequest[]> {
    return [...this.getDb().prayers].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private nextRegistrationCode(type: PrayerType): string {
    const prefix = type === 'cau_sieu' ? 'CS-' : 'CA-';
    let maxNum = 0;
    for (const p of this.getDb().prayers) {
      const canonical = normalizePrayerCode(p.registrationCode || '');
      if (canonical.startsWith(prefix)) {
        const suffix = canonical.slice(prefix.length);
        if (/^\d+$/.test(suffix)) {
          maxNum = Math.max(maxNum, Number(suffix));
        }
      }
    }
    return `${prefix}${maxNum + 1}`;
  }

  async lookupPublicPrayers(
    query: string,
    type: PrayerType | 'all' = 'all',
  ): Promise<PublicPrayerSummary[]> {
    const rawTrimmed = query.trim();
    const upperQuery = rawTrimmed.toUpperCase();
    const canonicalQuery = normalizePrayerCode(rawTrimmed);
    const suffixNum = extractPrayerSuffixNumber(rawTrimmed);
    const normalizedQuery = normalizeSearchText(rawTrimmed);
    if (suffixNum === null && normalizedQuery.length < 2) return [];

    return this.getDb()
      .prayers.filter((p) => {
        if (type !== 'all' && p.type !== type) return false;
        const codeUpper = (p.registrationCode || '').toUpperCase();
        const codeCanonical = normalizePrayerCode(codeUpper);

        // Full registration code match (supports CA-1, CS-1 and legacy XP-CA-0001 / CA-0001)
        // Allows viewing private/nội bộ sớ ONLY when full prefixed code is entered
        if (
          suffixNum === null &&
          codeCanonical &&
          (codeUpper === upperQuery || codeCanonical === canonicalQuery)
        ) {
          return true;
        }

        // Otherwise strictly public records only
        if (!p.isPublic) return false;

        // Suffix-number search (e.g. "1", "-1", "0001") matches both public CA-1 and CS-1
        if (suffixNum !== null) {
          return extractCodeNumericSuffix(codeCanonical) === suffixNum;
        }

        if (
          canonicalQuery.length >= 3 &&
          (codeUpper.includes(upperQuery) || codeCanonical.includes(canonicalQuery))
        ) {
          return true;
        }
        const normalizedRequester = normalizeSearchText(p.requesterName);
        return normalizedRequester.includes(normalizedQuery);
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 20)
      .map((p) => ({
        id: p.id,
        registrationCode: p.registrationCode,
        type: p.type,
        requesterName: p.requesterName,
        namesList: p.namesList,
        isPublic: p.isPublic,
        hasPendingEdit: Boolean(p.pendingEdit),
        pendingEditSubmittedAt: p.pendingEdit?.submittedAt ?? null,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }));
  }

  async createPrayer(
    data: Omit<PrayerRequest, 'id' | 'registrationCode' | 'pendingEdit' | 'createdAt' | 'updatedAt'> & {
      registrationCode?: string;
    },
  ): Promise<PrayerRequest> {
    const db = this.getDb();
    const customCode = normalizePrayerCode(data.registrationCode ?? '');
    if (
      customCode &&
      db.prayers.some((p) => normalizePrayerCode(p.registrationCode) === customCode)
    ) {
      const err = new Error(`Số đăng ký "${customCode}" đã tồn tại. Vui lòng chọn mã khác.`);
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }
    const now = new Date().toISOString();
    const prayer: PrayerRequest = {
      id: `pry-${crypto.randomUUID().slice(0, 8)}`,
      registrationCode: customCode || this.nextRegistrationCode(data.type),
      type: data.type,
      requesterName: data.requesterName,
      phone: data.phone,
      address: data.address,
      namesList: data.namesList,
      note: data.note,
      isPublic: data.isPublic,
      pendingEdit: null,
      createdAt: now,
      updatedAt: now,
    };
    db.prayers.unshift(prayer);
    await this.persist();
    return prayer;
  }

  async updatePrayer(
    id: string,
    data: Omit<PrayerRequest, 'id' | 'registrationCode' | 'pendingEdit' | 'createdAt' | 'updatedAt'> & {
      registrationCode?: string;
    },
  ): Promise<PrayerRequest | null> {
    const db = this.getDb();
    const idx = db.prayers.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const existing = db.prayers[idx];
    const nextCode =
      normalizePrayerCode(data.registrationCode ?? existing.registrationCode) ||
      existing.registrationCode;
    if (
      db.prayers.some((p) => p.id !== id && normalizePrayerCode(p.registrationCode) === nextCode)
    ) {
      const err = new Error(`Số đăng ký "${nextCode}" đã tồn tại. Vui lòng chọn mã khác.`);
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }
    const updated: PrayerRequest = {
      id: existing.id,
      registrationCode: nextCode,
      type: data.type,
      requesterName: data.requesterName,
      phone: data.phone,
      address: data.address,
      namesList: data.namesList,
      note: data.note,
      isPublic: data.isPublic,
      pendingEdit: existing.pendingEdit ?? null,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    db.prayers[idx] = updated;
    await this.persist();
    return updated;
  }

  async updatePrayerVisibility(id: string, isPublic: boolean): Promise<PrayerRequest | null> {
    const item = this.getDb().prayers.find((p) => p.id === id);
    if (!item) return null;
    item.isPublic = isPublic;
    item.updatedAt = new Date().toISOString();
    await this.persist();
    return item;
  }

  async submitPublicPrayerEditDraft(
    id: string,
    verification: { registrationCode: string; phoneDigits: string },
    draft: { requesterName?: string; namesList: string; isPublic?: boolean },
  ): Promise<PublicPrayerSummary | null> {
    const item = this.getDb().prayers.find((p) => p.id === id);
    if (!item) return null;

    const hashDigest = (v: string) => crypto.createHash('sha256').update(v).digest();
    const storedCode = normalizePrayerCode(item.registrationCode || '');
    const suppliedCode = normalizePrayerCode(verification.registrationCode || '');
    const storedDigits = normalizePhoneDigits(item.phone);
    const suppliedDigits = verification.phoneDigits;

    const codeMatches =
      Boolean(storedCode) &&
      crypto.timingSafeEqual(hashDigest(storedCode), hashDigest(suppliedCode));
    const phoneMatches =
      Boolean(storedDigits) &&
      crypto.timingSafeEqual(hashDigest(storedDigits), hashDigest(suppliedDigits));

    if (!codeMatches || !phoneMatches) {
      const err = new Error('Số đăng ký hoặc số điện thoại chưa khớp với hồ sơ đã đăng ký.');
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }

    const now = new Date().toISOString();
    item.pendingEdit = {
      requesterName: draft.requesterName ?? item.requesterName,
      namesList: draft.namesList,
      isPublic: typeof draft.isPublic === 'boolean' ? draft.isPublic : item.isPublic,
      submittedAt: now,
    };
    await this.persist();
    return {
      id: item.id,
      registrationCode: item.registrationCode,
      type: item.type,
      requesterName: item.requesterName,
      namesList: item.namesList,
      isPublic: item.isPublic,
      hasPendingEdit: true,
      pendingEditSubmittedAt: now,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  async reviewPrayerEditDraft(
    id: string,
    action: 'approve' | 'reject',
  ): Promise<PrayerRequest | null> {
    const item = this.getDb().prayers.find((p) => p.id === id);
    if (!item) return null;
    if (!item.pendingEdit) {
      const err = new Error('Danh sách này không có bản nháp chỉnh sửa đang chờ duyệt.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    if (action === 'approve') {
      item.requesterName = item.pendingEdit.requesterName;
      item.namesList = item.pendingEdit.namesList;
      item.isPublic = item.pendingEdit.isPublic;
      item.pendingEdit = null;
      item.updatedAt = new Date().toISOString();
    } else {
      item.pendingEdit = null;
    }

    await this.persist();
    return item;
  }

  async deletePrayer(id: string): Promise<boolean> {
    const db = this.getDb();
    const before = db.prayers.length;
    db.prayers = db.prayers.filter((p) => p.id !== id);
    if (db.prayers.length === before) return false;
    await this.persist();
    return true;
  }

  async exportPublicSnapshot(): Promise<Omit<TempleDatabase, 'adminPasswordHash'>> {
    const db = this.getDb();
    return {
      version: db.version,
      settings: db.settings,
      articles: db.articles,
      events: db.events,
      media: db.media,
      messages: db.messages,
      registrations: db.registrations,
      buddhists: db.buddhists,
      prayers: db.prayers,
    };
  }
}
