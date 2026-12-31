import { useMemo, useState, type FormEvent, type MouseEvent } from 'react';
import { ArrowRight, Check, Copy, Pencil, Search, X } from 'lucide-react';
import type {
  LifeStatus,
  MediaItem,
  PrayerType,
  PublicBootstrap,
  PublicPrayerSummary,
} from '../../types.ts';
import { api } from '../../lib/api.ts';
import {
  BUDDHIST_GROUPS,
  formatDateTime,
  formatDayMonth,
  formatVietnameseDate,
  PRAYER_TYPE_LABELS,
} from '../../lib/format.ts';
import { stripHtmlToText } from '../../lib/richText.ts';
import { RichContent } from '../RichContent.tsx';
import { SafeImage } from '../SafeImage.tsx';
import { Navbar } from './Navbar.tsx';
import { LightboxModal } from './LightboxModal.tsx';

interface PublicSiteProps {
  data: PublicBootstrap;
  onOpenArticle: (slug: string) => void;
  onOpenEvent: (slug: string) => void;
  onOpenAdmin: () => void;
  onRefreshPublic?: () => Promise<void>;
}

const CONTACT_TOPICS = [
  'Đăng ký cầu an / cầu siêu',
  'Đăng ký công quả',
  'Hỏi về khóa tu & Phật sự',
  'Liên hệ cúng dường / Từ thiện',
  'Góp ý khác',
];

