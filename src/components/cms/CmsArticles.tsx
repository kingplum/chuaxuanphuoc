import { useMemo, useState, type FormEvent } from 'react';
import { Check, ExternalLink, Link2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Article, ArticleStatus, MediaItem } from '../../types.ts';
import { api } from '../../lib/api.ts';
import { ARTICLE_STATUS_LABELS, formatVietnameseDate } from '../../lib/format.ts';
import { getTodayLocalIso } from '../../lib/lunar.ts';
import { stripHtmlToText } from '../../lib/richText.ts';
import { RichTextEditor } from './RichTextEditor.tsx';

interface CmsArticlesProps {
  articles: Article[];
  media: MediaItem[];
  onRefresh: () => Promise<void>;
}

const ARTICLE_CATEGORIES = ['Pháp thoại', 'Sống chánh niệm', 'Hoạt động từ thiện', 'Thông báo', 'Tin tức'];

interface ArticleFormState {
  title: string;
  slug: string;
  category: string;
  author: string;
  publishedAt: string;
  status: ArticleStatus;
  featured: boolean;
  excerpt: string;
  content: string;
  imageUrl: string;
  imageCaption: string;
}

function emptyForm(defaultImg: string): ArticleFormState {
  return {
    title: '',
    slug: '',
    category: 'Pháp thoại',
    author: 'Đại đức Thích Minh Tịnh',
    publishedAt: getTodayLocalIso(),
    status: 'published',
    featured: false,
    excerpt: '',
    content: '',
    imageUrl: defaultImg,
    imageCaption: '',
  };
}

