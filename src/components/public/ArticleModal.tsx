import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { Article } from '../../types.ts';
import { formatVietnameseDate } from '../../lib/format.ts';
import { SafeImage } from '../SafeImage.tsx';

interface ArticleModalProps {
  article: Article | null;
  onClose: () => void;
}

export function ArticleModal({ article, onClose }: ArticleModalProps) {
  useEffect(() => {
    if (!article) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [article, onClose]);

  if (!article) return null;

  const paragraphs = article.content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B18]/60 backdrop-blur-[2px] p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="article-modal-title"
      onClick={onClose}
    >
      <article
        className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#FAF8F4] rounded-lg border border-[#E4DDD2] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 sm:px-10 py-4 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E4DDD2]">
          <div className="flex items-center gap-2 text-xs text-[#78716C] truncate pr-4">
            <span className="font-medium text-[#8C4A1D]">{article.category}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatVietnameseDate(article.publishedAt)}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{article.readingTime} phút đọc</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center w-9 h-9 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#EFEAE2] rounded-md transition-colors shrink-0 cursor-pointer"
            aria-label="Đóng bài viết"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 sm:px-10 py-8 sm:py-10">
          <h2
            id="article-modal-title"
            className="font-serif text-3xl sm:text-4xl font-semibold text-[#1E1B18] leading-tight"
          >
            {article.title}
          </h2>
          <p className="mt-3 text-sm text-[#57534E]">
            Biên soạn: <span className="font-medium text-[#1E1B18]">{article.author}</span>
          </p>

          <p className="mt-6 text-base sm:text-lg text-[#57534E] leading-relaxed font-normal max-w-prose">
            {article.excerpt}
          </p>

          {article.imageUrl && (
            <figure className="mt-8">
              <div className="overflow-hidden rounded-md bg-[#EFEAE2] aspect-[16/10]">
                <SafeImage
                  src={article.imageUrl}
                  alt={article.title}
                  className="w-full h-full object-cover"
                />
              </div>
              {article.imageCaption && (
                <figcaption className="mt-2.5 text-xs font-serif italic text-[#78716C]">
                  {article.imageCaption}
                </figcaption>
              )}
            </figure>
          )}

          <div className="mt-8 pt-8 border-t border-[#E4DDD2] space-y-5 max-w-prose text-[15.5px] leading-[1.85] text-[#2B2723]">
            {paragraphs.map((paragraph, index) => (
              <p
                key={index}
                className={
                  index === 0
                    ? 'first-letter:font-serif first-letter:text-4xl first-letter:font-semibold first-letter:float-left first-letter:mr-2.5 first-letter:mt-1 first-letter:leading-none first-letter:text-[#8C4A1D]'
                    : ''
                }
              >
                {paragraph}
              </p>
            ))}
          </div>

          <div className="mt-10 pt-6 border-t border-[#E4DDD2] flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-medium text-[#1E1B18] bg-[#EFEAE2] hover:bg-[#E4DDD2] rounded-md transition-colors cursor-pointer"
            >
              Đóng trang đọc
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}
