import { useEffect, useMemo, useState, type FormEvent, type MouseEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Link2, Share2 } from 'lucide-react';
import type { SiteSettings, TempleEvent } from '../../types.ts';
import { api } from '../../lib/api.ts';
import { EVENT_STATUS_LABELS, formatDayMonth, formatVietnameseDate } from '../../lib/format.ts';
import { SafeImage } from '../SafeImage.tsx';
import { Navbar } from './Navbar.tsx';

interface EventPageProps {
  event: TempleEvent;
  allEvents: TempleEvent[];
  settings: SiteSettings;
  onNavigateHome: (sectionId?: string) => void;
  onOpenEvent: (slug: string) => void;
  onOpenAdmin: () => void;
}

function isPlainLeftClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0;
}

export function EventPage({
  event,
  allEvents,
  settings,
  onNavigateHome,
  onOpenEvent,
  onOpenAdmin,
}: EventPageProps) {
  const [copied, setCopied] = useState(false);
  const [readProgress, setReadProgress] = useState(0);

  // Registration form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [attendees, setAttendees] = useState(1);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    setCopied(false);
    setReadProgress(0);
    setError(null);
    setSuccessMessage(null);
    setFullName('');
    setPhone('');
    setAttendees(1);
    setNote('');
    window.scrollTo({ top: 0 });
  }, [event.slug]);

  useEffect(() => {
    const onScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0) {
        setReadProgress(0);
        return;
      }
      setReadProgress(Math.min(1, Math.max(0, window.scrollY / scrollable)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [event.slug]);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/${encodeURIComponent(event.slug)}`;
  }, [event.slug]);

  const otherEvents = useMemo(() => {
    const others = allEvents.filter((e) => e.id !== event.id);
    const upcoming = others.filter((e) => e.status === 'upcoming');
    const rest = others.filter((e) => e.status !== 'upcoming');
    return [...upcoming, ...rest].slice(0, 3);
  }, [allEvents, event.id]);

  const lines = useMemo(
    () =>
      event.description
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    [event.description],
  );

  async function handleCopyLink() {
    if (!shareUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement('textarea');
        input.value = shareUrl;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard permission errors silently
    }
  }

  async function handleNativeShare() {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: event.title,
        text: `${formatVietnameseDate(event.solarDate)} (${event.lunarDate}) · ${event.timeRange} · ${event.location}`,
        url: shareUrl,
      });
    } catch {
      // User cancelled share sheet
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.registerEvent({
        eventId: event.id,
        fullName: fullName.trim(),
        phone: phone.trim(),
        attendees: Number(attendees),
        note: note.trim(),
      });
      setSuccessMessage(res.message);
      setFullName('');
      setPhone('');
      setAttendees(1);
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi đăng ký. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  const facebookShareHref = shareUrl
    ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`
    : '#';

  function handleEventClick(e: MouseEvent<HTMLAnchorElement>, slug: string) {
    if (isPlainLeftClick(e)) {
      e.preventDefault();
      onOpenEvent(slug);
    }
  }

  function handleHomeLinkClick(e: MouseEvent<HTMLAnchorElement>, sectionId?: string) {
    if (isPlainLeftClick(e)) {
      e.preventDefault();
      onNavigateHome(sectionId);
    }
  }

  return (
    <div id="dau-trang" className="min-h-screen bg-[#FAF8F4] text-[#1E1B18] flex flex-col">
      <Navbar
        templeName={settings.templeName}
        onOpenAdmin={onOpenAdmin}
        onNavigateHome={onNavigateHome}
      />

      {/* Subtle reading progress hairline */}
      <div className="sticky top-16 z-30 h-[2px] w-full bg-[#E4DDD2]/60 overflow-hidden" aria-hidden="true">
        <div
          className="h-full bg-[#8C4A1D] origin-left transition-transform duration-100"
          style={{ transform: `scaleX(${readProgress})` }}
        />
      </div>

      <main className="flex-1">
        <article className="max-w-4xl mx-auto px-6 pt-10 pb-16 sm:pt-14 sm:pb-20">
          {/* Breadcrumb & Back link */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#E4DDD2]">
            <a
              href="/#phat-su"
              onClick={(e) => handleHomeLinkClick(e, 'phat-su')}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#57534E] hover:text-[#8C4A1D] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Quay lại Lịch Phật sự
            </a>
            <nav
              aria-label="Vị trí trang"
              className="flex items-center gap-2 text-xs text-[#78716C] truncate"
            >
              <a
                href="/"
                onClick={(e) => handleHomeLinkClick(e)}
                className="hover:text-[#1E1B18] transition-colors"
              >
                Trang chủ
              </a>
              <span aria-hidden="true">/</span>
              <a
                href="/#phat-su"
                onClick={(e) => handleHomeLinkClick(e, 'phat-su')}
                className="hover:text-[#1E1B18] transition-colors"
              >
                Phật sự
              </a>
              <span aria-hidden="true">/</span>
              <span className="text-[#8C4A1D] font-medium truncate">{event.category}</span>
            </nav>
          </div>

          {/* Editorial Header */}
          <header className="mt-8 sm:mt-10 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#78716C]">
              <span className="font-medium text-[#8C4A1D]">{event.category}</span>
              <span aria-hidden="true">·</span>
              <span className={event.status === 'upcoming' ? 'text-[#285243] font-medium' : 'text-[#78716C]'}>
                {EVENT_STATUS_LABELS[event.status]}
              </span>
            </div>

            <h1 className="mt-4 font-serif text-3xl sm:text-5xl font-semibold text-[#1E1B18] leading-[1.18] text-balance">
              {event.title}
            </h1>

            <p className="mt-5 text-base sm:text-lg text-[#57534E] leading-relaxed">
              {event.summary}
            </p>

            {/* Share toolbar */}
            <div className="mt-7 pt-5 border-t border-[#E4DDD2] flex flex-wrap items-center justify-between gap-4">
              {event.allowRegistration && event.status === 'upcoming' ? (
                <a
                  href="#dang-ky-tham-du"
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Đăng ký tham dự
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="text-xs text-[#78716C]">
                  {event.status === 'completed' ? 'Phật sự đã hoàn mãn' : 'Thông tin lịch Phật sự'}
                </span>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1E1B18] bg-[#F3EFE8] hover:bg-[#E4DDD2] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#285243]" />
                      Đã sao chép liên kết
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5 text-[#8C4A1D]" />
                      Sao chép liên kết
                    </>
                  )}
                </button>
                <a
                  href={facebookShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#57534E] hover:text-[#1E1B18] border border-[#E4DDD2] hover:border-[#8C4A1D]/50 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Chia sẻ Facebook
                </a>
                {canNativeShare && (
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Chia sẻ
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Operational Schedule Definition Grid */}
          <dl className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 py-6 border-y border-[#E4DDD2] text-sm">
            <div>
              <dt className="text-xs text-[#78716C]">Ngày tổ chức</dt>
              <dd className="mt-1.5 font-medium text-[#1E1B18] tabular-nums">
                {formatVietnameseDate(event.solarDate)}
              </dd>
              <dd className="mt-0.5 text-xs text-[#8C4A1D]">{event.lunarDate}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Thời gian</dt>
              <dd className="mt-1.5 font-medium text-[#1E1B18] tabular-nums">{event.timeRange}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Địa điểm</dt>
              <dd className="mt-1.5 font-medium text-[#1E1B18]">{event.location}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Quy mô dự kiến</dt>
              <dd className="mt-1.5 font-medium text-[#1E1B18] tabular-nums">
                {event.capacity} Phật tử
              </dd>
            </div>
          </dl>

          {/* Cover Image */}
          {event.imageUrl && (
            <div className="mt-10 overflow-hidden rounded-lg bg-[#EFEAE2] aspect-[16/9]">
              <SafeImage
                src={event.imageUrl}
                alt={event.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          {/* Detailed Program */}
          <div className="mt-10 max-w-2xl mx-auto space-y-3.5 text-[16px] leading-[1.85] text-[#2B2723]">
            {lines.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
          </div>

          {/* Inline Registration Form */}
          {event.allowRegistration && event.status === 'upcoming' && (
            <section
              id="dang-ky-tham-du"
              className="mt-14 pt-10 border-t border-[#E4DDD2] max-w-2xl mx-auto scroll-mt-24"
            >
              <p className="text-xs font-medium text-[#8C4A1D]">Tham dự Phật sự</p>
              <h2 className="mt-2 font-serif text-2xl sm:text-3xl font-semibold text-[#1E1B18]">
                Đăng ký tham dự
              </h2>
              <p className="mt-2 text-sm text-[#57534E] leading-relaxed">
                Quý Phật tử vui lòng để lại thông tin để Ban Tổ Chức chu đáo chuẩn bị chỗ ngồi và cơm chay.
              </p>

              {successMessage ? (
                <div className="mt-6 p-5 bg-[#285243]/8 border border-[#285243]/25 rounded-md flex items-start gap-3 text-sm text-[#285243]">
                  <Check className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium leading-relaxed">{successMessage}</p>
                    <button
                      type="button"
                      onClick={() => setSuccessMessage(null)}
                      className="mt-3 text-xs font-medium underline underline-offset-2 cursor-pointer"
                    >
                      Đăng ký thêm cho người thân
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="event-reg-name" className="block text-xs font-medium text-[#57534E] mb-1.5">
                        Họ và tên *
                      </label>
                      <input
                        id="event-reg-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ví dụ: Nguyễn Minh Tâm"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:border-[#8C4A1D] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="event-reg-phone" className="block text-xs font-medium text-[#57534E] mb-1.5">
                        Số điện thoại *
                      </label>
                      <input
                        id="event-reg-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Ví dụ: 0908 123 456"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4DDD2] rounded-md text-[#1E1B18] tabular-nums focus:border-[#8C4A1D] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="event-reg-attendees" className="block text-xs font-medium text-[#57534E] mb-1.5">
                        Số người tham dự
                      </label>
                      <input
                        id="event-reg-attendees"
                        type="number"
                        min={1}
                        max={50}
                        required
                        value={attendees}
                        onChange={(e) => setAttendees(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4DDD2] rounded-md text-[#1E1B18] tabular-nums focus:border-[#8C4A1D] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="event-reg-note" className="block text-xs font-medium text-[#57534E] mb-1.5">
                        Ghi chú thêm (nếu có)
                      </label>
                      <input
                        id="event-reg-note"
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Đi cùng người lớn tuổi, đăng ký công quả..."
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:border-[#8C4A1D] focus:outline-none"
                      />
                    </div>
                  </div>
                  {error && (
                    <p className="text-sm text-[#A12C24]" role="alert">
                      {error}
                    </p>
                  )}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 py-2.5 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                    >
                      {submitting ? 'Đang gửi...' : 'Xác nhận đăng ký'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Bottom Share & Return Bar */}
          <div className="mt-14 pt-8 border-t border-[#E4DDD2] max-w-2xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <a
              href="/#phat-su"
              onClick={(e) => handleHomeLinkClick(e, 'phat-su')}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#8C4A1D] hover:text-[#6E3915] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Xem tất cả lịch Phật sự
            </a>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Đã chép đường dẫn Phật sự
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    Chép liên kết chia sẻ
                  </>
                )}
              </button>
              <a
                href={facebookShareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#1E1B18] border border-[#D8CFC2] hover:bg-[#F3EFE8] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Facebook
              </a>
            </div>
          </div>
        </article>

        {/* Other Temple Events */}
        {otherEvents.length > 0 && (
          <section className="bg-[#F3EFE8] border-t border-[#E4DDD2]">
            <div className="max-w-6xl mx-auto px-6 py-16">
              <div className="flex items-end justify-between gap-4 pb-6 border-b border-[#D8CFC2]">
                <div>
                  <p className="text-xs font-medium text-[#8C4A1D]">Lịch trình sinh hoạt</p>
                  <h2 className="mt-2 font-serif text-2xl sm:text-3xl font-semibold text-[#1E1B18]">
                    Các Phật sự & Khóa tu khác
                  </h2>
                </div>
                <a
                  href="/#phat-su"
                  onClick={(e) => handleHomeLinkClick(e, 'phat-su')}
                  className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-[#8C4A1D] hover:text-[#6E3915] whitespace-nowrap"
                >
                  Xem tất cả
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>

              <div className="mt-8 divide-y divide-[#D8CFC2]">
                {otherEvents.map((ev) => {
                  const { day, monthYear } = formatDayMonth(ev.solarDate);
                  return (
                    <a
                      key={ev.id}
                      href={`/${encodeURIComponent(ev.slug)}`}
                      onClick={(e) => handleEventClick(e, ev.slug)}
                      className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-start md:items-center group"
                    >
                      <div className="md:col-span-2">
                        <div className="font-serif text-2xl font-semibold text-[#1E1B18] tabular-nums leading-none">
                          {day}
                        </div>
                        <div className="mt-1 text-xs text-[#57534E] tabular-nums">{monthYear}</div>
                        <div className="mt-0.5 text-xs text-[#8C4A1D]">{ev.lunarDate}</div>
                      </div>
                      <div className="md:col-span-8">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                          <span className="font-medium text-[#57534E]">{ev.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{ev.timeRange}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ev.location}</span>
                        </div>
                        <h3 className="mt-1.5 font-serif text-xl font-semibold text-[#1E1B18] group-hover:text-[#8C4A1D] transition-colors">
                          {ev.title}
                        </h3>
                      </div>
                      <div className="md:col-span-2 flex md:justify-end">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8C4A1D] whitespace-nowrap">
                          Chi tiết
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </a>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E4DDD2] bg-[#FAF8F4]">
        <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-serif text-lg font-semibold text-[#1E1B18]">{settings.templeName}</p>
            <p className="mt-1 text-xs text-[#78716C]">{settings.tagline}</p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#57534E]">
            <a
              href="/#gioi-thieu"
              onClick={(e) => handleHomeLinkClick(e, 'gioi-thieu')}
              className="hover:text-[#1E1B18] transition-colors"
            >
              Giới thiệu
            </a>
            <a
              href="/#phat-su"
              onClick={(e) => handleHomeLinkClick(e, 'phat-su')}
              className="hover:text-[#1E1B18] transition-colors"
            >
              Phật sự
            </a>
            <a
              href="/#phap-thoai"
              onClick={(e) => handleHomeLinkClick(e, 'phap-thoai')}
              className="hover:text-[#1E1B18] transition-colors"
            >
              Pháp thoại
            </a>
            <a
              href="/#thu-vien"
              onClick={(e) => handleHomeLinkClick(e, 'thu-vien')}
              className="hover:text-[#1E1B18] transition-colors"
            >
              Thư viện
            </a>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-[#8C4A1D] hover:text-[#6E3915] font-medium transition-colors cursor-pointer"
            >
              Hệ thống quản trị CMS
            </button>
          </div>
        </div>
        <div className="border-t border-[#E4DDD2]/60 py-4 px-6 text-center text-xs text-[#78716C]">
          © {new Date().getFullYear()} {settings.templeName}. Giữ gìn nét bình yên giữa cuộc đời.
        </div>
      </footer>
    </div>
  );
}
