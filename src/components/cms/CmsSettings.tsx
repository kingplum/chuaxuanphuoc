import { useEffect, useState, type FormEvent } from 'react';
import { Check, RefreshCw, RotateCcw } from 'lucide-react';
import type { MediaItem, SiteSettings } from '../../types.ts';
import { api } from '../../lib/api.ts';
import { formatDateTime } from '../../lib/format.ts';
import { SafeImage } from '../SafeImage.tsx';
import { MediaPickerField } from './MediaPickerField.tsx';

interface CmsSettingsProps {
  settings: SiteSettings;
  media: MediaItem[];
  onRefresh: () => Promise<void>;
}

export function CmsSettings({ settings, media, onRefresh }: CmsSettingsProps) {
  const [form, setForm] = useState<Omit<SiteSettings, 'updatedAt'>>(() => ({
    templeName: settings.templeName,
    tagline: settings.tagline,
    heroKicker: settings.heroKicker,
    heroHeadline: settings.heroHeadline,
    heroSubtitle: settings.heroSubtitle,
    heroImage: settings.heroImage,
    heroCaption: settings.heroCaption,
    aboutTitle: settings.aboutTitle,
    aboutParagraphs: settings.aboutParagraphs,
    aboutImage: settings.aboutImage,
    aboutCaption: settings.aboutCaption,
    quoteText: settings.quoteText,
    quoteAuthor: settings.quoteAuthor,
    openingHours: settings.openingHours,
    lunarScheduleNote: settings.lunarScheduleNote,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    bankName: settings.bankName,
    bankAccountName: settings.bankAccountName,
    bankAccountNumber: settings.bankAccountNumber,
    bankBranch: settings.bankBranch,
    offeringNote: settings.offeringNote,
    seoTitle: settings.seoTitle ?? '',
    seoDescription: settings.seoDescription ?? '',
    seoImage: settings.seoImage ?? '',
  }));
  const [aboutText, setAboutText] = useState(settings.aboutParagraphs.join('\n\n'));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [clearingCache, setClearingCache] = useState<'data' | 'reload' | null>(null);
  const [cacheMessage, setCacheMessage] = useState<string | null>(null);
  const [cacheError, setCacheError] = useState<string | null>(null);
  const [lastClearedAt, setLastClearedAt] = useState<string | null>(null);

  useEffect(() => {
    setForm({
      templeName: settings.templeName,
      tagline: settings.tagline,
      heroKicker: settings.heroKicker,
      heroHeadline: settings.heroHeadline,
      heroSubtitle: settings.heroSubtitle,
      heroImage: settings.heroImage,
      heroCaption: settings.heroCaption,
      aboutTitle: settings.aboutTitle,
      aboutParagraphs: settings.aboutParagraphs,
      aboutImage: settings.aboutImage,
      aboutCaption: settings.aboutCaption,
      quoteText: settings.quoteText,
      quoteAuthor: settings.quoteAuthor,
      openingHours: settings.openingHours,
      lunarScheduleNote: settings.lunarScheduleNote,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      bankName: settings.bankName,
      bankAccountName: settings.bankAccountName,
      bankAccountNumber: settings.bankAccountNumber,
      bankBranch: settings.bankBranch,
      offeringNote: settings.offeringNote,
      seoTitle: settings.seoTitle ?? '',
      seoDescription: settings.seoDescription ?? '',
      seoImage: settings.seoImage ?? '',
    });
    setAboutText(settings.aboutParagraphs.join('\n\n'));
  }, [settings]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    const paragraphs = aboutText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    try {
      await api.updateSettings({
        ...form,
        aboutParagraphs: paragraphs.length > 0 ? paragraphs : form.aboutParagraphs,
      });
      await onRefresh();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu cài đặt.');
    } finally {
      setSaving(false);
    }
  }

  async function handleClearCache(reloadPage: boolean) {
    setClearingCache(reloadPage ? 'reload' : 'data');
    setCacheMessage(null);
    setCacheError(null);
    try {
      const result = await api.clearCache();
      if (typeof window !== 'undefined' && 'caches' in window) {
        const cacheKeys = await window.caches.keys();
        await Promise.all(cacheKeys.map((key) => window.caches.delete(key)));
      }
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((reg) => reg.unregister()));
      }
      if (reloadPage) {
        window.location.reload();
        return;
      }
      await onRefresh();
      setLastClearedAt(result.clearedAt);
      setCacheMessage(result.message);
    } catch (err) {
      setCacheError(err instanceof Error ? err.message : 'Không thể xóa bộ nhớ đệm.');
    } finally {
      setClearingCache(null);
    }
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <form onSubmit={handleSave} className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E4DDD2]">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#1E1B18]">Cài đặt thông tin chùa</h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Thay đổi sẽ cập nhật trực tiếp lên trang web công khai ngay sau khi lưu.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {saving ? 'Đang lưu...' : 'Lưu tất cả cài đặt'}
        </button>
      </div>

      {saved && (
        <div className="px-4 py-3 text-sm text-[#285243] bg-[#285243]/8 border border-[#285243]/25 rounded-md flex items-center gap-2">
          <Check className="w-4 h-4" />
          Đã lưu cài đặt thành công.
        </div>
      )}
      {error && <p className="text-sm text-[#A12C24]">{error}</p>}

      <section className="p-6 bg-white border border-[#E4DDD2] rounded-lg space-y-4">
        <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">Thông tin chung & Đầu trang</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Tên chùa</label>
            <input
              type="text"
              required
              value={form.templeName}
              onChange={(e) => setForm({ ...form, templeName: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Khẩu hiệu ngắn</label>
            <input
              type="text"
              required
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#57534E] mb-1.5">Dòng phụ đầu trang</label>
          <input
            type="text"
            required
            value={form.heroKicker}
            onChange={(e) => setForm({ ...form, heroKicker: e.target.value })}
            className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#57534E] mb-1.5">Tiêu đề chính (Hero)</label>
          <input
            type="text"
            required
            value={form.heroHeadline}
            onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })}
            className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#57534E] mb-1.5">Đoạn giới thiệu đầu trang</label>
          <textarea
            rows={3}
            required
            value={form.heroSubtitle}
            onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
            className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
          />
        </div>
        <div className="space-y-4">
          <MediaPickerField
            label="Ảnh chính đầu trang (Hero)"
            value={form.heroImage}
            media={media}
            onMediaUploaded={onRefresh}
            onChange={(url, selectedItem) =>
              setForm((prev) => ({
                ...prev,
                heroImage: url,
                heroCaption:
                  selectedItem?.caption && !prev.heroCaption.trim()
                    ? selectedItem.caption
                    : prev.heroCaption,
              }))
            }
          />
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Chú thích ảnh chính</label>
            <input
              type="text"
              value={form.heroCaption}
              onChange={(e) => setForm({ ...form, heroCaption: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
        </div>
      </section>

      <section className="p-6 bg-white border border-[#E4DDD2] rounded-lg space-y-4">
        <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">Giới thiệu & Trích dẫn</h3>
        <div>
          <label className="block text-xs font-medium text-[#57534E] mb-1.5">Tiêu đề mục Giới thiệu</label>
          <input
            type="text"
            required
            value={form.aboutTitle}
            onChange={(e) => setForm({ ...form, aboutTitle: e.target.value })}
            className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#57534E] mb-1.5">
            Nội dung giới thiệu (mỗi đoạn cách nhau 1 dòng trống)
          </label>
          <textarea
            rows={6}
            required
            value={aboutText}
            onChange={(e) => setAboutText(e.target.value)}
            className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md leading-relaxed"
          />
        </div>
        <div className="space-y-4">
          <MediaPickerField
            label="Ảnh mục Giới thiệu"
            value={form.aboutImage}
            media={media}
            onMediaUploaded={onRefresh}
            onChange={(url, selectedItem) =>
              setForm((prev) => ({
                ...prev,
                aboutImage: url,
                aboutCaption:
                  selectedItem?.caption && !prev.aboutCaption.trim()
                    ? selectedItem.caption
                    : prev.aboutCaption,
              }))
            }
          />
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">
              Chú thích ảnh giới thiệu
            </label>
            <input
              type="text"
              value={form.aboutCaption}
              onChange={(e) => setForm({ ...form, aboutCaption: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Câu trích dẫn</label>
            <textarea
              rows={2}
              required
              value={form.quoteText}
              onChange={(e) => setForm({ ...form, quoteText: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Nguồn trích dẫn</label>
            <input
              type="text"
              required
              value={form.quoteAuthor}
              onChange={(e) => setForm({ ...form, quoteAuthor: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
        </div>
      </section>

      <section className="p-6 bg-white border border-[#E4DDD2] rounded-lg space-y-4">
        <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">Giờ mở cửa & Liên hệ</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Giờ mở cửa</label>
            <input
              type="text"
              required
              value={form.openingHours}
              onChange={(e) => setForm({ ...form, openingHours: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Ghi chú thời khóa định kỳ</label>
            <input
              type="text"
              required
              value={form.lunarScheduleNote}
              onChange={(e) => setForm({ ...form, lunarScheduleNote: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#57534E] mb-1.5">Địa chỉ chùa</label>
          <input
            type="text"
            required
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">
              Số điện thoại (để trống nếu chưa công khai)
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Cập nhật khi có số văn phòng..."
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">
              Email liên hệ (để trống nếu chưa công khai)
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Cập nhật khi có email chính thức..."
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
        </div>
      </section>

      <section className="p-6 bg-white border border-[#E4DDD2] rounded-lg space-y-4">
        <div>
          <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">
            Thông tin cúng dường / Công đức
          </h3>
          <p className="mt-1 text-xs text-[#78716C]">
            Để trống cả 3 trường Ngân hàng, Chủ tài khoản và Số tài khoản nếu muốn ẩn hoàn toàn mục này trên trang web công khai.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Ngân hàng</label>
            <input
              type="text"
              value={form.bankName}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Chủ tài khoản</label>
            <input
              type="text"
              value={form.bankAccountName}
              onChange={(e) => setForm({ ...form, bankAccountName: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Số tài khoản</label>
            <input
              type="text"
              value={form.bankAccountNumber}
              onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
              className="w-full px-3.5 py-2 text-sm font-mono bg-[#FAF8F4] border border-[#E4DDD2] rounded-md tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Chi nhánh</label>
            <input
              type="text"
              value={form.bankBranch}
              onChange={(e) => setForm({ ...form, bankBranch: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#57534E] mb-1.5">Lưu ý khi chuyển khoản</label>
          <textarea
            rows={2}
            value={form.offeringNote}
            onChange={(e) => setForm({ ...form, offeringNote: e.target.value })}
            className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
          />
        </div>
      </section>

      <section className="p-6 bg-white border border-[#E4DDD2] rounded-lg space-y-5">
        <div>
          <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">
            Cài đặt SEO & Chia sẻ mạng xã hội (Facebook, Zalo, Google)
          </h3>
          <p className="mt-1 text-xs text-[#78716C] leading-relaxed">
            Thiết lập tiêu đề, mô tả và hình ảnh hiển thị tự động khi chia sẻ đường dẫn trang web lên
            Facebook, Zalo, Messenger, Telegram hoặc tìm kiếm trên Google. Nếu để trống, hệ thống sẽ
            tự dùng tên chùa, khẩu hiệu và ảnh chính.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-medium text-[#57534E]">
                Tiêu đề SEO (Title / og:title)
              </label>
              <span
                className={`text-[11px] tabular-nums ${
                  form.seoTitle.length > 65 ? 'text-[#8C4A1D]' : 'text-[#78716C]'
                }`}
              >
                {form.seoTitle.length} / 60 ký tự khuyến nghị
              </span>
            </div>
            <input
              type="text"
              maxLength={180}
              value={form.seoTitle}
              onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
              placeholder="Ví dụ: Chùa Xuân Phước — Quế Sơn Trung, Đà Nẵng"
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-medium text-[#57534E]">
                Mô tả SEO (Description / og:description)
              </label>
              <span
                className={`text-[11px] tabular-nums ${
                  form.seoDescription.length > 165 ? 'text-[#8C4A1D]' : 'text-[#78716C]'
                }`}
              >
                {form.seoDescription.length} / 160 ký tự khuyến nghị
              </span>
            </div>
            <textarea
              rows={3}
              maxLength={500}
              value={form.seoDescription}
              onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
              placeholder="Tóm tắt ngắn gọn về chùa, địa chỉ và các hoạt động Phật sự..."
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none leading-relaxed"
            />
          </div>

          <MediaPickerField
            label="Ảnh chia sẻ mạng xã hội (og:image · khuyên dùng tỷ lệ 16:9 / 1200×630)"
            value={form.seoImage}
            media={media}
            onMediaUploaded={onRefresh}
            helperText="Nếu để trống sẽ tự dùng Ảnh chính đầu trang (Hero)."
            onChange={(url) => setForm((prev) => ({ ...prev, seoImage: url }))}
          />
        </div>

        {/* Live Social Share Card Preview */}
        <div className="pt-2 space-y-2">
          <p className="text-xs font-medium text-[#57534E]">
            Xem trước khi dán link lên Facebook / Zalo / Telegram
          </p>
          <div className="max-w-md border border-[#E4DDD2] rounded-lg overflow-hidden bg-[#FAF8F4]">
            <div className="aspect-[1.91/1] bg-[#EFEAE2] overflow-hidden">
              <SafeImage
                src={form.seoImage || form.heroImage}
                alt={form.seoTitle || form.templeName}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-3.5 bg-[#F3EFE8]/70 border-t border-[#E4DDD2] space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-[#78716C] truncate">
                {typeof window !== 'undefined' ? window.location.host : 'chuaxuanphuoc.vn'}
              </p>
              <p className="text-sm font-semibold text-[#1E1B18] line-clamp-1">
                {form.seoTitle.trim() || form.templeName}
              </p>
              <p className="text-xs text-[#57534E] line-clamp-2 leading-relaxed">
                {form.seoDescription.trim() || form.tagline}
              </p>
            </div>
          </div>
        </div>
      </section>
      </form>

      <section className="p-6 bg-white border border-[#E4DDD2] rounded-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">
              Bộ nhớ đệm (Cache) & Làm mới phiên bản
            </h3>
            <p className="text-sm text-[#57534E] leading-relaxed">
              Sau khi cập nhật mã nguồn, tải ảnh mới hoặc thay đổi dữ liệu trên máy chủ, bấm nút bên
              dưới để xóa bộ nhớ đệm máy chủ và trình duyệt ngay trong trang quản trị — không cần xóa
              lịch sử trình duyệt thủ công và vẫn giữ nguyên phiên đăng nhập.
            </p>
          </div>
          {lastClearedAt && (
            <span className="text-xs text-[#78716C] tabular-nums whitespace-nowrap shrink-0">
              Lần gần nhất: {formatDateTime(lastClearedAt)}
            </span>
          )}
        </div>

        {cacheMessage && (
          <div className="px-4 py-3 text-sm text-[#285243] bg-[#285243]/8 border border-[#285243]/25 rounded-md flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{cacheMessage}</span>
          </div>
        )}
        {cacheError && <p className="text-sm text-[#A12C24]">{cacheError}</p>}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={clearingCache !== null}
            onClick={() => void handleClearCache(false)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#1E1B18] bg-[#FAF8F4] hover:bg-[#EFECE6] border border-[#E4DDD2] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${clearingCache === 'data' ? 'animate-spin' : ''}`} />
            {clearingCache === 'data' ? 'Đang làm mới...' : 'Xóa cache & Làm mới dữ liệu'}
          </button>

          <button
            type="button"
            disabled={clearingCache !== null}
            onClick={() => void handleClearCache(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${clearingCache === 'reload' ? 'animate-spin' : ''}`} />
            {clearingCache === 'reload' ? 'Đang tải bản mới...' : 'Xóa cache & Tải lại trang'}
          </button>
        </div>
      </section>
    </div>
  );
}
