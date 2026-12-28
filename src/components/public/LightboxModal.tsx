import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { MediaItem } from '../../types.ts';
import { SafeImage } from '../SafeImage.tsx';

interface LightboxModalProps {
  item: MediaItem | null;
  onClose: () => void;
}

export function LightboxModal({ item, onClose }: LightboxModalProps) {
  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B18]/85 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-5 right-5 inline-flex items-center justify-center w-10 h-10 text-white/80 hover:text-white hover:bg-white/10 rounded-md transition-colors cursor-pointer"
        aria-label="Đóng ảnh"
      >
        <X className="w-6 h-6" />
      </button>

      <div className="max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
        <div className="overflow-hidden rounded-md bg-[#1E1B18]">
          <SafeImage
            src={item.url}
            alt={item.title}
            className="w-full max-h-[75vh] object-contain mx-auto"
          />
        </div>
        <div className="mt-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-white/90">
          <p className="font-serif text-lg">{item.title}</p>
          <span className="text-xs text-white/60">{item.category}</span>
        </div>
        {item.caption && <p className="mt-1 text-sm text-white/70 max-w-prose">{item.caption}</p>}
      </div>
    </div>
  );
}
