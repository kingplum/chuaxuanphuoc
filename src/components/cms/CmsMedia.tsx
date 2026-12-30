import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link2, Pencil, Trash2, Upload, X } from 'lucide-react';
import type { MediaItem } from '../../types.ts';
import { api } from '../../lib/api.ts';
import { SafeImage } from '../SafeImage.tsx';

interface CmsMediaProps {
  media: MediaItem[];
  onRefresh: () => Promise<void>;
}

const MEDIA_CATEGORIES = [
  'Kiến trúc',
  'Không gian tu học',
  'Lễ hội',
  'Thiên nhiên',
  'Đời sống chùa',
  'Từ thiện',
];

export function CmsMedia({ media, onRefresh }: CmsMediaProps) {
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Kiến trúc');
  const [caption, setCaption] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit modal state
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('Kiến trúc');
  const [editCaption, setEditCaption] = useState('');
  const [replaceMode, setReplaceMode] = useState<'keep' | 'upload' | 'url'>('keep');
  const [editUrl, setEditUrl] = useState('');
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editPreviewUrl, setEditPreviewUrl] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editFile) {
      setEditPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(editFile);
    setEditPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [editFile]);

  function openEditModal(item: MediaItem) {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditCategory(item.category || 'Kiến trúc');
    setEditCaption(item.caption || '');
    setReplaceMode('keep');
    setEditUrl(item.url);
    setEditFile(null);
    setEditError(null);
    if (editFileInputRef.current) editFileInputRef.current.value = '';
  }

  function closeEditModal() {
    if (editSaving) return;
    setEditingItem(null);
    setEditFile(null);
    setEditError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'upload') {
        if (!selectedFile) {
          setError('Vui lòng chọn tệp hình ảnh (JPG, PNG hoặc WebP, tối đa 5MB).');
          setSubmitting(false);
          return;
        }
        const fd = new FormData();
        fd.append('file', selectedFile);
        fd.append('title', title.trim() || 'Hình ảnh Chùa Xuân Phước');
        fd.append('category', category);
        fd.append('caption', caption.trim());
        await api.uploadMediaFile(fd);
        setNotice('Đã tải hình ảnh lên máy chủ thành công.');
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
      } else {
        await api.addExternalMedia({
          title: title.trim(),
          category,
          caption: caption.trim(),
          url: externalUrl.trim(),
        });
        setNotice('Đã thêm liên kết hình ảnh vào thư viện.');
        setExternalUrl('');
      }
      setTitle('');
      setCaption('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm hình ảnh.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setEditSaving(true);
    setEditError(null);
    setError(null);
    setNotice(null);
    try {
      if (replaceMode === 'upload') {
        if (!editFile) {
          setEditError('Vui lòng chọn tệp ảnh mới (JPG, PNG hoặc WebP, tối đa 5MB).');
          setEditSaving(false);
          return;
        }
        const fd = new FormData();
        fd.append('file', editFile);
        fd.append('title', editTitle.trim());
        fd.append('category', editCategory);
        fd.append('caption', editCaption.trim());
        await api.updateMediaWithFile(editingItem.id, fd);
      } else {
        await api.updateMedia(editingItem.id, {
          title: editTitle.trim(),
          category: editCategory,
          caption: editCaption.trim(),
          ...(replaceMode === 'url' ? { url: editUrl.trim() } : {}),
        });
      }
      setEditingItem(null);
      setEditFile(null);
      setNotice('Đã cập nhật thông tin hình ảnh thành công.');
      await onRefresh();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Không thể cập nhật hình ảnh.');
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDelete(item: MediaItem) {
    if (!window.confirm(`Xóa ảnh "${item.title}" khỏi thư viện?`)) return;
    try {
      await api.deleteMedia(item.id);
      setNotice('Đã xóa hình ảnh.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa hình ảnh.');
    }
  }

  const editCategories = MEDIA_CATEGORIES.includes(editCategory)
    ? MEDIA_CATEGORIES
    : [editCategory, ...MEDIA_CATEGORIES];

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#E4DDD2]">
        <h2 className="font-serif text-2xl font-semibold text-[#1E1B18]">Thư viện hình ảnh</h2>
        <p className="mt-1 text-sm text-[#57534E]">
          Tải ảnh trực tiếp lên máy chủ (JPG, PNG, WebP ≤ 5MB), chỉnh sửa thông tin hoặc thay ảnh bất cứ lúc nào.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-6 bg-white border border-[#E4DDD2] rounded-lg space-y-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F3EFE8] border border-[#E4DDD2] rounded-md">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              mode === 'upload' ? 'bg-white text-[#1E1B18]' : 'text-[#57534E]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Tải tệp từ máy
          </button>
          <button
            type="button"
            onClick={() => setMode('url')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              mode === 'url' ? 'bg-white text-[#1E1B18]' : 'text-[#57534E]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Thêm từ đường dẫn URL
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Tiêu đề ảnh *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Lễ Phật đản sân trước"
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">Danh mục</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
            >
              {MEDIA_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {mode === 'upload' ? (
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">
              Chọn tệp ảnh (JPG, PNG, WebP · tối đa 5MB) *
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-[#57534E] file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-[#F3EFE8] file:text-[#1E1B18] hover:file:bg-[#E4DDD2]"
            />
          </div>
        ) : (
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1.5">
              Đường dẫn hình ảnh (https://...) *
            </label>
            <input
              type="url"
              required
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://example.com/anh-chua.jpg"
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#57534E] mb-1.5">Mô tả ngắn</label>
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Ghi chú hiển thị khi phóng to ảnh..."
            className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
          />
        </div>

        {error && <p className="text-sm text-[#A12C24]">{error}</p>}
        {notice && <p className="text-sm text-[#285243]">{notice}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            {submitting ? 'Đang lưu...' : 'Thêm vào thư viện'}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {media.map((item) => (
          <div
            key={item.id}
            className="bg-white border border-[#E4DDD2] rounded-lg overflow-hidden flex flex-col"
          >
            <div className="aspect-[4/3] bg-[#EFEAE2]">
              <SafeImage src={item.url} alt={item.title} className="w-full h-full object-cover" />
            </div>
            <div className="p-4 flex items-start justify-between gap-2 flex-1">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#1E1B18] truncate">{item.title}</p>
                <p className="text-xs text-[#78716C] mt-0.5">{item.category}</p>
                {item.caption && (
                  <p className="text-xs text-[#57534E] mt-1 line-clamp-1">{item.caption}</p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditModal(item)}
                  className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#F3EFE8] rounded transition-colors cursor-pointer"
                  aria-label={`Sửa ${item.title}`}
                  title="Chỉnh sửa ảnh"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item)}
                  className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#A12C24] hover:bg-[#A12C24]/10 rounded transition-colors cursor-pointer"
                  aria-label={`Xóa ${item.title}`}
                  title="Xóa ảnh"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Edit Media Modal */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B18]/50 p-4"
          onClick={closeEditModal}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] bg-white border border-[#E4DDD2] rounded-lg overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E4DDD2] flex items-center justify-between">
              <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">
                Chỉnh sửa hình ảnh
              </h3>
              <button
                type="button"
                onClick={closeEditModal}
                className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#F3EFE8] rounded cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 overflow-y-auto space-y-4">
              <div className="aspect-[16/9] w-full rounded-md overflow-hidden bg-[#EFEAE2] border border-[#E4DDD2]">
                {replaceMode === 'upload' && editPreviewUrl ? (
                  <img
                    src={editPreviewUrl}
                    alt={editTitle || editingItem.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <SafeImage
                    src={replaceMode === 'url' ? editUrl : editingItem.url}
                    alt={editTitle || editingItem.title}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Tiêu đề ảnh *
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Danh mục
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  >
                    {editCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Mô tả ngắn
                </label>
                <input
                  type="text"
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  placeholder="Ghi chú hiển thị khi phóng to ảnh..."
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                />
              </div>

              <div className="space-y-3 pt-1">
                <label className="block text-xs font-medium text-[#57534E]">Nguồn hình ảnh</label>
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F3EFE8] border border-[#E4DDD2] rounded-md">
                  <button
                    type="button"
                    onClick={() => {
                      setReplaceMode('keep');
                      setEditError(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      replaceMode === 'keep' ? 'bg-white text-[#1E1B18]' : 'text-[#57534E]'
                    }`}
                  >
                    Giữ ảnh hiện tại
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplaceMode('upload');
                      setEditError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      replaceMode === 'upload' ? 'bg-white text-[#1E1B18]' : 'text-[#57534E]'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Tải ảnh thay thế
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplaceMode('url');
                      setEditError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      replaceMode === 'url' ? 'bg-white text-[#1E1B18]' : 'text-[#57534E]'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Đổi URL
                  </button>
                </div>

                {replaceMode === 'upload' && (
                  <input
                    ref={editFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setEditFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-sm text-[#57534E] file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-[#F3EFE8] file:text-[#1E1B18] hover:file:bg-[#E4DDD2]"
                  />
                )}

                {replaceMode === 'url' && (
                  <input
                    type="text"
                    required
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                    placeholder="https://example.com/anh-moi.jpg"
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                )}
              </div>

              {editError && <p className="text-sm text-[#A12C24]">{editError}</p>}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E4DDD2]">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={editSaving}
                  className="px-4 py-2 text-xs font-medium text-[#57534E] hover:bg-[#F3EFE8] rounded-md transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-2 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  {editSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
