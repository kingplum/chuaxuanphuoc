import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import {
  createSessionToken,
  extractBearerToken,
  extractSessionCookie,
  getEnvAdminPassword,
  hashPassword,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  validateSessionToken,
  verifyEnvPassword,
  verifyPasswordHash,
} from './server/auth.ts';
import { getStorage } from './server/storage/index.ts';
import { sanitizeRichHtml, stripHtmlToPlainText } from './server/html.ts';
import type { Article, SiteSettings, TempleEvent } from './server/types.ts';
import {
  articleSchema,
  buddhistSchema,
  eventSchema,
  isSafeMediaUrl,
  mediaExternalSchema,
  mediaUpdateSchema,
  messageCreateSchema,
  messageStatusSchema,
  normalizePhoneDigits,
  passwordSchema,
  prayerAdminSchema,
  prayerCreateSchema,
  prayerEditReviewSchema,
  prayerLookupQuerySchema,
  prayerVisibilitySchema,
  publicPrayerEditSchema,
  publicRefugeSchema,
  registrationCreateSchema,
  registrationStatusSchema,
  settingsSchema,
  slugifyVietnamese,
} from './server/validation.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const BUNDLED_IMAGES_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');
const SCHEMA_FILE_PATH = path.resolve(process.cwd(), 'database', 'schema.sql');

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function isLocalHostHeader(host: string): boolean {
  const hostname = host.split(':')[0].trim().toLowerCase();
  return !hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0' || hostname === '::1';
}

function resolvePublicBaseUrl(req: Request): string {
  const rawHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : String(req.headers.host || '').trim();

  // Always prefer the actual public domain being scraped so og:url never redirects Facebook/Zalo crawlers to another host
  if (rawHost && !isLocalHostHeader(rawHost) && /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost)) {
    const rawProto =
      typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
        : req.protocol;
    const proto = rawProto === 'https' ? 'https' : 'http';
    return `${proto}://${rawHost}`;
  }

  const configured = (process.env.APP_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // fall back to local host if APP_URL is malformed
    }
  }

  if (rawHost && /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost)) {
    const rawProto =
      typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
        : req.protocol;
    const proto = rawProto === 'https' ? 'https' : 'http';
    return `${proto}://${rawHost}`;
  }
  return '';
}

function inferImageMimeType(url: string): string {
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  return '';
}

function resolveAbsoluteImageUrl(rawUrl: string, baseUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !isSafeMediaUrl(trimmed)) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && baseUrl) {
    return `${baseUrl}${trimmed}`;
  }
  return trimmed;
}

const RESERVED_ROOT_PATHS = new Set([
  'api',
  'admin',
  'uploads',
  'assets',
  'src',
  'node_modules',
  'public',
  'static',
  'bai-viet',
]);

function extractArticleSlugFromPath(reqPath: string): string | null {
  const match = /^\/([^/]+)\/?$/.exec((reqPath || '').trim());
  if (!match) return null;
  let segment = match[1].trim();
  try {
    segment = decodeURIComponent(segment).trim();
  } catch {
    // keep raw segment
  }
  if (!segment) return null;
  if (segment.startsWith('@') || segment.startsWith('__') || segment.includes('.')) {
    return null;
  }
  if (RESERVED_ROOT_PATHS.has(segment.toLowerCase())) {
    return null;
  }
  return segment;
}

