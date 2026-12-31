import { z } from 'zod';
import { isSafeMediaUrl, stripHtmlToPlainText } from './html.ts';

export { isSafeMediaUrl };

export const safeUrlSchema = z
  .string()
  .max(512)
  .refine((val) => isSafeMediaUrl(val), {
    message: 'Đường dẫn ảnh phải bắt đầu bằng https://, http:// hoặc đường dẫn nội bộ hợp lệ.',
  });

export function slugifyVietnamese(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 120);
}

export const settingsSchema = z.object({
  templeName: z.string().trim().min(2).max(180),
  tagline: z.string().trim().min(2).max(255),
  heroKicker: z.string().trim().min(2).max(180),
  heroHeadline: z.string().trim().min(2).max(255),
  heroSubtitle: z.string().trim().min(2).max(1000),
  heroImage: safeUrlSchema,
  heroCaption: z.string().trim().max(255),
  aboutTitle: z.string().trim().min(2).max(255),
  aboutParagraphs: z.array(z.string().trim().min(1).max(3000)).min(1).max(10),
  aboutImage: safeUrlSchema,
  aboutCaption: z.string().trim().max(255),
  quoteText: z.string().trim().min(2).max(1000),
  quoteAuthor: z.string().trim().min(1).max(180),
  openingHours: z.string().trim().min(2).max(180),
  lunarScheduleNote: z.string().trim().min(2).max(255),
  address: z.string().trim().min(2).max(255),
  phone: z.string().trim().max(60),
  email: z.string().trim().max(160).refine((v) => !v || z.string().email().safeParse(v).success, {
    message: 'Địa chỉ email không hợp lệ.',
  }),
  bankName: z.string().trim().max(180),
  bankAccountName: z.string().trim().max(180),
  bankAccountNumber: z.string().trim().max(80),
  bankBranch: z.string().trim().max(180),
  offeringNote: z.string().trim().max(1000),
  seoTitle: z.string().trim().max(180).optional().default(''),
  seoDescription: z.string().trim().max(500).optional().default(''),
  seoImage: safeUrlSchema.optional().default(''),
});

export const articleSchema = z.object({
  title: z.string().trim().min(3).max(255),
  slug: z.string().trim().max(255).optional(),
  category: z.string().trim().min(2).max(80),
  author: z.string().trim().min(2).max(160),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  readingTime: z.number().int().min(1).max(120).optional(),
  status: z.enum(['published', 'draft']),
  featured: z.boolean().optional(),
  excerpt: z
    .string()
    .trim()
    .max(3000, 'Tóm tắt ngắn quá dài.')
    .refine((v) => stripHtmlToPlainText(v).length >= 5, {
      message: 'Tóm tắt ngắn cần tối thiểu 5 ký tự nội dung.',
    }),
  content: z
    .string()
    .trim()
    .max(120000, 'Nội dung bài viết quá dài.')
    .refine((v) => stripHtmlToPlainText(v).length >= 10, {
      message: 'Nội dung bài viết cần tối thiểu 10 ký tự.',
    }),
  imageUrl: safeUrlSchema,
  imageCaption: z.string().trim().max(255).optional().default(''),
});

export const eventSchema = z.object({
  title: z.string().trim().min(3).max(255),
  slug: z.string().trim().max(255).optional(),
  category: z.string().trim().min(2).max(80),
  solarDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lunarDate: z.string().trim().min(2).max(120),
  timeRange: z.string().trim().min(2).max(100),
  location: z.string().trim().min(2).max(255),
  summary: z
    .string()
    .trim()
    .max(3000, 'Tóm tắt ngắn quá dài.')
    .refine((v) => stripHtmlToPlainText(v).length >= 5, {
      message: 'Tóm tắt ngắn cần tối thiểu 5 ký tự nội dung.',
    }),
  description: z
    .string()
    .trim()
    .max(80000, 'Chương trình chi tiết quá dài.')
    .refine((v) => stripHtmlToPlainText(v).length >= 5, {
      message: 'Chương trình chi tiết cần tối thiểu 5 ký tự.',
    }),
  imageUrl: safeUrlSchema,
  allowRegistration: z.boolean(),
  capacity: z.number().int().min(1).max(5000),
  status: z.enum(['upcoming', 'completed']),
});

export const mediaExternalSchema = z.object({
  title: z.string().trim().min(2).max(255),
  category: z.string().trim().min(2).max(80),
  caption: z.string().trim().max(500).optional().default(''),
  url: safeUrlSchema.refine((u) => u.trim().length > 0, {
    message: 'Vui lòng nhập đường dẫn hình ảnh.',
  }),
});

export const mediaUpdateSchema = z.object({
  title: z.string().trim().min(2, 'Tiêu đề ảnh cần tối thiểu 2 ký tự.').max(255),
  category: z.string().trim().min(2, 'Vui lòng chọn danh mục hợp lệ.').max(80),
  caption: z.string().trim().max(500).optional().default(''),
  url: safeUrlSchema
    .refine((u) => u.trim().length > 0, {
      message: 'Đường dẫn hình ảnh không được để trống.',
    })
    .optional(),
});

export const messageCreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ tên.').max(160),
  phone: z.string().trim().min(7, 'Vui lòng nhập số điện thoại hợp lệ.').max(60),
  email: z.string().trim().email('Email không hợp lệ.').max(160).or(z.literal('')).optional().default(''),
  topic: z.string().trim().min(2).max(100),
  message: z.string().trim().min(5, 'Vui lòng nhập nội dung lời nhắn.').max(4000),
});