export function PublicSite({ data, onOpenArticle, onOpenEvent, onOpenAdmin }: PublicSiteProps) {
  const { settings, articles, events, media } = data;

  const [eventFilter, setEventFilter] = useState<string>('Tất cả');
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);
  const [copiedBank, setCopiedBank] = useState(false);

  function handleArticleLinkClick(e: MouseEvent<HTMLAnchorElement>, slug: string) {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onOpenArticle(slug);
    }
  }

  function handleEventLinkClick(e: MouseEvent<HTMLAnchorElement>, slug: string) {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onOpenEvent(slug);
    }
  }

  // Active form tab in #lien-he
  const [formTab, setFormTab] = useState<'prayer' | 'buddhist' | 'contact'>('prayer');

  // Public prayer lookup state (search by tên trai chủ or Số đăng ký)
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupType, setLookupType] = useState<'all' | PrayerType>('all');
  const [lookupResults, setLookupResults] = useState<PublicPrayerSummary[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupNotice, setLookupNotice] = useState<string | null>(null);
  const [hasSearchedPrayer, setHasSearchedPrayer] = useState(false);
  const [copiedRegCode, setCopiedRegCode] = useState(false);

  // Self-service prayer edit modal state
  const [editingPrayer, setEditingPrayer] = useState<PublicPrayerSummary | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRequester, setEditRequester] = useState('');
  const [editNames, setEditNames] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState(CONTACT_TOPICS[0]);
  const [contactMessage, setContactMessage] = useState('');
  const [sendingContact, setSendingContact] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSuccess, setContactSuccess] = useState<string | null>(null);

  // Prayer registration state (Cầu an / Cầu siêu)
  const [prayerType, setPrayerType] = useState<PrayerType>('cau_an');
  const [prayerRequester, setPrayerRequester] = useState('');
  const [prayerPhone, setPrayerPhone] = useState('');
  const [prayerAddress, setPrayerAddress] = useState('');
  const [prayerNames, setPrayerNames] = useState('');
  const [prayerNote, setPrayerNote] = useState('');
  const [prayerIsPublic, setPrayerIsPublic] = useState(false);
  const [sendingPrayer, setSendingPrayer] = useState(false);
  const [prayerError, setPrayerError] = useState<string | null>(null);
  const [prayerSuccess, setPrayerSuccess] = useState<{
    message: string;
    registrationCode: string;
  } | null>(null);

  // Refuge registration state (Đăng ký Quy y — chưa quy y chưa phải Phật tử)
  const [bdFullName, setBdFullName] = useState('');
  const [bdPhone, setBdPhone] = useState('');
  const [bdEmail, setBdEmail] = useState('');
  const [bdBirthYear, setBdBirthYear] = useState('');
  const [bdAddress, setBdAddress] = useState('');
  const [bdGroup, setBdGroup] = useState(BUDDHIST_GROUPS[0]);
  const [bdLifeStatus, setBdLifeStatus] = useState<LifeStatus>('living');
  const [bdDeathLunarDate, setBdDeathLunarDate] = useState('');
  const [bdNote, setBdNote] = useState('');
  const [sendingBd, setSendingBd] = useState(false);
  const [bdError, setBdError] = useState<string | null>(null);
  const [bdSuccess, setBdSuccess] = useState<string | null>(null);

  const hasBankInfo = Boolean(
    settings.bankAccountNumber.trim() || settings.bankName.trim() || settings.bankAccountName.trim(),
  );

  const eventCategories = useMemo(() => {
    const unique = Array.from(new Set(events.map((e) => e.category)));
    return ['Tất cả', ...unique];
  }, [events]);

  const filteredEvents = useMemo(() => {
    if (eventFilter === 'Tất cả') return events;
    return events.filter((e) => e.category === eventFilter);
  }, [events, eventFilter]);

  const leadArticle = useMemo(
    () => articles.find((a) => a.featured) ?? articles[0] ?? null,
    [articles],
  );
  const secondaryArticles = useMemo(
    () => articles.filter((a) => a.id !== leadArticle?.id).slice(0, 3),
    [articles, leadArticle],
  );
  const archiveArticles = useMemo(
    () => articles.filter((a) => a.id !== leadArticle?.id).slice(3),
    [articles, leadArticle],
  );

  async function handleCopyAccount() {
    try {
      await navigator.clipboard.writeText(settings.bankAccountNumber.replace(/\s+/g, ''));
      setCopiedBank(true);
      window.setTimeout(() => setCopiedBank(false), 2200);
    } catch {
      // Fallback ignored silently if clipboard blocked
    }
  }

  async function handleContactSubmit(e: FormEvent) {
    e.preventDefault();
    setSendingContact(true);
    setContactError(null);
    setContactSuccess(null);
    try {
      const res = await api.sendContactMessage({
        fullName: contactName.trim(),
        phone: contactPhone.trim(),
        email: contactEmail.trim(),
        topic: contactTopic,
        message: contactMessage.trim(),
      });
      setContactSuccess(res.message);
      setContactName('');
      setContactPhone('');
      setContactEmail('');
      setContactMessage('');
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Không thể gửi lời nhắn. Vui lòng thử lại.');
    } finally {
      setSendingContact(false);
    }
  }

  async function runPrayerLookup(query: string, type: 'all' | PrayerType) {
    const trimmed = query.trim();
    const isNumericSuffix = /^-?0*[1-9]\d*$/.test(trimmed);
    if (!isNumericSuffix && trimmed.length < 2) {
      setLookupError(
        'Vui lòng nhập tối thiểu 2 ký tự (tên trai chủ hoặc mã sớ), hoặc nhập phần số phía sau (VD: 1).',
      );
      setHasSearchedPrayer(false);
      setLookupResults([]);
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    setLookupNotice(null);
    try {
      const res = await api.lookupPrayers(trimmed, type);
      setLookupResults(res.results);
      setHasSearchedPrayer(true);
    } catch (err) {
      setLookupError(
        err instanceof Error ? err.message : 'Không thể tra cứu lúc này. Vui lòng thử lại.',
      );
      setLookupResults([]);
      setHasSearchedPrayer(false);
    } finally {
      setLookupLoading(false);
    }
  }

  async function handlePrayerLookupSubmit(e: FormEvent) {
    e.preventDefault();
    await runPrayerLookup(lookupQuery, lookupType);
  }

  function openEditPrayer(p: PublicPrayerSummary) {
    setEditingPrayer(p);
    setEditCode(p.registrationCode);
    setEditPhone('');
    setEditRequester(p.requesterName);
    setEditNames(p.namesList);
    setEditIsPublic(p.isPublic);
    setEditError(null);
  }

  function closeEditPrayer() {
    setEditingPrayer(null);
    setEditError(null);
  }

  async function handlePublicPrayerEditSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editingPrayer) return;
    setEditSaving(true);
    setEditError(null);
    try {
      const res = await api.updatePublicPrayer(editingPrayer.id, {
        registrationCode: editCode.trim().toUpperCase(),
        phone: editPhone.trim(),
        requesterName: editRequester.trim(),
        namesList: editNames.trim(),
        isPublic: editIsPublic,
      });
      setLookupResults((prev) =>
        prev.map((item) => (item.id === res.prayer.id ? res.prayer : item)),
      );
      setLookupNotice(res.message);
      setEditingPrayer(null);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Không thể cập nhật danh sách. Vui lòng thử lại.',
      );
    } finally {
      setEditSaving(false);
    }
  }

  async function handleCopyRegCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedRegCode(true);
      window.setTimeout(() => setCopiedRegCode(false), 2200);
    } catch {
      // ignore if clipboard blocked
    }
  }

  async function handlePrayerSubmit(e: FormEvent) {
    e.preventDefault();
    setSendingPrayer(true);
    setPrayerError(null);
    setPrayerSuccess(null);
    try {
      const res = await api.submitPrayerRequest({
        type: prayerType,
        requesterName: prayerRequester.trim(),
        phone: prayerPhone.trim(),
        address: prayerAddress.trim(),
        namesList: prayerNames.trim(),
        note: prayerNote.trim(),
        isPublic: prayerIsPublic,
      });
      setPrayerSuccess({
        message: res.message,
        registrationCode: res.registrationCode,
      });
      setPrayerRequester('');
      setPrayerPhone('');
      setPrayerAddress('');
      setPrayerNames('');
      setPrayerNote('');
      setPrayerIsPublic(false);
    } catch (err) {
      setPrayerError(
        err instanceof Error ? err.message : 'Không thể gửi danh sách cầu an / cầu siêu.',
      );
    } finally {
      setSendingPrayer(false);
    }
  }

  async function handleBuddhistSubmit(e: FormEvent) {
    e.preventDefault();
    setSendingBd(true);
    setBdError(null);
    setBdSuccess(null);
    const parsedYear = bdBirthYear.trim() ? Number(bdBirthYear.trim()) : null;
    if (parsedYear !== null && (Number.isNaN(parsedYear) || parsedYear < 1900)) {
      setBdError('Năm sinh chưa hợp lệ.');
      setSendingBd(false);
      return;
    }
    if (bdLifeStatus === 'deceased' && !bdDeathLunarDate.trim()) {
      setBdError('Vui lòng nhập ngày tháng mất (Âm lịch).');
      setSendingBd(false);
      return;
    }
    try {
      const res = await api.registerBuddhist({
        fullName: bdFullName.trim(),
        phone: bdPhone.trim(),
        email: bdEmail.trim(),
        birthYear: parsedYear,
        address: bdAddress.trim(),
        groupName: bdGroup,
        hasTakenRefuge: false,
        lifeStatus: bdLifeStatus,
        deathLunarDate: bdLifeStatus === 'deceased' ? bdDeathLunarDate.trim() : '',
        note: bdNote.trim(),
      });
      setBdSuccess(res.message);
      setBdFullName('');
      setBdPhone('');
      setBdEmail('');
      setBdBirthYear('');
      setBdAddress('');
      setBdLifeStatus('living');
      setBdDeathLunarDate('');
      setBdNote('');
    } catch (err) {
      setBdError(err instanceof Error ? err.message : 'Không thể gửi đơn đăng ký Quy y.');
    } finally {
      setSendingBd(false);
    }
  }

  return (
    <div id="dau-trang" className="min-h-screen bg-[#FAF8F4] text-[#1E1B18] flex flex-col">
      <Navbar templeName={settings.templeName} onOpenAdmin={onOpenAdmin} />

      <main className="flex-1">
        {/* Section 1: Editorial Hero Split */}
        <section className="max-w-6xl mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between py-2">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#8C4A1D]">
                  {settings.heroKicker}
                </p>
                <h1 className="mt-5 font-serif text-4xl sm:text-5xl lg:text-[3.35rem] font-semibold tracking-tight leading-[1.12] text-[#1E1B18]">
                  {settings.heroHeadline}
                </h1>
                <p className="mt-6 text-[15.5px] leading-[1.75] text-[#57534E] max-w-md">
                  {settings.heroSubtitle}
                </p>
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-6">
                <a
                  href="#phat-su"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  Xem lịch Phật sự
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                </a>
                <a
                  href="#lien-he"
                  onClick={() => setFormTab('prayer')}
                  className="text-sm font-medium text-[#1E1B18] hover:text-[#8C4A1D] underline underline-offset-4 decoration-[#E4DDD2] hover:decoration-[#8C4A1D] transition-colors whitespace-nowrap shrink-0"
                >
                  Đăng ký cầu an / cầu siêu
                </a>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col">
              <div className="overflow-hidden rounded-lg bg-[#EFEAE2] aspect-[4/3] lg:aspect-auto lg:flex-1 lg:min-h-[400px]">
                <SafeImage
                  src={settings.heroImage}
                  alt={settings.templeName}
                  className="w-full h-full object-cover"
                />
              </div>
              {settings.heroCaption && (
                <p className="mt-3 text-xs font-serif italic text-[#78716C]">
                  {settings.heroCaption}
                </p>
              )}
            </div>
          </div>

          {/* Operational Utility Ribbon */}
          <dl className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 py-5 border-y border-[#E4DDD2]">
            <div>
              <dt className="text-xs text-[#78716C]">Giờ mở cửa</dt>
              <dd className="mt-1 text-sm font-medium text-[#1E1B18] tabular-nums">
                {settings.openingHours}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Thời khóa định kỳ</dt>
              <dd className="mt-1 text-sm font-medium text-[#1E1B18]">
                {settings.lunarScheduleNote}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Địa chỉ</dt>
              <dd className="mt-1 text-sm font-medium text-[#1E1B18] leading-snug">
                {settings.address}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Liên hệ</dt>
              <dd className="mt-1 text-sm font-medium text-[#1E1B18] tabular-nums">
                {settings.phone.trim() ? (
                  settings.phone
                ) : (
                  <a href="#lien-he" className="text-[#8C4A1D] hover:underline">
                    Gửi lời nhắn &amp; sớ trực tuyến
                  </a>
                )}
              </dd>
            </div>
          </dl>
        </section>

        {/* Section 2: Giới thiệu & Lịch sử */}
        <section id="gioi-thieu" className="max-w-6xl mx-auto px-6 py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
            <div className="lg:col-span-5 flex flex-col">
              <div className="overflow-hidden rounded-lg bg-[#EFEAE2] aspect-[4/3] lg:aspect-auto lg:flex-1">
                <SafeImage
                  src={settings.aboutImage}
                  alt={settings.aboutCaption || settings.templeName}
                  className="w-full h-full object-cover"
                />
              </div>
              {settings.aboutCaption && (
                <p className="mt-3 text-xs font-serif italic text-[#78716C]">
                  {settings.aboutCaption}
                </p>
              )}
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-[#8C4A1D]">Giới thiệu & Lịch sử</p>
                <h2 className="mt-3 font-serif text-3xl sm:text-4xl font-semibold leading-tight text-[#1E1B18]">
                  {settings.aboutTitle}
                </h2>
                <div className="mt-6 space-y-4 text-[15.5px] leading-[1.8] text-[#57534E] max-w-prose">
                  {settings.aboutParagraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              </div>

              {/* Subtle pull quote using hairline top/bottom instead of thick left border */}
              <blockquote className="mt-10 py-6 border-y border-[#E4DDD2]">
                <p className="font-serif italic text-xl sm:text-2xl text-[#1E1B18] leading-relaxed">
                  “{settings.quoteText}”
                </p>
                <footer className="mt-3 text-xs text-[#78716C]">
                  — {settings.quoteAuthor}
                </footer>
              </blockquote>
            </div>
          </div>

          {/* 3 editorial pillars separated by hairline top border */}
          <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-10 pt-10 border-t border-[#E4DDD2]">
            <div>
              <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">
                01. Tu học chánh niệm
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#57534E]">
                Duy trì các thời khóa tụng kinh, tọa thiền và khóa tu Một Ngày An Lạc giúp Phật tử nuôi dưỡng sự bình an giữa đời thường.
              </p>
            </div>
            <div>
              <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">
                02. Phụng sự cộng đồng
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#57534E]">
                Kết nối tấm lòng thiện nguyện qua chương trình bếp cơm từ thiện, trao quà cho người cao tuổi và học bổng cho học sinh vượt khó.
              </p>
            </div>
            <div>
              <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">
                03. Gìn giữ nếp xưa
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#57534E]">
                Bảo tồn nét kiến trúc truyền thống, lễ hội văn hóa Phật giáo Việt Nam và tinh thần hiếu đạo trong mỗi gia đình.
              </p>
            </div>
          </div>
        </section>

        {/* Section 3: Lịch Phật sự & Khóa tu */}
        <section id="phat-su" className="bg-[#F3EFE8] border-y border-[#E4DDD2]">
          <div className="max-w-6xl mx-auto px-6 py-20 lg:py-24">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#D8CFC2]">
              <div>
                <p className="text-xs font-medium text-[#8C4A1D]">Lịch trình sinh hoạt</p>
                <h2 className="mt-3 font-serif text-3xl sm:text-4xl font-semibold text-[#1E1B18]">
                  Phật sự & Khóa tu sắp tới
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#FAF8F4] border border-[#E4DDD2] rounded-md self-start md:self-auto">
                {eventCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setEventFilter(cat)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      eventFilter === cat
                        ? 'bg-[#8C4A1D] text-white'
                        : 'text-[#57534E] hover:text-[#1E1B18]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredEvents.length === 0 ? (
              <p className="py-12 text-center text-sm text-[#78716C]">
                Hiện chưa có Phật sự nào trong mục này.
              </p>
            ) : (
              <div className="divide-y divide-[#D8CFC2]">
                {filteredEvents.map((ev) => {
                  const { day, monthYear } = formatDayMonth(ev.solarDate);
                  return (
                    <article
                      key={ev.id}
                      className="py-7 grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-8 items-start md:items-center"
                    >
                      <div className="md:col-span-2">
                        <div className="font-serif text-3xl font-semibold text-[#1E1B18] tabular-nums leading-none">
                          {day}
                        </div>
                        <div className="mt-1.5 text-xs text-[#57534E] tabular-nums">{monthYear}</div>
                        <div className="mt-0.5 text-xs text-[#8C4A1D]">{ev.lunarDate}</div>
                      </div>

                      <div className="md:col-span-7">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                          <span className="font-medium text-[#57534E]">{ev.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{ev.timeRange}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ev.location}</span>
                        </div>
                        <h3 className="mt-2 font-serif text-2xl font-semibold text-[#1E1B18]">
                          <a
                            href={`/${encodeURIComponent(ev.slug)}`}
                            onClick={(e) => handleEventLinkClick(e, ev.slug)}
                            className="text-left hover:text-[#8C4A1D] transition-colors"
                          >
                            {ev.title}
                          </a>
                        </h3>
                        <RichContent
                          content={ev.summary}
                          mode="compact"
                          className="mt-2 text-sm leading-relaxed text-[#57534E] max-w-2xl"
                        />
                      </div>

                      <div className="md:col-span-3 flex md:justify-end">
                        <a
                          href={`/${encodeURIComponent(ev.slug)}`}
                          onClick={(e) => handleEventLinkClick(e, ev.slug)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#1E1B18] bg-[#FAF8F4] hover:bg-[#8C4A1D] hover:text-white border border-[#D8CFC2] hover:border-[#8C4A1D] rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          {ev.allowRegistration && ev.status === 'upcoming'
                            ? 'Xem & Đăng ký'
                            : 'Xem chi tiết'}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Section 4: Pháp thoại & Tin tức (3-Tier Editorial Layout) */}
        <section id="phap-thoai" className="max-w-6xl mx-auto px-6 py-20 lg:py-24">
          <div className="pb-8 border-b border-[#E4DDD2]">
            <p className="text-xs font-medium text-[#8C4A1D]">Chia sẻ & Sinh hoạt</p>
            <h2 className="mt-3 font-serif text-3xl sm:text-4xl font-semibold text-[#1E1B18]">
              Pháp thoại & Tin tức nhà chùa
            </h2>
          </div>

          {articles.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#78716C]">
              Chưa có bài viết nào được xuất bản.
            </p>
          ) : (
            <div className="mt-10 space-y-12">
              {/* Tier 1: Lead Featured Story */}
              {leadArticle && (
                <article>
                  <a
                    href={`/${encodeURIComponent(leadArticle.slug)}`}
                    onClick={(e) => handleArticleLinkClick(e, leadArticle.slug)}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch group"
                  >
                    <div className="lg:col-span-7 overflow-hidden rounded-lg bg-[#EFEAE2] aspect-[16/10] lg:aspect-auto lg:min-h-[340px]">
                      <SafeImage
                        src={leadArticle.imageUrl}
                        alt={leadArticle.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    </div>
                    <div className="lg:col-span-5 flex flex-col justify-between py-1">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                          <span className="font-medium text-[#8C4A1D]">{leadArticle.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatVietnameseDate(leadArticle.publishedAt)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{leadArticle.readingTime} phút đọc</span>
                        </div>
                        <h3 className="mt-3 font-serif text-3xl font-semibold leading-snug text-[#1E1B18] group-hover:text-[#8C4A1D] transition-colors">
                          {leadArticle.title}
                        </h3>
                        <p className="mt-4 text-[15px] leading-relaxed text-[#57534E]">
                          {stripHtmlToText(leadArticle.excerpt)}
                        </p>
                      </div>
                      <div className="mt-6 flex items-center justify-between pt-4 border-t border-[#E4DDD2] text-sm">
                        <span className="text-[#57534E]">{leadArticle.author}</span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#8C4A1D]">
                          Đọc bài
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      </div>
                    </div>
                  </a>
                </article>
              )}

              {/* Tier 2: Secondary Features */}
              {secondaryArticles.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-10 border-t border-[#E4DDD2]">
                  {secondaryArticles.map((art) => (
                    <article key={art.id} className="h-full">
                      <a
                        href={`/${encodeURIComponent(art.slug)}`}
                        onClick={(e) => handleArticleLinkClick(e, art.slug)}
                        className="flex flex-col h-full group"
                      >
                        <div className="overflow-hidden rounded-md bg-[#EFEAE2] aspect-[4/3]">
                          <SafeImage
                            src={art.imageUrl}
                            alt={art.title}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        </div>
                        <div className="mt-4 flex items-center gap-2 text-xs text-[#78716C]">
                          <span className="font-medium text-[#57534E]">{art.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatVietnameseDate(art.publishedAt)}</span>
                        </div>
                        <h3 className="mt-2 font-serif text-xl font-semibold leading-snug text-[#1E1B18] group-hover:text-[#8C4A1D] transition-colors">
                          {art.title}
                        </h3>
                        <p className="mt-2.5 text-sm leading-relaxed text-[#57534E] flex-1">
                          {stripHtmlToText(art.excerpt)}
                        </p>
                        <p className="mt-4 text-xs text-[#78716C]">{art.author}</p>
                      </a>
                    </article>
                  ))}
                </div>
              )}

              {/* Tier 3: Compact Archive Rows */}
              {archiveArticles.length > 0 && (
                <div className="pt-8 border-t border-[#E4DDD2] divide-y divide-[#E4DDD2]">
                  {archiveArticles.map((art) => (
                    <a
                      key={art.id}
                      href={`/${encodeURIComponent(art.slug)}`}
                      onClick={(e) => handleArticleLinkClick(e, art.slug)}
                      className="w-full py-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-left hover:bg-[#F3EFE8]/60 px-2 -mx-2 rounded transition-colors group"
                    >
                      <span className="font-serif text-lg text-[#1E1B18] group-hover:text-[#8C4A1D] font-medium transition-colors">
                        {art.title}
                      </span>
                      <span className="text-xs text-[#78716C] whitespace-nowrap shrink-0 tabular-nums">
                        {art.category} · {formatVietnameseDate(art.publishedAt)} · {art.readingTime} phút
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Section 5: Thư viện hình ảnh */}
        <section id="thu-vien" className="bg-[#F3EFE8] border-y border-[#E4DDD2]">
          <div className="max-w-6xl mx-auto px-6 py-20 lg:py-24">
            <div className="pb-8 border-b border-[#D8CFC2]">
              <p className="text-xs font-medium text-[#8C4A1D]">Không gian & Khoảnh khắc</p>
              <h2 className="mt-3 font-serif text-3xl sm:text-4xl font-semibold text-[#1E1B18]">
                Thư viện hình ảnh
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {media.map((item) => (
                <figure
                  key={item.id}
                  onClick={() => setSelectedMedia(item)}
                  className="cursor-pointer group"
                >
                  <div className="overflow-hidden rounded-md bg-[#E8E2D7] aspect-[4/3]">
                    <SafeImage
                      src={item.url}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <figcaption className="mt-3 flex items-baseline justify-between gap-3">
                    <span className="font-serif text-base font-medium text-[#1E1B18] group-hover:text-[#8C4A1D] transition-colors truncate">
                      {item.title}
                    </span>
                    <span className="text-xs text-[#78716C] whitespace-nowrap shrink-0">
                      {item.category}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Section 6: Công đức (ẩn nếu trống), Đăng ký Phật tử, Cầu an/Cầu siêu & Liên hệ */}
        <section id="lien-he" className="max-w-6xl mx-auto px-6 py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16">
            {/* Left column: Contact & conditional Offering info */}
            <div className="lg:col-span-5 space-y-10">
              <div>
                <p className="text-xs font-medium text-[#8C4A1D]">Kết nối thiện duyên</p>
                <h2 className="mt-3 font-serif text-3xl sm:text-4xl font-semibold text-[#1E1B18]">
                  {hasBankInfo ? 'Liên hệ & Phát tâm công đức' : 'Liên hệ & Đăng ký Phật sự'}
                </h2>
                <p className="mt-4 text-[15px] leading-relaxed text-[#57534E]">
                  Quý vị có thể gửi sớ cầu an/cầu siêu, đăng ký Quy y Tam Bảo hoặc gửi lời nhắn đến nhà chùa qua biểu mẫu bên cạnh.
                </p>

                <dl className="mt-6 space-y-4 text-sm border-t border-[#E4DDD2] pt-6">
                  <div>
                    <dt className="text-xs text-[#78716C]">Địa chỉ chùa</dt>
                    <dd className="mt-1 font-medium text-[#1E1B18] leading-relaxed">
                      {settings.address}
                    </dd>
                  </div>
                  {settings.phone.trim() && (
                    <div>
                      <dt className="text-xs text-[#78716C]">Điện thoại văn phòng</dt>
                      <dd className="mt-1 font-medium text-[#1E1B18] tabular-nums">
                        {settings.phone}
                      </dd>
                    </div>
                  )}
                  {settings.email.trim() && (
                    <div>
                      <dt className="text-xs text-[#78716C]">Thư điện tử</dt>
                      <dd className="mt-1 font-medium text-[#1E1B18]">{settings.email}</dd>
                    </div>
                  )}
                </dl>
              </div>

              {hasBankInfo && (
                <div className="pt-8 border-t border-[#E4DDD2]">
                  <h3 className="font-serif text-xl font-semibold text-[#1E1B18]">
                    Thông tin tài khoản cúng dường
                  </h3>
                  {settings.offeringNote.trim() && (
                    <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                      {settings.offeringNote}
                    </p>
                  )}
                  <div className="mt-5 p-5 bg-[#F3EFE8] border border-[#E4DDD2] rounded-md space-y-2.5 text-sm">
                    {settings.bankName.trim() && (
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-xs text-[#78716C]">Ngân hàng</span>
                        <span className="font-medium text-[#1E1B18] text-right">
                          {settings.bankName}
                        </span>
                      </div>
                    )}
                    {settings.bankAccountName.trim() && (
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-xs text-[#78716C]">Chủ tài khoản</span>
                        <span className="font-medium text-[#1E1B18] text-right">
                          {settings.bankAccountName}
                        </span>
                      </div>
                    )}
                    {settings.bankAccountNumber.trim() && (
                      <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#E4DDD2]">
                        <span className="text-xs text-[#78716C]">Số tài khoản</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-medium text-[#1E1B18] tabular-nums">
                            {settings.bankAccountNumber}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyAccount}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#8C4A1D] hover:bg-[#FAF8F4] rounded transition-colors cursor-pointer"
                            aria-label="Sao chép số tài khoản"
                          >
                            {copiedBank ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Đã chép
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Chép
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                    {settings.bankBranch.trim() && (
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-xs text-[#78716C]">Chi nhánh</span>
                        <span className="text-xs text-[#57534E] text-right">
                          {settings.bankBranch}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right column: Tabbed interactive forms */}
            <div className="lg:col-span-7">
              <div className="p-6 sm:p-9 bg-white border border-[#E4DDD2] rounded-lg">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3EFE8] border border-[#E4DDD2] rounded-md mb-6">
                  {(
                    [
                      { id: 'prayer', label: 'Cầu an / Cầu siêu' },
                      { id: 'buddhist', label: 'Đăng ký Quy y' },
                      { id: 'contact', label: 'Liên hệ' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setFormTab(t.id)}
                      className={`flex-1 px-3 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                        formTab === t.id
                          ? 'bg-white text-[#1E1B18] shadow-xs'
                          : 'text-[#57534E] hover:text-[#1E1B18]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Tab 1: Cầu an / Cầu siêu */}
                {formTab === 'prayer' && (
                  <div>
                    <h3 className="font-serif text-2xl font-semibold text-[#1E1B18]">
                      Ghi danh sớ Cầu an / Cầu siêu
                    </h3>
                    <p className="mt-1.5 text-sm text-[#57534E]">
                      Chư Tăng sẽ tụng niệm hồi hướng trong các thời khóa định kỳ tại chánh điện.
                    </p>

                    {prayerSuccess && (
                      <div className="mt-5 p-4 bg-[#285243]/8 border border-[#285243]/25 rounded-md space-y-2.5 text-sm text-[#285243]">
                        <div className="flex items-start gap-2.5">
                          <Check className="w-5 h-5 shrink-0 mt-0.5" />
                          <p className="font-medium leading-relaxed">{prayerSuccess.message}</p>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#285243]/20">
                          <div className="text-xs text-[#1E1B18]">
                            Số đăng ký tra cứu:{' '}
                            <span className="font-mono text-sm font-semibold text-[#8C4A1D] tracking-wide">
                              {prayerSuccess.registrationCode}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleCopyRegCode(prayerSuccess.registrationCode)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white text-[#1E1B18] border border-[#E4DDD2] hover:bg-[#FAF8F4] rounded cursor-pointer"
                            >
                              {copiedRegCode ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[#285243]" />
                                  Đã chép
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  Sao chép mã
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const code = prayerSuccess.registrationCode;
                                setLookupQuery(code);
                                setLookupType('all');
                                void runPrayerLookup(code, 'all');
                                document
                                  .getElementById('tra-cuu-so')
                                  ?.scrollIntoView({ behavior: 'smooth' });
                              }}
                              className="text-xs font-medium text-[#8C4A1D] hover:underline cursor-pointer"
                            >
                              Tra cứu ngay
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    <form onSubmit={handlePrayerSubmit} className="mt-6 space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                          Loại sớ *
                        </label>
                        <div className="flex gap-2 max-w-xs">
                          {(
                            [
                              { id: 'cau_an', label: 'Cầu an' },
                              { id: 'cau_sieu', label: 'Cầu siêu' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setPrayerType(opt.id)}
                              className={`flex-1 py-2.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                                prayerType === opt.id
                                  ? 'bg-[#8C4A1D] text-white border-[#8C4A1D]'
                                  : 'bg-[#FAF8F4] text-[#57534E] border-[#E4DDD2] hover:text-[#1E1B18]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="p-req" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Tên trai chủ / Người đại diện *
                          </label>
                          <input
                            id="p-req"
                            type="text"
                            required
                            value={prayerRequester}
                            onChange={(e) => setPrayerRequester(e.target.value)}
                            placeholder="Họ và tên trai chủ đại diện"
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="p-phone" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Số điện thoại liên hệ *
                          </label>
                          <input
                            id="p-phone"
                            type="tel"
                            required
                            value={prayerPhone}
                            onChange={(e) => setPrayerPhone(e.target.value)}
                            placeholder="Số điện thoại (chỉ lưu nội bộ)"
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="p-address" className="block text-xs font-medium text-[#57534E] mb-1.5">
                          Địa chỉ gia đình (không bắt buộc)
                        </label>
                        <input
                          id="p-address"
                          type="text"
                          value={prayerAddress}
                          onChange={(e) => setPrayerAddress(e.target.value)}
                          placeholder="Thôn/Tổ, Xã/Phường, TP. Đà Nẵng..."
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label htmlFor="p-names" className="block text-xs font-medium text-[#57534E] mb-1.5">
                          {prayerType === 'cau_an'
                            ? 'Danh sách tên người cầu an (mỗi người 1 dòng) *'
                            : 'Danh sách hương linh / Cửu huyền thất tổ (mỗi vị 1 dòng) *'}
                        </label>
                        <textarea
                          id="p-names"
                          rows={4}
                          required
                          value={prayerNames}
                          onChange={(e) => setPrayerNames(e.target.value)}
                          placeholder={
                            prayerType === 'cau_an'
                              ? 'Nguyễn Văn A (1980)\nTrần Thị B (1982)'
                              : 'Cửu huyền thất tổ họ Nguyễn\nNguyễn Văn C (mất năm 2020)'
                          }
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none resize-y"
                        />
                      </div>

                      <div>
                        <label htmlFor="p-note" className="block text-xs font-medium text-[#57534E] mb-1.5">
                          Lời nguyện / Ghi chú thêm
                        </label>
                        <input
                          id="p-note"
                          type="text"
                          value={prayerNote}
                          onChange={(e) => setPrayerNote(e.target.value)}
                          placeholder="Tâm nguyện cầu bình an, sức khỏe, siêu thoát..."
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                        />
                      </div>

                      <label className="flex items-start gap-2.5 text-xs text-[#57534E] leading-relaxed cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={prayerIsPublic}
                          onChange={(e) => setPrayerIsPublic(e.target.checked)}
                          className="w-4 h-4 mt-0.5 accent-[#8C4A1D] shrink-0"
                        />
                        <span>
                          Cho phép tra cứu công khai theo tên trai chủ (luôn ẩn số điện thoại và địa chỉ; quý vị vẫn tra cứu được bằng Số đăng ký nếu bỏ chọn).
                        </span>
                      </label>

                      {prayerError && (
                        <p className="text-sm text-[#A12C24]" role="alert">
                          {prayerError}
                        </p>
                      )}

                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          disabled={sendingPrayer}
                          className="px-6 py-3 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                        >
                          {sendingPrayer ? 'Đang gửi...' : 'Gửi sớ đăng ký'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* Tab 2: Đăng ký Quy y Tam Bảo */}
                {formTab === 'buddhist' && (
                  <div>
                    <h3 className="font-serif text-2xl font-semibold text-[#1E1B18]">
                      Đăng ký Quy y Tam Bảo
                    </h3>
                    <p className="mt-1.5 text-sm text-[#57534E]">
                      Ghi danh tham dự lễ Quy y Tam Bảo tại {settings.templeName}. Sau khi chính thức thọ giới Quy y, nhà chùa sẽ ban Pháp danh và cập nhật vào danh sách Phật tử.
                    </p>

                    {bdSuccess && (
                      <div className="mt-5 p-4 bg-[#285243]/8 border border-[#285243]/25 rounded-md flex items-start gap-3 text-sm text-[#285243]">
                        <Check className="w-5 h-5 shrink-0 mt-0.5" />
                        <p className="font-medium leading-relaxed">{bdSuccess}</p>
                      </div>
                    )}

                    <form onSubmit={handleBuddhistSubmit} className="mt-6 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="sm:col-span-2">
                          <label htmlFor="bd-name" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Họ và tên *
                          </label>
                          <input
                            id="bd-name"
                            type="text"
                            required
                            value={bdFullName}
                            onChange={(e) => setBdFullName(e.target.value)}
                            placeholder="Nguyễn Văn A"
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="bd-year" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Năm sinh
                          </label>
                          <input
                            id="bd-year"
                            type="number"
                            min={1900}
                            max={new Date().getFullYear()}
                            value={bdBirthYear}
                            onChange={(e) => setBdBirthYear(e.target.value)}
                            placeholder="1985"
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="bd-phone" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Số điện thoại liên hệ *
                          </label>
                          <input
                            id="bd-phone"
                            type="tel"
                            required
                            value={bdPhone}
                            onChange={(e) => setBdPhone(e.target.value)}
                            placeholder="0908 123 456"
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="bd-email" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Email (không bắt buộc)
                          </label>
                          <input
                            id="bd-email"
                            type="email"
                            value={bdEmail}
                            onChange={(e) => setBdEmail(e.target.value)}
                            placeholder="ten@example.com"
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="bd-address" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Địa chỉ cư trú
                          </label>
                          <input
                            id="bd-address"
                            type="text"
                            value={bdAddress}
                            onChange={(e) => setBdAddress(e.target.value)}
                            placeholder="Thôn/Tổ, Xã/Phường, TP. Đà Nẵng..."
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="bd-group" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Ban / Đạo tràng mong muốn
                          </label>
                          <select
                            id="bd-group"
                            value={bdGroup}
                            onChange={(e) => setBdGroup(e.target.value)}
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          >
                            {BUDDHIST_GROUPS.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Tình trạng *
                          </label>
                          <div className="flex gap-2">
                            {(
                              [
                                { id: 'living', label: 'Sống' },
                                { id: 'deceased', label: 'Chết' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setBdLifeStatus(opt.id)}
                                className={`flex-1 py-2.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                                  bdLifeStatus === opt.id
                                    ? 'bg-[#8C4A1D] text-white border-[#8C4A1D]'
                                    : 'bg-[#FAF8F4] text-[#57534E] border-[#E4DDD2] hover:text-[#1E1B18]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {bdLifeStatus === 'deceased' && (
                          <div>
                            <label htmlFor="bd-death-lunar" className="block text-xs font-medium text-[#57534E] mb-1.5">
                              Ngày tháng mất (Âm lịch) *
                            </label>
                            <input
                              id="bd-death-lunar"
                              type="text"
                              required
                              value={bdDeathLunarDate}
                              onChange={(e) => setBdDeathLunarDate(e.target.value)}
                              placeholder="Ví dụ: 18 tháng 10 Âm lịch"
                              className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                            />
                          </div>
                        )}
                      </div>

                      <div>
                        <label htmlFor="bd-note" className="block text-xs font-medium text-[#57534E] mb-1.5">
                          Ghi chú / Tâm nguyện
                        </label>
                        <input
                          id="bd-note"
                          type="text"
                          value={bdNote}
                          onChange={(e) => setBdNote(e.target.value)}
                          placeholder="Ví dụ: đăng ký Quy y cho người thân, lịch lễ..."
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                        />
                      </div>

                      {bdError && (
                        <p className="text-sm text-[#A12C24]" role="alert">
                          {bdError}
                        </p>
                      )}

                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          disabled={sendingBd}
                          className="px-6 py-3 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                        >
                          {sendingBd ? 'Đang gửi...' : 'Gửi đơn đăng ký Quy y'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* Tab 3: Liên hệ */}
                {formTab === 'contact' && (
                  <div>
                    <h3 className="font-serif text-2xl font-semibold text-[#1E1B18]">
                      Gửi lời nhắn & Liên hệ
                    </h3>
                    <p className="mt-1.5 text-sm text-[#57534E]">
                      Mọi lời nhắn được chuyển trực tiếp vào hộp thư văn phòng {settings.templeName}.
                    </p>

                    {contactSuccess && (
                      <div className="mt-5 p-4 bg-[#285243]/8 border border-[#285243]/25 rounded-md flex items-start gap-3 text-sm text-[#285243]">
                        <Check className="w-5 h-5 shrink-0 mt-0.5" />
                        <p className="font-medium leading-relaxed">{contactSuccess}</p>
                      </div>
                    )}

                    <form onSubmit={handleContactSubmit} className="mt-6 space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="c-name" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Họ và tên *
                          </label>
                          <input
                            id="c-name"
                            type="text"
                            required
                            value={contactName}
                            onChange={(e) => setContactName(e.target.value)}
                            placeholder="Họ và tên quý Phật tử"
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="c-phone" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Số điện thoại *
                          </label>
                          <input
                            id="c-phone"
                            type="tel"
                            required
                            value={contactPhone}
                            onChange={(e) => setContactPhone(e.target.value)}
                            placeholder="Số điện thoại liên hệ"
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="c-email" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Email (không bắt buộc)
                          </label>
                          <input
                            id="c-email"
                            type="email"
                            value={contactEmail}
                            onChange={(e) => setContactEmail(e.target.value)}
                            placeholder="ten@example.com"
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="c-topic" className="block text-xs font-medium text-[#57534E] mb-1.5">
                            Chủ đề
                          </label>
                          <select
                            id="c-topic"
                            value={contactTopic}
                            onChange={(e) => setContactTopic(e.target.value)}
                            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                          >
                            {CONTACT_TOPICS.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="c-message" className="block text-xs font-medium text-[#57534E] mb-1.5">
                          Nội dung lời nhắn *
                        </label>
                        <textarea
                          id="c-message"
                          rows={5}
                          required
                          value={contactMessage}
                          onChange={(e) => setContactMessage(e.target.value)}
                          placeholder="Ghi rõ nội dung cần liên hệ hoặc đóng góp ý kiến cho nhà chùa..."
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none resize-y"
                        />
                      </div>

                      {contactError && (
                        <p className="text-sm text-[#A12C24]" role="alert">
                          {contactError}
                        </p>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={sendingContact}
                          className="px-6 py-3 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                        >
                          {sendingContact ? 'Đang gửi...' : 'Gửi lời nhắn đến chùa'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Tra cứu Danh sách Cầu an / Cầu siêu (by tên trai chủ or Số đăng ký) */}
          <div id="tra-cuu-so" className="mt-20 pt-14 border-t border-[#E4DDD2] scroll-mt-20">
            <div className="max-w-3xl">
              <p className="text-xs font-medium text-[#8C4A1D]">Hồi hướng công đức</p>
              <h3 className="mt-2 font-serif text-2xl sm:text-3xl font-semibold text-[#1E1B18]">
                Tra cứu Danh sách Cầu an / Cầu siêu
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                Nhập <strong>tên Trai chủ</strong> hoặc <strong>Mã danh sách đã được Chùa cấp trước đó</strong> (VD:{' '}
                <span className="font-mono text-[#1E1B18]">185</span>, đối với sớ công khai — có thể
                hiện cả Cầu an &amp; Cầu siêu để chọn) hoặc nhập đầy đủ{' '}
                <strong>mã sớ</strong> (VD:{' '}
                <span className="font-mono text-[#1E1B18]">CA-185</span>,{' '}
                <span className="font-mono text-[#1E1B18]">CS-185</span>) để xem cả sớ nội bộ và gửi
                bản nháp chỉnh sửa chờ nhà chùa duyệt. Số điện thoại và địa chỉ luôn được bảo mật.
              </p>
            </div>

            <form
              onSubmit={handlePrayerLookupSubmit}
              className="mt-6 p-5 bg-white border border-[#E4DDD2] rounded-lg flex flex-col md:flex-row md:items-center gap-3"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder="Nhập tên Trai chủ hoặc Mã danh sách (VD: 185, CA-185, CS-185)..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  aria-label="Tên Trai chủ hoặc Mã danh sách"
                />
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#F3EFE8] border border-[#E4DDD2] rounded-md self-start md:self-auto">
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'cau_an', label: 'Cầu an' },
                    { id: 'cau_sieu', label: 'Cầu siêu' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setLookupType(f.id);
                      const qTrim = lookupQuery.trim();
                      if (
                        hasSearchedPrayer &&
                        (qTrim.length >= 2 || /^-?0*[1-9]\d*$/.test(qTrim))
                      ) {
                        void runPrayerLookup(lookupQuery, f.id);
                      }
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      lookupType === f.id
                        ? 'bg-white text-[#1E1B18]'
                        : 'text-[#57534E] hover:text-[#1E1B18]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={lookupLoading}
                className="px-6 py-2.5 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lookupLoading ? 'Đang tìm...' : 'Tra cứu'}
              </button>
            </form>

            {lookupError && (
              <p className="mt-4 text-sm text-[#A12C24]" role="alert">
                {lookupError}
              </p>
            )}

            {lookupNotice && (
              <div className="mt-4 px-4 py-3 text-sm text-[#285243] bg-[#285243]/8 border border-[#285243]/25 rounded-md flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{lookupNotice}</span>
              </div>
            )}

            {hasSearchedPrayer && !lookupError && (
              <div className="mt-6">
                {lookupResults.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#57534E] bg-white border border-[#E4DDD2] rounded-lg">
                    Không tìm thấy sớ cầu an / cầu siêu phù hợp với từ khóa{' '}
                    <span className="font-medium text-[#1E1B18]">“{lookupQuery.trim()}”</span>. Nếu
                    là sớ nội bộ, vui lòng nhập đầy đủ mã sớ (VD:{' '}
                    <span className="font-mono text-[#1E1B18]">CA-185</span> hoặc{' '}
                    <span className="font-mono text-[#1E1B18]">CS-185</span>).
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {lookupResults.map((p) => (
                      <article
                        key={p.id}
                        className="p-5 bg-white border border-[#E4DDD2] rounded-lg flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs text-[#78716C]">
                            <span className="font-mono font-medium text-[#1E1B18]">
                              {p.registrationCode}
                            </span>
                            <span className="font-medium text-[#8C4A1D]">
                              {PRAYER_TYPE_LABELS[p.type]}
                            </span>
                          </div>
                          <p className="mt-2 text-sm font-semibold text-[#1E1B18]">
                            Trai chủ: {p.requesterName}
                          </p>
                          <div className="mt-3 pt-3 border-t border-[#E4DDD2]/70 space-y-1 text-sm text-[#2B2723] leading-relaxed">
                            {p.namesList
                              .split(/\n+/)
                              .map((line) => line.trim())
                              .filter(Boolean)
                              .map((line, i) => (
                                <p key={i}>{line}</p>
                              ))}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-[#E4DDD2]/70 space-y-3">
                          {p.hasPendingEdit && (
                            <p className="text-xs text-[#8C4A1D] bg-[#8C4A1D]/8 border border-[#8C4A1D]/25 rounded px-2.5 py-2 leading-relaxed">
                              Đang có bản nháp chỉnh sửa chờ nhà chùa duyệt
                              {p.pendingEditSubmittedAt
                                ? ` (gửi lúc ${formatDateTime(p.pendingEditSubmittedAt)})`
                                : ''}
                              .
                            </p>
                          )}
                          <dl className="space-y-1 text-xs text-[#78716C]">
                            <div className="flex items-baseline justify-between gap-2">
                              <dt>Ngày đăng ký</dt>
                              <dd className="tabular-nums text-[#57534E]">
                                {formatDateTime(p.createdAt)}
                              </dd>
                            </div>
                            <div className="flex items-baseline justify-between gap-2">
                              <dt>Ngày cập nhật</dt>
                              <dd className="tabular-nums text-[#57534E]">
                                {formatDateTime(p.updatedAt)}
                              </dd>
                            </div>
                          </dl>
                          <button
                            type="button"
                            onClick={() => openEditPrayer(p)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1E1B18] bg-[#FAF8F4] hover:bg-[#8C4A1D] hover:text-white border border-[#E4DDD2] hover:border-[#8C4A1D] rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {p.hasPendingEdit ? 'Gửi lại bản nháp chỉnh sửa' : 'Chỉnh sửa danh sách'}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E4DDD2] bg-[#FAF8F4]">
        <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-serif text-lg font-semibold text-[#1E1B18]">{settings.templeName}</p>
            <p className="mt-1 text-xs text-[#78716C]">{settings.tagline}</p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#57534E]">
            <a href="#gioi-thieu" className="hover:text-[#1E1B18] transition-colors">
              Giới thiệu
            </a>
            <a href="#phat-su" className="hover:text-[#1E1B18] transition-colors">
              Phật sự
            </a>
            <a href="#phap-thoai" className="hover:text-[#1E1B18] transition-colors">
              Pháp thoại
            </a>
            <a href="#thu-vien" className="hover:text-[#1E1B18] transition-colors">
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

      <LightboxModal item={selectedMedia} onClose={() => setSelectedMedia(null)} />

      {/* Self-service Prayer Edit Modal */}
      {editingPrayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B18]/50 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-prayer-title"
        >
          <form
            onSubmit={handlePublicPrayerEditSubmit}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white border border-[#E4DDD2] rounded-lg shadow-xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-[#E4DDD2]">
              <div>
                <h3
                  id="edit-prayer-title"
                  className="font-serif text-xl font-semibold text-[#1E1B18]"
                >
                  Chỉnh sửa danh sách {PRAYER_TYPE_LABELS[editingPrayer.type]}
                </h3>
                <p className="text-xs text-[#78716C] mt-0.5 tabular-nums">
                  Đăng ký: {formatDateTime(editingPrayer.createdAt)} · Cập nhật gần nhất:{' '}
                  {formatDateTime(editingPrayer.updatedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditPrayer}
                className="w-9 h-9 inline-flex items-center justify-center text-[#57534E] hover:bg-[#F3EFE8] rounded-md cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs leading-relaxed text-[#57534E] bg-[#FAF8F4] border border-[#E4DDD2] rounded-md px-3.5 py-2.5">
                Nội dung chỉnh sửa sẽ được lưu thành <strong>bản nháp chờ duyệt</strong> và chỉ cập nhật chính thức khi nhà chùa xét duyệt. Vui lòng xác minh đúng <strong>Số đăng ký</strong> và{' '}
                <strong>Số điện thoại đã đăng ký</strong>.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="ep-code"
                    className="block text-xs font-medium text-[#57534E] mb-1.5"
                  >
                    Số đăng ký *
                  </label>
                  <input
                    id="ep-code"
                    type="text"
                    required
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-2 text-sm font-mono bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ep-phone"
                    className="block text-xs font-medium text-[#57534E] mb-1.5"
                  >
                    Số điện thoại đã đăng ký *
                  </label>
                  <input
                    id="ep-phone"
                    type="tel"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="Nhập SĐT để xác minh"
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="ep-requester"
                  className="block text-xs font-medium text-[#57534E] mb-1.5"
                >
                  Tên trai chủ đại diện *
                </label>
                <input
                  id="ep-requester"
                  type="text"
                  required
                  value={editRequester}
                  onChange={(e) => setEditRequester(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ep-names"
                  className="block text-xs font-medium text-[#57534E] mb-1.5"
                >
                  Danh sách tên người cầu an / hương linh (mỗi dòng 1 người) *
                </label>
                <textarea
                  id="ep-names"
                  rows={5}
                  required
                  value={editNames}
                  onChange={(e) => setEditNames(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none resize-y"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#57534E] leading-relaxed cursor-pointer">
                <input
                  type="checkbox"
                  checked={editIsPublic}
                  onChange={(e) => setEditIsPublic(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-[#8C4A1D] shrink-0"
                />
                <span>
                  Cho phép tra cứu công khai theo tên trai chủ (luôn ẩn SĐT và địa chỉ).
                </span>
              </label>

              {editError && (
                <p className="text-sm text-[#A12C24]" role="alert">
                  {editError}
                </p>
              )}
            </div>

            <div className="sticky bottom-0 px-6 py-4 bg-[#FAF8F4] border-t border-[#E4DDD2] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={closeEditPrayer}
                className="px-4 py-2 text-sm text-[#57534E] hover:text-[#1E1B18] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="px-5 py-2 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
              >
                {editSaving ? 'Đang gửi...' : 'Gửi bản nháp chờ duyệt'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
