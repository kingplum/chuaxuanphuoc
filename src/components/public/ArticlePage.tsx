import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Link2, Share2 } from 'lucide-react';
import type { Article, SiteSettings } from '../../types.ts';
import { formatVietnameseDate } from '../../lib/format.ts';
import { SafeImage } from '../SafeImage.tsx';
import { Navbar } from './Navbar.tsx';

interface ArticlePageProps {
  article: Article | null;
  allArticles: Article[];
  settings: SiteSettings;
  onNavigateHome: (sectionId?: string) => void;
  onOpenArticle: (slug: string) => void;
  onOpenAdmin: () => void;
}

function isPlainLeftClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0;
}

export function ArticlePage({
  article,
  allArticles,
  settings,
  onNavigateHome,
  onOpenArticle,
  onOpenAdmin,
}: ArticlePageProps) {
  const [copied, setCopied] = useState(false);
  const [readProgress, setReadProgress] = useState(0);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    setCopied(false);
    setReadProgress(0);
    window.scrollTo({ top: 0 });
  }, [article?.slug]);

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
  }, [article?.slug]);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    if (!article) return window.location.href;
    return `${window.location.origin}/${encodeURIComponent(article.slug)}`;
  }, [article]);

  const relatedArticles = useMemo(() => {
    if (!article) return allArticles.slice(0, 3);
    const others = allArticles.filter((a) => a.id !== article.id);
    const sameCategory = others.filter((a) => a.category === article.category);
    const rest = others.filter((a) => a.category !== article.category);
    return [...sameCategory, ...rest].slice(0, 3);
  }, [allArticles, article]);

  const paragraphs = useMemo(() => {
    if (!article) return [];
    return article.content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }, [article]);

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
    if (!article || !canNativeShare) return;
    try {
      await navigator.share({
        title: article.title,
        text: article.excerpt,
        url: shareUrl,
      });
    } catch {
      // User cancelled share sheet
    }
  }

  const facebookShareHref = shareUrl
    ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`
    : '#';

  function handleArticleClick(e: MouseEvent<HTMLAnchorElement>, slug: string) {
    if (isPlainLeftClick(e)) {
      e.preventDefault();
      onOpenArticle(slug);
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
      {article && (
        <div className="sticky top-16 z-30 h-[2px] w-full bg-[#E4DDD2]/60 overflow-hidden" aria-hidden="true">
          <div
            className="h-full bg-[#8C4A1D] origin-left transition-transform duration-100"
            style={{ transform: `scaleX(${readProgress})` }}
          />
        </div>
      )}

      <main className="flex-1">
        {!article ? (
          <section className="max-w-3xl mx-auto px-6 py-24 text-center">
            <p className="text-xs font-medium text-[#8C4A1D]">{settings.templeName}</p>
            <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-semibold text-[#1E1B18]">
              Không tìm thấy nội dung này
            </h1>
            <p className="mt-4 text-sm sm:text-base text-[#57534E] leading-relaxed">
              Bài viết hoặc Phật sự có thể đã thay đổi đường dẫn, chuyển sang bản nháp hoặc không còn tồn tại.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <a
                href="/#phat-su"
                onClick={(e) => handleHomeLinkClick(e, 'phat-su')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap"
              >
                Lịch Phật sự
              </a>
              <a
                href="/#phap-thoai"
                onClick={(e) => handleHomeLinkClick(e, 'phap-thoai')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#1E1B18] border border-[#D8CFC2] hover:bg-[#F3EFE8] rounded-md transition-colors whitespace-nowrap"
              >
                Pháp thoại & Tin tức
              </a>
              <a
                href="/"
                onClick={(e) => handleHomeLinkClick(e)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#57534E] hover:text-[#1E1B18] transition-colors whitespace-nowrap"
              >
                Về trang chủ
              </a>
            </div>
          </section>
        ) : (
          <>
            <article className="max-w-4xl mx-auto px-6 pt-10 pb-16 sm:pt-14 sm:pb-20">
              {/* Breadcrumb & Back link */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#E4DDD2]">
                <a
                  href="/#phap-thoai"
                  onClick={(e) => handleHomeLinkClick(e, 'phap-thoai')}
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#57534E] hover:text-[#8C4A1D] transition-colors whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Quay lại Pháp thoại & Tin tức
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
                    href="/#phap-thoai"
                    onClick={(e) => handleHomeLinkClick(e, 'phap-thoai')}
                    className="hover:text-[#1E1B18] transition-colors"
                  >
                    Pháp thoại
                  </a>
                  <span aria-hidden="true">/</span>
                  <span className="text-[#8C4A1D] font-medium truncate">{article.category}</span>
                </nav>
              </div>

              {/* Editorial Header */}
              <header className="mt-8 sm:mt-10 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#78716C]">
                  <span className="font-medium text-[#8C4A1D]">{article.category}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={article.publishedAt} className="tabular-nums">
                    {formatVietnameseDate(article.publishedAt)}
                  </time>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{article.readingTime} phút đọc</span>
                </div>

                <h1 className="mt-4 font-serif text-3xl sm:text-5xl font-semibold text-[#1E1B18] leading-[1.18] text-balance">
                  {article.title}
                </h1>

                <p className="mt-5 text-base sm:text-lg text-[#57534E] leading-relaxed">
                  {article.excerpt}
                </p>

                {/* Author + Share controls */}
                <div className="mt-7 pt-5 border-t border-[#E4DDD2] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-sm text-[#57534E]">
                    Biên soạn: <span className="font-medium text-[#1E1B18]">{article.author}</span>
                  </p>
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

              {/* Featured Cover Figure */}
              {article.imageUrl && (
                <figure className="mt-10">
                  <div className="overflow-hidden rounded-lg bg-[#EFEAE2] aspect-[16/10]">
                    <SafeImage
                      src={article.imageUrl}
                      alt={article.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {article.imageCaption && (
                    <figcaption className="mt-3 text-xs sm:text-sm font-serif italic text-[#78716C]">
                      {article.imageCaption}
                    </figcaption>
                  )}
                </figure>
              )}

              {/* Body Reading Column */}
              <div className="mt-10 sm:mt-12 max-w-2xl mx-auto space-y-6 text-[16px] sm:text-[17px] leading-[1.85] text-[#2B2723]">
                {paragraphs.map((paragraph, index) => (
                  <p
                    key={index}
                    className={
                      index === 0
                        ? 'first-letter:font-serif first-letter:text-5xl first-letter:font-semibold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:leading-none first-letter:text-[#8C4A1D]'
                        : ''
                    }
                  >
                    {paragraph}
                  </p>
                ))}
              </div>

              {/* Bottom Share & Return Bar */}
              <div className="mt-14 pt-8 border-t border-[#E4DDD2] max-w-2xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <a
                  href="/#phap-thoai"
                  onClick={(e) => handleHomeLinkClick(e, 'phap-thoai')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#8C4A1D] hover:text-[#6E3915] transition-colors whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Xem thêm các bài viết khác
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
                        Đã chép đường dẫn bài viết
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

            {/* Related Articles */}
            {relatedArticles.length > 0 && (
              <section className="bg-[#F3EFE8] border-t border-[#E4DDD2]">
                <div className="max-w-6xl mx-auto px-6 py-16">
                  <div className="flex items-end justify-between gap-4 pb-6 border-b border-[#D8CFC2]">
                    <div>
                      <p className="text-xs font-medium text-[#8C4A1D]">Đọc tiếp</p>
                      <h2 className="mt-2 font-serif text-2xl sm:text-3xl font-semibold text-[#1E1B18]">
                        Các bài viết khác của nhà chùa
                      </h2>
                    </div>
                    <a
                      href="/#phap-thoai"
                      onClick={(e) => handleHomeLinkClick(e, 'phap-thoai')}
                      className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-[#8C4A1D] hover:text-[#6E3915] whitespace-nowrap"
                    >
                      Tất cả bài viết
                      <ArrowRight className="w-4 h-4" />
                    </a>
                  </div>

                  <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8">
                    {relatedArticles.map((item) => (
                      <a
                        key={item.id}
                        href={`/${encodeURIComponent(item.slug)}`}
                        onClick={(e) => handleArticleClick(e, item.slug)}
                        className="flex flex-col h-full group"
                      >
                        <div className="overflow-hidden rounded-md bg-[#E8E2D7] aspect-[4/3]">
                          <SafeImage
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        </div>
                        <div className="mt-4 flex items-center gap-2 text-xs text-[#78716C]">
                          <span className="font-medium text-[#57534E]">{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatVietnameseDate(item.publishedAt)}
                          </span>
                        </div>
                        <h3 className="mt-2 font-serif text-xl font-semibold leading-snug text-[#1E1B18] group-hover:text-[#8C4A1D] transition-colors">
                          {item.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#57534E] flex-1">
                          {item.excerpt}
                        </p>
                      </a>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </>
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