function formatIsoToVietnameseDate(isoDate: string): string {
  const parts = (isoDate || '').slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function injectSeoMeta(
  html: string,
  settings: SiteSettings,
  req: Request,
  target?: { article?: Article | null; event?: TempleEvent | null },
): string {
  const baseUrl = resolvePublicBaseUrl(req);
  const siteName = (settings.templeName || 'Chùa Xuân Phước').trim();
  const safePath = req.path && req.path.startsWith('/') && !req.path.includes('//') ? req.path : '/';
  const article = target?.article ?? null;
  const event = target?.event ?? null;

  if (article) {
    const articleTitle = `${article.title.trim()} — ${siteName}`;
    const articleDescription =
      stripHtmlToPlainText(article.excerpt || '') ||
      (settings.seoDescription || '').trim() ||
      settings.tagline ||
      'Bài viết từ Cổng thông tin điện tử Chùa Xuân Phước.';
    const rawArticleImage =
      (article.imageUrl || '').trim() ||
      (settings.seoImage || '').trim() ||
      (settings.heroImage || '').trim();
    const articleImage = resolveAbsoluteImageUrl(rawArticleImage, baseUrl);
    const articleImageType = inferImageMimeType(articleImage);
    const canonicalUrl = baseUrl ? `${baseUrl}/${encodeURIComponent(article.slug)}` : '';

    const structuredData: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: article.title.trim(),
      description: articleDescription,
      articleSection: article.category,
      datePublished: article.publishedAt,
      dateModified: article.updatedAt || article.publishedAt,
      author: {
        '@type': 'Person',
        name: article.author,
      },
      publisher: {
        '@type': 'BuddhistTemple',
        name: siteName,
        ...(baseUrl ? { url: baseUrl } : {}),
      },
    };
    if (canonicalUrl) {
      structuredData.mainEntityOfPage = {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      };
    }
    if (articleImage) structuredData.image = [articleImage];

    const metaLines: string[] = [
      `<title>${escapeHtmlAttr(articleTitle)}</title>`,
      `<meta name="description" content="${escapeHtmlAttr(articleDescription)}" />`,
      ...(canonicalUrl ? [`<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`] : []),
      `<meta property="og:type" content="article" />`,
      `<meta property="og:locale" content="vi_VN" />`,
      `<meta property="og:site_name" content="${escapeHtmlAttr(siteName)}" />`,
      `<meta property="og:title" content="${escapeHtmlAttr(article.title.trim())}" />`,
      `<meta property="og:description" content="${escapeHtmlAttr(articleDescription)}" />`,
      `<meta property="article:published_time" content="${escapeHtmlAttr(article.publishedAt)}" />`,
      `<meta property="article:section" content="${escapeHtmlAttr(article.category)}" />`,
      ...(canonicalUrl ? [`<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`] : []),
      ...(articleImage
        ? [
            `<meta property="og:image" content="${escapeHtmlAttr(articleImage)}" />`,
            ...(articleImageType ? [`<meta property="og:image:type" content="${articleImageType}" />`] : []),
            `<meta property="og:image:alt" content="${escapeHtmlAttr(article.title.trim())}" />`,
          ]
        : []),
      `<meta name="twitter:card" content="${articleImage ? 'summary_large_image' : 'summary'}" />`,
      `<meta name="twitter:title" content="${escapeHtmlAttr(article.title.trim())}" />`,
      `<meta name="twitter:description" content="${escapeHtmlAttr(articleDescription)}" />`,
      ...(articleImage ? [`<meta name="twitter:image" content="${escapeHtmlAttr(articleImage)}" />`] : []),
      `<script type="application/ld+json">${escapeJsonLd(structuredData)}</script>`,
    ];

    const replacement = `<!-- SEO_META_START -->\n    ${metaLines.join('\n    ')}\n    <!-- SEO_META_END -->`;
    const markerRegex = /<!-- SEO_META_START -->[\s\S]*?<!-- SEO_META_END -->/;
    if (markerRegex.test(html)) {
      return html.replace(markerRegex, replacement);
    }
    return html.replace('</head>', `    ${replacement}\n  </head>`);
  }

  if (event) {
    const eventTitle = `${event.title.trim()} — ${siteName}`;
    const schedulePrefix = `${formatIsoToVietnameseDate(event.solarDate)} (${event.lunarDate}) · ${event.timeRange} · ${event.location}`;
    const plainSummary = stripHtmlToPlainText(event.summary || '');
    const eventDescription = plainSummary
      ? `${schedulePrefix} — ${plainSummary}`
      : schedulePrefix;
    const rawEventImage =
      (event.imageUrl || '').trim() ||
      (settings.seoImage || '').trim() ||
      (settings.heroImage || '').trim();
    const eventImage = resolveAbsoluteImageUrl(rawEventImage, baseUrl);
    const eventImageType = inferImageMimeType(eventImage);
    const canonicalUrl = baseUrl ? `${baseUrl}/${encodeURIComponent(event.slug)}` : '';

    const structuredData: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: event.title.trim(),
      description: eventDescription,
      startDate: event.solarDate,
      eventStatus:
        event.status === 'completed'
          ? 'https://schema.org/EventScheduled'
          : 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: {
        '@type': 'Place',
        name: event.location,
        address: {
          '@type': 'PostalAddress',
          streetAddress: settings.address,
          addressLocality: 'Quế Sơn Trung, Đà Nẵng',
          addressCountry: 'VN',
        },
      },
      organizer: {
        '@type': 'BuddhistTemple',
        name: siteName,
        ...(baseUrl ? { url: baseUrl } : {}),
      },
    };
    if (canonicalUrl) structuredData.url = canonicalUrl;
    if (eventImage) structuredData.image = [eventImage];

    const metaLines: string[] = [
      `<title>${escapeHtmlAttr(eventTitle)}</title>`,
      `<meta name="description" content="${escapeHtmlAttr(eventDescription)}" />`,
      ...(canonicalUrl ? [`<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`] : []),
      `<meta property="og:type" content="article" />`,
      `<meta property="og:locale" content="vi_VN" />`,
      `<meta property="og:site_name" content="${escapeHtmlAttr(siteName)}" />`,
      `<meta property="og:title" content="${escapeHtmlAttr(event.title.trim())}" />`,
      `<meta property="og:description" content="${escapeHtmlAttr(eventDescription)}" />`,
      ...(canonicalUrl ? [`<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`] : []),
      ...(eventImage
        ? [
            `<meta property="og:image" content="${escapeHtmlAttr(eventImage)}" />`,
            ...(eventImageType ? [`<meta property="og:image:type" content="${eventImageType}" />`] : []),
            `<meta property="og:image:alt" content="${escapeHtmlAttr(event.title.trim())}" />`,
          ]
        : []),
      `<meta name="twitter:card" content="${eventImage ? 'summary_large_image' : 'summary'}" />`,
      `<meta name="twitter:title" content="${escapeHtmlAttr(event.title.trim())}" />`,
      `<meta name="twitter:description" content="${escapeHtmlAttr(eventDescription)}" />`,
      ...(eventImage ? [`<meta name="twitter:image" content="${escapeHtmlAttr(eventImage)}" />`] : []),
      `<script type="application/ld+json">${escapeJsonLd(structuredData)}</script>`,
    ];

    const replacement = `<!-- SEO_META_START -->\n    ${metaLines.join('\n    ')}\n    <!-- SEO_META_END -->`;
    const markerRegex = /<!-- SEO_META_START -->[\s\S]*?<!-- SEO_META_END -->/;
    if (markerRegex.test(html)) {
      return html.replace(markerRegex, replacement);
    }
    return html.replace('</head>', `    ${replacement}\n  </head>`);
  }

  const seoTitle = (settings.seoTitle || '').trim() || settings.templeName || 'Chùa Xuân Phước';
  const seoDescription =
    (settings.seoDescription || '').trim() ||
    settings.tagline ||
    'Cổng thông tin điện tử Chùa Xuân Phước — Quế Sơn Trung, Đà Nẵng.';
  const rawImage = (settings.seoImage || '').trim() || (settings.heroImage || '').trim();
  const seoImage = resolveAbsoluteImageUrl(rawImage, baseUrl);
  const seoImageType = inferImageMimeType(seoImage);
  const canonicalUrl = baseUrl ? `${baseUrl}${safePath}` : '';

  const structuredData: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BuddhistTemple',
    name: siteName,
    description: seoDescription,
    address: {
      '@type': 'PostalAddress',
      streetAddress: settings.address,
      addressLocality: 'Quế Sơn Trung, Đà Nẵng',
      addressCountry: 'VN',
    },
  };
  if (canonicalUrl) structuredData.url = canonicalUrl;
  if (seoImage) structuredData.image = seoImage;
  if (settings.phone?.trim()) structuredData.telephone = settings.phone.trim();
  if (settings.email?.trim()) structuredData.email = settings.email.trim();

  const metaLines: string[] = [
    `<title>${escapeHtmlAttr(seoTitle)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(seoDescription)}" />`,
    ...(canonicalUrl ? [`<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`] : []),
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="vi_VN" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(siteName)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(seoTitle)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(seoDescription)}" />`,
    ...(canonicalUrl ? [`<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`] : []),
    ...(seoImage
      ? [
          `<meta property="og:image" content="${escapeHtmlAttr(seoImage)}" />`,
          ...(seoImageType ? [`<meta property="og:image:type" content="${seoImageType}" />`] : []),
          `<meta property="og:image:alt" content="${escapeHtmlAttr(seoTitle)}" />`,
        ]
      : []),
    `<meta name="twitter:card" content="${seoImage ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(seoTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(seoDescription)}" />`,
    ...(seoImage ? [`<meta name="twitter:image" content="${escapeHtmlAttr(seoImage)}" />`] : []),
    `<script type="application/ld+json">${escapeJsonLd(structuredData)}</script>`,
  ];

  const replacement = `<!-- SEO_META_START -->\n    ${metaLines.join('\n    ')}\n    <!-- SEO_META_END -->`;
  const markerRegex = /<!-- SEO_META_START -->[\s\S]*?<!-- SEO_META_END -->/;
  if (markerRegex.test(html)) {
    return html.replace(markerRegex, replacement);
  }
  return html.replace('</head>', `    ${replacement}\n  </head>`);
}

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Simple in-memory login throttle per client IP
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return true;
  }
  if (entry.count >= LOGIN_MAX_ATTEMPTS) return false;
  entry.count += 1;
  return true;
}

