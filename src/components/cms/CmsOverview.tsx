import { ArrowRight } from 'lucide-react';
import type { AdminOverview } from '../../types.ts';
import {
  formatDateTime,
  formatVietnameseDate,
  MESSAGE_STATUS_LABELS,
  REGISTRATION_STATUS_LABELS,
} from '../../lib/format.ts';

interface CmsOverviewProps {
  overview: AdminOverview;
  onNavigate: (
    tab: 'articles' | 'events' | 'buddhists' | 'prayers' | 'media' | 'messages' | 'settings' | 'database',
  ) => void;
}

export function CmsOverview({ overview, onNavigate }: CmsOverviewProps) {
  const { status, messages, registrations, events } = overview;

  const stats = [
    {
      label: 'Phật tử đã quy y',
      value: status.counts.buddhists,
      sub: `${status.counts.pendingRefuge} đơn chờ quy y`,
      action: () => onNavigate('buddhists'),
    },
    {
      label: 'Sớ cầu an / cầu siêu',
      value: status.counts.prayers,
      sub:
        status.counts.pendingPrayerEdits > 0
          ? `${status.counts.pendingPrayerEdits} bản nháp chờ duyệt · ${status.counts.cauAnPrayers} cầu an`
          : `${status.counts.cauAnPrayers} cầu an · ${status.counts.cauSieuPrayers} cầu siêu`,
      action: () => onNavigate('prayers'),
    },
    {
      label: 'Bài viết đã đăng',
      value: status.counts.publishedArticles,
      sub: `Tổng cộng ${status.counts.articles} bài viết`,
      action: () => onNavigate('articles'),
    },
    {
      label: 'Lời nhắn chưa đọc',
      value: status.counts.unreadMessages,
      sub: `${status.counts.upcomingEvents} Phật sự sắp tới`,
      action: () => onNavigate('messages'),
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header banner with active storage summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E4DDD2]">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#1E1B18]">Tổng quan nội dung</h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Chế độ lưu trữ hiện tại:{' '}
            <span className="font-medium text-[#1E1B18]">
              {status.driver === 'mysql' ? 'MySQL / MariaDB (CloudPanel)' : 'JSON cục bộ (tạm thời)'}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('articles')}
            className="px-4 py-2 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Quản lý bài viết
          </button>
          <button
            type="button"
            onClick={() => onNavigate('database')}
            className="px-4 py-2 text-xs font-medium text-[#1E1B18] bg-white hover:bg-[#F3EFE8] border border-[#E4DDD2] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sao lưu & MySQL
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.action}
            className="text-left p-5 bg-white border border-[#E4DDD2] hover:border-[#8C4A1D]/50 rounded-lg transition-colors cursor-pointer"
          >
            <p className="text-xs text-[#78716C]">{item.label}</p>
            <p className="mt-2 font-serif text-3xl font-semibold text-[#1E1B18] tabular-nums">
              {item.value}
            </p>
            <p className="mt-1.5 text-xs text-[#57534E] tabular-nums">{item.sub}</p>
          </button>
        ))}
      </div>

      {/* Recent Inquiries & Registrations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E4DDD2] rounded-lg">
          <div className="px-5 py-4 border-b border-[#E4DDD2] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1E1B18]">Lời cầu an & Liên hệ mới</h3>
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#8C4A1D] hover:underline cursor-pointer"
            >
              Xem tất cả
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {messages.length === 0 ? (
            <p className="p-6 text-sm text-[#78716C]">Chưa có lời nhắn nào.</p>
          ) : (
            <div className="divide-y divide-[#E4DDD2]">
              {messages.slice(0, 4).map((msg) => (
                <div key={msg.id} className="px-5 py-3.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-medium text-[#1E1B18] truncate">{msg.fullName}</p>
                    <span className="text-xs text-[#78716C] whitespace-nowrap shrink-0">
                      {MESSAGE_STATUS_LABELS[msg.status] ?? msg.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#57534E] truncate">
                    {msg.topic} · {formatDateTime(msg.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-[#E4DDD2] rounded-lg">
          <div className="px-5 py-4 border-b border-[#E4DDD2] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1E1B18]">Đăng ký khóa tu gần đây</h3>
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#8C4A1D] hover:underline cursor-pointer"
            >
              Quản lý
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {registrations.length === 0 ? (
            <p className="p-6 text-sm text-[#78716C]">Chưa có đăng ký khóa tu nào.</p>
          ) : (
            <div className="divide-y divide-[#E4DDD2]">
              {registrations.slice(0, 4).map((reg) => (
                <div key={reg.id} className="px-5 py-3.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-medium text-[#1E1B18] truncate">
                      {reg.fullName} ({reg.attendees} người)
                    </p>
                    <span className="text-xs text-[#78716C] whitespace-nowrap shrink-0">
                      {REGISTRATION_STATUS_LABELS[reg.status] ?? reg.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#57534E] truncate">{reg.eventTitle}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Upcoming Events Snapshot */}
      <section className="bg-white border border-[#E4DDD2] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4DDD2] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#1E1B18]">Lịch Phật sự sắp tới</h3>
          <button
            type="button"
            onClick={() => onNavigate('events')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#8C4A1D] hover:underline cursor-pointer"
          >
            Chỉnh sửa lịch
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF8F4] text-xs text-[#78716C] border-b border-[#E4DDD2]">
              <tr>
                <th className="py-2.5 px-5 font-medium">Ngày dương</th>
                <th className="py-2.5 px-5 font-medium">Ngày âm</th>
                <th className="py-2.5 px-5 font-medium">Tên Phật sự</th>
                <th className="py-2.5 px-5 font-medium">Địa điểm</th>
                <th className="py-2.5 px-5 font-medium text-right">Quy mô</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD2]">
              {events.slice(0, 5).map((ev) => (
                <tr key={ev.id} className="hover:bg-[#FAF8F4]/70">
                  <td className="py-3 px-5 tabular-nums whitespace-nowrap text-[#1E1B18]">
                    {formatVietnameseDate(ev.solarDate)}
                  </td>
                  <td className="py-3 px-5 whitespace-nowrap text-[#8C4A1D] text-xs">
                    {ev.lunarDate}
                  </td>
                  <td className="py-3 px-5 font-medium text-[#1E1B18]">{ev.title}</td>
                  <td className="py-3 px-5 text-[#57534E]">{ev.location}</td>
                  <td className="py-3 px-5 text-right tabular-nums text-[#57534E]">
                    {ev.capacity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
