import { useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { PrayerRequest, PrayerType } from '../../types.ts';
import { api } from '../../lib/api.ts';
import {
  formatDateTime,
  PRAYER_TYPE_LABELS,
} from '../../lib/format.ts';

interface CmsPrayersProps {
  prayers: PrayerRequest[];
  onRefresh: () => Promise<void>;
}

interface PrayerFormState {
  registrationCode: string;
  type: PrayerType;
  requesterName: string;
  phone: string;
  address: string;
  namesList: string;
  note: string;
  isPublic: boolean;
}

function emptyPrayerForm(): PrayerFormState {
  return {
    registrationCode: '',
    type: 'cau_an',
    requesterName: '',
    phone: '',
    address: '',
    namesList: '',
    note: '',
    isPublic: false,
  };
}

function normalizeVn(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .trim();
}

function escapeCsvCell(val: string | number | null | undefined): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

export function CmsPrayers({ prayers, onRefresh }: CmsPrayersProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | PrayerType>('all');
  const [onlyPendingDrafts, setOnlyPendingDrafts] = useState(false);
  const [editing, setEditing] = useState<PrayerRequest | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<PrayerFormState>(() => emptyPrayerForm());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pendingDraftCount = useMemo(
    () => prayers.filter((p) => Boolean(p.pendingEdit)).length,
    [prayers],
  );

  const filtered = useMemo(() => {
    const q = normalizeVn(search);
    return prayers
      .filter((p) => {
        if (typeFilter !== 'all' && p.type !== typeFilter) return false;
        if (onlyPendingDrafts && !p.pendingEdit) return false;
        if (!q) return true;
        return (
          normalizeVn(p.registrationCode || '').includes(q) ||
          normalizeVn(p.requesterName).includes(q) ||
          normalizeVn(p.phone).includes(q) ||
          normalizeVn(p.namesList).includes(q) ||
          (p.pendingEdit ? normalizeVn(p.pendingEdit.namesList).includes(q) : false)
        );
      })
      .sort((a, b) => {
        // Surface records with pending edit drafts first for quick admin review
        if (Boolean(a.pendingEdit) !== Boolean(b.pendingEdit)) {
          return a.pendingEdit ? -1 : 1;
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [prayers, search, typeFilter, onlyPendingDrafts]);

  async function handleCopyCode(id: string, code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // ignore
    }
  }

  function openCreate() {
    setEditing(null);
    setCreating(true);
    setForm(emptyPrayerForm());
    setError(null);
    setNotice(null);
  }

  function openEdit(p: PrayerRequest) {
    setCreating(false);
    setEditing(p);
    setForm({
      registrationCode: p.registrationCode || '',
      type: p.type,
      requesterName: p.requesterName,
      phone: p.phone,
      address: p.address,
      namesList: p.namesList,
      note: p.note,
      isPublic: p.isPublic,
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
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        registrationCode: form.registrationCode.trim().toUpperCase() || undefined,
      };
      if (editing) {
        const updated = await api.updatePrayer(editing.id, payload);
        setNotice(`Đã cập nhật sớ (${updated.registrationCode}).`);
      } else {
        const created = await api.createPrayer(payload);
        setNotice(`Đã thêm sớ mới với Số đăng ký ${created.registrationCode}.`);
      }
      await onRefresh();
      closeEditor();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu sớ.');
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePublic(p: PrayerRequest) {
    setError(null);
    try {
      await api.updatePrayerVisibility(p.id, !p.isPublic);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thay đổi hiển thị công khai.');
    }
  }

  async function handleReviewDraft(p: PrayerRequest, action: 'approve' | 'reject') {
    setReviewingId(p.id);
    setError(null);
    setNotice(null);
    try {
      await api.reviewPrayerEdit(p.id, action);
      setNotice(
        action === 'approve'
          ? `Đã duyệt và lưu bản chỉnh sửa mới cho sớ ${p.registrationCode}.`
          : `Đã từ chối bản nháp chỉnh sửa của sớ ${p.registrationCode}.`,
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý bản nháp chỉnh sửa.');
    } finally {
      setReviewingId(null);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await api.deletePrayer(id);
      setConfirmDeleteId(null);
      setNotice('Đã xóa sớ khỏi danh sách.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa sớ.');
    }
  }

  function handleExportCsv() {
    const header = [
      'Số đăng ký',
      'Loại sớ',
      'Trai chủ đại diện',
      'Số điện thoại',
      'Địa chỉ',
      'Danh sách tên',
      'Ghi chú',
      'Cho phép tra cứu tên',
      'Ngày đăng ký',
      'Ngày cập nhật',
    ];
    const rows = filtered.map((p) =>
      [
        escapeCsvCell(p.registrationCode),
        escapeCsvCell(PRAYER_TYPE_LABELS[p.type]),
        escapeCsvCell(p.requesterName),
        escapeCsvCell(p.phone),
        escapeCsvCell(p.address),
        escapeCsvCell(p.namesList.replace(/\n+/g, '; ')),
        escapeCsvCell(p.note),
        escapeCsvCell(p.isPublic ? 'Công khai tên' : 'Chỉ tra bằng mã'),
        escapeCsvCell(formatDateTime(p.createdAt)),
        escapeCsvCell(formatDateTime(p.updatedAt)),
      ].join(','),
    );
    const csvContent = `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `danh-sach-cau-an-cau-sieu-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E4DDD2]">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#1E1B18]">
            Danh sách Cầu an & Cầu siêu
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Quản lý danh sách cầu an, cầu siêu và thiết lập hiển thị tra cứu công khai (luôn ẩn SĐT/địa chỉ).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-[#1E1B18] bg-white hover:bg-[#F3EFE8] border border-[#E4DDD2] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất CSV in sớ
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm sớ mới
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-3 text-sm text-[#285243] bg-[#285243]/8 border border-[#285243]/25 rounded-md">
          {notice}
        </div>
      )}
      {error && !creating && !editing && (
        <p className="text-sm text-[#A12C24]" role="alert">
          {error}
        </p>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm Số đăng ký, tên trai chủ, người cầu..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E4DDD2] rounded-md focus:border-[#8C4A1D] focus:outline-none"
          />
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-[#F3EFE8] border border-[#E4DDD2] rounded-md self-start md:self-auto">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'cau_an', label: 'Cầu an' },
              { id: 'cau_sieu', label: 'Cầu siêu' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                typeFilter === t.id ? 'bg-white text-[#1E1B18]' : 'text-[#57534E]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setOnlyPendingDrafts((prev) => !prev)}
          className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap self-start md:self-auto cursor-pointer ${
            onlyPendingDrafts
              ? 'bg-[#8C4A1D] text-white border-[#8C4A1D]'
              : pendingDraftCount > 0
                ? 'bg-[#8C4A1D]/8 text-[#8C4A1D] border-[#8C4A1D]/30 hover:bg-[#8C4A1D]/15'
                : 'bg-white text-[#57534E] border-[#E4DDD2] hover:text-[#1E1B18]'
          }`}
        >
          Bản nháp chờ duyệt ({pendingDraftCount})
        </button>
      </div>

      {/* Cards List */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#78716C] bg-white border border-[#E4DDD2] rounded-lg">
            Chưa có danh sách cầu an / cầu siêu phù hợp.
          </div>
        ) : (
          filtered.map((p) => (
            <article
              key={p.id}
              className="p-5 bg-white border border-[#E4DDD2] rounded-lg space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(p.id, p.registrationCode)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 font-mono font-semibold text-[#1E1B18] bg-[#F3EFE8] hover:bg-[#EAE2D6] border border-[#E4DDD2] rounded cursor-pointer"
                      title="Sao chép Số đăng ký"
                    >
                      {p.registrationCode}
                      {copiedId === p.id ? (
                        <Check className="w-3 h-3 text-[#285243]" />
                      ) : (
                        <Copy className="w-3 h-3 text-[#78716C]" />
                      )}
                    </button>
                    <span className="font-semibold text-[#8C4A1D]">
                      {PRAYER_TYPE_LABELS[p.type]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Đăng ký: {formatDateTime(p.createdAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Cập nhật: {formatDateTime(p.updatedAt)}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold text-[#1E1B18]">
                    Trai chủ: {p.requesterName}
                    <span className="ml-2 text-xs font-normal text-[#57534E] tabular-nums">
                      ({p.phone})
                    </span>
                  </h3>
                  {p.address && <p className="text-xs text-[#78716C] mt-0.5">{p.address}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTogglePublic(p)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                      p.isPublic
                        ? 'text-[#285243] border-[#285243]/30 bg-[#285243]/5'
                        : 'text-[#78716C] border-[#E4DDD2] bg-white hover:text-[#1E1B18]'
                    }`}
                  >
                    {p.isPublic ? 'Đang công khai' : 'Nội bộ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#F3EFE8] rounded cursor-pointer"
                    aria-label="Sửa sớ"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {confirmDeleteId === p.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id)}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-[#A12C24] rounded cursor-pointer"
                      >
                        Xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-xs text-[#57534E] cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(p.id)}
                      className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#A12C24] hover:bg-[#A12C24]/10 rounded cursor-pointer"
                      aria-label="Xóa sớ"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E4DDD2]/70 text-sm text-[#2B2723] space-y-1">
                {p.namesList
                  .split(/\n+/)
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
              </div>
              {p.note && <p className="text-xs italic text-[#78716C]">Ghi chú: {p.note}</p>}

              {p.pendingEdit && (
                <div className="mt-3 p-4 bg-[#FAF8F4] border border-[#8C4A1D]/35 rounded-md space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#E4DDD2]">
                    <div>
                      <p className="text-xs font-semibold text-[#8C4A1D]">
                        Bản nháp chỉnh sửa chờ duyệt
                      </p>
                      <p className="text-xs text-[#78716C] mt-0.5 tabular-nums">
                        Gửi lúc: {formatDateTime(p.pendingEdit.submittedAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={reviewingId === p.id}
                        onClick={() => void handleReviewDraft(p, 'reject')}
                        className="px-3 py-1.5 text-xs font-medium text-[#A12C24] bg-white hover:bg-[#A12C24]/10 border border-[#A12C24]/30 disabled:opacity-60 rounded transition-colors cursor-pointer"
                      >
                        Từ chối bản nháp
                      </button>
                      <button
                        type="button"
                        disabled={reviewingId === p.id}
                        onClick={() => void handleReviewDraft(p, 'approve')}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded transition-colors cursor-pointer"
                      >
                        {reviewingId === p.id ? 'Đang xử lý...' : 'Duyệt & Lưu bản mới'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 text-sm text-[#1E1B18]">
                    {p.pendingEdit.requesterName !== p.requesterName && (
                      <p className="text-xs text-[#57534E]">
                        Trai chủ mới:{' '}
                        <span className="font-semibold text-[#1E1B18]">
                          {p.pendingEdit.requesterName}
                        </span>
                      </p>
                    )}
                    {p.pendingEdit.isPublic !== p.isPublic && (
                      <p className="text-xs text-[#57534E]">
                        Hiển thị tra cứu mới:{' '}
                        <span className="font-semibold text-[#1E1B18]">
                          {p.pendingEdit.isPublic ? 'Đang công khai theo tên' : 'Nội bộ (chỉ tra bằng mã)'}
                        </span>
                      </p>
                    )}
                    <div>
                      <p className="text-xs font-medium text-[#57534E] mb-1">
                        Danh sách tên đề xuất cập nhật:
                      </p>
                      <div className="p-3 bg-white border border-[#E4DDD2] rounded space-y-1 text-sm text-[#2B2723]">
                        {p.pendingEdit.namesList
                          .split(/\n+/)
                          .map((line) => line.trim())
                          .filter(Boolean)
                          .map((line, idx) => (
                            <p key={idx}>{line}</p>
                          ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </article>
          ))
        )}
      </div>

      {/* Create / Edit Modal */}
      {(creating || editing) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B18]/50 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-[#E4DDD2] rounded-lg shadow-xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-[#E4DDD2]">
              <h3 className="font-serif text-xl font-semibold text-[#1E1B18]">
                {editing ? 'Chỉnh sửa sớ Cầu an / Cầu siêu' : 'Thêm sớ mới'}
              </h3>
              <button
                type="button"
                onClick={closeEditor}
                className="w-9 h-9 inline-flex items-center justify-center text-[#57534E] hover:bg-[#F3EFE8] rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">Loại sớ</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as PrayerType })}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
                  >
                    <option value="cau_an">Cầu an</option>
                    <option value="cau_sieu">Cầu siêu</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Số đăng ký (để trống để tự động cấp)
                  </label>
                  <input
                    type="text"
                    value={form.registrationCode}
                    onChange={(e) =>
                      setForm({ ...form, registrationCode: e.target.value.toUpperCase() })
                    }
                    placeholder="VD: XP-CA-0004"
                    className="w-full px-3.5 py-2 text-sm font-mono bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Trai chủ đại diện *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.requesterName}
                    onChange={(e) => setForm({ ...form, requesterName: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Số điện thoại *
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">Địa chỉ</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                  Danh sách tên cầu an / hương linh (mỗi người 1 dòng) *
                </label>
                <textarea
                  rows={5}
                  required
                  value={form.namesList}
                  onChange={(e) => setForm({ ...form, namesList: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">Ghi chú</label>
                <input
                  type="text"
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-[#1E1B18] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isPublic}
                  onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
                  className="w-4 h-4 accent-[#8C4A1D]"
                />
                Cho phép tra cứu công khai theo tên trai chủ (luôn ẩn SĐT &amp; địa chỉ; mã đăng ký luôn tra được)
              </label>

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
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Lưu sớ'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