// Simple in-memory throttle for public prayer lookup (prevents bulk scraping)
const lookupAttempts = new Map<string, { count: number; resetAt: number }>();
const LOOKUP_WINDOW_MS = 60 * 1000;
const LOOKUP_MAX_REQUESTS = 30;

function checkLookupRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = lookupAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    lookupAttempts.set(ip, { count: 1, resetAt: now + LOOKUP_WINDOW_MS });
    return true;
  }
  if (entry.count >= LOOKUP_MAX_REQUESTS) return false;
  entry.count += 1;
  return true;
}

// Throttle failed verification attempts for self-service prayer edits
const editFailAttempts = new Map<string, { count: number; resetAt: number }>();
const EDIT_FAIL_WINDOW_MS = 15 * 60 * 1000;
const EDIT_FAIL_MAX = 10;

function checkPrayerEditAllowed(key: string): boolean {
  const now = Date.now();
  const entry = editFailAttempts.get(key);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < EDIT_FAIL_MAX;
}

function recordPrayerEditFailure(key: string): void {
  const now = Date.now();
  const entry = editFailAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    editFailAttempts.set(key, { count: 1, resetAt: now + EDIT_FAIL_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

const ALLOWED_IMAGE_MIME_TO_EXT = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_IMAGE_MIME_TO_EXT.get(file.mimetype);
      if (!ext) {
        cb(new Error('Chỉ hỗ trợ định dạng ảnh JPG, PNG hoặc WebP.'), '');
        return;
      }
      cb(null, `xp-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TO_EXT.has(file.mimetype)) {
      cb(new Error('Chỉ hỗ trợ định dạng ảnh JPG, PNG hoặc WebP.'));
      return;
    }
    cb(null, true);
  },
});

let setupClaimLock = false;

async function startServer() {
  const storage = await getStorage();
  const app = express();

  app.disable('x-powered-by');
  // Trust reverse proxy (CloudPanel Nginx / Cloud Run) for accurate req.ip and X-Forwarded-Host
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers (avoid X-Frame-Options so AI Studio preview iframe works seamlessly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  function setSessionCookie(res: Response, token: string) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${token}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`,
    );
  }

  function clearSessionCookie(res: Response) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=None; Partitioned`,
    );
  }

  function verifyCookieCsrf(req: Request): boolean {
    const forwardedHost =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim().toLowerCase()
        : '';
    const expectedHost = forwardedHost || (req.headers.host || '').trim().toLowerCase();
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';

    let originMatched = false;
    if (originHeader) {
      try {
        const parsedOrigin = new URL(originHeader);
        if (!expectedHost || parsedOrigin.host.toLowerCase() !== expectedHost) {
          return false;
        }
        originMatched = true;
      } catch {
        return false;
      }
    }

    const customHeader =
      typeof req.headers['x-requested-with'] === 'string' &&
      req.headers['x-requested-with'].trim().length > 0;

    return originMatched || customHeader;
  }

  let cacheVersion = String(Date.now());
  let lastCacheClearedAt: string | null = null;

  // Serve uploaded CMS images safely (revalidate immediately so replaced files reflect without browser cache clear)
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      dotfiles: 'ignore',
      index: false,
      maxAge: 0,
      etag: true,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      },
    }),
  );

  // Serve bundled temple images in both dev and production so default photos & og:image URLs always resolve
  if (fs.existsSync(BUNDLED_IMAGES_DIR)) {
    app.use(
      '/src/assets/images',
      express.static(BUNDLED_IMAGES_DIR, {
        dotfiles: 'ignore',
        index: false,
        maxAge: '7d',
        etag: true,
        setHeaders: (res) => {
          res.setHeader('X-Content-Type-Options', 'nosniff');
        },
      }),
    );
  }

  // Prevent browser & proxy caching for all API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Cache-Version', cacheVersion);
    next();
  });

  // Admin auth middleware (supports Bearer token or HttpOnly session cookie with CSRF guard)
  function requireAdmin(req: Request, res: Response, next: NextFunction) {
    const bearerToken = extractBearerToken(req.headers.authorization);
    if (bearerToken && validateSessionToken(bearerToken)) {
      next();
      return;
    }
    const cookieToken = extractSessionCookie(req.headers.cookie);
    if (cookieToken && validateSessionToken(cookieToken)) {
      const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
      if (isMutation && !verifyCookieCsrf(req)) {
        res.status(403).json({ error: 'Yêu cầu bị từ chối do không hợp lệ nguồn gốc.' });
        return;
      }
      next();
      return;
    }
    res.status(401).json({ error: 'Phiên đăng nhập quản trị đã hết hạn hoặc không hợp lệ.' });
  }

  // Helper to wrap async handlers
  const asyncHandler =
    (fn: (req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) => {
      Promise.resolve(fn(req, res)).catch(next);
    };

  // --- Public API ---
  app.get(
    '/api/public/bootstrap',
    asyncHandler(async (_req, res) => {
      const [settings, articles, events, media] = await Promise.all([
        storage.getSettings(),
        storage.listArticles(false),
        storage.listEvents(),
        storage.listMedia(),
      ]);
      res.json({
        settings,
        articles,
        events,
        media,
      });
    }),
  );

  app.get(
    '/api/public/articles/:slug',
    asyncHandler(async (req, res) => {
      const slug = String(req.params.slug || '').trim();
      const article = await storage.getArticleBySlug(slug, false);
      if (!article) {
        res.status(404).json({ error: 'Không tìm thấy bài viết.' });
        return;
      }
      res.json(article);
    }),
  );

  app.get(
    '/api/public/events/:slug',
    asyncHandler(async (req, res) => {
      const slug = String(req.params.slug || '').trim();
      const event = await storage.getEventBySlug(slug);
      if (!event) {
        res.status(404).json({ error: 'Không tìm thấy Phật sự.' });
        return;
      }
      res.json(event);
    }),
  );

  app.get(
    '/api/public/prayers/lookup',
    asyncHandler(async (req, res) => {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      if (!checkLookupRateLimit(clientIp)) {
        res.status(429).json({
          error: 'Quý vị tra cứu hơi nhanh. Vui lòng chờ một lát rồi thử lại.',
        });
        return;
      }
      const parsed = prayerLookupQuerySchema.safeParse({
        q: typeof req.query.q === 'string' ? req.query.q : '',
        type: typeof req.query.type === 'string' ? req.query.type : 'all',
      });
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ??
            'Vui lòng nhập tên trai chủ hoặc Số đăng ký cần tra cứu.',
        });
        return;
      }
      const results = await storage.lookupPublicPrayers(parsed.data.q, parsed.data.type);
      res.json({ results });
    }),
  );

  app.post(
    '/api/public/buddhists',
    asyncHandler(async (req, res) => {
      const parsed = publicRefugeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin đăng ký Quy y chưa hợp lệ.',
        });
        return;
      }
      const created = await storage.createBuddhist(parsed.data);
      res.status(201).json({
        id: created.id,
        message:
          'Nhà chùa đã ghi nhận đơn đăng ký Quy y Tam Bảo. Sau khi thọ giới Quy y, quý vị sẽ được cập nhật vào danh sách Phật tử chính thức.',
      });
    }),
  );

  app.post(
    '/api/public/prayers',
    asyncHandler(async (req, res) => {
      const parsed = prayerCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin sớ cầu an / cầu siêu chưa hợp lệ.',
        });
        return;
      }
      const created = await storage.createPrayer(parsed.data);
      const label = created.type === 'cau_sieu' ? 'cầu siêu' : 'cầu an';
      res.status(201).json({
        id: created.id,
        registrationCode: created.registrationCode,
        message: `Đã ghi nhận danh sách ${label}. Số đăng ký của quý vị là ${created.registrationCode}.`,
      });
    }),
  );

  app.patch(
    '/api/public/prayers/:id',
    asyncHandler(async (req, res) => {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      const id = String(req.params.id);
      const throttleKey = `${clientIp}:${id}`;
      if (!checkPrayerEditAllowed(throttleKey)) {
        res.status(429).json({
          error: 'Bạn đã nhập sai thông tin xác minh quá nhiều lần. Vui lòng thử lại sau 15 phút.',
        });
        return;
      }
      const parsed = publicPrayerEditSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin cập nhật chưa hợp lệ.',
        });
        return;
      }
      const phoneDigits = normalizePhoneDigits(parsed.data.phone);
      if (phoneDigits.length < 7) {
        res.status(400).json({ error: 'Vui lòng nhập số điện thoại đã đăng ký hợp lệ.' });
        return;
      }
      try {
        const updated = await storage.submitPublicPrayerEditDraft(
          id,
          {
            registrationCode: parsed.data.registrationCode,
            phoneDigits,
          },
          {
            requesterName: parsed.data.requesterName,
            namesList: parsed.data.namesList,
            isPublic: parsed.data.isPublic,
          },
        );
        if (!updated) {
          res.status(404).json({ error: 'Không tìm thấy danh sách cầu an / cầu siêu.' });
          return;
        }
        editFailAttempts.delete(throttleKey);
        res.json({
          prayer: updated,
          message:
            'Đã gửi bản nháp chỉnh sửa. Thay đổi sẽ được cập nhật chính thức sau khi nhà chùa duyệt.',
        });
      } catch (err) {
        const statusCode = (err as Error & { statusCode?: number }).statusCode;
        if (statusCode === 403) {
          recordPrayerEditFailure(throttleKey);
          res.status(403).json({ error: (err as Error).message });
          return;
        }
        throw err;
      }
    }),
  );

  app.post(
    '/api/public/messages',
    asyncHandler(async (req, res) => {
      const parsed = messageCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin liên hệ chưa hợp lệ.',
        });
        return;
      }
      const created = await storage.createMessage({
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        email: parsed.data.email ?? '',
        topic: parsed.data.topic,
        message: parsed.data.message,
      });
      res.status(201).json({
        id: created.id,
        message: 'Nhà chùa đã nhận được lời nhắn của quý vị. Nam Mô A Di Đà Phật.',
      });
    }),
  );

  app.post(
    '/api/public/registrations',
    asyncHandler(async (req, res) => {
      const parsed = registrationCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin đăng ký chưa hợp lệ.',
        });
        return;
      }
      const event = await storage.getEventById(parsed.data.eventId);
      if (!event) {
        res.status(404).json({ error: 'Không tìm thấy Phật sự hoặc khóa tu tương ứng.' });
        return;
      }
      if (!event.allowRegistration || event.status !== 'upcoming') {
        res.status(400).json({ error: 'Phật sự này hiện không mở đăng ký trực tuyến.' });
        return;
      }
      const created = await storage.createRegistration({
        eventId: event.id,
        eventTitle: event.title,
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        attendees: parsed.data.attendees,
        note: parsed.data.note ?? '',
      });
      res.status(201).json({
        id: created.id,
        message: `Đã ghi nhận đăng ký tham dự "${event.title}" cho ${created.attendees} người.`,
      });
    }),
  );

  // --- Auth API ---
  app.get(
    '/api/auth/status',
    asyncHandler(async (req, res) => {
      const envPassword = getEnvAdminPassword();
      const storedHash = envPassword ? null : await storage.getAdminPasswordHash();
      const token =
        extractBearerToken(req.headers.authorization) ??
        extractSessionCookie(req.headers.cookie);
      res.json({
        needsSetup: !envPassword && !storedHash,
        authMode: envPassword ? 'env' : 'claimed',
        authenticated: validateSessionToken(token),
      });
    }),
  );

  app.post(
    '/api/auth/setup',
    asyncHandler(async (req, res) => {
      const envPassword = getEnvAdminPassword();
      if (envPassword) {
        res.status(409).json({
          error: 'Mật khẩu quản trị đã được cấu hình qua biến môi trường ADMIN_PASSWORD.',
        });
        return;
      }
      if (setupClaimLock) {
        res.status(409).json({ error: 'Hệ thống đang xử lý thiết lập mật khẩu. Vui lòng thử lại.' });
        return;
      }
      setupClaimLock = true;
      try {
        const existingHash = await storage.getAdminPasswordHash();
        if (existingHash) {
          res.status(409).json({
            error: 'Mật khẩu quản trị đã được thiết lập trước đó. Vui lòng đăng nhập.',
          });
          return;
        }
        const parsed = passwordSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Mật khẩu không hợp lệ.' });
          return;
        }
        const hash = hashPassword(parsed.data.password);
        await storage.setAdminPasswordHash(hash);
        const session = createSessionToken();
        setSessionCookie(res, session.token);
        res.status(201).json({
          token: session.token,
          expiresAt: session.expiresAt,
          message: 'Đã thiết lập mật khẩu quản trị thành công.',
        });
      } finally {
        setupClaimLock = false;
      }
    }),
  );

  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const clientIp = req.ip || 'unknown';
      if (!checkLoginRateLimit(clientIp)) {
        res.status(429).json({
          error: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.',
        });
        return;
      }
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!password) {
        res.status(400).json({ error: 'Vui lòng nhập mật khẩu quản trị.' });
        return;
      }

      const envPassword = getEnvAdminPassword();
      let isValid = false;
      if (envPassword) {
        isValid = verifyEnvPassword(password, envPassword);
      } else {
        const storedHash = await storage.getAdminPasswordHash();
        if (!storedHash) {
          res.status(409).json({
            error: 'Hệ thống chưa thiết lập mật khẩu quản trị. Vui lòng khởi tạo mật khẩu lần đầu.',
          });
          return;
        }
        isValid = verifyPasswordHash(password, storedHash);
      }

      if (!isValid) {
        res.status(401).json({ error: 'Mật khẩu quản trị chưa chính xác.' });
        return;
      }

      loginAttempts.delete(clientIp);
      const session = createSessionToken();
      setSessionCookie(res, session.token);
      res.json({ token: session.token, expiresAt: session.expiresAt });
    }),
  );

  app.post('/api/auth/logout', (req, res) => {
    const bearerToken = extractBearerToken(req.headers.authorization);
    const cookieToken = extractSessionCookie(req.headers.cookie);
    if (!bearerToken && cookieToken && !verifyCookieCsrf(req)) {
      res.status(403).json({ error: 'Yêu cầu đăng xuất không hợp lệ.' });
      return;
    }
    revokeSessionToken(bearerToken);
    revokeSessionToken(cookieToken);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // --- Protected CMS Admin API ---
  const admin = express.Router();
  admin.use(requireAdmin);

  admin.get(
    '/overview',
    asyncHandler(async (_req, res) => {
      const [status, settings, articles, events, media, messages, registrations, buddhists, prayers] =
        await Promise.all([
          storage.getStatus(),
          storage.getSettings(),
          storage.listArticles(true),
          storage.listEvents(),
          storage.listMedia(),
          storage.listMessages(),
          storage.listRegistrations(),
          storage.listBuddhists(),
          storage.listPrayers(),
        ]);
      res.json({
        status,
        settings,
        articles,
        events,
        media,
        messages,
        registrations,
        buddhists,
        prayers,
      });
    }),
  );

  admin.put(
    '/settings',
    asyncHandler(async (req, res) => {
      const parsed = settingsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin cài đặt chưa hợp lệ.',
        });
        return;
      }
      const updated = await storage.updateSettings(parsed.data);
      res.json(updated);
    }),
  );

  // Articles CRUD
  admin.get(
    '/articles',
    asyncHandler(async (_req, res) => {
      res.json(await storage.listArticles(true));
    }),
  );

  admin.post(
    '/articles',
    asyncHandler(async (req, res) => {
      const parsed = articleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Dữ liệu bài viết chưa hợp lệ.',
        });
        return;
      }
      const sanitizedExcerpt = sanitizeRichHtml(parsed.data.excerpt, 'compact');
      const sanitizedContent = sanitizeRichHtml(parsed.data.content, 'full');
      if (stripHtmlToPlainText(sanitizedExcerpt).length < 5) {
        res.status(400).json({ error: 'Tóm tắt ngắn chưa có nội dung hợp lệ.' });
        return;
      }
      if (stripHtmlToPlainText(sanitizedContent).length < 10) {
        res.status(400).json({ error: 'Nội dung bài viết chưa có nội dung hợp lệ.' });
        return;
      }
      let slug = slugifyVietnamese(parsed.data.slug || parsed.data.title) || `bai-viet-${Date.now()}`;
      if (RESERVED_ROOT_PATHS.has(slug.toLowerCase())) {
        slug = `${slug}-bai-viet`;
      }
      const wordCount = stripHtmlToPlainText(sanitizedContent)
        .split(/\s+/)
        .filter(Boolean).length;
      const readingTime = parsed.data.readingTime ?? Math.max(1, Math.round(wordCount / 180));
      const created = await storage.createArticle({
        title: parsed.data.title,
        slug,
        category: parsed.data.category,
        author: parsed.data.author,
        publishedAt: parsed.data.publishedAt,
        readingTime,
        status: parsed.data.status,
        featured: Boolean(parsed.data.featured),
        excerpt: sanitizedExcerpt,
        content: sanitizedContent,
        imageUrl: parsed.data.imageUrl,
        imageCaption: parsed.data.imageCaption ?? '',
      });
      res.status(201).json(created);
    }),
  );

  admin.put(
    '/articles/:id',
    asyncHandler(async (req, res) => {
      const parsed = articleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Dữ liệu bài viết chưa hợp lệ.',
        });
        return;
      }
      const sanitizedExcerpt = sanitizeRichHtml(parsed.data.excerpt, 'compact');
      const sanitizedContent = sanitizeRichHtml(parsed.data.content, 'full');
      if (stripHtmlToPlainText(sanitizedExcerpt).length < 5) {
        res.status(400).json({ error: 'Tóm tắt ngắn chưa có nội dung hợp lệ.' });
        return;
      }
      if (stripHtmlToPlainText(sanitizedContent).length < 10) {
        res.status(400).json({ error: 'Nội dung bài viết chưa có nội dung hợp lệ.' });
        return;
      }
      let slug = slugifyVietnamese(parsed.data.slug || parsed.data.title) || `bai-viet-${Date.now()}`;
      if (RESERVED_ROOT_PATHS.has(slug.toLowerCase())) {
        slug = `${slug}-bai-viet`;
      }
      const wordCount = stripHtmlToPlainText(sanitizedContent)
        .split(/\s+/)
        .filter(Boolean).length;
      const readingTime = parsed.data.readingTime ?? Math.max(1, Math.round(wordCount / 180));
      const updated = await storage.updateArticle(String(req.params.id), {
        title: parsed.data.title,
        slug,
        category: parsed.data.category,
        author: parsed.data.author,
        publishedAt: parsed.data.publishedAt,
        readingTime,
        status: parsed.data.status,
        featured: Boolean(parsed.data.featured),
        excerpt: sanitizedExcerpt,
        content: sanitizedContent,
        imageUrl: parsed.data.imageUrl,
        imageCaption: parsed.data.imageCaption ?? '',
      });
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy bài viết.' });
        return;
      }
      res.json(updated);
    }),
  );

  admin.delete(
    '/articles/:id',
    asyncHandler(async (req, res) => {
      const ok = await storage.deleteArticle(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Không tìm thấy bài viết.' });
        return;
      }
      res.json({ ok: true });
    }),
  );

  // Events CRUD
  admin.get(
    '/events',
    asyncHandler(async (_req, res) => {
      res.json(await storage.listEvents());
    }),
  );

  admin.post(
    '/events',
    asyncHandler(async (req, res) => {
      const parsed = eventSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Dữ liệu Phật sự chưa hợp lệ.',
        });
        return;
      }
      const sanitizedSummary = sanitizeRichHtml(parsed.data.summary, 'compact');
      const sanitizedDescription = sanitizeRichHtml(parsed.data.description, 'full');
      if (stripHtmlToPlainText(sanitizedSummary).length < 5) {
        res.status(400).json({ error: 'Tóm tắt ngắn chưa có nội dung hợp lệ.' });
        return;
      }
      if (stripHtmlToPlainText(sanitizedDescription).length < 5) {
        res.status(400).json({ error: 'Chương trình chi tiết chưa có nội dung hợp lệ.' });
        return;
      }
      let slug = slugifyVietnamese(parsed.data.slug || parsed.data.title) || `phat-su-${Date.now()}`;
      if (RESERVED_ROOT_PATHS.has(slug.toLowerCase())) {
        slug = `${slug}-phat-su`;
      }
      const created = await storage.createEvent({
        ...parsed.data,
        summary: sanitizedSummary,
        description: sanitizedDescription,
        slug,
      });
      res.status(201).json(created);
    }),
  );

  admin.put(
    '/events/:id',
    asyncHandler(async (req, res) => {
      const parsed = eventSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Dữ liệu Phật sự chưa hợp lệ.',
        });
        return;
      }
      const sanitizedSummary = sanitizeRichHtml(parsed.data.summary, 'compact');
      const sanitizedDescription = sanitizeRichHtml(parsed.data.description, 'full');
      if (stripHtmlToPlainText(sanitizedSummary).length < 5) {
        res.status(400).json({ error: 'Tóm tắt ngắn chưa có nội dung hợp lệ.' });
        return;
      }
      if (stripHtmlToPlainText(sanitizedDescription).length < 5) {
        res.status(400).json({ error: 'Chương trình chi tiết chưa có nội dung hợp lệ.' });
        return;
      }
      let slug = slugifyVietnamese(parsed.data.slug || parsed.data.title) || `phat-su-${Date.now()}`;
      if (RESERVED_ROOT_PATHS.has(slug.toLowerCase())) {
        slug = `${slug}-phat-su`;
      }
      const updated = await storage.updateEvent(String(req.params.id), {
        ...parsed.data,
        summary: sanitizedSummary,
        description: sanitizedDescription,
        slug,
      });
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy Phật sự.' });
        return;
      }
      res.json(updated);
    }),
  );

  admin.delete(
    '/events/:id',
    asyncHandler(async (req, res) => {
      const ok = await storage.deleteEvent(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Không tìm thấy Phật sự.' });
        return;
      }
      res.json({ ok: true });
    }),
  );

  // Media CRUD + File upload
  admin.get(
    '/media',
    asyncHandler(async (_req, res) => {
      res.json(await storage.listMedia());
    }),
  );

  admin.post(
    '/media/external',
    asyncHandler(async (req, res) => {
      const parsed = mediaExternalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin hình ảnh chưa hợp lệ.',
        });
        return;
      }
      const created = await storage.createMedia({
        title: parsed.data.title,
        category: parsed.data.category,
        caption: parsed.data.caption ?? '',
        url: parsed.data.url,
        sourceType: 'external',
      });
      res.status(201).json(created);
    }),
  );

  admin.post('/media/upload', (req, res) => {
    upload.single('file')(req, res, async (err) => {
      if (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Tải ảnh lên thất bại.',
        });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Vui lòng chọn một tệp hình ảnh (JPG, PNG hoặc WebP).' });
        return;
      }
      const title =
        typeof req.body?.title === 'string' && req.body.title.trim().length > 0
          ? req.body.title.trim().slice(0, 255)
          : 'Hình ảnh Chùa Xuân Phước';
      const category =
        typeof req.body?.category === 'string' && req.body.category.trim().length > 0
          ? req.body.category.trim().slice(0, 80)
          : 'Thư viện';
      const caption =
        typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 500) : '';

      try {
        const created = await storage.createMedia({
          title,
          category,
          caption,
          url: `/uploads/${req.file.filename}`,
          sourceType: 'upload',
        });
        res.status(201).json(created);
      } catch (dbErr) {
        // Clean up orphan file safely
        const safePath = path.resolve(UPLOADS_DIR, path.basename(req.file.filename));
        if (safePath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(safePath)) {
          fs.unlinkSync(safePath);
        }
        res.status(500).json({
          error: dbErr instanceof Error ? dbErr.message : 'Không thể lưu thông tin ảnh.',
        });
      }
    });
  });

  admin.put('/media/:id', (req, res, next) => {
    const id = String(req.params.id);
    const contentType = String(req.headers['content-type'] ?? '').toLowerCase();

    if (contentType.includes('multipart/form-data')) {
      upload.single('file')(req, res, async (err) => {
        if (err) {
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Tải ảnh thay thế thất bại.',
          });
          return;
        }
        const cleanupUploadedFile = () => {
          if (!req.file) return;
          const safePath = path.resolve(UPLOADS_DIR, path.basename(req.file.filename));
          if (safePath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(safePath)) {
            fs.unlinkSync(safePath);
          }
        };

        try {
          const existing = await storage.getMediaById(id);
          if (!existing) {
            cleanupUploadedFile();
            res.status(404).json({ error: 'Không tìm thấy hình ảnh.' });
            return;
          }

          const rawTitle = typeof req.body?.title === 'string' ? req.body.title : existing.title;
          const rawCategory =
            typeof req.body?.category === 'string' ? req.body.category : existing.category;
          const rawCaption =
            typeof req.body?.caption === 'string' ? req.body.caption : existing.caption;

          const parsed = mediaUpdateSchema.safeParse({
            title: rawTitle,
            category: rawCategory,
            caption: rawCaption,
          });
          if (!parsed.success) {
            cleanupUploadedFile();
            res.status(400).json({
              error: parsed.error.issues[0]?.message ?? 'Thông tin hình ảnh chưa hợp lệ.',
            });
            return;
          }

          const nextUrl = req.file ? `/uploads/${req.file.filename}` : existing.url;
          const nextSourceType = req.file ? ('upload' as const) : existing.sourceType;

          const updated = await storage.updateMedia(id, {
            title: parsed.data.title,
            category: parsed.data.category,
            caption: parsed.data.caption ?? '',
            url: nextUrl,
            sourceType: nextSourceType,
          });
          if (!updated) {
            cleanupUploadedFile();
            res.status(404).json({ error: 'Không tìm thấy hình ảnh.' });
            return;
          }

          // Remove previous uploaded file safely if replaced with a new upload
          if (
            req.file &&
            existing.sourceType === 'upload' &&
            existing.url.startsWith('/uploads/') &&
            existing.url !== nextUrl
          ) {
            const oldFile = path.resolve(UPLOADS_DIR, path.basename(existing.url));
            if (oldFile.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(oldFile)) {
              fs.unlinkSync(oldFile);
            }
          }

          res.json(updated);
        } catch (dbErr) {
          cleanupUploadedFile();
          next(dbErr);
        }
      });
      return;
    }

    // Standard JSON edit (title, category, caption, optional URL change)
    Promise.resolve()
      .then(async () => {
        const existing = await storage.getMediaById(id);
        if (!existing) {
          res.status(404).json({ error: 'Không tìm thấy hình ảnh.' });
          return;
        }
        const parsed = mediaUpdateSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message ?? 'Thông tin hình ảnh chưa hợp lệ.',
          });
          return;
        }
        const nextUrl = parsed.data.url ?? existing.url;
        const urlChanged = nextUrl !== existing.url;
        const nextSourceType = urlChanged
          ? nextUrl.startsWith('/uploads/')
            ? ('upload' as const)
            : nextUrl.startsWith('/src/assets/')
              ? ('local' as const)
              : ('external' as const)
          : existing.sourceType;

        const updated = await storage.updateMedia(id, {
          title: parsed.data.title,
          category: parsed.data.category,
          caption: parsed.data.caption ?? '',
          url: nextUrl,
          sourceType: nextSourceType,
        });
        if (!updated) {
          res.status(404).json({ error: 'Không tìm thấy hình ảnh.' });
          return;
        }

        if (
          urlChanged &&
          existing.sourceType === 'upload' &&
          existing.url.startsWith('/uploads/')
        ) {
          const oldFile = path.resolve(UPLOADS_DIR, path.basename(existing.url));
          if (oldFile.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(oldFile)) {
            fs.unlinkSync(oldFile);
          }
        }

        res.json(updated);
      })
      .catch(next);
  });

  admin.delete(
    '/media/:id',
    asyncHandler(async (req, res) => {
      const removed = await storage.deleteMedia(String(req.params.id));
      if (!removed) {
        res.status(404).json({ error: 'Không tìm thấy hình ảnh.' });
        return;
      }
      // Remove uploaded file from disk only if strictly inside uploads/
      if (removed.sourceType === 'upload' && removed.url.startsWith('/uploads/')) {
        const fileName = path.basename(removed.url);
        const resolved = path.resolve(UPLOADS_DIR, fileName);
        if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
          fs.unlinkSync(resolved);
        }
      }
      res.json({ ok: true });
    }),
  );

  // Messages inbox
  admin.patch(
    '/messages/:id',
    asyncHandler(async (req, res) => {
      const parsed = messageStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Trạng thái không hợp lệ.' });
        return;
      }
      const updated = await storage.updateMessageStatus(String(req.params.id), parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy lời nhắn.' });
        return;
      }
      res.json(updated);
    }),
  );

  admin.delete(
    '/messages/:id',
    asyncHandler(async (req, res) => {
      const ok = await storage.deleteMessage(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Không tìm thấy lời nhắn.' });
        return;
      }
      res.json({ ok: true });
    }),
  );

  // Registrations inbox
  admin.patch(
    '/registrations/:id',
    asyncHandler(async (req, res) => {
      const parsed = registrationStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Trạng thái không hợp lệ.' });
        return;
      }
      const updated = await storage.updateRegistrationStatus(
        String(req.params.id),
        parsed.data.status,
      );
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy đăng ký.' });
        return;
      }
      res.json(updated);
    }),
  );

  admin.delete(
    '/registrations/:id',
    asyncHandler(async (req, res) => {
      const ok = await storage.deleteRegistration(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Không tìm thấy đăng ký.' });
        return;
      }
      res.json({ ok: true });
    }),
  );

  // Buddhists CRUD
  admin.get(
    '/buddhists',
    asyncHandler(async (_req, res) => {
      res.json(await storage.listBuddhists());
    }),
  );

  admin.post(
    '/buddhists',
    asyncHandler(async (req, res) => {
      const parsed = buddhistSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin Phật tử chưa hợp lệ.',
        });
        return;
      }
      const created = await storage.createBuddhist(parsed.data);
      res.status(201).json(created);
    }),
  );

  admin.put(
    '/buddhists/:id',
    asyncHandler(async (req, res) => {
      const parsed = buddhistSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin Phật tử chưa hợp lệ.',
        });
        return;
      }
      const updated = await storage.updateBuddhist(String(req.params.id), parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy hồ sơ Phật tử.' });
        return;
      }
      res.json(updated);
    }),
  );

  admin.delete(
    '/buddhists/:id',
    asyncHandler(async (req, res) => {
      const ok = await storage.deleteBuddhist(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Không tìm thấy hồ sơ Phật tử.' });
        return;
      }
      res.json({ ok: true });
    }),
  );

  // Prayers (Cầu an / Cầu siêu) CRUD
  admin.get(
    '/prayers',
    asyncHandler(async (_req, res) => {
      res.json(await storage.listPrayers());
    }),
  );

  admin.post(
    '/prayers',
    asyncHandler(async (req, res) => {
      const parsed = prayerAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin sớ chưa hợp lệ.',
        });
        return;
      }
      try {
        const created = await storage.createPrayer(parsed.data);
        res.status(201).json(created);
      } catch (err) {
        const statusCode = (err as Error & { statusCode?: number }).statusCode;
        if (statusCode === 409) {
          res.status(409).json({ error: (err as Error).message });
          return;
        }
        throw err;
      }
    }),
  );

  admin.put(
    '/prayers/:id',
    asyncHandler(async (req, res) => {
      const parsed = prayerAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Thông tin sớ chưa hợp lệ.',
        });
        return;
      }
      try {
        const updated = await storage.updatePrayer(String(req.params.id), parsed.data);
        if (!updated) {
          res.status(404).json({ error: 'Không tìm thấy danh sách cầu an / cầu siêu.' });
          return;
        }
        res.json(updated);
      } catch (err) {
        const statusCode = (err as Error & { statusCode?: number }).statusCode;
        if (statusCode === 409) {
          res.status(409).json({ error: (err as Error).message });
          return;
        }
        throw err;
      }
    }),
  );

  admin.patch(
    '/prayers/:id',
    asyncHandler(async (req, res) => {
      const parsed = prayerVisibilitySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Thông tin cập nhật hiển thị không hợp lệ.' });
        return;
      }
      const updated = await storage.updatePrayerVisibility(
        String(req.params.id),
        parsed.data.isPublic,
      );
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy danh sách cầu an / cầu siêu.' });
        return;
      }
      res.json(updated);
    }),
  );

  admin.post(
    '/prayers/:id/review-edit',
    asyncHandler(async (req, res) => {
      const parsed = prayerEditReviewSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Hành động duyệt bản nháp không hợp lệ.' });
        return;
      }
      try {
        const updated = await storage.reviewPrayerEditDraft(
          String(req.params.id),
          parsed.data.action,
        );
        if (!updated) {
          res.status(404).json({ error: 'Không tìm thấy danh sách cầu an / cầu siêu.' });
          return;
        }
        res.json(updated);
      } catch (err) {
        const statusCode = (err as Error & { statusCode?: number }).statusCode;
        if (statusCode === 400) {
          res.status(400).json({ error: (err as Error).message });
          return;
        }
        throw err;
      }
    }),
  );

  admin.delete(
    '/prayers/:id',
    asyncHandler(async (req, res) => {
      const ok = await storage.deletePrayer(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Không tìm thấy danh sách cầu an / cầu siêu.' });
        return;
      }
      res.json({ ok: true });
    }),
  );

  // Database health, JSON export, MySQL schema download
  admin.get(
    '/database/status',
    asyncHandler(async (_req, res) => {
      res.json(await storage.getStatus());
    }),
  );

  admin.get(
    '/database/export',
    asyncHandler(async (_req, res) => {
      const snapshot = await storage.exportPublicSnapshot();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="chua-xuan-phuoc-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      );
      res.send(JSON.stringify(snapshot, null, 2));
    }),
  );

  admin.get('/database/schema', (_req, res) => {
    if (!fs.existsSync(SCHEMA_FILE_PATH)) {
      res.status(404).json({ error: 'Không tìm thấy file schema.sql.' });
      return;
    }
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="chua-xuan-phuoc-schema.sql"');
    res.sendFile(SCHEMA_FILE_PATH);
  });

  // Clear server cache & instruct browser to purge HTTP cache only (keeps admin login cookie intact)
  admin.post(
    '/cache/clear',
    asyncHandler(async (_req, res) => {
      await storage.reload();
      cacheVersion = String(Date.now());
      lastCacheClearedAt = new Date().toISOString();
      res.setHeader('X-Cache-Version', cacheVersion);
      res.setHeader('Clear-Site-Data', '"cache"');
      res.json({
        ok: true,
        cacheVersion,
        clearedAt: lastCacheClearedAt,
        message: 'Đã xóa bộ nhớ đệm máy chủ và trình duyệt. Nội dung mới nhất đã sẵn sàng.',
      });
    }),
  );

  app.use('/api/admin', admin);

  // API error handler
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[API Error]', err);
    res.status(500).json({ error: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.' });
  });

  // Crawler-friendly robots.txt so Facebook/Zalo/Google bots always get HTTP 200 text/plain
  app.get('/robots.txt', (_req, res) => {
    res
      .status(200)
      .setHeader('Content-Type', 'text/plain; charset=utf-8')
      .setHeader('Cache-Control', 'public, max-age=3600')
      .send('User-agent: *\nAllow: /\nDisallow: /api/admin\n');
  });

  // Avoid serving HTML for missing favicon requests
  app.get('/favicon.ico', (_req, res) => {
    res.status(204).end();
  });

  // Redirect legacy /bai-viet/:slug URLs permanently to clean /:slug
  app.get('/bai-viet/:slug', (req, res) => {
    const slug = String(req.params.slug || '').trim();
    if (!slug) {
      res.redirect(301, '/');
      return;
    }
    res.redirect(301, `/${encodeURIComponent(slug)}`);
  });

  // Frontend middleware / static serving
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      appType: 'spa',
    });
    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) {
            next();
            return;
          }
          const patched = transformed.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled when DISABLE_HMR=true */',
          );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.send(patched);
        } catch (err) {
          next(err);
        }
      });
    }
    // Inject live SEO meta tags on root & /:slug article/event HTML requests in development (before Vite's SPA fallback serves raw index.html)
    app.get(['/', '/:slug'], async (req, res, next) => {
      try {
        const isRoot = req.path === '/';
        const slug = isRoot ? null : extractArticleSlugFromPath(req.path);
        if (!isRoot && !slug) {
          next();
          return;
        }
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        const settings = await storage.getSettings();
        const article = slug ? await storage.getArticleBySlug(slug, false) : null;
        const event = slug && !article ? await storage.getEventBySlug(slug) : null;
        html = injectSeoMeta(html, settings, req, { article, event });
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    const assetsPrefix = `${path.sep}assets${path.sep}`;
    app.use(
      express.static(distDir, {
        index: false,
        etag: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (filePath.includes(assetsPrefix)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          }
        },
      }),
    );
    app.get('*', async (req, res, next) => {
      try {
        const template = fs.readFileSync(distIndexPath, 'utf-8');
        const settings = await storage.getSettings();
        const slug = extractArticleSlugFromPath(req.path);
        const article = slug ? await storage.getArticleBySlug(slug, false) : null;
        const event = slug && !article ? await storage.getEventBySlug(slug) : null;
        const html = injectSeoMeta(template, settings, req, { article, event });
        res.status(200);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.send(html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Chùa Xuân Phước] Máy chủ đang chạy tại http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Chùa Xuân Phước] Không thể khởi động máy chủ:', err);
  process.exit(1);
});
