import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor, type Extensions } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
  X,
} from 'lucide-react';
import type { MediaItem } from '../../types.ts';
import {
  isSafeRichImageUrl,
  isSafeRichLinkUrl,
  plainTextToHtml,
  stripHtmlToText,
  type RichTextMode,
} from '../../lib/richText.ts';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  mode?: RichTextMode;
  placeholder?: string;
  media?: MediaItem[];
  minHeightClass?: string;
}

export function RichTextEditor({
  value,
  onChange,
  mode = 'full',
  placeholder = 'Nhập nội dung...',
  media = [],
  minHeightClass,
}: RichTextEditorProps) {
  const isFull = mode === 'full';
  const lastEmittedRef = useRef<string>(plainTextToHtml(value));

  const [activePopover, setActivePopover] = useState<'none' | 'link' | 'image'>('none');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);

  const extensions = useMemo<Extensions>(() => {
    const list: Extensions = [
      StarterKit.configure({
        heading: isFull ? { levels: [2, 3] } : false,
        blockquote: isFull ? {} : false,
        horizontalRule: isFull ? {} : false,
        codeBlock: false,
        code: false,
        link: false,
        underline: false,
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
        validate: (href) => isSafeRichLinkUrl(href),
      }),
      TextAlign.configure({
        types: isFull ? ['heading', 'paragraph'] : ['paragraph'],
      }),
      Placeholder.configure({
        placeholder,
      }),
    ];
    if (isFull) {
      list.push(
        Image.configure({
          inline: false,
          allowBase64: false,
          HTMLAttributes: {
            loading: 'lazy',
          },
        }),
      );
    }
    return list;
  }, [isFull, placeholder]);

  const editor = useEditor({
    extensions,
    content: plainTextToHtml(value),
    editorProps: {
      attributes: {
        class: `tiptap-editor rich-content ${
          isFull ? 'rich-content--full' : 'rich-content--compact'
        } ${minHeightClass ?? (isFull ? 'min-h-[240px]' : 'min-h-[96px]')} px-4 py-3 text-sm text-[#1E1B18] focus:outline-none`,
      },
    },
    onUpdate: ({ editor: instance }) => {
      const next = instance.isEmpty ? '' : instance.getHTML();
      lastEmittedRef.current = next;
      onChange(next);
    },
  });

  // Sync external value changes (e.g. switching which article/event is edited)
  useEffect(() => {
    if (!editor) return;
    const normalized = plainTextToHtml(value);
    if (normalized !== lastEmittedRef.current && normalized !== editor.getHTML()) {
      lastEmittedRef.current = normalized;
      editor.commands.setContent(normalized, { emitUpdate: false });
    }
  }, [editor, value]);

  const plainStats = useMemo(() => {
    const plain = stripHtmlToText(value);
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    return { chars: plain.length, words };
  }, [value]);

  function openLinkPopover() {
    if (!editor) return;
    const currentHref = (editor.getAttributes('link').href as string | undefined) ?? '';
    setLinkUrl(currentHref);
    setLinkError(null);
    setActivePopover((prev) => (prev === 'link' ? 'none' : 'link'));
  }

  function applyLink() {
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setActivePopover('none');
      setLinkError(null);
      return;
    }
    if (!isSafeRichLinkUrl(trimmed)) {
      setLinkError('Liên kết phải bắt đầu bằng https://, http://, mailto:, tel: hoặc /...');
      return;
    }
    const isExternal = /^https?:\/\//i.test(trimmed);
    editor
      .chain()
      .focus()
      .extendMarkRange('link')
      .setLink({
        href: trimmed,
        ...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
      })
      .run();
    setActivePopover('none');
    setLinkError(null);
  }

  function openImagePopover() {
    setImageUrl('');
    setImageAlt('');
    setImageError(null);
    setActivePopover((prev) => (prev === 'image' ? 'none' : 'image'));
  }

  function insertImage() {
    if (!editor || !isFull) return;
    const trimmed = imageUrl.trim();
    if (!trimmed) {
      setImageError('Vui lòng chọn ảnh từ thư viện hoặc nhập đường dẫn ảnh.');
      return;
    }
    if (!isSafeRichImageUrl(trimmed)) {
      setImageError('Đường dẫn ảnh phải bắt đầu bằng https://, http:// hoặc ảnh trong thư viện.');
      return;
    }
    editor
      .chain()
      .focus()
      .setImage({
        src: trimmed,
        alt: imageAlt.trim() || 'Hình ảnh Chùa Xuân Phước',
      })
      .run();
    setActivePopover('none');
    setImageUrl('');
    setImageAlt('');
    setImageError(null);
  }

  function handleBlockFormatChange(val: string) {
    if (!editor) return;
    if (val === 'p') {
      editor.chain().focus().setParagraph().run();
    } else if (val === 'h2') {
      editor.chain().focus().toggleHeading({ level: 2 }).run();
    } else if (val === 'h3') {
      editor.chain().focus().toggleHeading({ level: 3 }).run();
    }
  }

  const currentBlockValue = editor?.isActive('heading', { level: 2 })
    ? 'h2'
    : editor?.isActive('heading', { level: 3 })
      ? 'h3'
      : 'p';

  function btnClass(active: boolean) {
    return `inline-flex items-center justify-center w-8 h-8 rounded transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
      active
        ? 'bg-[#8C4A1D] text-white'
        : 'text-[#44403C] hover:bg-[#EFEAE2] hover:text-[#1E1B18]'
    }`;
  }

  return (
    <div className="border border-[#E4DDD2] rounded-md bg-white overflow-hidden focus-within:border-[#8C4A1D] transition-colors">
      {/* CKEditor-style Toolbar */}
      <div
        role="toolbar"
        aria-label="Thanh công cụ soạn thảo văn bản"
        className="flex flex-wrap items-center gap-1 px-2 py-1.5 bg-[#FAF8F4] border-b border-[#E4DDD2]"
      >
        {/* Undo / Redo */}
        <button
          type="button"
          onClick={() => editor?.chain().focus().undo().run()}
          disabled={!editor?.can().undo()}
          className={btnClass(false)}
          title="Hoàn tác (Ctrl+Z)"
          aria-label="Hoàn tác"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().redo().run()}
          disabled={!editor?.can().redo()}
          className={btnClass(false)}
          title="Làm lại (Ctrl+Y)"
          aria-label="Làm lại"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-[#E4DDD2] mx-1" aria-hidden="true" />

        {/* Block format dropdown (Full mode) */}
        {isFull && (
          <>
            <select
              value={currentBlockValue}
              onChange={(e) => handleBlockFormatChange(e.target.value)}
              aria-label="Kiểu đoạn văn"
              title="Kiểu đoạn văn / Tiêu đề"
              className="h-8 px-2 text-xs font-medium text-[#1E1B18] bg-white border border-[#E4DDD2] rounded hover:border-[#8C4A1D] focus:border-[#8C4A1D] focus:outline-none cursor-pointer"
            >
              <option value="p">Đoạn văn</option>
              <option value="h2">Tiêu đề lớn</option>
              <option value="h3">Tiêu đề phụ</option>
            </select>
            <span className="w-px h-5 bg-[#E4DDD2] mx-1" aria-hidden="true" />
          </>
        )}

        {/* Inline Marks */}
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleBold().run()}
          className={btnClass(Boolean(editor?.isActive('bold')))}
          title="In đậm (Ctrl+B)"
          aria-label="In đậm"
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          className={btnClass(Boolean(editor?.isActive('italic')))}
          title="In nghiêng (Ctrl+I)"
          aria-label="In nghiêng"
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
          className={btnClass(Boolean(editor?.isActive('underline')))}
          title="Gạch chân (Ctrl+U)"
          aria-label="Gạch chân"
        >
          <UnderlineIcon className="w-4 h-4" />
        </button>
        {isFull && (
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleStrike().run()}
            className={btnClass(Boolean(editor?.isActive('strike')))}
            title="Gạch ngang chữ"
            aria-label="Gạch ngang chữ"
          >
            <Strikethrough className="w-4 h-4" />
          </button>
        )}

        <span className="w-px h-5 bg-[#E4DDD2] mx-1" aria-hidden="true" />

        {/* Alignment (Full mode) */}
        {isFull && (
          <>
            <button
              type="button"
              onClick={() => editor?.chain().focus().setTextAlign('left').run()}
              className={btnClass(Boolean(editor?.isActive({ textAlign: 'left' })))}
              title="Căn trái"
              aria-label="Căn trái"
            >
              <AlignLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().setTextAlign('center').run()}
              className={btnClass(Boolean(editor?.isActive({ textAlign: 'center' })))}
              title="Căn giữa"
              aria-label="Căn giữa"
            >
              <AlignCenter className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().setTextAlign('right').run()}
              className={btnClass(Boolean(editor?.isActive({ textAlign: 'right' })))}
              title="Căn phải"
              aria-label="Căn phải"
            >
              <AlignRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().setTextAlign('justify').run()}
              className={btnClass(Boolean(editor?.isActive({ textAlign: 'justify' })))}
              title="Căn đều hai bên"
              aria-label="Căn đều hai bên"
            >
              <AlignJustify className="w-4 h-4" />
            </button>
            <span className="w-px h-5 bg-[#E4DDD2] mx-1" aria-hidden="true" />
          </>
        )}

        {/* Lists & Blocks */}
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          className={btnClass(Boolean(editor?.isActive('bulletList')))}
          title="Danh sách gạch đầu dòng"
          aria-label="Danh sách gạch đầu dòng"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          className={btnClass(Boolean(editor?.isActive('orderedList')))}
          title="Danh sách đánh số"
          aria-label="Danh sách đánh số"
        >
          <ListOrdered className="w-4 h-4" />
        </button>
        {isFull && (
          <>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
              className={btnClass(Boolean(editor?.isActive('blockquote')))}
              title="Trích dẫn / Lời kinh"
              aria-label="Trích dẫn"
            >
              <Quote className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().setHorizontalRule().run()}
              className={btnClass(false)}
              title="Đường kẻ phân cách"
              aria-label="Đường kẻ phân cách"
            >
              <Minus className="w-4 h-4" />
            </button>
          </>
        )}

        <span className="w-px h-5 bg-[#E4DDD2] mx-1" aria-hidden="true" />

        {/* Link & Image */}
        <button
          type="button"
          onClick={openLinkPopover}
          className={btnClass(Boolean(editor?.isActive('link')) || activePopover === 'link')}
          title="Chèn hoặc sửa liên kết"
          aria-label="Chèn liên kết"
        >
          <Link2 className="w-4 h-4" />
        </button>
        {editor?.isActive('link') && (
          <button
            type="button"
            onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
            className={btnClass(false)}
            title="Gỡ liên kết"
            aria-label="Gỡ liên kết"
          >
            <Unlink className="w-4 h-4" />
          </button>
        )}
        {isFull && (
          <button
            type="button"
            onClick={openImagePopover}
            className={btnClass(activePopover === 'image')}
            title="Chèn hình ảnh vào bài"
            aria-label="Chèn hình ảnh"
          >
            <ImagePlus className="w-4 h-4" />
          </button>
        )}

        <span className="w-px h-5 bg-[#E4DDD2] mx-1" aria-hidden="true" />

        {/* Clear Formatting */}
        <button
          type="button"
          onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
          className={btnClass(false)}
          title="Xóa định dạng đang chọn"
          aria-label="Xóa định dạng"
        >
          <RemoveFormatting className="w-4 h-4" />
        </button>
      </div>

      {/* Inline Link Bar (never uses window.prompt) */}
      {activePopover === 'link' && (
        <div className="px-3 py-2.5 bg-[#F3EFE8] border-b border-[#E4DDD2] space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                setLinkError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyLink();
                } else if (e.key === 'Escape') {
                  setActivePopover('none');
                }
              }}
              placeholder="https://... hoặc /duong-dan-trang"
              className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-[#E4DDD2] rounded focus:border-[#8C4A1D] focus:outline-none"
            />
            <button
              type="button"
              onClick={applyLink}
              className="px-3 py-1.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded cursor-pointer whitespace-nowrap"
            >
              Áp dụng
            </button>
            <button
              type="button"
              onClick={() => setActivePopover('none')}
              className="w-7 h-7 inline-flex items-center justify-center text-[#57534E] hover:text-[#1E1B18] rounded cursor-pointer"
              aria-label="Đóng khung chèn liên kết"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {linkError && <p className="text-xs text-[#A12C24]">{linkError}</p>}
        </div>
      )}

      {/* Inline Image Insertion Bar (Full mode) */}
      {activePopover === 'image' && isFull && (
        <div className="px-3 py-2.5 bg-[#F3EFE8] border-b border-[#E4DDD2] space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setImageError(null);
              }}
              placeholder="Dán đường dẫn ảnh (https://... hoặc /uploads/...)"
              className="px-3 py-1.5 text-xs bg-white border border-[#E4DDD2] rounded focus:border-[#8C4A1D] focus:outline-none"
            />
            <input
              type="text"
              value={imageAlt}
              onChange={(e) => setImageAlt(e.target.value)}
              placeholder="Mô tả ảnh (tùy chọn)"
              className="px-3 py-1.5 text-xs bg-white border border-[#E4DDD2] rounded focus:border-[#8C4A1D] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {media.length > 0 ? (
              <select
                value=""
                onChange={(e) => {
                  const chosen = media.find((m) => m.url === e.target.value);
                  if (chosen) {
                    setImageUrl(chosen.url);
                    if (!imageAlt.trim()) setImageAlt(chosen.title);
                    setImageError(null);
                  }
                }}
                className="flex-1 min-w-[180px] max-w-xs px-2.5 py-1.5 text-xs bg-white border border-[#E4DDD2] rounded text-[#57534E]"
              >
                <option value="">Chọn ảnh có sẵn từ Thư viện chùa...</option>
                {media.map((m) => (
                  <option key={m.id} value={m.url}>
                    {m.title}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-[11px] text-[#78716C]">
                Nhập URL ảnh hợp lệ để chèn vào nội dung.
              </span>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={insertImage}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded cursor-pointer whitespace-nowrap"
              >
                Chèn ảnh
              </button>
              <button
                type="button"
                onClick={() => setActivePopover('none')}
                className="px-2.5 py-1.5 text-xs text-[#57534E] hover:text-[#1E1B18] cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
          {imageError && <p className="text-xs text-[#A12C24]">{imageError}</p>}
        </div>
      )}

      {/* Editable Rich Canvas */}
      <EditorContent editor={editor} />

      {/* Quiet Footer Status */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#FAF8F4] border-t border-[#E4DDD2] text-[11px] text-[#78716C]">
        <span>
          {isFull
            ? 'Hỗ trợ in đậm, nghiêng, tiêu đề, danh sách, căn lề, trích dẫn và chèn ảnh.'
            : 'Hỗ trợ in đậm, nghiêng, gạch chân, danh sách và liên kết.'}
        </span>
        <span className="tabular-nums whitespace-nowrap shrink-0">
          {plainStats.words} từ · {plainStats.chars} ký tự
        </span>
      </div>
    </div>
  );
}
