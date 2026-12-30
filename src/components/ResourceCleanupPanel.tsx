import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileSearch,
  History,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  CleanupActionType,
  CleanupApprovalProposal,
  CleanupAuditLogEntry,
  CleanupClassification,
  CleanupResourceItem,
  CleanupScanReport,
  Lang,
  RoleId,
} from '../types.ts';
import {
  approveCleanupProposalApi,
  createCleanupProposalApi,
  executeCleanupProposalApi,
  fetchCleanupStatus,
  rejectCleanupProposalApi,
  runCleanupScan,
} from '../api.ts';
import { formatDateTime, tr } from '../i18n.ts';

interface ResourceCleanupPanelProps {
  lang: Lang;
  role: RoleId;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

type CleanupTabId =
  | 'all'
  | 'orphans'
  | 'duplicates'
  | 'archive'
  | 'protected'
  | 'approvals'
  | 'logs';

const CLASS_LABEL_VI: Record<CleanupClassification, string> = {
  ACTIVE_PROTECTED: 'Đang hoạt động (Bảo vệ)',
  SHARED_PROTECTED: 'Dùng chung / Pro (Bảo vệ)',
  HISTORICAL_ARCHIVE: 'Lịch sử (Cần lưu trữ)',
  DUPLICATE_CANDIDATE: 'Nghi trùng lặp',
  TEST_CANDIDATE: 'Dự án thử nghiệm',
  ORPHAN_CANDIDATE: 'Nghi mồ côi',
  UNKNOWN_BLOCKED: 'Chưa đủ bằng chứng (Chặn)',
};

const ACTION_LABEL_VI: Record<CleanupActionType, string> = {
  none_protected: 'Giữ nguyên (Bảo vệ)',
  archive_repo: 'Lưu trữ GitHub (Archive)',
  pause_vercel: 'Tạm dừng Vercel (Pause)',
  delete_repo: 'Xóa repo (cần Owner)',
  delete_vercel: 'Xóa project (cần Owner)',
  review_manual: 'Kiểm tra thủ công',
};

const RISK_BADGE_CLASS: Record<string, string> = {
  none: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  low: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  medium: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  high: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-900',
  critical: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
};

const CLASS_BADGE_CLASS: Record<CleanupClassification, string> = {
  ACTIVE_PROTECTED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  SHARED_PROTECTED: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900',
  HISTORICAL_ARCHIVE: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  DUPLICATE_CANDIDATE: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  TEST_CANDIDATE: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900',
  ORPHAN_CANDIDATE: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-900',
  UNKNOWN_BLOCKED: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
};

const PROPOSAL_STATUS_VI: Record<CleanupApprovalProposal['status'], string> = {
  pending_owner_approval: 'Chờ Owner duyệt',
  approved: 'Đã duyệt',
  executed: 'Đã thực thi',
  rejected: 'Đã từ chối',
  invalidated_changed: 'Mất hiệu lực (bằng chứng thay đổi)',
};

export const ResourceCleanupPanel: React.FC<ResourceCleanupPanelProps> = ({
  lang,
  role,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<CleanupTabId>('all');
  const [report, setReport] = useState<CleanupScanReport | null>(null);
  const [proposals, setProposals] = useState<CleanupApprovalProposal[]>([]);
  const [logs, setLogs] = useState<CleanupAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'github_repo' | 'vercel_project'>('all');
  const [classFilter, setClassFilter] = useState<'all' | CleanupClassification>('all');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [proposalReason, setProposalReason] = useState('');

  // Live execution requires explicit opt-in + exact ID confirmation per proposal
  const [liveModeByProposal, setLiveModeByProposal] = useState<Record<string, boolean>>({});
  const [confirmTextByProposal, setConfirmTextByProposal] = useState<Record<string, string>>({});
  const [rejectReasonByProposal, setRejectReasonByProposal] = useState<Record<string, string>>({});

  const canScan = role === 'owner' || role === 'administrator' || role === 'operator';
  const canPropose = role === 'owner' || role === 'administrator' || role === 'operator';
  const isOwner = role === 'owner';

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchCleanupStatus();
      setReport(res.cleanupState.lastScan || null);
      setProposals(res.cleanupState.proposals || []);
      setLogs(res.cleanupState.logs || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải trạng thái trung tâm dọn dẹp.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await runCleanupScan();
      setReport(res.report);
      setLogs((prev) => [res.log, ...prev]);
      setSelectedIds({});
      setError(null);
      onNotify(
        `Đã quét ${res.report.totalResources} tài nguyên (${res.report.source === 'live_api' ? 'Live API' : 'Kho cache'}) — chế độ chỉ đọc.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Quét tài nguyên thất bại.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const tabItems = useMemo<CleanupResourceItem[]>(() => {
    const items = report?.items || [];
    let filtered = items;
    if (activeTab === 'orphans') {
      filtered = items.filter((i) => i.classification === 'ORPHAN_CANDIDATE' || i.classification === 'TEST_CANDIDATE');
    } else if (activeTab === 'duplicates') {
      filtered = items.filter((i) => i.classification === 'DUPLICATE_CANDIDATE');
    } else if (activeTab === 'archive') {
      filtered = items.filter((i) => i.classification === 'HISTORICAL_ARCHIVE');
    } else if (activeTab === 'protected') {
      filtered = items.filter(
        (i) => i.classification === 'ACTIVE_PROTECTED' || i.classification === 'SHARED_PROTECTED'
      );
    }

    if (kindFilter !== 'all') {
      filtered = filtered.filter((i) => i.kind === kindFilter);
    }
    if (classFilter !== 'all') {
      filtered = filtered.filter((i) => i.classification === classFilter);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      filtered = filtered.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.exactId.toLowerCase().includes(q) ||
          i.id.toLowerCase().includes(q) ||
          (i.ownerOrTeam || '').toLowerCase().includes(q) ||
          i.matchedProjectCodes.some((c) => c.toLowerCase().includes(q)) ||
          i.reasonVi.toLowerCase().includes(q)
      );
    }
    return filtered;
  }, [report, activeTab, kindFilter, classFilter, searchQuery]);

  const selectedResourceIds = useMemo(
    () => Object.entries(selectedIds).filter(([, checked]) => checked).map(([id]) => id),
    [selectedIds]
  );

  const toggleSelect = (id: string, canDelete: boolean) => {
    if (!canDelete) return;
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCreateProposal = async () => {
    if (selectedResourceIds.length === 0) {
      onNotify('Hãy chọn ít nhất 1 tài nguyên đủ điều kiện (không bị bảo vệ/chặn).', 'error');
      return;
    }
    setBusyId('create-proposal');
    try {
      const reason =
        proposalReason.trim() ||
        `Đề xuất rà soát dọn dẹp ${selectedResourceIds.length} tài nguyên (mặc định Dry-Run).`;
      const res = await createCleanupProposalApi({
        resourceIds: selectedResourceIds,
        reasonVi: reason,
      });
      setProposals((prev) => [res.proposal, ...prev]);
      setLogs((prev) => [res.log, ...prev]);
      setSelectedIds({});
      setProposalReason('');
      setActiveTab('approvals');
      onNotify(`Đã tạo đề xuất ${res.proposal.id} chờ Owner phê duyệt.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Tạo đề xuất thất bại.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (proposalId: string) => {
    setBusyId(proposalId);
    try {
      const res = await approveCleanupProposalApi(proposalId);
      setProposals((prev) => prev.map((p) => (p.id === proposalId ? res.proposal : p)));
      setLogs((prev) => [res.log, ...prev]);
      onNotify(`Đã phê duyệt đề xuất ${proposalId}. Vẫn có thể chạy Dry-Run trước.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Phê duyệt thất bại.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (proposalId: string) => {
    setBusyId(proposalId);
    try {
      const reason = (rejectReasonByProposal[proposalId] || '').trim() || 'Owner từ chối đề xuất.';
      const res = await rejectCleanupProposalApi(proposalId, reason);
      setProposals((prev) => prev.map((p) => (p.id === proposalId ? res.proposal : p)));
      setLogs((prev) => [res.log, ...prev]);
      onNotify(`Đã từ chối đề xuất ${proposalId}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Từ chối đề xuất thất bại.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleExecute = async (proposal: CleanupApprovalProposal, forceDryRun?: boolean) => {
    const useLive = forceDryRun ? false : Boolean(liveModeByProposal[proposal.id]);
    const dryRun = !useLive;
    const confirmExactIds = dryRun
      ? undefined
      : (confirmTextByProposal[proposal.id] || '')
          .split(/[\s,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);

    if (!dryRun && (!confirmExactIds || confirmExactIds.length === 0)) {
      onNotify('Vui lòng nhập chính xác danh sách ID tài nguyên để xác nhận thực thi thực tế.', 'error');
      return;
    }

    setBusyId(proposal.id);
    try {
      const res = await executeCleanupProposalApi(proposal.id, { dryRun, confirmExactIds });
      setProposals((prev) => prev.map((p) => (p.id === proposal.id ? res.proposal : p)));
      setLogs((prev) => [res.log, ...prev]);
      onNotify(
        dryRun
          ? `Dry-Run hoàn tất cho ${proposal.id} (${res.simulatedActions?.length || 0} hành động mô phỏng, không thay đổi thật).`
          : `Đã thực thi ${proposal.id} — kiểm tra sau thực thi: ${res.postCheckStatus || 'skipped'}.`
      );
    } catch (err) {
      void loadStatus();
      onNotify(err instanceof Error ? err.message : 'Thực thi thất bại.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ id: CleanupTabId; label: string; count?: number }> = [
    { id: 'all', label: 'Quét toàn bộ', count: report?.totalResources },
    {
      id: 'orphans',
      label: 'Tài nguyên nghi ngờ mồ côi',
      count: report
        ? report.countsByClass.ORPHAN_CANDIDATE + report.countsByClass.TEST_CANDIDATE
        : undefined,
    },
    { id: 'duplicates', label: 'Tài nguyên tạo trùng', count: report?.countsByClass.DUPLICATE_CANDIDATE },
    { id: 'archive', label: 'Tài nguyên cần lưu trữ', count: report?.countsByClass.HISTORICAL_ARCHIVE },
    {
      id: 'protected',
      label: 'Tài nguyên được bảo vệ',
      count: report
        ? report.countsByClass.ACTIVE_PROTECTED + report.countsByClass.SHARED_PROTECTED
        : undefined,
    },
    {
      id: 'approvals',
      label: 'Tài nguyên chờ phê duyệt',
      count: proposals.filter((p) => p.status === 'pending_owner_approval' || p.status === 'approved').length,
    },
    { id: 'logs', label: 'Nhật ký dọn dẹp', count: logs.length },
  ];

  const isTableView = activeTab !== 'approvals' && activeTab !== 'logs';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr(
                lang,
                'Trung tâm dọn dẹp tài nguyên & Kiểm soát chi phí (V3.8.2)',
                'Resource Cleanup Center & Cost Control (V3.8.2)'
              )}
            </h3>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Mặc định <strong>chỉ đọc &amp; Dry-Run</strong>. Không tự coi tài nguyên chưa liên kết là mồ côi.
            Chặn xóa <strong>Supabase, Neon, Firebase</strong>, TTH-V1/TIM001, dự án đang hoạt động,
            nền tảng dùng chung (TIM002↔TIM004) và phiên bản Pro (TIM016/TIM018).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {report && (
            <>
              <a
                href="/api/v38/cleanup/export?format=json"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                JSON
              </a>
              <a
                href="/api/v38/cleanup/export?format=csv"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </a>
            </>
          )}
          <button
            type="button"
            disabled={!canScan || scanning}
            onClick={handleScan}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSearch className="w-3.5 h-3.5" />}
            Quét toàn bộ
          </button>
        </div>
      </div>

      {/* Cost Control & Safety Notice */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-[11px]">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
          <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold flex items-center gap-1">
            <Lock className="w-3 h-3 text-rose-600" />
            Bảo vệ dữ liệu &amp; DB
          </p>
          <p className="text-slate-700 dark:text-slate-300">
            Cấm xóa <strong>Supabase, Neon, Firebase</strong> trong V3.8.2. AI/Gemini bị chặn thực thi trực tiếp (HTTP 403).
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
          <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">
            Chi phí thực tế vs Ước tính
          </p>
          {report ? (
            <div className="space-y-0.5 text-slate-700 dark:text-slate-300">
              <p>
                Chi phí thực tế: <strong>{report.costControl.actualMonthlyCostUsd ?? 'Chưa có từ API'}</strong> ·
                Tiết kiệm thực tế: <strong>{report.costControl.actualSavingsUsd ?? 'Chưa có'}</strong>
              </p>
              <p className="text-[10px] text-slate-500">
                {report.costControl.savingsNoteVi} · Tự động nâng gói: <strong>KHÔNG</strong>
              </p>
            </div>
          ) : (
            <p className="text-slate-500">Chạy quét để đọc số liệu usage/quota thực tế từ API (không tự bịa tiết kiệm).</p>
          )}
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
          <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold">
            Nguồn quét &amp; Phân trang
          </p>
          {report ? (
            <p className="text-slate-700 dark:text-slate-300">
              Nguồn: <span className="font-mono">{report.source}</span> · GitHub:{' '}
              <strong>{report.paginationSummary.githubCount}</strong> ({report.paginationSummary.githubPages} trang) · Vercel:{' '}
              <strong>{report.paginationSummary.vercelCount}</strong> ({report.paginationSummary.vercelPages} trang)
            </p>
          ) : (
            <p className="text-slate-500">Chưa có lần quét nào được lưu.</p>
          )}
        </div>
      </div>

      {report?.paginationSummary.warnings.length ? (
        <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 text-[11px] text-amber-800 dark:text-amber-200 space-y-0.5">
          {report.paginationSummary.warnings.map((w, idx) => (
            <p key={idx} className="flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{w}</span>
            </p>
          ))}
        </div>
      ) : null}

      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Summary Counts */}
      {report && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px]">
          {(
            [
              ['ACTIVE_PROTECTED', 'Active BV'],
              ['SHARED_PROTECTED', 'Shared/Pro BV'],
              ['HISTORICAL_ARCHIVE', 'Cần lưu trữ'],
              ['DUPLICATE_CANDIDATE', 'Trùng lặp'],
              ['TEST_CANDIDATE', 'Thử nghiệm'],
              ['ORPHAN_CANDIDATE', 'Nghi mồ côi'],
              ['UNKNOWN_BLOCKED', 'Thiếu BC (Chặn)'],
            ] as Array<[CleanupClassification, string]>
          ).map(([cls, lbl]) => (
            <div
              key={cls}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2"
            >
              <p className="text-[10px] text-slate-500 truncate">{lbl}</p>
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                {report.countsByClass[cls] ?? 0}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* 7 Vietnamese Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium border cursor-pointer transition ${
                active
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span className={`font-mono text-[10px] ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                  ({tab.count})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Table Views */}
      {isTableView && (
        <div className="space-y-3">
          {/* Search + Filters + Bulk Action Bar */}
          <div className="flex flex-col md:flex-row md:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên, exact ID, owner/team, mã dự án TIMxxx..."
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-[11px] text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as 'all' | 'github_repo' | 'vercel_project')}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px]"
            >
              <option value="all">Tất cả loại</option>
              <option value="github_repo">GitHub Repo</option>
              <option value="vercel_project">Vercel Project</option>
            </select>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value as 'all' | CleanupClassification)}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px]"
            >
              <option value="all">Tất cả phân loại</option>
              {(Object.keys(CLASS_LABEL_VI) as CleanupClassification[]).map((cls) => (
                <option key={cls} value={cls}>
                  {CLASS_LABEL_VI[cls]}
                </option>
              ))}
            </select>
          </div>

          {selectedResourceIds.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-2.5 text-[11px]">
              <span className="font-medium text-blue-900 dark:text-blue-200 shrink-0">
                Đã chọn {selectedResourceIds.length} mục đủ điều kiện
              </span>
              <input
                type="text"
                value={proposalReason}
                onChange={(e) => setProposalReason(e.target.value)}
                placeholder="Lý do đề xuất dọn dẹp (ghi vào audit log)..."
                className="flex-1 rounded-md border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px]"
              />
              <button
                type="button"
                disabled={!canPropose || busyId === 'create-proposal'}
                onClick={handleCreateProposal}
                className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {busyId === 'create-proposal' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Archive className="w-3.5 h-3.5" />
                )}
                Tạo đề xuất (Dry-Run)
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-8 text-center text-slate-500 text-[11px]">
              <Loader2 className="w-4 h-4 animate-spin inline mr-1.5" />
              Đang tải dữ liệu...
            </div>
          ) : !report ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-[11px] text-slate-500">
              Nhấn <strong>Quét toàn bộ</strong> để đối chiếu tài nguyên GitHub &amp; Vercel với danh mục TTH (chỉ đọc).
            </div>
          ) : tabItems.length === 0 ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-6 text-center text-[11px] text-slate-500">
              Không có tài nguyên nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="min-w-full text-[11px]">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 text-left">
                  <tr>
                    <th className="py-2 px-2 w-8"></th>
                    <th className="py-2 px-2 w-7"></th>
                    <th className="py-2 px-2">Tài nguyên &amp; ID</th>
                    <th className="py-2 px-2">Phân loại</th>
                    <th className="py-2 px-2">Hành động khuyến nghị</th>
                    <th className="py-2 px-2">Rủi ro</th>
                    <th className="py-2 px-2">Dự án liên kết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tabItems.map((item) => {
                    const expanded = Boolean(expandedIds[item.id]);
                    const checked = Boolean(selectedIds[item.id]);
                    return (
                      <React.Fragment key={item.id}>
                        <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2 px-2 align-top">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!item.canDelete || !canPropose}
                              onChange={() => toggleSelect(item.id, item.canDelete)}
                              title={item.canDelete ? 'Chọn để tạo đề xuất' : item.blockedReasonVi || 'Được bảo vệ'}
                              className="rounded border-slate-300 disabled:opacity-30"
                            />
                          </td>
                          <td className="py-2 px-1 align-top">
                            <button
                              type="button"
                              onClick={() => toggleExpand(item.id)}
                              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              aria-label="Xem bằng chứng"
                            >
                              {expanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </td>
                          <td className="py-2 px-2 align-top">
                            <div className="font-mono font-medium text-slate-900 dark:text-white">{item.name}</div>
                            <div className="text-[10px] font-mono text-slate-500">
                              {item.kind === 'github_repo' ? 'GitHub' : 'Vercel'} · ID: {item.exactId}
                              {item.ownerOrTeam ? ` · ${item.ownerOrTeam}` : ''}
                            </div>
                          </td>
                          <td className="py-2 px-2 align-top">
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium ${CLASS_BADGE_CLASS[item.classification]}`}
                            >
                              {CLASS_LABEL_VI[item.classification]}
                            </span>
                          </td>
                          <td className="py-2 px-2 align-top text-slate-700 dark:text-slate-300">
                            {ACTION_LABEL_VI[item.recommendedAction]}
                          </td>
                          <td className="py-2 px-2 align-top">
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase ${RISK_BADGE_CLASS[item.riskLevel] || RISK_BADGE_CLASS.none}`}
                            >
                              {item.riskLevel}
                            </span>
                          </td>
                          <td className="py-2 px-2 align-top font-mono text-[10px] text-slate-600 dark:text-slate-400">
                            {item.matchedProjectCodes.length > 0 ? item.matchedProjectCodes.join(', ') : '—'}
                          </td>
                        </tr>
                        {expanded && (
                          <tr className="bg-slate-50/80 dark:bg-slate-950/60">
                            <td colSpan={7} className="p-3">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                                <div className="space-y-1">
                                  <p>
                                    <strong>Lý do:</strong> {item.reasonVi}
                                  </p>
                                  <p>
                                    <strong>Phương án sao lưu:</strong> {item.backupPlanVi}
                                  </p>
                                  {item.blockedReasonVi && (
                                    <p className="text-rose-700 dark:text-rose-300 flex items-center gap-1">
                                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                      <span>{item.blockedReasonVi}</span>
                                    </p>
                                  )}
                                  <p className="font-mono text-[10px] text-slate-500">
                                    Fingerprint: {item.evidenceFingerprint}
                                  </p>
                                </div>
                                <div className="space-y-1 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                                  <p>
                                    Repo liên kết: {item.dependencyEvidence.linkedRepoFullName || '—'} (ID:{' '}
                                    {item.dependencyEvidence.linkedRepoId ?? '—'})
                                  </p>
                                  <p>Commit gần nhất: {item.dependencyEvidence.latestCommitSha || 'UNKNOWN'}</p>
                                  <p>Deployment: {item.dependencyEvidence.deploymentUrl || '—'} ({item.dependencyEvidence.deploymentState || 'UNKNOWN'})</p>
                                  <p>Domains: {item.dependencyEvidence.domains.join(', ') || '—'}</p>
                                  <p>Aliases: {item.dependencyEvidence.aliases.join(', ') || '—'}</p>
                                  <p>
                                    Webhooks: {item.dependencyEvidence.webhooksCount ?? 'UNKNOWN'} · Workflows:{' '}
                                    {item.dependencyEvidence.workflowsCount ?? 'UNKNOWN'} · Crons:{' '}
                                    {item.dependencyEvidence.cronJobsCount ?? 'UNKNOWN'}
                                  </p>
                                  <p>
                                    DB dependency: {String(item.dependencyEvidence.hasDatabaseDependency)} · Đủ bằng chứng:{' '}
                                    {item.dependencyEvidence.evidenceComplete ? 'YES' : 'NO'}
                                  </p>
                                  {item.dependencyEvidence.missingEvidenceReasons.length > 0 && (
                                    <p className="text-amber-700 dark:text-amber-300">
                                      Thiếu: {item.dependencyEvidence.missingEvidenceReasons.join(' | ')}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Approvals Queue Tab */}
      {activeTab === 'approvals' && (
        <div className="space-y-3">
          {proposals.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-[11px] text-slate-500">
              Chưa có đề xuất dọn dẹp nào. Chọn các mục đủ điều kiện ở các tab danh sách để tạo đề xuất.
            </div>
          ) : (
            proposals.map((prop) => {
              const liveEnabled = Boolean(liveModeByProposal[prop.id]);
              const isBusy = busyId === prop.id;
              return (
                <div
                  key={prop.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 text-[11px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">{prop.id}</span>
                      <span className="rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px]">
                        {PROPOSAL_STATUS_VI[prop.status]}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500">
                      Tạo bởi {prop.createdBy} ({prop.createdRole}) · {formatDateTime(prop.createdAt, lang)}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{prop.reasonVi}</p>
                  <div className="rounded bg-slate-50 dark:bg-slate-950/60 p-2 font-mono text-[10px] space-y-0.5">
                    {prop.resourceIds.map((rid) => (
                      <div key={rid} className="flex items-center justify-between gap-2">
                        <span>{rid}</span>
                        <span className="text-slate-500">
                          {ACTION_LABEL_VI[prop.actionByResourceId[rid]] || prop.actionByResourceId[rid]} · fp:
                          {prop.fingerprintByResourceId[rid]}
                        </span>
                      </div>
                    ))}
                  </div>
                  {prop.executionSummary && (
                    <p className="text-[10px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {prop.executionSummary}
                        {prop.postCheckStatus ? ` · Post-check: ${prop.postCheckStatus}` : ''}
                      </span>
                    </p>
                  )}
                  {prop.rejectedReason && (
                    <p className="text-[10px] text-rose-700 dark:text-rose-300">
                      Lý do từ chối: {prop.rejectedReason}
                    </p>
                  )}

                  {prop.status === 'pending_owner_approval' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!isOwner || isBusy}
                        onClick={() => handleApprove(prop.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Owner Phê duyệt
                      </button>
                      <input
                        type="text"
                        value={rejectReasonByProposal[prop.id] || ''}
                        onChange={(e) =>
                          setRejectReasonByProposal((prev) => ({ ...prev, [prop.id]: e.target.value }))
                        }
                        placeholder="Lý do từ chối (tùy chọn)..."
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={!isOwner || isBusy}
                        onClick={() => handleReject(prop.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-300 dark:border-rose-800 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Từ chối
                      </button>
                    </div>
                  )}

                  {prop.status === 'approved' && (
                    <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={!isOwner || isBusy}
                          onClick={() => handleExecute(prop, true)}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Chạy Dry-Run
                        </button>
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={liveEnabled}
                            onChange={(e) =>
                              setLiveModeByProposal((prev) => ({ ...prev, [prop.id]: e.target.checked }))
                            }
                            className="rounded border-amber-400"
                          />
                          Bật thực thi thực tế (Archive/Pause — không xóa DB)
                        </label>
                      </div>
                      {liveEnabled && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-2">
                          <input
                            type="text"
                            value={confirmTextByProposal[prop.id] || ''}
                            onChange={(e) =>
                              setConfirmTextByProposal((prev) => ({ ...prev, [prop.id]: e.target.value }))
                            }
                            placeholder={`Nhập chính xác ID: ${prop.resourceIds.join(', ')}`}
                            className="flex-1 rounded border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono text-[10px]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmTextByProposal((prev) => ({
                                ...prev,
                                [prop.id]: prop.resourceIds.join(', '),
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[10px] hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            Chép ID
                          </button>
                          <button
                            type="button"
                            disabled={!isOwner || isBusy}
                            onClick={() => handleExecute(prop, false)}
                            className="inline-flex items-center gap-1 rounded-md bg-rose-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
                          >
                            Thực thi thực tế
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Audit Logs Tab */}
      {activeTab === 'logs' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <History className="w-3.5 h-3.5" />
              Nhật ký dọn dẹp bất biến ({logs.length})
            </span>
            <button
              type="button"
              onClick={loadStatus}
              className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Làm mới
            </button>
          </div>
          {logs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-6 text-center text-[11px] text-slate-500">
              Chưa có bản ghi nhật ký dọn dẹp nào.
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {logs.map((entry) => (
                <div key={entry.id} className="p-2.5 text-[11px] space-y-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {entry.action} {entry.dryRun ? '(DRY-RUN)' : '(LIVE)'}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {entry.actor} ({entry.role}) · {formatDateTime(entry.at, lang)}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{entry.resultSummary}</p>
                  {entry.targetIds.length > 0 && (
                    <p className="font-mono text-[10px] text-slate-500">Targets: {entry.targetIds.join(', ')}</p>
                  )}
                  {entry.postCheckStatus && (
                    <p className="text-[10px] text-slate-500">Post-check: {entry.postCheckStatus}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
