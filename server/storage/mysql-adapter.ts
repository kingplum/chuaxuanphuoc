import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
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

function toIsoDate(val: unknown): string {
  if (val instanceof Date) {
    const year = val.getFullYear();
    const month = String(val.getMonth() + 1).padStart(2, '0');
    const day = String(val.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return String(val ?? '').slice(0, 10);
}

function toIsoDateTime(val: unknown): string {
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (!val) return new Date().toISOString();
  return String(val);
}

function parseParagraphs(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  const str = String(raw ?? '').trim();
  if (!str) return [];
  try {
    const parsed = JSON.parse(str);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // Fallback to plain text split
  }
  return str.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
}

function parsePendingEdit(raw: unknown): PrayerEditDraft | null {
  if (!raw) return null;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.namesList === 'string' &&
      parsed.namesList.trim()
    ) {
      return {
        requesterName: String(parsed.requesterName ?? ''),
        namesList: String(parsed.namesList),
        isPublic: Boolean(parsed.isPublic),
        submittedAt: String(parsed.submittedAt ?? new Date().toISOString()),
      };
    }
  } catch {
    return null;
  }
  return null;
}

export class MysqlStorageAdapter implements StorageAdapter {
  readonly driver = 'mysql' as const;
  private pool: Pool;

  constructor() {
    this.pool = mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || '',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || '',
      charset: 'utf8mb4',
      dateStrings: ['DATE'],
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      multipleStatements: false,
    });
  }

  async init(): Promise<void> {
    const schemaPath = path.resolve(process.cwd(), 'database', 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const rawSql = fs.readFileSync(schemaPath, 'utf-8');
      const statements = rawSql
        .split(';')
        .map((s) => s.replace(/--.*$/gm, '').trim())
        .filter(Boolean);
      for (const stmt of statements) {
        await this.pool.query(stmt);
      }
    }

    // Ensure pending_edit_json column exists when upgrading an existing MySQL table
    const [colRows] = await this.pool.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prayer_requests' AND COLUMN_NAME = 'pending_edit_json'`,
    );
    if (colRows.length === 0) {
      await this.pool.query('ALTER TABLE prayer_requests ADD COLUMN pending_edit_json LONGTEXT NULL AFTER is_public');
    }

    // Ensure SEO columns exist when upgrading an existing MySQL site_settings table
    const [seoCols] = await this.pool.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'site_settings' AND COLUMN_NAME IN ('seo_title', 'seo_description', 'seo_image')`,
    );
    const existingSeoCols = new Set(seoCols.map((r) => String(r.COLUMN_NAME)));
    if (!existingSeoCols.has('seo_title')) {
      await this.pool.query(
        "ALTER TABLE site_settings ADD COLUMN seo_title VARCHAR(255) NOT NULL DEFAULT '' AFTER offering_note",
      );
    }
    if (!existingSeoCols.has('seo_description')) {
      await this.pool.query(
        'ALTER TABLE site_settings ADD COLUMN seo_description TEXT NULL AFTER seo_title',
      );
    }
    if (!existingSeoCols.has('seo_image')) {
      await this.pool.query(
        "ALTER TABLE site_settings ADD COLUMN seo_image VARCHAR(512) NOT NULL DEFAULT '' AFTER seo_description",
      );
    }

    // Ensure slug column exists when upgrading an existing MySQL events table
    const [eventSlugCols] = await this.pool.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND COLUMN_NAME = 'slug'`,
    );
    if (eventSlugCols.length === 0) {
      await this.pool.query(
        "ALTER TABLE events ADD COLUMN slug VARCHAR(255) NOT NULL DEFAULT '' AFTER title",
      );
    }

    // Seed initial content only when site_settings is empty
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM site_settings WHERE id = 1',
    );
    if (Number(rows[0]?.cnt ?? 0) === 0) {
      await this.seedIfEmpty();
    }

    // Backfill any empty event slugs and ensure unique index exists
    const [eventSlugRows] = await this.pool.query<RowDataPacket[]>(
      'SELECT id, title, slug FROM events',
    );
    const [articleSlugRows] = await this.pool.query<RowDataPacket[]>('SELECT slug FROM articles');
    const usedSlugs = new Set<string>(articleSlugRows.map((r) => String(r.slug ?? '').trim()));
    for (const r of eventSlugRows) {
      const existing = String(r.slug ?? '').trim();
      if (existing) usedSlugs.add(existing);
    }
    for (const r of eventSlugRows) {
      const existing = String(r.slug ?? '').trim();
      if (!existing) {
        const id = String(r.id);
        let candidate = slugifyVietnamese(String(r.title ?? '')) || `phat-su-${id.slice(-4)}`;
        if (usedSlugs.has(candidate)) {
          candidate = `${candidate}-${crypto.randomBytes(2).toString('hex')}`;
        }
        usedSlugs.add(candidate);
        await this.pool.execute('UPDATE events SET slug = ?, updated_at = updated_at WHERE id = ?', [
          candidate,
          id,
        ]);
      }
    }
    const [eventSlugIdx] = await this.pool.query<RowDataPacket[]>(
      `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND COLUMN_NAME = 'slug'`,
    );
    if (eventSlugIdx.length === 0) {
      await this.pool.query('ALTER TABLE events ADD UNIQUE INDEX idx_events_slug (slug)');
    }

    // Auto-migrate legacy XP-CA-0001 / XP-CS-0001 / CA-0001 prayer codes to compact CA-1 / CS-1 safely
    const [prayerCodeRows] = await this.pool.query<RowDataPacket[]>(
      'SELECT id, registration_code FROM prayer_requests',
    );
    const existingCodes = new Set(
      prayerCodeRows.map((r) => String(r.registration_code ?? '').trim().toUpperCase()),
    );
    for (const r of prayerCodeRows) {
      const currentCode = String(r.registration_code ?? '').trim().toUpperCase();
      const compactCode = normalizePrayerCode(currentCode);
      if (compactCode && compactCode !== currentCode && !existingCodes.has(compactCode)) {
        await this.pool.execute(
          'UPDATE prayer_requests SET registration_code = ?, updated_at = updated_at WHERE id = ?',
          [compactCode, String(r.id)],
        );
        existingCodes.delete(currentCode);
        existingCodes.add(compactCode);
      }
    }
  }

  async reload(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  private async seedIfEmpty(): Promise<void> {
    const seed = createSeedDatabase();
    await this.updateSettings(seed.settings);

    const [artRows] = await this.pool.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM articles');
    if (Number(artRows[0]?.cnt ?? 0) === 0) {
      for (const a of seed.articles) {
        await this.pool.execute(
          `INSERT IGNORE INTO articles
           (id, title, slug, category, author, published_at, reading_time, status, featured, excerpt, content, image_url, image_caption)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            a.id,
            a.title,
            a.slug,
            a.category,
            a.author,
            a.publishedAt,
            a.readingTime,
            a.status,
            a.featured ? 1 : 0,
            a.excerpt,
            a.content,
            a.imageUrl,
            a.imageCaption,
          ],
        );
      }
    }

    const [evtRows] = await this.pool.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM events');
    if (Number(evtRows[0]?.cnt ?? 0) === 0) {
      for (const e of seed.events) {
        await this.pool.execute(
          `INSERT IGNORE INTO events
           (id, title, slug, category, solar_date, lunar_date, time_range, location, summary, description, image_url, allow_registration, capacity, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            e.id,
            e.title,
            e.slug,
            e.category,
            e.solarDate,
            e.lunarDate,
            e.timeRange,
            e.location,
            e.summary,
            e.description,
            e.imageUrl,
            e.allowRegistration ? 1 : 0,
            e.capacity,
            e.status,
          ],
        );
      }
    }

    const [medRows] = await this.pool.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM media_items');
    if (Number(medRows[0]?.cnt ?? 0) === 0) {
      for (const m of seed.media) {
        await this.pool.execute(
          `INSERT IGNORE INTO media_items (id, title, category, caption, url, source_type)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [m.id, m.title, m.category, m.caption, m.url, m.sourceType],
        );
      }
    }
  }

  async getStatus(): Promise<DatabaseStatusInfo> {
    let connected = false;
    let message = '';
    try {
      await this.pool.query('SELECT 1');
      connected = true;
      message = 'Kết nối trực tiếp cơ sở dữ liệu MySQL / MariaDB thành công.';
    } catch (err) {
      connected = false;
      message = `Không thể kết nối MySQL/MariaDB: ${err instanceof Error ? err.message : 'Lỗi không xác định'}`;
    }

    const counts = {
      articles: 0,
      publishedArticles: 0,
      events: 0,
      upcomingEvents: 0,
      media: 0,
      messages: 0,
      unreadMessages: 0,
      registrations: 0,
      buddhists: 0,
      pendingRefuge: 0,
      prayers: 0,
      cauAnPrayers: 0,
      cauSieuPrayers: 0,
      pendingPrayerEdits: 0,
    };

    if (connected) {
      const [a] = await this.pool.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS total, SUM(status = 'published') AS published FROM articles",
      );
      const [e] = await this.pool.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS total, SUM(status = 'upcoming') AS upcoming FROM events",
      );
      const [m] = await this.pool.query<RowDataPacket[]>('SELECT COUNT(*) AS total FROM media_items');
      const [msg] = await this.pool.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS total, SUM(status = 'unread') AS unread FROM contact_messages",
      );
      const [r] = await this.pool.query<RowDataPacket[]>(
        'SELECT COUNT(*) AS total FROM event_registrations',
      );
      const [bd] = await this.pool.query<RowDataPacket[]>(
        'SELECT SUM(has_taken_refuge = 1) AS ordained, SUM(has_taken_refuge = 0) AS pending FROM buddhists',
      );
      const [pr] = await this.pool.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS total, SUM(type = 'cau_an') AS cau_an, SUM(type = 'cau_sieu') AS cau_sieu, SUM(pending_edit_json IS NOT NULL AND pending_edit_json <> '') AS pending_edits FROM prayer_requests",
      );
      counts.articles = Number(a[0]?.total ?? 0);
      counts.publishedArticles = Number(a[0]?.published ?? 0);
      counts.events = Number(e[0]?.total ?? 0);
      counts.upcomingEvents = Number(e[0]?.upcoming ?? 0);
      counts.media = Number(m[0]?.total ?? 0);
      counts.messages = Number(msg[0]?.total ?? 0);
      counts.unreadMessages = Number(msg[0]?.unread ?? 0);
      counts.registrations = Number(r[0]?.total ?? 0);
      counts.buddhists = Number(bd[0]?.ordained ?? 0);
      counts.pendingRefuge = Number(bd[0]?.pending ?? 0);
      counts.prayers = Number(pr[0]?.total ?? 0);
      counts.cauAnPrayers = Number(pr[0]?.cau_an ?? 0);
      counts.cauSieuPrayers = Number(pr[0]?.cau_sieu ?? 0);
      counts.pendingPrayerEdits = Number(pr[0]?.pending_edits ?? 0);
    }

    const dbName = process.env.DB_NAME || '(chưa đặt DB_NAME)';
    const dbHost = process.env.DB_HOST || '127.0.0.1';
    return {
      driver: 'mysql',
      connected,
      hostConfigured: Boolean(process.env.DB_HOST?.trim()),
      targetDescription: `MySQL/MariaDB · ${dbHost}/${dbName}`,
      checkedAt: new Date().toISOString(),
      message,
      counts,
    };
  }

  async getAdminPasswordHash(): Promise<string | null> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT password_hash FROM admin_credentials WHERE id = 1',
    );
    const hash = rows[0]?.password_hash;
    return typeof hash === 'string' && hash.length > 0 ? hash : null;
  }

  async setAdminPasswordHash(hash: string): Promise<void> {
    await this.pool.execute(
      `INSERT INTO admin_credentials (id, password_hash)
       VALUES (1, ?)
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), updated_at = CURRENT_TIMESTAMP`,
      [hash],
    );
  }

  async getSettings(): Promise<SiteSettings> {
    const [rows] = await this.pool.query<RowDataPacket[]>('SELECT * FROM site_settings WHERE id = 1');
    const row = rows[0];
    if (!row) {
      return createSeedDatabase().settings;
    }
    return {
      templeName: String(row.temple_name),
      tagline: String(row.tagline),
      heroKicker: String(row.hero_kicker),
      heroHeadline: String(row.hero_headline),
      heroSubtitle: String(row.hero_subtitle),
      heroImage: String(row.hero_image),
      heroCaption: String(row.hero_caption),
      aboutTitle: String(row.about_title),
      aboutParagraphs: parseParagraphs(row.about_paragraphs),
      aboutImage: String(row.about_image),
      aboutCaption: String(row.about_caption),
      quoteText: String(row.quote_text),
      quoteAuthor: String(row.quote_author),
      openingHours: String(row.opening_hours),
      lunarScheduleNote: String(row.lunar_schedule_note),
      address: String(row.address),
      phone: String(row.phone),
      email: String(row.email),
      bankName: String(row.bank_name),
      bankAccountName: String(row.bank_account_name),
      bankAccountNumber: String(row.bank_account_number),
      bankBranch: String(row.bank_branch),
      offeringNote: String(row.offering_note),
      seoTitle: String(row.seo_title ?? ''),
      seoDescription: String(row.seo_description ?? ''),
      seoImage: String(row.seo_image ?? ''),
      updatedAt: toIsoDateTime(row.updated_at),
    };
  }

  async updateSettings(settings: Omit<SiteSettings, 'updatedAt'>): Promise<SiteSettings> {
    await this.pool.execute(
      `INSERT INTO site_settings (
        id, temple_name, tagline, hero_kicker, hero_headline, hero_subtitle, hero_image, hero_caption,
        about_title, about_paragraphs, about_image, about_caption, quote_text, quote_author,
        opening_hours, lunar_schedule_note, address, phone, email,
        bank_name, bank_account_name, bank_account_number, bank_branch, offering_note,
        seo_title, seo_description, seo_image
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        temple_name = VALUES(temple_name),
        tagline = VALUES(tagline),
        hero_kicker = VALUES(hero_kicker),
        hero_headline = VALUES(hero_headline),
        hero_subtitle = VALUES(hero_subtitle),
        hero_image = VALUES(hero_image),
        hero_caption = VALUES(hero_caption),
        about_title = VALUES(about_title),
        about_paragraphs = VALUES(about_paragraphs),
        about_image = VALUES(about_image),
        about_caption = VALUES(about_caption),
        quote_text = VALUES(quote_text),
        quote_author = VALUES(quote_author),
        opening_hours = VALUES(opening_hours),
        lunar_schedule_note = VALUES(lunar_schedule_note),
        address = VALUES(address),
        phone = VALUES(phone),
        email = VALUES(email),
        bank_name = VALUES(bank_name),
        bank_account_name = VALUES(bank_account_name),
        bank_account_number = VALUES(bank_account_number),
        bank_branch = VALUES(bank_branch),
        offering_note = VALUES(offering_note),
        seo_title = VALUES(seo_title),
        seo_description = VALUES(seo_description),
        seo_image = VALUES(seo_image),
        updated_at = CURRENT_TIMESTAMP`,
      [
        settings.templeName,
        settings.tagline,
        settings.heroKicker,
        settings.heroHeadline,
        settings.heroSubtitle,
        settings.heroImage,
        settings.heroCaption,
        settings.aboutTitle,
        JSON.stringify(settings.aboutParagraphs),
        settings.aboutImage,
        settings.aboutCaption,
        settings.quoteText,
        settings.quoteAuthor,
        settings.openingHours,
        settings.lunarScheduleNote,
        settings.address,
        settings.phone,
        settings.email,
        settings.bankName,
        settings.bankAccountName,
        settings.bankAccountNumber,
        settings.bankBranch,
        settings.offeringNote,
        settings.seoTitle ?? '',
        settings.seoDescription ?? '',
        settings.seoImage ?? '',
      ],
    );
    return this.getSettings();
  }

  private mapArticleRow(row: RowDataPacket): Article {
    return {
      id: String(row.id),
      title: String(row.title),
      slug: String(row.slug),
      category: String(row.category),
      author: String(row.author),
      publishedAt: toIsoDate(row.published_at),
      readingTime: Number(row.reading_time ?? 4),
      status: row.status === 'published' ? 'published' : 'draft',
      featured: Boolean(row.featured),
      excerpt: String(row.excerpt),
      content: String(row.content),
      imageUrl: String(row.image_url),
      imageCaption: String(row.image_caption ?? ''),
      createdAt: toIsoDateTime(row.created_at),
      updatedAt: toIsoDateTime(row.updated_at),
    };
  }

  async listArticles(includeDrafts = false): Promise<Article[]> {
    const query = includeDrafts
      ? 'SELECT * FROM articles ORDER BY published_at DESC, created_at DESC'
      : "SELECT * FROM articles WHERE status = 'published' ORDER BY published_at DESC, created_at DESC";
    const [rows] = await this.pool.query<RowDataPacket[]>(query);
    return rows.map((r) => this.mapArticleRow(r));
  }

  async getArticleById(id: string): Promise<Article | null> {
    const [rows] = await this.pool.execute<RowDataPacket[]>('SELECT * FROM articles WHERE id = ?', [id]);
    return rows[0] ? this.mapArticleRow(rows[0]) : null;
  }

  async getArticleBySlug(slug: string, includeDrafts = false): Promise<Article | null> {
    const clean = slug.trim();
    if (!clean) return null;
    const query = includeDrafts
      ? 'SELECT * FROM articles WHERE slug = ? LIMIT 1'
      : "SELECT * FROM articles WHERE slug = ? AND status = 'published' LIMIT 1";
    const [rows] = await this.pool.execute<RowDataPacket[]>(query, [clean]);
    return rows[0] ? this.mapArticleRow(rows[0]) : null;
  }

  async createArticle(data: Omit<Article, 'id' | 'createdAt' | 'updatedAt'>): Promise<Article> {
    const id = `art-${crypto.randomUUID().slice(0, 8)}`;
    let uniqueSlug = data.slug;
    const [existing] = await this.pool.execute<RowDataPacket[]>(
      'SELECT id FROM articles WHERE slug = ?',
      [uniqueSlug],
    );
    if (existing.length > 0) {
      uniqueSlug = `${data.slug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    if (data.featured) {
      await this.pool.execute('UPDATE articles SET featured = 0');
    }
    await this.pool.execute(
      `INSERT INTO articles
       (id, title, slug, category, author, published_at, reading_time, status, featured, excerpt, content, image_url, image_caption)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.title,
        uniqueSlug,
        data.category,
        data.author,
        data.publishedAt,
        data.readingTime,
        data.status,
        data.featured ? 1 : 0,
        data.excerpt,
        data.content,
        data.imageUrl,
        data.imageCaption,
      ],
    );
    return (await this.getArticleById(id))!;
  }

  async updateArticle(
    id: string,
    data: Omit<Article, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<Article | null> {
    const current = await this.getArticleById(id);
    if (!current) return null;
    if (data.featured) {
      await this.pool.execute('UPDATE articles SET featured = 0 WHERE id != ?', [id]);
    }
    let uniqueSlug = data.slug;
    const [existing] = await this.pool.execute<RowDataPacket[]>(
      'SELECT id FROM articles WHERE slug = ? AND id != ?',
      [uniqueSlug, id],
    );
    if (existing.length > 0) {
      uniqueSlug = `${data.slug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    await this.pool.execute(
      `UPDATE articles SET
        title = ?, slug = ?, category = ?, author = ?, published_at = ?, reading_time = ?,
        status = ?, featured = ?, excerpt = ?, content = ?, image_url = ?, image_caption = ?,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        data.title,
        uniqueSlug,
        data.category,
        data.author,
        data.publishedAt,
        data.readingTime,
        data.status,
        data.featured ? 1 : 0,
        data.excerpt,
        data.content,
        data.imageUrl,
        data.imageCaption,
        id,
      ],
    );
    return this.getArticleById(id);
  }

  async deleteArticle(id: string): Promise<boolean> {
    const [result] = await this.pool.execute<mysql.ResultSetHeader>(
      'DELETE FROM articles WHERE id = ?',
      [id],
    );
    return result.affectedRows > 0;
  }

  private mapEventRow(row: RowDataPacket): TempleEvent {
    const title = String(row.title);
    const slug = String(row.slug ?? '').trim() || slugifyVietnamese(title) || String(row.id);
    return {
      id: String(row.id),
      title,
      slug,
      category: String(row.category),
      solarDate: toIsoDate(row.solar_date),
      lunarDate: String(row.lunar_date),
      timeRange: String(row.time_range),
      location: String(row.location),
      summary: String(row.summary),
      description: String(row.description),
      imageUrl: String(row.image_url),
      allowRegistration: Boolean(row.allow_registration),
      capacity: Number(row.capacity ?? 100),
      status: row.status === 'completed' ? 'completed' : 'upcoming',
      createdAt: toIsoDateTime(row.created_at),
      updatedAt: toIsoDateTime(row.updated_at),
    };
  }

  async listEvents(): Promise<TempleEvent[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>('SELECT * FROM events ORDER BY solar_date ASC');
    return rows.map((r) => this.mapEventRow(r));
  }

  async getEventById(id: string): Promise<TempleEvent | null> {
    const [rows] = await this.pool.execute<RowDataPacket[]>('SELECT * FROM events WHERE id = ?', [id]);
    return rows[0] ? this.mapEventRow(rows[0]) : null;
  }

  async getEventBySlug(slug: string): Promise<TempleEvent | null> {
    const clean = slug.trim();
    if (!clean) return null;
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM events WHERE slug = ? LIMIT 1',
      [clean],
    );
    return rows[0] ? this.mapEventRow(rows[0]) : null;
  }

  async createEvent(data: Omit<TempleEvent, 'id' | 'createdAt' | 'updatedAt'>): Promise<TempleEvent> {
    const id = `evt-${crypto.randomUUID().slice(0, 8)}`;
    let uniqueSlug = data.slug || slugifyVietnamese(data.title) || `phat-su-${Date.now()}`;
    const [existingEvt] = await this.pool.execute<RowDataPacket[]>(
      'SELECT id FROM events WHERE slug = ?',
      [uniqueSlug],
    );
    const [existingArt] = await this.pool.execute<RowDataPacket[]>(
      'SELECT id FROM articles WHERE slug = ?',
      [uniqueSlug],
    );
    if (existingEvt.length > 0 || existingArt.length > 0) {
      uniqueSlug = `${uniqueSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    await this.pool.execute(
      `INSERT INTO events
       (id, title, slug, category, solar_date, lunar_date, time_range, location, summary, description, image_url, allow_registration, capacity, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.title,
        uniqueSlug,
        data.category,
        data.solarDate,
        data.lunarDate,
        data.timeRange,
        data.location,
        data.summary,
        data.description,
        data.imageUrl,
        data.allowRegistration ? 1 : 0,
        data.capacity,
        data.status,
      ],
    );
    return (await this.getEventById(id))!;
  }

  async updateEvent(
    id: string,
    data: Omit<TempleEvent, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<TempleEvent | null> {
    const current = await this.getEventById(id);
    if (!current) return null;
    let uniqueSlug = data.slug || slugifyVietnamese(data.title) || current.slug;
    const [existingEvt] = await this.pool.execute<RowDataPacket[]>(
      'SELECT id FROM events WHERE slug = ? AND id != ?',
      [uniqueSlug, id],
    );
    const [existingArt] = await this.pool.execute<RowDataPacket[]>(
      'SELECT id FROM articles WHERE slug = ?',
      [uniqueSlug],
    );
    if (existingEvt.length > 0 || existingArt.length > 0) {
      uniqueSlug = `${uniqueSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }
    await this.pool.execute(
      `UPDATE events SET
        title = ?, slug = ?, category = ?, solar_date = ?, lunar_date = ?, time_range = ?, location = ?,
        summary = ?, description = ?, image_url = ?, allow_registration = ?, capacity = ?, status = ?,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        data.title,
        uniqueSlug,
        data.category,
        data.solarDate,
        data.lunarDate,
        data.timeRange,
        data.location,
        data.summary,
        data.description,
        data.imageUrl,
        data.allowRegistration ? 1 : 0,
        data.capacity,
        data.status,
        id,
      ],
    );
    return this.getEventById(id);
  }

  async deleteEvent(id: string): Promise<boolean> {
    const [result] = await this.pool.execute<mysql.ResultSetHeader>(
      'DELETE FROM events WHERE id = ?',
      [id],
    );
    return result.affectedRows > 0;
  }

  private mapMediaRow(row: RowDataPacket): MediaItem {
    const srcType = row.source_type;
    return {
      id: String(row.id),
      title: String(row.title),
      category: String(row.category),
      caption: String(row.caption ?? ''),
      url: String(row.url),
      sourceType: srcType === 'upload' || srcType === 'external' ? srcType : 'local',
      createdAt: toIsoDateTime(row.created_at),
    };
  }

  async listMedia(): Promise<MediaItem[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT * FROM media_items ORDER BY created_at DESC',
    );
    return rows.map((r) => this.mapMediaRow(r));
  }

  async getMediaById(id: string): Promise<MediaItem | null> {
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM media_items WHERE id = ?',
      [id],
    );
    return rows[0] ? this.mapMediaRow(rows[0]) : null;
  }

  async createMedia(data: Omit<MediaItem, 'id' | 'createdAt'>): Promise<MediaItem> {
    const id = `med-${crypto.randomUUID().slice(0, 8)}`;
    await this.pool.execute(
      `INSERT INTO media_items (id, title, category, caption, url, source_type)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, data.title, data.category, data.caption, data.url, data.sourceType],
    );
    return (await this.getMediaById(id))!;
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
    const current = await this.getMediaById(id);
    if (!current) return null;
    const nextUrl = data.url ?? current.url;
    const nextSourceType = data.sourceType ?? current.sourceType;
    await this.pool.execute(
      `UPDATE media_items
       SET title = ?, category = ?, caption = ?, url = ?, source_type = ?
       WHERE id = ?`,
      [data.title, data.category, data.caption, nextUrl, nextSourceType, id],
    );
    return this.getMediaById(id);
  }

  async deleteMedia(id: string): Promise<MediaItem | null> {
    const item = await this.getMediaById(id);
    if (!item) return null;
    await this.pool.execute('DELETE FROM media_items WHERE id = ?', [id]);
    return item;
  }

  private mapMessageRow(row: RowDataPacket): ContactMessage {
    const st = row.status;
    return {
      id: String(row.id),
      fullName: String(row.full_name),
      phone: String(row.phone),
      email: String(row.email ?? ''),
      topic: String(row.topic),
      message: String(row.message),
      status: st === 'read' || st === 'resolved' ? st : 'unread',
      createdAt: toIsoDateTime(row.created_at),
    };
  }

  async listMessages(): Promise<ContactMessage[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT * FROM contact_messages ORDER BY created_at DESC',
    );
    return rows.map((r) => this.mapMessageRow(r));
  }

  async createMessage(
    data: Omit<ContactMessage, 'id' | 'status' | 'createdAt'>,
  ): Promise<ContactMessage> {
    const id = `msg-${crypto.randomUUID().slice(0, 8)}`;
    await this.pool.execute(
      `INSERT INTO contact_messages (id, full_name, phone, email, topic, message, status)
       VALUES (?, ?, ?, ?, ?, ?, 'unread')`,
      [id, data.fullName, data.phone, data.email, data.topic, data.message],
    );
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM contact_messages WHERE id = ?',
      [id],
    );
    return this.mapMessageRow(rows[0]);
  }

  async updateMessageStatus(id: string, status: MessageStatus): Promise<ContactMessage | null> {
    await this.pool.execute('UPDATE contact_messages SET status = ? WHERE id = ?', [status, id]);
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM contact_messages WHERE id = ?',
      [id],
    );
    return rows[0] ? this.mapMessageRow(rows[0]) : null;
  }

  async deleteMessage(id: string): Promise<boolean> {
    const [result] = await this.pool.execute<mysql.ResultSetHeader>(
      'DELETE FROM contact_messages WHERE id = ?',
      [id],
    );
    return result.affectedRows > 0;
  }

  private mapRegistrationRow(row: RowDataPacket): EventRegistration {
    const st = row.status;
    return {
      id: String(row.id),
      eventId: String(row.event_id),
      eventTitle: String(row.event_title),
      fullName: String(row.full_name),
      phone: String(row.phone),
      attendees: Number(row.attendees ?? 1),
      note: String(row.note ?? ''),
      status: st === 'confirmed' || st === 'cancelled' ? st : 'pending',
      createdAt: toIsoDateTime(row.created_at),
    };
  }

  async listRegistrations(): Promise<EventRegistration[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT * FROM event_registrations ORDER BY created_at DESC',
    );
    return rows.map((r) => this.mapRegistrationRow(r));
  }

  async createRegistration(
    data: Omit<EventRegistration, 'id' | 'status' | 'createdAt'>,
  ): Promise<EventRegistration> {
    const id = `reg-${crypto.randomUUID().slice(0, 8)}`;
    await this.pool.execute(
      `INSERT INTO event_registrations (id, event_id, event_title, full_name, phone, attendees, note, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [id, data.eventId, data.eventTitle, data.fullName, data.phone, data.attendees, data.note],
    );
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM event_registrations WHERE id = ?',
      [id],
    );
    return this.mapRegistrationRow(rows[0]);
  }

  async updateRegistrationStatus(
    id: string,
    status: RegistrationStatus,
  ): Promise<EventRegistration | null> {
    await this.pool.execute('UPDATE event_registrations SET status = ? WHERE id = ?', [status, id]);
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM event_registrations WHERE id = ?',
      [id],
    );
    return rows[0] ? this.mapRegistrationRow(rows[0]) : null;
  }

  async deleteRegistration(id: string): Promise<boolean> {
    const [result] = await this.pool.execute<mysql.ResultSetHeader>(
      'DELETE FROM event_registrations WHERE id = ?',
      [id],
    );
    return result.affectedRows > 0;
  }

  private mapBuddhistRow(row: RowDataPacket): BuddhistProfile {
    return {
      id: String(row.id),
      fullName: String(row.full_name),
      dharmaName: String(row.dharma_name ?? ''),
      phone: String(row.phone),
      email: String(row.email ?? ''),
      birthYear: row.birth_year !== null && row.birth_year !== undefined ? Number(row.birth_year) : null,
      address: String(row.address ?? ''),
      groupName: String(row.group_name ?? 'Phật tử tại gia'),
      hasTakenRefuge: Boolean(row.has_taken_refuge),
      lifeStatus: row.life_status === 'deceased' ? 'deceased' : 'living',
      deathLunarDate: row.life_status === 'deceased' ? String(row.death_lunar_date ?? '') : '',
      note: String(row.note ?? ''),
      createdAt: toIsoDateTime(row.created_at),
      updatedAt: toIsoDateTime(row.updated_at),
    };
  }

  async listBuddhists(): Promise<BuddhistProfile[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT * FROM buddhists ORDER BY created_at DESC',
    );
    return rows.map((r) => this.mapBuddhistRow(r));
  }

  async createBuddhist(
    data: Omit<BuddhistProfile, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<BuddhistProfile> {
    const id = `bd-${crypto.randomUUID().slice(0, 8)}`;
    await this.pool.execute(
      `INSERT INTO buddhists
       (id, full_name, dharma_name, phone, email, birth_year, address, group_name, has_taken_refuge, life_status, death_lunar_date, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.fullName,
        data.dharmaName,
        data.phone,
        data.email,
        data.birthYear,
        data.address,
        data.groupName,
        data.hasTakenRefuge ? 1 : 0,
        data.lifeStatus,
        data.lifeStatus === 'deceased' ? data.deathLunarDate : '',
        data.note,
      ],
    );
    const [rows] = await this.pool.execute<RowDataPacket[]>('SELECT * FROM buddhists WHERE id = ?', [id]);
    return this.mapBuddhistRow(rows[0]);
  }

  async updateBuddhist(
    id: string,
    data: Omit<BuddhistProfile, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<BuddhistProfile | null> {
    await this.pool.execute(
      `UPDATE buddhists SET
        full_name = ?, dharma_name = ?, phone = ?, email = ?, birth_year = ?,
        address = ?, group_name = ?, has_taken_refuge = ?, life_status = ?, death_lunar_date = ?,
        note = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        data.fullName,
        data.dharmaName,
        data.phone,
        data.email,
        data.birthYear,
        data.address,
        data.groupName,
        data.hasTakenRefuge ? 1 : 0,
        data.lifeStatus,
        data.lifeStatus === 'deceased' ? data.deathLunarDate : '',
        data.note,
        id,
      ],
    );
    const [rows] = await this.pool.execute<RowDataPacket[]>('SELECT * FROM buddhists WHERE id = ?', [id]);
    return rows[0] ? this.mapBuddhistRow(rows[0]) : null;
  }

  async deleteBuddhist(id: string): Promise<boolean> {
    const [result] = await this.pool.execute<mysql.ResultSetHeader>(
      'DELETE FROM buddhists WHERE id = ?',
      [id],
    );
    return result.affectedRows > 0;
  }

  private mapPrayerRow(row: RowDataPacket): PrayerRequest {
    return {
      id: String(row.id),
      registrationCode: String(row.registration_code ?? ''),
      type: row.type === 'cau_sieu' ? 'cau_sieu' : 'cau_an',
      requesterName: String(row.requester_name),
      phone: String(row.phone),
      address: String(row.address ?? ''),
      namesList: String(row.names_list),
      note: String(row.note ?? ''),
      isPublic: Boolean(row.is_public),
      pendingEdit: parsePendingEdit(row.pending_edit_json),
      createdAt: toIsoDateTime(row.created_at),
      updatedAt: toIsoDateTime(row.updated_at),
    };
  }

  private async nextRegistrationCode(type: PrayerType): Promise<string> {
    const prefix = type === 'cau_sieu' ? 'CS-' : 'CA-';
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT registration_code FROM prayer_requests WHERE registration_code LIKE ? OR registration_code LIKE ?',
      [`${prefix}%`, `XP-${prefix}%`],
    );
    let maxNum = 0;
    for (const r of rows) {
      const canonical = normalizePrayerCode(String(r.registration_code ?? ''));
      if (canonical.startsWith(prefix)) {
        const suffix = canonical.slice(prefix.length);
        if (/^\d+$/.test(suffix)) {
          maxNum = Math.max(maxNum, Number(suffix));
        }
      }
    }
    return `${prefix}${maxNum + 1}`;
  }

  async listPrayers(): Promise<PrayerRequest[]> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT * FROM prayer_requests ORDER BY created_at DESC',
    );
    return rows.map((r) => this.mapPrayerRow(r));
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

    // Parameterized lookup:
    // - Full code match (CA-1 / CS-1 / legacy XP-CA-0001) allowed for any sớ (including private/nội bộ)
    // - Bare suffix number ("1", "-1", "0001") or name strictly restricted to is_public = 1
    const [rows] =
      suffixNum !== null
        ? await this.pool.execute<RowDataPacket[]>(
            `SELECT id, registration_code, type, requester_name, names_list, is_public, pending_edit_json, created_at, updated_at
             FROM prayer_requests
             WHERE (? = 'all' OR type = ?)
               AND is_public = 1
             ORDER BY created_at DESC
             LIMIT 200`,
            [type, type],
          )
        : await this.pool.execute<RowDataPacket[]>(
            `SELECT id, registration_code, type, requester_name, names_list, is_public, pending_edit_json, created_at, updated_at
             FROM prayer_requests
             WHERE (? = 'all' OR type = ?)
               AND (UPPER(registration_code) = ? OR UPPER(registration_code) = ? OR is_public = 1)
             ORDER BY created_at DESC
             LIMIT 200`,
            [type, type, upperQuery, canonicalQuery],
          );

    return rows
      .filter((row) => {
        const codeUpper = String(row.registration_code ?? '').toUpperCase();
        const codeCanonical = normalizePrayerCode(codeUpper);

        if (
          suffixNum === null &&
          codeCanonical &&
          (codeUpper === upperQuery || codeCanonical === canonicalQuery)
        ) {
          return true;
        }
        if (!row.is_public) return false;
        if (suffixNum !== null) {
          return extractCodeNumericSuffix(codeCanonical) === suffixNum;
        }
        if (
          canonicalQuery.length >= 3 &&
          (codeUpper.includes(upperQuery) || codeCanonical.includes(canonicalQuery))
        ) {
          return true;
        }
        return normalizeSearchText(String(row.requester_name ?? '')).includes(normalizedQuery);
      })
      .slice(0, 20)
      .map((row) => {
        const pending = parsePendingEdit(row.pending_edit_json);
        return {
          id: String(row.id),
          registrationCode: String(row.registration_code ?? ''),
          type: row.type === 'cau_sieu' ? 'cau_sieu' : 'cau_an',
          requesterName: String(row.requester_name),
          namesList: String(row.names_list),
          isPublic: Boolean(row.is_public),
          hasPendingEdit: Boolean(pending),
          pendingEditSubmittedAt: pending?.submittedAt ?? null,
          createdAt: toIsoDateTime(row.created_at),
          updatedAt: toIsoDateTime(row.updated_at),
        };
      });
  }

  async createPrayer(
    data: Omit<PrayerRequest, 'id' | 'registrationCode' | 'pendingEdit' | 'createdAt' | 'updatedAt'> & {
      registrationCode?: string;
    },
  ): Promise<PrayerRequest> {
    const customCode = normalizePrayerCode(data.registrationCode ?? '');
    if (customCode) {
      const [dupRows] = await this.pool.execute<RowDataPacket[]>(
        'SELECT id FROM prayer_requests WHERE UPPER(registration_code) = ? LIMIT 1',
        [customCode],
      );
      if (dupRows.length > 0) {
        const err = new Error(`Số đăng ký "${customCode}" đã tồn tại. Vui lòng chọn mã khác.`);
        (err as Error & { statusCode?: number }).statusCode = 409;
        throw err;
      }
    }
    const registrationCode = customCode || (await this.nextRegistrationCode(data.type));
    const id = `pry-${crypto.randomUUID().slice(0, 8)}`;
    await this.pool.execute(
      `INSERT INTO prayer_requests
       (id, registration_code, type, requester_name, phone, address, names_list, note, is_public)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        registrationCode,
        data.type,
        data.requesterName,
        data.phone,
        data.address,
        data.namesList,
        data.note,
        data.isPublic ? 1 : 0,
      ],
    );
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM prayer_requests WHERE id = ?',
      [id],
    );
    return this.mapPrayerRow(rows[0]);
  }

  async updatePrayer(
    id: string,
    data: Omit<PrayerRequest, 'id' | 'registrationCode' | 'pendingEdit' | 'createdAt' | 'updatedAt'> & {
      registrationCode?: string;
    },
  ): Promise<PrayerRequest | null> {
    const [existingRows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM prayer_requests WHERE id = ?',
      [id],
    );
    if (!existingRows[0]) return null;
    const existingCode = String(existingRows[0].registration_code ?? '');
    const nextCode =
      normalizePrayerCode(data.registrationCode ?? existingCode) || existingCode;
    const [dupRows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT id FROM prayer_requests WHERE UPPER(registration_code) = ? AND id <> ? LIMIT 1',
      [nextCode, id],
    );
    if (dupRows.length > 0) {
      const err = new Error(`Số đăng ký "${nextCode}" đã tồn tại. Vui lòng chọn mã khác.`);
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }

    await this.pool.execute(
      `UPDATE prayer_requests SET
        registration_code = ?, type = ?, requester_name = ?, phone = ?, address = ?,
        names_list = ?, note = ?, is_public = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        nextCode,
        data.type,
        data.requesterName,
        data.phone,
        data.address,
        data.namesList,
        data.note,
        data.isPublic ? 1 : 0,
        id,
      ],
    );
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM prayer_requests WHERE id = ?',
      [id],
    );
    return rows[0] ? this.mapPrayerRow(rows[0]) : null;
  }

  async updatePrayerVisibility(id: string, isPublic: boolean): Promise<PrayerRequest | null> {
    await this.pool.execute(
      'UPDATE prayer_requests SET is_public = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [isPublic ? 1 : 0, id],
    );
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM prayer_requests WHERE id = ?',
      [id],
    );
    return rows[0] ? this.mapPrayerRow(rows[0]) : null;
  }

  async submitPublicPrayerEditDraft(
    id: string,
    verification: { registrationCode: string; phoneDigits: string },
    draft: { requesterName?: string; namesList: string; isPublic?: boolean },
  ): Promise<PublicPrayerSummary | null> {
    const [existingRows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM prayer_requests WHERE id = ?',
      [id],
    );
    const row = existingRows[0];
    if (!row) return null;

    const hashDigest = (v: string) => crypto.createHash('sha256').update(v).digest();
    const storedCode = normalizePrayerCode(String(row.registration_code ?? ''));
    const suppliedCode = normalizePrayerCode(verification.registrationCode || '');
    const storedDigits = normalizePhoneDigits(String(row.phone ?? ''));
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

    const submittedAt = new Date().toISOString();
    const pendingEdit: PrayerEditDraft = {
      requesterName: draft.requesterName ?? String(row.requester_name),
      namesList: draft.namesList,
      isPublic: typeof draft.isPublic === 'boolean' ? draft.isPublic : Boolean(row.is_public),
      submittedAt,
    };

    // Explicitly preserve updated_at so saving a pending draft does not alter the live update timestamp
    await this.pool.execute(
      `UPDATE prayer_requests
       SET pending_edit_json = ?, updated_at = updated_at
       WHERE id = ?`,
      [JSON.stringify(pendingEdit), id],
    );

    return {
      id: String(row.id),
      registrationCode: String(row.registration_code ?? ''),
      type: row.type === 'cau_sieu' ? 'cau_sieu' : 'cau_an',
      requesterName: String(row.requester_name),
      namesList: String(row.names_list),
      isPublic: Boolean(row.is_public),
      hasPendingEdit: true,
      pendingEditSubmittedAt: submittedAt,
      createdAt: toIsoDateTime(row.created_at),
      updatedAt: toIsoDateTime(row.updated_at),
    };
  }

  async reviewPrayerEditDraft(
    id: string,
    action: 'approve' | 'reject',
  ): Promise<PrayerRequest | null> {
    const [existingRows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM prayer_requests WHERE id = ?',
      [id],
    );
    const row = existingRows[0];
    if (!row) return null;
    const pending = parsePendingEdit(row.pending_edit_json);
    if (!pending) {
      const err = new Error('Danh sách này không có bản nháp chỉnh sửa đang chờ duyệt.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    if (action === 'approve') {
      await this.pool.execute(
        `UPDATE prayer_requests SET
          requester_name = ?, names_list = ?, is_public = ?, pending_edit_json = NULL,
          updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [pending.requesterName, pending.namesList, pending.isPublic ? 1 : 0, id],
      );
    } else {
      await this.pool.execute(
        `UPDATE prayer_requests SET pending_edit_json = NULL, updated_at = updated_at WHERE id = ?`,
        [id],
      );
    }

    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT * FROM prayer_requests WHERE id = ?',
      [id],
    );
    return rows[0] ? this.mapPrayerRow(rows[0]) : null;
  }

  async deletePrayer(id: string): Promise<boolean> {
    const [result] = await this.pool.execute<mysql.ResultSetHeader>(
      'DELETE FROM prayer_requests WHERE id = ?',
      [id],
    );
    return result.affectedRows > 0;
  }

  async exportPublicSnapshot(): Promise<Omit<TempleDatabase, 'adminPasswordHash'>> {
    const [settings, articles, events, media, messages, registrations, buddhists, prayers] =
      await Promise.all([
        this.getSettings(),
        this.listArticles(true),
        this.listEvents(),
        this.listMedia(),
        this.listMessages(),
        this.listRegistrations(),
        this.listBuddhists(),
        this.listPrayers(),
      ]);
    return {
      version: 1,
      settings,
      articles,
      events,
      media,
      messages,
      registrations,
      buddhists,
      prayers,
    };
  }
}
