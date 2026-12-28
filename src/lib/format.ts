export function formatVietnameseDate(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

export function formatDayMonth(isoDate: string): { day: string; monthYear: string } {
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return { day: '--', monthYear: isoDate };
  const [year, month, day] = parts;
  return {
    day,
    monthYear: `Tháng ${Number(month)}, ${year}`,
  };
}

export function formatDateTime(isoDateTime: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoDateTime));
  } catch {
    return isoDateTime;
  }
}

export function sanitizeImageSrc(raw: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (value.startsWith('/src/assets/') || value.startsWith('/uploads/')) {
    return value.includes('..') ? '' : value;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export const MESSAGE_STATUS_LABELS: Record<string, string> = {
  unread: 'Chưa đọc',
  read: 'Đã xem',
  resolved: 'Đã xử lý',
};

export const REGISTRATION_STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  cancelled: 'Đã hủy',
};

export const EVENT_STATUS_LABELS: Record<string, string> = {
  upcoming: 'Sắp diễn ra',
  completed: 'Đã hoàn mãn',
};

export const ARTICLE_STATUS_LABELS: Record<string, string> = {
  published: 'Đã đăng',
  draft: 'Bản nháp',
};

export const PRAYER_TYPE_LABELS: Record<string, string> = {
  cau_an: 'Cầu an',
  cau_sieu: 'Cầu siêu',
};

export const BUDDHIST_GROUPS = [
  'Phật tử tại gia',
  'Đạo tràng tu học',
  'Ban Hộ tự',
  'Ban Từ thiện',
  'Gia đình Phật tử',
  'Thanh niên Phật tử',
];

export const LIFE_STATUS_LABELS: Record<string, string> = {
  living: 'Sống',
  deceased: 'Chết',
};