export const messageStatusSchema = z.object({
  status: z.enum(['unread', 'read', 'resolved']),
});

export const registrationCreateSchema = z.object({
  eventId: z.string().trim().min(1).max(64),
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ tên.').max(160),
  phone: z.string().trim().min(7, 'Vui lòng nhập số điện thoại hợp lệ.').max(60),
  attendees: z.number().int().min(1).max(50),
  note: z.string().trim().max(1000).optional().default(''),
});

export const registrationStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'cancelled']),
});

export const passwordSchema = z.object({
  password: z
    .string()
    .min(8, 'Mật khẩu cần tối thiểu 8 ký tự.')
    .max(128, 'Mật khẩu quá dài.'),
});

export const buddhistSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Vui lòng nhập họ tên.').max(160),
    dharmaName: z.string().trim().max(120).optional().default(''),
    phone: z.string().trim().min(7, 'Vui lòng nhập số điện thoại hợp lệ.').max(60),
    email: z.string().trim().email('Email không hợp lệ.').max(160).or(z.literal('')).optional().default(''),
    birthYear: z
      .number()
      .int()
      .min(1900, 'Năm sinh không hợp lệ.')
      .max(new Date().getFullYear(), 'Năm sinh không hợp lệ.')
      .nullable()
      .optional()
      .default(null),
    address: z.string().trim().max(255).optional().default(''),
    groupName: z.string().trim().min(1).max(120).optional().default('Phật tử tại gia'),
    hasTakenRefuge: z.boolean().optional().default(false),
    lifeStatus: z.enum(['living', 'deceased']).optional().default('living'),
    deathLunarDate: z.string().trim().max(120).optional().default(''),
    note: z.string().trim().max(1000).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.lifeStatus === 'deceased' && !data.deathLunarDate.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deathLunarDate'],
        message: 'Vui lòng nhập ngày tháng mất (Âm lịch).',
      });
    }
  });

export const publicRefugeSchema = buddhistSchema.transform((data) => ({
  ...data,
  hasTakenRefuge: false,
  deathLunarDate: data.lifeStatus === 'deceased' ? data.deathLunarDate : '',
}));

export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export const prayerCreateSchema = z.object({
  type: z.enum(['cau_an', 'cau_sieu']),
  requesterName: z.string().trim().min(2, 'Vui lòng nhập họ tên trai chủ đại diện.').max(160),
  phone: z.string().trim().min(7, 'Vui lòng nhập số điện thoại hợp lệ.').max(60),
  address: z.string().trim().max(255).optional().default(''),
  namesList: z
    .string()
    .trim()
    .min(2, 'Vui lòng nhập danh sách tên cầu an hoặc hương linh cầu siêu.')
    .max(4000),
  note: z.string().trim().max(1000).optional().default(''),
  isPublic: z.boolean().optional().default(false),
});

export const prayerAdminSchema = prayerCreateSchema.extend({
  registrationCode: z
    .string()
    .trim()
    .max(40, 'Số đăng ký tối đa 40 ký tự.')
    .transform((v) => v.toUpperCase())
    .refine((v) => !v || /^[A-Z0-9._/-]+$/.test(v), {
      message: 'Số đăng ký chỉ gồm chữ cái không dấu, số và ký tự -, /, .',
    })
    .optional(),
});

export const prayerVisibilitySchema = z.object({
  isPublic: z.boolean(),
});

export const publicPrayerEditSchema = z.object({
  registrationCode: z
    .string()
    .trim()
    .min(2, 'Vui lòng nhập Số đăng ký.')
    .max(40, 'Số đăng ký tối đa 40 ký tự.')
    .transform((v) => v.toUpperCase()),
  phone: z.string().trim().min(7, 'Vui lòng nhập số điện thoại đã đăng ký.').max(60),
  requesterName: z
    .string()
    .trim()
    .min(2, 'Vui lòng nhập họ tên trai chủ đại diện.')
    .max(160)
    .optional(),
  namesList: z
    .string()
    .trim()
    .min(2, 'Vui lòng nhập danh sách tên cầu an hoặc hương linh cầu siêu.')
    .max(4000),
  isPublic: z.boolean().optional(),
});

export const prayerEditReviewSchema = z.object({
  action: z.enum(['approve', 'reject']),
});

export function normalizePrayerCode(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (!upper) return '';
  const match = upper.match(/^(?:XP-)?(CA|CS)-0*(\d+)$/);
  if (match) {
    const num = Number(match[2]);
    if (Number.isSafeInteger(num) && num > 0) {
      return `${match[1]}-${num}`;
    }
  }
  return upper;
}

export function extractPrayerSuffixNumber(raw: string): number | null {
  const trimmed = raw.trim();
  const match = trimmed.match(/^-?0*(\d+)$/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export function extractCodeNumericSuffix(code: string): number | null {
  const upper = code.trim().toUpperCase();
  const match = upper.match(/(?:^|-)0*(\d+)$/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export const prayerLookupQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên trai chủ, mã sớ hoặc phần số phía sau.')
    .max(120, 'Từ khóa tra cứu quá dài.')
    .refine((val) => extractPrayerSuffixNumber(val) !== null || val.length >= 2, {
      message: 'Vui lòng nhập tối thiểu 2 ký tự (tên trai chủ hoặc mã sớ), hoặc nhập phần số phía sau (VD: 1).',
    }),
  type: z.enum(['all', 'cau_an', 'cau_sieu']).optional().default('all'),
});

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}
