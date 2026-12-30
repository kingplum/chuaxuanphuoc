import { useMemo, useRef, useState } from 'react';
import { Check, Image as ImageIcon, Link2, Search, Upload, X } from 'lucide-react';
import type { MediaItem } from '../../types.ts';
import { api } from '../../lib/api.ts';
import { SafeImage } from '../SafeImage.tsx';

interface MediaPickerFieldProps {
  label: string;
  value: string;
  media: MediaItem[];
  onChange: (url: string, selectedItem?: MediaItem) => void;
  onMediaUploaded?: () => Promise<void>;
  helperText?: string;
}

const UPLOAD_CATEGORIES = [
  'Kiến trúc',
  'Không gian tu học',
  'Lễ hội',
  'Thiên nhiên',
  'Đời sống chùa',
  'Từ thiện',
];

export function MediaPickerField({
  label,
  value,
  media,
  onChange,
  onMediaUploaded,
  helperText,
}: MediaPickerFieldProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [showManualUrl, setShowManualUrl] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Tất cả');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState('Kiến trúc');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedMedia = useMemo(
    () => media.find((item) => item.url === value) ?? null,
    [media, value],
  );

  const categories = useMemo(() => {
    const set = new Set<string>(['Tất cả']);
    for (const item of media) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [media]);

  const filteredMedia = useMemo(() => {
    const q = search.trim().toLowerCase();
    return media.filter((item) => {
      if (categoryFilter !== 'Tất cả' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.caption.toLowerCase().includes(q)
      );
    });
  }, [media, search, categoryFilter]);

  async function handleQuickUpload() {
    if (!uploadFile) {
      setUploadError('Vui lòng chọn tệp ảnh (JPG, PNG hoặc WebP, tối đa 5MB).');
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('title', uploadTitle.trim() || uploadFile.name.replace(/\.[^.]+$/, ''));
      fd.append('category', uploadCategory);
      fd.append('caption', uploadCaption.trim());
      const created = await api.uploadMediaFile(fd);
      if (onMediaUploaded) {
        await onMediaUploaded();
      }
      onChange(created.url, created);
      setUploadTitle('');
      setUploadCaption('');
      setUploadFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadOpen(false);
      setModalOpen(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Tải ảnh lên thất bại.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-[#57534E]">{label}</label>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 p-3 bg-[#FAF8F4] border border-[#E4DDD2] rounded-md">
        <div className="w-28 h-20 rounded overflow-hidden bg-[#EFEAE2] border border-[#E4DDD2] shrink-0">
          {value ? (
            <SafeImage
              src={value}
              alt={selectedMedia?.title || label}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[#A8A29E]">
              <ImageIcon className="w-5 h-5" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-sm font-medium text-[#1E1B18] truncate">
              {selectedMedia
                ? selectedMedia.title
                : value
                  ? 'Hình ảnh từ đường dẫn tùy chỉnh'
                  : 'Chưa chọn hình ảnh'}
            </p>
            <p className="text-xs text-[#78716C] truncate mt-0.5">
              {selectedMedia ? selectedMedia.category : value || helperText || 'Chọn một ảnh từ thư viện của chùa.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(true);
                setUploadOpen(false);
                setUploadError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded transition-colors cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Chọn từ thư viện
            </button>

            <button
              type="button"
              onClick={() => setShowManualUrl((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#57534E] bg-white hover:bg-[#F3EFE8] border border-[#E4DDD2] rounded transition-colors cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              {showManualUrl ? 'Ẩn đường dẫn' : 'Nhập URL thủ công'}
            </button>
          </div>
        </div>
      </div>

      {showManualUrl && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://... hoặc /uploads/..."
          className="w-full px-3.5 py-2 text-xs font-mono bg-white border border-[#E4DDD2] rounded-md focus:border-[#8C4A1D] focus:outline-none"
        />
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B18]/50 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] bg-[#FAF8F4] border border-[#E4DDD2] rounded-lg overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 bg-white border-b border-[#E4DDD2] flex items-center justify-between gap-4">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#1E1B18]">
                  Chọn hình ảnh từ thư viện
                </h3>
                <p className="text-xs text-[#78716C] mt-0.5">
                  Chọn ảnh có sẵn hoặc tải ảnh mới lên trực tiếp cho mục {label.toLowerCase()}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#F3EFE8] rounded transition-colors cursor-pointer"
                aria-label="Đóng thư viện ảnh"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Toolbar */}
            <div className="px-6 py-3.5 bg-white border-b border-[#E4DDD2] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm theo tên hoặc mô tả ảnh..."
                    className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUploadOpen((prev) => !prev);
                    setUploadError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1E1B18] bg-[#F3EFE8] hover:bg-[#E4DDD2] rounded-md transition-colors self-start sm:self-auto cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadOpen ? 'Ẩn tải ảnh mới' : 'Tải ảnh mới lên'}
                </button>
              </div>

              {uploadOpen && (
                <div className="p-4 bg-[#FAF8F4] border border-[#E4DDD2] rounded-md space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] mb-1">
                        Tiêu đề ảnh
                      </label>
                      <input
                        type="text"
                        value={uploadTitle}
                        onChange={(e) => setUploadTitle(e.target.value)}
                        placeholder="Ví dụ: Chánh điện Chùa Xuân Phước"
                        className="w-full px-3 py-1.5 text-sm bg-white border border-[#E4DDD2] rounded-md focus:border-[#8C4A1D] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] mb-1">
                        Danh mục
                      </label>
                      <select
                        value={uploadCategory}
                        onChange={(e) => setUploadCategory(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm bg-white border border-[#E4DDD2] rounded-md focus:border-[#8C4A1D] focus:outline-none"
                      >
                        {UPLOAD_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] mb-1">
                        Chọn tệp ảnh (JPG, PNG, WebP ≤ 5MB) *
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                        className="block w-full text-xs text-[#57534E] file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-medium file:bg-[#EFEAE2] file:text-[#1E1B18] hover:file:bg-[#E4DDD2]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#57534E] mb-1">
                        Mô tả ngắn
                      </label>
                      <input
                        type="text"
                        value={uploadCaption}
                        onChange={(e) => setUploadCaption(e.target.value)}
                        placeholder="Chú thích ảnh..."
                        className="w-full px-3 py-1.5 text-sm bg-white border border-[#E4DDD2] rounded-md focus:border-[#8C4A1D] focus:outline-none"
                      />
                    </div>
                  </div>
                  {uploadError && <p className="text-xs text-[#A12C24]">{uploadError}</p>}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => void handleQuickUpload()}
                      className="px-4 py-1.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded transition-colors cursor-pointer"
                    >
                      {uploading ? 'Đang tải lên...' : 'Tải lên & Chọn ảnh này'}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-[#8C4A1D] text-white'
                        : 'bg-[#FAF8F4] text-[#57534E] hover:bg-[#EFEAE2] border border-[#E4DDD2]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Grid */}
            <div className="p-6 overflow-y-auto flex-1">
              {filteredMedia.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#78716C]">
                  Chưa có hình ảnh phù hợp trong thư viện. Bạn có thể bấm “Tải ảnh mới lên” ở trên.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {filteredMedia.map((item) => {
                    const isSelected = item.url === value;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onChange(item.url, item);
                          setModalOpen(false);
                        }}
                        className={`group text-left bg-white rounded-lg overflow-hidden border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#8C4A1D] ring-2 ring-[#8C4A1D]/30'
                            : 'border-[#E4DDD2] hover:border-[#8C4A1D]/60'
                        }`}
                      >
                        <div className="relative aspect-[4/3] bg-[#EFEAE2]">
                          <SafeImage
                            src={item.url}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                          {isSelected && (
                            <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#8C4A1D] text-white inline-flex items-center justify-center">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                        <div className="p-2.5">
                          <p className="text-xs font-medium text-[#1E1B18] truncate">{item.title}</p>
                          <p className="text-[11px] text-[#78716C] truncate mt-0.5">
                            {item.category}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
