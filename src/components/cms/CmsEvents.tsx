import { useState, type FormEvent } from 'react';
import { Check, ExternalLink, Link2, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import type { EventStatus, MediaItem, TempleEvent } from '../../types.ts';
import { api } from '../../lib/api.ts';
import { EVENT_STATUS_LABELS, formatVietnameseDate } from '../../lib/format.ts';
import { formatVietnameseLunarDate, getTodayLocalIso } from '../../lib/lunar.ts';
import { stripHtmlToText } from '../../lib/richText.ts';
import { RichTextEditor } from './RichTextEditor.tsx';

interface CmsEventsProps {
  events: TempleEvent[];
  media: MediaItem[];
  onRefresh: () => Promise<void>;
}

const EVENT_CATEGORIES = ['Khóa tu', 'Lễ hội', 'Pháp hội', 'Từ thiện', 'Khóa lễ định kỳ'];

interface EventFormState {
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
}

function emptyEventForm(defaultImg: string): EventFormState {
  const today = getTodayLocalIso();
  return {
    title: '',
    slug: '',
    category: 'Khóa tu',
    solarDate: today,
    lunarDate: formatVietnameseLunarDate(today),
    timeRange: '07:30 – 16:30',
    location: 'Chánh điện Chùa Xuân Phước',
    summary: '',
    description: '',
    imageUrl: defaultImg,
    allowRegistration: true,
    capacity: 100,
    status: 'upcoming',
  };
}

export function CmsEvents({ events, media, onRefresh }: CmsEventsProps) {
  const [editing, setEditing] = useState<TempleEvent | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<EventFormState>(() => emptyEventForm(media[0]?.url ?? ''));
  const [lunarMode, setLunarMode] = useState<'auto' | 'manual'>('auto');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const computedLunarDate = formatVietnameseLunarDate(form.solarDate);

  async function handleCopyEventUrl(ev: TempleEvent) {
    const url = `${window.location.origin}/${encodeURIComponent(ev.slug)}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedId(ev.id);
      setNotice(`Đã sao chép liên kết Phật sự: /${ev.slug}`);
      window.setTimeout(() => setCopiedId((prev) => (prev === ev.id ? null : prev)), 2500);
    } catch {
      // Ignore clipboard failure
    }
  }

  function openCreate() {
    setEditing(null);
    setCreating(true);
    setForm(emptyEventForm(media[0]?.url ?? ''));
    setLunarMode('auto');
    setError(null);
    setNotice(null);
  }

  function openEdit(ev: TempleEvent) {
    setCreating(false);
    setEditing(ev);
    setForm({
      title: ev.title,
      slug: ev.slug,
      category: ev.category,
      solarDate: ev.solarDate,
      lunarDate: ev.lunarDate,
      timeRange: ev.timeRange,
      location: ev.location,
      summary: ev.summary,
      description: ev.description,
      imageUrl: ev.imageUrl,
      allowRegistration: ev.allowRegistration,
      capacity: ev.capacity,
      status: ev.status,
    });
    const expected = formatVietnameseLunarDate(ev.solarDate);
    setLunarMode(expected && ev.lunarDate.trim() === expected ? 'auto' : 'manual');
    setError(null);
    setNotice(null);
  }

  function handleSolarDateChange(nextSolarDate: string) {
    if (lunarMode === 'auto') {
      const nextLunar = formatVietnameseLunarDate(nextSolarDate);
      setForm((prev) => ({
        ...prev,
        solarDate: nextSolarDate,
        lunarDate: nextLunar || prev.lunarDate,
      }));
    } else {
      setForm((prev) => ({ ...prev, solarDate: nextSolarDate }));
    }
  }

  function handleLunarDateChange(nextLunarDate: string) {
    setLunarMode('manual');
    setForm((prev) => ({ ...prev, lunarDate: nextLunarDate }));
  }

  function applyComputedLunar() {
    if (!computedLunarDate) return;
    setLunarMode('auto');
    setForm((prev) => ({ ...prev, lunarDate: computedLunarDate }));
  }

  function closeEditor() {
    setCreating(false);
    setEditing(null);
    setError(null);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (stripHtmlToText(form.summary).length < 5) {
      setError('Vui lòng nhập Tóm tắt ngắn (tối thiểu 5 ký tự).');
      return;
    }
    if (stripHtmlToText(form.description).length < 5) {
      setError('Vui lòng nhập Chương trình chi tiết (tối thiểu 5 ký tự).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await api.updateEvent(editing.id, form);
        setNotice('Đã cập nhật lịch Phật sự.');
      } else {
        await api.createEvent(form);
        setNotice('Đã thêm Phật sự mới.');
      }
      await onRefresh();
      closeEditor();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu Phật sự.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(ev: TempleEvent) {
    if (!window.confirm(`Xóa Phật sự "${ev.title}"?`)) return;
    try {
      await api.deleteEvent(ev.id);
      setNotice('Đã xóa Phật sự.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa Phật sự.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E4DDD2]">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#1E1B18]">
            Lịch Phật sự & Khóa tu
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Cập nhật ngày dương lịch, âm lịch, thời khóa và tùy chọn đăng ký tham dự.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Thêm Phật sự
        </button>
      </div>

      {notice && (
        <div className="px-4 py-3 text-sm text-[#285243] bg-[#285243]/8 border border-[#285243]/25 rounded-md">
          {notice}
        </div>
      )}

      <div className="bg-white border border-[#E4DDD2] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF8F4] text-xs text-[#78716C] border-b border-[#E4DDD2]">
              <tr>
                <th className="py-3 px-4 font-medium">Ngày</th>
                <th className="py-3 px-4 font-medium">Tên Phật sự</th>
                <th className="py-3 px-4 font-medium">Phân loại</th>
                <th className="py-3 px-4 font-medium">Trạng thái</th>
                <th className="py-3 px-4 font-medium text-right">Quy mô</th>
                <th className="py-3 px-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD2]">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#78716C]">
                    Chưa có Phật sự nào được tạo.
                  </td>
                </tr>
              ) : (
                events.map((ev) => {
                  const expectedLunar = formatVietnameseLunarDate(ev.solarDate);
                  const lunarMismatch = Boolean(expectedLunar && ev.lunarDate.trim() !== expectedLunar);
                  return (
                  <tr key={ev.id} className="hover:bg-[#FAF8F4]/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-medium text-[#1E1B18] tabular-nums">
                        {formatVietnameseDate(ev.solarDate)}
                      </p>
                      <p className="text-xs text-[#8C4A1D]">{ev.lunarDate}</p>
                      {lunarMismatch && (
                        <p className="text-[11px] text-[#9A3412] mt-0.5">
                          Lịch chuẩn: {expectedLunar}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#1E1B18]">{ev.title}</p>
                      <p className="text-xs text-[#78716C]">
                        {ev.timeRange} · {ev.location}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-[#57534E] whitespace-nowrap">{ev.category}</td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={ev.status === 'upcoming' ? 'text-[#285243]' : 'text-[#78716C]'}
                      >
                        {EVENT_STATUS_LABELS[ev.status]}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-[#57534E]">
                      {ev.capacity}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleCopyEventUrl(ev)}
                        className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#8C4A1D] hover:bg-[#F3EFE8] rounded transition-colors cursor-pointer"
                        aria-label={`Sao chép liên kết ${ev.title}`}
                        title="Sao chép liên kết chia sẻ"
                      >
                        {copiedId === ev.id ? (
                          <Check className="w-4 h-4 text-[#285243]" />
                        ) : (
                          <Link2 className="w-4 h-4" />
                        )}
                      </button>
                      <a
                        href={`/${encodeURIComponent(ev.slug)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#F3EFE8] rounded transition-colors ml-1"
                        aria-label={`Mở trang ${ev.title}`}
                        title="Mở trang Phật sự"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => openEdit(ev)}
                        className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#F3EFE8] rounded transition-colors cursor-pointer ml-1"
                        aria-label={`Sửa ${ev.title}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ev)}
                        className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#A12C24] hover:bg-[#A12C24]/10 rounded transition-colors cursor-pointer ml-1"
                        aria-label={`Xóa ${ev.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {(creating || editing) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B18]/50 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white border border-[#E4DDD2] rounded-lg shadow-xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-[#E4DDD2]">
              <h3 className="font-serif text-xl font-semibold text-[#1E1B18]">
                {editing ? 'Chỉnh sửa Phật sự' : 'Thêm Phật sự mới'}
              </h3>
              <button
                type="button"
                onClick={closeEditor}
                className="w-9 h-9 inline-flex items-center justify-center text-[#57534E] hover:bg-[#F3EFE8] rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Tên Phật sự / Khóa tu *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Đường dẫn trang riêng (để trống sẽ tự tạo theo tên Phật sự)
                </label>
                <input
                  type="text"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  placeholder="VD: khoa-tu-mot-ngay-an-lac-thang-chap"
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Phân loại
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  >
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Ngày dương lịch *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.solarDate}
                    onChange={(e) => handleSolarDateChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-medium text-[#57534E]">
                      Ngày âm lịch *
                    </label>
                    <button
                      type="button"
                      onClick={applyComputedLunar}
                      disabled={!computedLunarDate}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8C4A1D] hover:text-[#6E3915] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      title="Tính lại ngày âm lịch theo dương lịch Việt Nam (UTC+7)"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Tính tự động
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={form.lunarDate}
                    onChange={(e) => handleLunarDateChange(e.target.value)}
                    placeholder="VD: 14 tháng Chạp, Bính Ngọ"
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 -mt-2 text-[11px] text-[#78716C]">
                <span>
                  {lunarMode === 'auto'
                    ? 'Đang tự động quy đổi từ Dương lịch (Âm lịch Việt Nam, UTC+7).'
                    : 'Đang nhập tay — bạn có thể tự do chỉnh sửa ngày âm lịch.'}
                </span>
                {lunarMode === 'manual' &&
                  computedLunarDate &&
                  computedLunarDate !== form.lunarDate.trim() && (
                    <button
                      type="button"
                      onClick={applyComputedLunar}
                      className="font-medium text-[#8C4A1D] hover:underline cursor-pointer"
                    >
                      Gợi ý chuẩn: {computedLunarDate}
                    </button>
                  )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Giờ tổ chức *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.timeRange}
                    onChange={(e) => setForm({ ...form, timeRange: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Số lượng dự kiến
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    required
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) || 50 })}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Trạng thái
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as EventStatus })}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  >
                    <option value="upcoming">Sắp diễn ra</option>
                    <option value="completed">Đã hoàn mãn</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Địa điểm *
                </label>
                <input
                  type="text"
                  required
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Tóm tắt ngắn *
                </label>
                <RichTextEditor
                  key={`event-summary-${editing?.id ?? 'new'}`}
                  mode="compact"
                  value={form.summary}
                  onChange={(html) => setForm((prev) => ({ ...prev, summary: html }))}
                  placeholder="Tóm tắt ngắn gọn nội dung Phật sự / khóa tu..."
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Chương trình chi tiết *
                </label>
                <RichTextEditor
                  key={`event-desc-${editing?.id ?? 'new'}`}
                  mode="full"
                  value={form.description}
                  onChange={(html) => setForm((prev) => ({ ...prev, description: html }))}
                  media={media}
                  placeholder="Soạn thảo thời khóa, chương trình chi tiết, lưu ý cho Phật tử..."
                  minHeightClass="min-h-[260px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Ảnh minh họa (URL hoặc chọn từ Thư viện)
                </label>
                <input
                  type="text"
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                />
                {media.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setForm({ ...form, imageUrl: e.target.value });
                    }}
                    className="mt-2 w-full px-3 py-1.5 text-xs bg-white border border-[#E4DDD2] rounded text-[#57534E]"
                  >
                    <option value="">Chọn nhanh ảnh từ thư viện...</option>
                    {media.map((m) => (
                      <option key={m.id} value={m.url}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-[#1E1B18] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.allowRegistration}
                  onChange={(e) => setForm({ ...form, allowRegistration: e.target.checked })}
                  className="w-4 h-4 accent-[#8C4A1D]"
                />
                Mở biểu mẫu đăng ký tham dự trực tuyến
              </label>

              {error && (
                <p className="text-sm text-[#A12C24]" role="alert">
                  {error}
                </p>
              )}
            </div>

            <div className="sticky bottom-0 px-6 py-4 bg-[#FAF8F4] border-t border-[#E4DDD2] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={closeEditor}
                className="px-4 py-2 text-sm text-[#57534E] hover:text-[#1E1B18] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
              >
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Tạo Phật sự'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
