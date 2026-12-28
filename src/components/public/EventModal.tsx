import { useEffect, useState, type FormEvent } from 'react';
import { Check, X } from 'lucide-react';
import type { TempleEvent } from '../../types.ts';
import { api } from '../../lib/api.ts';
import { formatVietnameseDate } from '../../lib/format.ts';
import { SafeImage } from '../SafeImage.tsx';

interface EventModalProps {
  event: TempleEvent | null;
  onClose: () => void;
}

export function EventModal({ event, onClose }: EventModalProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [attendees, setAttendees] = useState(1);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setSuccessMessage(null);
    setFullName('');
    setPhone('');
    setAttendees(1);
    setNote('');
  }, [event]);

  useEffect(() => {
    if (!event) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [event, onClose]);

  if (!event) return null;

  const lines = event.description.split('\n').map((l) => l.trim()).filter(Boolean);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!event) return;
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B18]/60 backdrop-blur-[2px] p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#FAF8F4] rounded-lg border border-[#E4DDD2] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 sm:px-8 py-4 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E4DDD2]">
          <div className="flex items-center gap-2 text-xs text-[#78716C] truncate pr-4">
            <span className="font-medium text-[#8C4A1D]">{event.category}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatVietnameseDate(event.solarDate)}</span>
            <span aria-hidden="true">·</span>
            <span>{event.lunarDate}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center w-9 h-9 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#EFEAE2] rounded-md transition-colors cursor-pointer"
            aria-label="Đóng chi tiết Phật sự"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 sm:px-8 py-8">
          <h2 id="event-modal-title" className="font-serif text-2xl sm:text-3xl font-semibold text-[#1E1B18]">
            {event.title}
          </h2>

          <dl className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-[#E4DDD2] text-sm">
            <div>
              <dt className="text-xs text-[#78716C]">Thời gian</dt>
              <dd className="mt-1 font-medium text-[#1E1B18] tabular-nums">{event.timeRange}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Địa điểm</dt>
              <dd className="mt-1 font-medium text-[#1E1B18]">{event.location}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Quy mô dự kiến</dt>
              <dd className="mt-1 font-medium text-[#1E1B18] tabular-nums">{event.capacity} Phật tử</dd>
            </div>
          </dl>

          {event.imageUrl && (
            <div className="mt-6 overflow-hidden rounded-md bg-[#EFEAE2] aspect-[16/9]">
              <SafeImage src={event.imageUrl} alt={event.title} className="w-full h-full object-cover" />
            </div>
          )}

          <div className="mt-6 space-y-2.5 text-[15px] leading-relaxed text-[#2B2723]">
            {lines.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
          </div>

          {event.allowRegistration && event.status === 'upcoming' && (
            <section className="mt-8 pt-8 border-t border-[#E4DDD2]">
              <h3 className="font-serif text-xl font-semibold text-[#1E1B18]">
                Đăng ký tham dự
              </h3>
              <p className="mt-1.5 text-sm text-[#57534E]">
                Quý Phật tử vui lòng để lại thông tin để Ban Tổ Chức chu đáo chuẩn bị chỗ ngồi và cơm chay.
              </p>

              {successMessage ? (
                <div className="mt-5 p-4 bg-[#285243]/8 border border-[#285243]/25 rounded-md flex items-start gap-3 text-sm text-[#285243]">
                  <Check className="w-5 h-5 shrink-0 mt-0.5" />
                  <p className="font-medium leading-relaxed">{successMessage}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="reg-name" className="block text-xs font-medium text-[#57534E] mb-1.5">
                        Họ và tên *
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ví dụ: Nguyễn Minh Tâm"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:border-[#8C4A1D] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-phone" className="block text-xs font-medium text-[#57534E] mb-1.5">
                        Số điện thoại *
                      </label>
                      <input
                        id="reg-phone"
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
                      <label htmlFor="reg-attendees" className="block text-xs font-medium text-[#57534E] mb-1.5">
                        Số người tham dự
                      </label>
                      <input
                        id="reg-attendees"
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
                      <label htmlFor="reg-note" className="block text-xs font-medium text-[#57534E] mb-1.5">
                        Ghi chú thêm (nếu có)
                      </label>
                      <input
                        id="reg-note"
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
                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2.5 text-sm font-medium text-[#57534E] hover:text-[#1E1B18] transition-colors cursor-pointer"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2.5 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                    >
                      {submitting ? 'Đang gửi...' : 'Xác nhận đăng ký'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
