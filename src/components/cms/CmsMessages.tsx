import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type {
  ContactMessage,
  EventRegistration,
  MessageStatus,
  RegistrationStatus,
} from '../../types.ts';
import { api } from '../../lib/api.ts';
import {
  formatDateTime,
  MESSAGE_STATUS_LABELS,
  REGISTRATION_STATUS_LABELS,
} from '../../lib/format.ts';

interface CmsMessagesProps {
  messages: ContactMessage[];
  registrations: EventRegistration[];
  onRefresh: () => Promise<void>;
}

export function CmsMessages({ messages, registrations, onRefresh }: CmsMessagesProps) {
  const [subTab, setSubTab] = useState<'messages' | 'registrations'>('messages');
  const [error, setError] = useState<string | null>(null);

  async function handleMsgStatus(id: string, status: MessageStatus) {
    setError(null);
    try {
      await api.updateMessageStatus(id, status);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    }
  }

  async function handleDeleteMsg(id: string) {
    if (!window.confirm('Xóa lời nhắn này?')) return;
    setError(null);
    try {
      await api.deleteMessage(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa lời nhắn.');
    }
  }

  async function handleRegStatus(id: string, status: RegistrationStatus) {
    setError(null);
    try {
      await api.updateRegistrationStatus(id, status);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    }
  }

  async function handleDeleteReg(id: string) {
    if (!window.confirm('Xóa lượt đăng ký này?')) return;
    setError(null);
    try {
      await api.deleteRegistration(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa đăng ký.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E4DDD2]">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#1E1B18]">
            Hộp thư & Đăng ký khóa tu
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Theo dõi lời cầu an, liên hệ từ Phật tử và danh sách đăng ký tham dự Phật sự.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#F3EFE8] border border-[#E4DDD2] rounded-md self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('messages')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'messages' ? 'bg-white text-[#1E1B18]' : 'text-[#57534E]'
            }`}
          >
            Lời cầu an ({messages.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('registrations')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'registrations' ? 'bg-white text-[#1E1B18]' : 'text-[#57534E]'
            }`}
          >
            Đăng ký khóa tu ({registrations.length})
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-[#A12C24]">{error}</p>}

      {subTab === 'messages' ? (
        <div className="space-y-3">
          {messages.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#78716C] bg-white border border-[#E4DDD2] rounded-lg">
              Chưa có lời nhắn nào được gửi đến.
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className="p-5 bg-white border border-[#E4DDD2] rounded-lg space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#1E1B18]">{msg.fullName}</h3>
                    <p className="text-xs text-[#78716C] mt-0.5 tabular-nums">
                      {msg.phone}
                      {msg.email ? ` · ${msg.email}` : ''} · {msg.topic} ·{' '}
                      {formatDateTime(msg.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={msg.status}
                      onChange={(e) => handleMsgStatus(msg.id, e.target.value as MessageStatus)}
                      className="px-2.5 py-1.5 text-xs bg-[#FAF8F4] border border-[#E4DDD2] rounded text-[#1E1B18]"
                      aria-label="Trạng thái lời nhắn"
                    >
                      {Object.entries(MESSAGE_STATUS_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleDeleteMsg(msg.id)}
                      className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#A12C24] hover:bg-[#A12C24]/10 rounded cursor-pointer"
                      aria-label="Xóa lời nhắn"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-[#2B2723] pt-2 border-t border-[#E4DDD2]/70">
                  {msg.message}
                </p>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E4DDD2] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FAF8F4] text-xs text-[#78716C] border-b border-[#E4DDD2]">
                <tr>
                  <th className="py-3 px-4 font-medium">Người đăng ký</th>
                  <th className="py-3 px-4 font-medium">Phật sự / Khóa tu</th>
                  <th className="py-3 px-4 font-medium text-right">Số người</th>
                  <th className="py-3 px-4 font-medium">Trạng thái</th>
                  <th className="py-3 px-4 font-medium text-right">Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DDD2]">
                {registrations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-[#78716C]">
                      Chưa có đăng ký tham dự nào.
                    </td>
                  </tr>
                ) : (
                  registrations.map((reg) => (
                    <tr key={reg.id} className="hover:bg-[#FAF8F4]/70">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#1E1B18]">{reg.fullName}</p>
                        <p className="text-xs text-[#78716C] tabular-nums">
                          {reg.phone} · {formatDateTime(reg.createdAt)}
                        </p>
                        {reg.note && (
                          <p className="text-xs text-[#57534E] mt-1 italic">“{reg.note}”</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#1E1B18]">{reg.eventTitle}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#1E1B18]">
                        {reg.attendees}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <select
                          value={reg.status}
                          onChange={(e) =>
                            handleRegStatus(reg.id, e.target.value as RegistrationStatus)
                          }
                          className="px-2.5 py-1 text-xs bg-[#FAF8F4] border border-[#E4DDD2] rounded text-[#1E1B18]"
                        >
                          {Object.entries(REGISTRATION_STATUS_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteReg(reg.id)}
                          className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#A12C24] hover:bg-[#A12C24]/10 rounded cursor-pointer"
                          aria-label="Xóa đăng ký"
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
      )}
    </div>
  );
}
