import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import type { TempleDatabase } from '../server/types.ts';
import { slugifyVietnamese } from '../server/validation.ts';

async function main() {
  const jsonPath = path.resolve(process.cwd(), 'data', 'temple-db.json');
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`Không tìm thấy file JSON nguồn tại ${jsonPath}`);
  }

  const requiredEnv = ['DB_HOST', 'DB_NAME', 'DB_USER'] as const;
  for (const key of requiredEnv) {
    if (!process.env[key]?.trim()) {
      throw new Error(`Thiếu biến môi trường ${key}. Vui lòng cấu hình .env trước khi chuyển đổi.`);
    }
  }

  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as TempleDatabase;
  const schemaPath = path.resolve(process.cwd(), 'database', 'schema.sql');

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    charset: 'utf8mb4',
    multipleStatements: false,
  });

  try {
    console.log('1. Đang khởi tạo cấu trúc bảng MySQL / MariaDB...');
    const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
    const statements = schemaSql
      .split(';')
      .map((s) => s.replace(/--.*$/gm, '').trim())
      .filter(Boolean);
    for (const stmt of statements) {
      await conn.query(stmt);
    }

    console.log('2. Đang đồng bộ Cài đặt chùa...');
    const s = raw.settings;
    await conn.execute(
      `INSERT INTO site_settings (
        id, temple_name, tagline, hero_kicker, hero_headline, hero_subtitle, hero_image, hero_caption,
        about_title, about_paragraphs, about_image, about_caption, quote_text, quote_author,
        opening_hours, lunar_schedule_note, address, phone, email,
        bank_name, bank_account_name, bank_account_number, bank_branch, offering_note
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        offering_note = VALUES(offering_note)`,
      [
        s.templeName,
        s.tagline,
        s.heroKicker,
        s.heroHeadline,
        s.heroSubtitle,
        s.heroImage,
        s.heroCaption,
        s.aboutTitle,
        JSON.stringify(s.aboutParagraphs),
        s.aboutImage,
        s.aboutCaption,
        s.quoteText,
        s.quoteAuthor,
        s.openingHours,
        s.lunarScheduleNote,
        s.address,
        s.phone,
        s.email,
        s.bankName,
        s.bankAccountName,
        s.bankAccountNumber,
        s.bankBranch,
        s.offeringNote,
      ],
    );

    console.log(`3. Đang chuyển ${raw.articles.length} bài viết...`);
    for (const a of raw.articles) {
      await conn.execute(
        `INSERT INTO articles
         (id, title, slug, category, author, published_at, reading_time, status, featured, excerpt, content, image_url, image_caption)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
         title = VALUES(title), category = VALUES(category), author = VALUES(author),
         published_at = VALUES(published_at), reading_time = VALUES(reading_time),
         status = VALUES(status), featured = VALUES(featured), excerpt = VALUES(excerpt),
         content = VALUES(content), image_url = VALUES(image_url), image_caption = VALUES(image_caption)`,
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

    console.log(`4. Đang chuyển ${raw.events.length} sự kiện Phật sự...`);
    for (const e of raw.events) {
      const slug = (e.slug || '').trim() || slugifyVietnamese(e.title) || e.id;
      await conn.execute(
        `INSERT INTO events
         (id, title, slug, category, solar_date, lunar_date, time_range, location, summary, description, image_url, allow_registration, capacity, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
         title = VALUES(title), slug = VALUES(slug), category = VALUES(category), solar_date = VALUES(solar_date),
         lunar_date = VALUES(lunar_date), time_range = VALUES(time_range), location = VALUES(location),
         summary = VALUES(summary), description = VALUES(description), image_url = VALUES(image_url),
         allow_registration = VALUES(allow_registration), capacity = VALUES(capacity), status = VALUES(status)`,
        [
          e.id,
          e.title,
          slug,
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

    console.log(`5. Đang chuyển ${raw.media.length} hình ảnh thư viện...`);
    for (const m of raw.media) {
      await conn.execute(
        `INSERT INTO media_items (id, title, category, caption, url, source_type)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
         title = VALUES(title), category = VALUES(category), caption = VALUES(caption),
         url = VALUES(url), source_type = VALUES(source_type)`,
        [m.id, m.title, m.category, m.caption, m.url, m.sourceType],
      );
    }

    console.log(`6. Đang chuyển ${raw.messages.length} lời nhắn và ${raw.registrations.length} đăng ký khóa tu...`);
    for (const msg of raw.messages) {
      await conn.execute(
        `INSERT IGNORE INTO contact_messages (id, full_name, phone, email, topic, message, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [msg.id, msg.fullName, msg.phone, msg.email, msg.topic, msg.message, msg.status],
      );
    }

    for (const reg of raw.registrations) {
      await conn.execute(
        `INSERT IGNORE INTO event_registrations (id, event_id, event_title, full_name, phone, attendees, note, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [reg.id, reg.eventId, reg.eventTitle, reg.fullName, reg.phone, reg.attendees, reg.note, reg.status],
      );
    }

    const buddhists = Array.isArray(raw.buddhists) ? raw.buddhists : [];
    console.log(`7. Đang chuyển ${buddhists.length} hồ sơ Phật tử / Quy y...`);
    for (const b of buddhists) {
      const lifeStatus = b.lifeStatus === 'deceased' ? 'deceased' : 'living';
      const deathLunarDate = lifeStatus === 'deceased' ? (b.deathLunarDate ?? '') : '';
      await conn.execute(
        `INSERT INTO buddhists
         (id, full_name, dharma_name, phone, email, birth_year, address, group_name, has_taken_refuge, life_status, death_lunar_date, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
         full_name = VALUES(full_name), dharma_name = VALUES(dharma_name), phone = VALUES(phone),
         email = VALUES(email), birth_year = VALUES(birth_year), address = VALUES(address),
         group_name = VALUES(group_name), has_taken_refuge = VALUES(has_taken_refuge),
         life_status = VALUES(life_status), death_lunar_date = VALUES(death_lunar_date), note = VALUES(note)`,
        [
          b.id,
          b.fullName,
          b.dharmaName,
          b.phone,
          b.email,
          b.birthYear,
          b.address,
          b.groupName,
          b.hasTakenRefuge ? 1 : 0,
          lifeStatus,
          deathLunarDate,
          b.note,
        ],
      );
    }

    const prayers = Array.isArray(raw.prayers) ? raw.prayers : [];
    console.log(`8. Đang chuyển ${prayers.length} danh sách Cầu an / Cầu siêu...`);
    for (const p of prayers) {
      await conn.execute(
        `INSERT INTO prayer_requests
         (id, registration_code, type, requester_name, phone, address, names_list, note, is_public, pending_edit_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
         registration_code = VALUES(registration_code),
         type = VALUES(type), requester_name = VALUES(requester_name), phone = VALUES(phone),
         address = VALUES(address), names_list = VALUES(names_list),
         note = VALUES(note), is_public = VALUES(is_public), pending_edit_json = VALUES(pending_edit_json)`,
        [
          p.id,
          p.registrationCode ?? '',
          p.type,
          p.requesterName,
          p.phone,
          p.address,
          p.namesList,
          p.note,
          p.isPublic ? 1 : 0,
          p.pendingEdit ? JSON.stringify(p.pendingEdit) : null,
        ],
      );
    }

    if (raw.adminPasswordHash) {
      await conn.execute(
        `INSERT IGNORE INTO admin_credentials (id, password_hash) VALUES (1, ?)`,
        [raw.adminPasswordHash],
      );
    }

    console.log('Hoàn tất chuyển đổi dữ liệu từ JSON sang MySQL / MariaDB!');
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Lỗi chuyển đổi dữ liệu:', err instanceof Error ? err.message : err);
  process.exit(1);
});