export function CmsArticles({ articles, media, onRefresh }: CmsArticlesProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ArticleStatus>('all');
  const [editing, setEditing] = useState<Article | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<ArticleFormState>(() => emptyForm(media[0]?.url ?? ''));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleCopyArticleUrl(art: Article) {
    const url = `${window.location.origin}/${encodeURIComponent(art.slug)}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedId(art.id);
      setNotice(`Đã sao chép liên kết bài viết: /${art.slug}`);
      window.setTimeout(() => setCopiedId((prev) => (prev === art.id ? null : prev)), 2500);
    } catch {
      // Ignore clipboard failure
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.author.toLowerCase().includes(q)
      );
    });
  }, [articles, search, statusFilter]);

  function openCreate() {
    setEditing(null);
    setCreating(true);
    setForm(emptyForm(media[0]?.url ?? ''));
    setError(null);
    setNotice(null);
  }

  function openEdit(art: Article) {
    setCreating(false);
    setEditing(art);
    setForm({
      title: art.title,
      slug: art.slug,
      category: art.category,
      author: art.author,
      publishedAt: art.publishedAt,
      status: art.status,
      featured: art.featured,
      excerpt: art.excerpt,
      content: art.content,
      imageUrl: art.imageUrl,
      imageCaption: art.imageCaption,
    });
    setError(null);
    setNotice(null);
  }

  function closeEditor() {
    setCreating(false);
    setEditing(null);
    setError(null);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (stripHtmlToText(form.excerpt).length < 5) {
      setError('Vui lòng nhập Tóm tắt ngắn (tối thiểu 5 ký tự).');
      return;
    }
    if (stripHtmlToText(form.content).length < 10) {
      setError('Vui lòng nhập Nội dung bài viết (tối thiểu 10 ký tự).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await api.updateArticle(editing.id, form);
        setNotice('Đã cập nhật bài viết thành công.');
      } else {
        await api.createArticle(form);
        setNotice('Đã thêm bài viết mới thành công.');
      }
      await onRefresh();
      closeEditor();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu bài viết.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(art: Article) {
    if (!window.confirm(`Bạn có chắc muốn xóa bài viết "${art.title}"?`)) return;
    try {
      await api.deleteArticle(art.id);
      setNotice('Đã xóa bài viết.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa bài viết.');
    }
  }

  const isEditorOpen = creating || editing !== null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E4DDD2]">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#1E1B18]">
            Bài viết & Pháp thoại
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Quản lý các bài pháp thoại, tin tức sinh hoạt và thông báo nhà chùa.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Thêm bài viết
        </button>
      </div>

      {notice && (
        <div className="px-4 py-3 text-sm text-[#285243] bg-[#285243]/8 border border-[#285243]/25 rounded-md">
          {notice}
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tiêu đề, tác giả..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E4DDD2] rounded-md focus:border-[#8C4A1D] focus:outline-none"
          />
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-[#F3EFE8] border border-[#E4DDD2] rounded-md self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'published', label: 'Đã đăng' },
              { id: 'draft', label: 'Bản nháp' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-[#1E1B18] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1E1B18]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E4DDD2] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF8F4] text-xs text-[#78716C] border-b border-[#E4DDD2]">
              <tr>
                <th className="py-3 px-4 font-medium">Tiêu đề</th>
                <th className="py-3 px-4 font-medium">Chuyên mục</th>
                <th className="py-3 px-4 font-medium">Ngày đăng</th>
                <th className="py-3 px-4 font-medium">Trạng thái</th>
                <th className="py-3 px-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD2]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-[#78716C]">
                    Không tìm thấy bài viết phù hợp.
                  </td>
                </tr>
              ) : (
                filtered.map((art) => (
                  <tr key={art.id} className="hover:bg-[#FAF8F4]/70">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#1E1B18]">
                        {art.title}
                        {art.featured && (
                          <span className="ml-2 text-xs font-normal text-[#8C4A1D]">· Nổi bật</span>
                        )}
                      </p>
                      <p className="text-xs text-[#78716C] mt-0.5">{art.author}</p>
                    </td>
                    <td className="py-3 px-4 text-[#57534E] whitespace-nowrap">{art.category}</td>
                    <td className="py-3 px-4 text-[#57534E] tabular-nums whitespace-nowrap">
                      {formatVietnameseDate(art.publishedAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs font-medium">
                      <span
                        className={
                          art.status === 'published' ? 'text-[#285243]' : 'text-[#78716C]'
                        }
                      >
                        {ARTICLE_STATUS_LABELS[art.status]}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {art.status === 'published' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleCopyArticleUrl(art)}
                            className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#8C4A1D] hover:bg-[#F3EFE8] rounded transition-colors cursor-pointer"
                            aria-label={`Sao chép liên kết ${art.title}`}
                            title="Sao chép liên kết chia sẻ"
                          >
                            {copiedId === art.id ? (
                              <Check className="w-4 h-4 text-[#285243]" />
                            ) : (
                              <Link2 className="w-4 h-4" />
                            )}
                          </button>
                          <a
                            href={`/${encodeURIComponent(art.slug)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#F3EFE8] rounded transition-colors ml-1"
                            aria-label={`Mở bài viết ${art.title}`}
                            title="Mở trang bài viết"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(art)}
                        className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#F3EFE8] rounded transition-colors cursor-pointer ml-1"
                        aria-label={`Sửa ${art.title}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(art)}
                        className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#A12C24] hover:bg-[#A12C24]/10 rounded transition-colors cursor-pointer ml-1"
                        aria-label={`Xóa ${art.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Editor Modal */}
      {isEditorOpen && (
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
                {editing ? 'Chỉnh sửa bài viết' : 'Thêm bài viết mới'}
              </h3>
              <button
                type="button"
                onClick={closeEditor}
                className="w-9 h-9 inline-flex items-center justify-center text-[#57534E] hover:bg-[#F3EFE8] rounded-md cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Tiêu đề bài viết *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Chuyên mục
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  >
                    {ARTICLE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Ngày đăng
                  </label>
                  <input
                    type="date"
                    required
                    value={form.publishedAt}
                    onChange={(e) => setForm({ ...form, publishedAt: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Trạng thái
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as ArticleStatus })
                    }
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  >
                    <option value="published">Đã đăng (công khai)</option>
                    <option value="draft">Bản nháp (ẩn)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Tác giả / Người biên soạn *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.author}
                    onChange={(e) => setForm({ ...form, author: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm text-[#1E1B18] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                      className="w-4 h-4 accent-[#8C4A1D]"
                    />
                    Đặt làm bài viết nổi bật đầu trang
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Tóm tắt ngắn *
                </label>
                <RichTextEditor
                  key={`article-excerpt-${editing?.id ?? 'new'}`}
                  mode="compact"
                  value={form.excerpt}
                  onChange={(html) => setForm((prev) => ({ ...prev, excerpt: html }))}
                  placeholder="Nhập đoạn tóm tắt ngắn gọn giới thiệu bài viết..."
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Nội dung bài viết *
                </label>
                <RichTextEditor
                  key={`article-content-${editing?.id ?? 'new'}`}
                  mode="full"
                  value={form.content}
                  onChange={(html) => setForm((prev) => ({ ...prev, content: html }))}
                  media={media}
                  placeholder="Soạn thảo nội dung chi tiết bài viết..."
                  minHeightClass="min-h-[280px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Ảnh đại diện (URL hoặc chọn từ Thư viện)
                  </label>
                  <input
                    type="text"
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    placeholder="https://... hoặc /src/assets/..."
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
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Chú thích ảnh
                  </label>
                  <input
                    type="text"
                    value={form.imageCaption}
                    onChange={(e) => setForm({ ...form, imageCaption: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
              </div>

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
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Xuất bản'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
