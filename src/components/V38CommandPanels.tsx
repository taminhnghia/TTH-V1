import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Square,
  RotateCcw,
  KeyRound,
  Layers,
  ListChecks,
} from 'lucide-react';
import type {
  ConnectionCenterReport,
  EnvImportAuditEntry,
  Lang,
  OwnerCheckpointCenterReport,
  Project,
  RoleId,
  SetupEngineProjectPlan,
  V38BatchAuditJob,
} from '../types.ts';
import {
  cancelV38BatchAudit,
  fetchV38BatchAudits,
  fetchV38ConnectionCenter,
  fetchV38OwnerCheckpoints,
  fetchV38SetupEnginePlan,
  planAllV38SetupEngine,
  previewSafeEnvImport,
  resumeV38BatchAudit,
  startV38BatchAudit,
} from '../api.ts';
import { tr } from '../i18n.ts';
import { NeonIntegrationPanel } from './NeonIntegrationPanel.tsx';

interface V38CommandPanelsProps {
  projects: Project[];
  lang: Lang;
  role: RoleId;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export const V38CommandPanels: React.FC<V38CommandPanelsProps> = ({
  projects,
  lang,
  role,
  onNotify,
}) => {
  const [conn, setConn] = useState<ConnectionCenterReport | null>(null);
  const [checkpoints, setCheckpoints] = useState<OwnerCheckpointCenterReport | null>(null);
  const [batchJobs, setBatchJobs] = useState<V38BatchAuditJob[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    projects.find((p) => p.code === 'TIM001')?.id || projects[0]?.id || ''
  );
  const [setupPlan, setSetupPlan] = useState<SetupEngineProjectPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [envDraft, setEnvDraft] = useState('');
  const [envPreview, setEnvPreview] = useState<(EnvImportAuditEntry & { securityNote: string }) | null>(null);

  const canMutate = role === 'owner' || role === 'administrator';

  const loadAll = async () => {
    setLoading(true);
    try {
      const [c, cp, bj] = await Promise.all([
        fetchV38ConnectionCenter(),
        fetchV38OwnerCheckpoints(),
        fetchV38BatchAudits(),
      ]);
      setConn(c);
      setCheckpoints(cp);
      setBatchJobs(bj.jobs || []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tải dữ liệu V3.8.2.1.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;
    fetchV38SetupEnginePlan(selectedProjectId)
      .then(setSetupPlan)
      .catch(() => setSetupPlan(null));
  }, [selectedProjectId]);

  const handleEnvPreview = async () => {
    if (!envDraft.trim()) return;
    setBusyAction('env');
    try {
      const res = await previewSafeEnvImport(envDraft);
      setEnvPreview(res);
      setEnvDraft('');
      onNotify(tr(lang, `Đã phân tích ${res.keysToAdd.length} biến mới, bỏ qua ${res.skippedExisting.length} biến đã tồn tại (không hiển thị giá trị).`, `Parsed ${res.keysToAdd.length} new keys, skipped ${res.skippedExisting.length} existing.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Env preview failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePlanAll = async () => {
    setBusyAction('plan-all');
    try {
      const res = await planAllV38SetupEngine();
      onNotify(tr(lang, `Đã lập kế hoạch 12 bước cho ${res.plansCount} dự án Active (loại trừ ${res.excludedCount}).`, `Planned 12 steps for ${res.plansCount} active projects.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Plan all failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartBatch = async () => {
    setBusyAction('batch');
    try {
      const res = await startV38BatchAudit({ scope: 'ALL_ACTIVE_PROJECTS', concurrency: 3 });
      await loadAll();
      onNotify(tr(lang, `Hoàn tất Batch Audit ${res.job.completedCount}/${res.job.totalCount} dự án Active (không tạo GATE 01).`, `Batch audit completed ${res.job.completedCount}/${res.job.totalCount}.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Batch audit failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelBatch = async (id: string) => {
    setBusyAction(`cancel-${id}`);
    try {
      await cancelV38BatchAudit(id);
      await loadAll();
      onNotify(tr(lang, 'Đã gửi yêu cầu hủy batch job an toàn.', 'Batch job cancelled.'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cancel failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResumeBatch = async (id: string) => {
    setBusyAction(`resume-${id}`);
    try {
      const res = await resumeV38BatchAudit(id);
      await loadAll();
      onNotify(tr(lang, `Đã tiếp tục ${res.resumedCount} dự án còn lại.`, `Resumed ${res.resumedCount} items.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Resume failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {tr(lang, 'V3.8.2.1 · One-Time Setup Engine & Connection Center', 'V3.8.2.1 · One-Time Setup Engine & Connection Center')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr(lang, 'Tách bạch 5 tầng kết nối, kế hoạch 12 bước / 9 tích hợp, Batch Audit và Owner Checkpoints (dry-run mặc định, không lộ secret).', '5-layer connections, 12-step setup plan for 9 integrations, batch audits, and 6-class owner checkpoints.')}
          </p>
        </div>
        <button
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {tr(lang, 'Làm mới', 'Refresh')}
        </button>
      </div>

      {/* 1. Connection Center (5 layers) */}
      {conn && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              {tr(lang, 'Connection Center — 5 tầng tách bạch', 'Connection Center — 5 Separated Layers')}
            </h3>
            <span className="text-[11px] font-mono text-slate-500">
              Active readiness: <strong className="text-emerald-700 dark:text-emerald-400">{conn.metricsComparison.activeOnlyOperationalReadinessPct}%</strong>
              {' · '}Legacy 44-record: {conn.metricsComparison.legacyAll44ReadinessPct}%
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{conn.metricsComparison.explanationVi}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {conn.layers.map((layer) => (
              <div key={layer.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 p-2.5">
                <p className="text-[10px] font-medium text-slate-500 truncate">{layer.labelVi}</p>
                <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {layer.connectedOrReady}<span className="text-xs font-normal text-slate-400">/{layer.total}</span>
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">{layer.unknownOrUnverified} chưa xác minh</p>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-1.5 pr-2">Tích hợp</th>
                  <th className="py-1.5 pr-2">Hệ thống</th>
                  <th className="py-1.5 pr-2">Credentials</th>
                  <th className="py-1.5 pr-2">Quyền</th>
                  <th className="py-1.5 pr-2">Runtime</th>
                  <th className="py-1.5 pr-2">Mapping</th>
                  <th className="py-1.5">Biến thiếu (chỉ tên)</th>
                </tr>
              </thead>
              <tbody>
                {conn.integrations.map((i) => (
                  <tr key={i.id} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-1.5 pr-2 font-medium text-slate-800 dark:text-slate-200">{i.label}</td>
                    <td className="py-1.5 pr-2 font-mono">{i.systemState}</td>
                    <td className="py-1.5 pr-2 font-mono">{i.credentialPresent ? 'PRESENT' : 'MISSING'}</td>
                    <td className="py-1.5 pr-2 font-mono text-slate-500">{i.permissionVerified}</td>
                    <td className="py-1.5 pr-2 font-mono text-slate-500">{i.runtimeConnectivity}</td>
                    <td className="py-1.5 pr-2 font-mono tabular-nums">{i.projectMappingsCount}</td>
                    <td className="py-1.5 font-mono text-[10px] text-amber-700 dark:text-amber-400">
                      {i.missingEnvNames.length > 0 ? i.missingEnvNames.join(', ') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Safe Env Import Preview */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
            <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              {tr(lang, 'Safe Env Import Preview (Dry-Run · chỉ đọc tên biến, không lưu giá trị, không ghi đè)', 'Safe Env Import Preview (Dry-Run · key names only)')}
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                value={envDraft}
                onChange={(e) => setEnvDraft(e.target.value)}
                rows={2}
                placeholder="Dán nội dung .env (ví dụ: GITHUB_TOKEN=***) để kiểm tra tên biến nào thiếu mà không ghi đè biến cũ…"
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-[11px] font-mono text-slate-800 dark:text-slate-200"
              />
              <button
                onClick={() => void handleEnvPreview()}
                disabled={!canMutate || busyAction === 'env' || !envDraft.trim()}
                className="rounded-lg bg-[#0B1E3B] dark:bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 cursor-pointer shrink-0 self-start"
              >
                {busyAction === 'env' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : tr(lang, 'Xem trước an toàn', 'Safe Preview')}
              </button>
            </div>
            {envPreview && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-2.5 text-[11px] space-y-1">
                <p className="font-mono">
                  Sẽ thêm (mới): <strong>{envPreview.keysToAdd.join(', ') || 'không có'}</strong> · Bỏ qua (đã tồn tại, không ghi đè): <strong>{envPreview.skippedExisting.join(', ') || 'không có'}</strong>
                </p>
                <p className="text-slate-500 text-[10px]">{envPreview.securityNote}</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 1b. Neon PostgreSQL Secondary / LAB Integration (V3.8.1) */}
      <NeonIntegrationPanel lang={lang} role={role} onNotify={onNotify} />

      {/* 2. One-Time Setup Engine (12 steps / 9 integrations) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <ListChecks className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            {tr(lang, 'One-Time Setup Engine — 12 bước / 9 tích hợp', 'One-Time Setup Engine — 12 Steps / 9 Integrations')}
          </h3>
          <div className="flex items-center gap-2">
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-[11px] text-slate-900 dark:text-white"
            >
              {projects.filter((p) => !p.isDeleted).map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
              ))}
            </select>
            <button
              onClick={() => void handlePlanAll()}
              disabled={!canMutate || busyAction === 'plan-all'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {busyAction === 'plan-all' ? tr(lang, 'Đang lập…', 'Planning…') : tr(lang, 'Lập kế hoạch 20 Active', 'Plan All Active')}
            </button>
          </div>
        </div>
        {setupPlan && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
            {setupPlan.steps.map((s) => (
              <div key={s.code} className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-2 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{s.order}. {s.labelVi}</span>
                  <span className={`font-mono text-[10px] font-semibold ${
                    s.state === 'VERIFIED' ? 'text-emerald-700 dark:text-emerald-400'
                    : s.state === 'NEEDS_OWNER' || s.state === 'MISSING_CREDENTIAL' ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-500'
                  }`}>{s.state}</span>
                </div>
                <p className="text-slate-500 text-[10px]">{s.detail}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Batch Audits (Persistent Queue) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {tr(lang, 'Batch Audit Queue (All Active Projects)', 'Batch Audit Queue (All Active Projects)')}
          </h3>
          <button
            onClick={() => void handleStartBatch()}
            disabled={!canMutate || busyAction === 'batch'}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
          >
            {busyAction === 'batch' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {tr(lang, 'Chạy Audit toàn bộ Active', 'Run All-Active Audit')}
          </button>
        </div>
        {batchJobs.length === 0 ? (
          <p className="text-[11px] text-slate-500">{tr(lang, 'Chưa có batch job nào.', 'No batch jobs yet.')}</p>
        ) : (
          <div className="space-y-2">
            {batchJobs.slice(0, 6).map((job) => (
              <div key={job.id} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="space-y-0.5">
                  <p className="font-mono font-medium text-slate-800 dark:text-slate-200">
                    {job.id} · {job.scope} · {job.status.toUpperCase()}
                  </p>
                  <p className="text-slate-500 tabular-nums">
                    Hoàn tất {job.completedCount}/{job.totalCount} · Lỗi {job.failedCount} · Bỏ qua {job.skippedCount} · Concurrency {job.concurrency}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {job.status !== 'cancelled' && job.status !== 'completed' && (
                    <button
                      onClick={() => void handleCancelBatch(job.id)}
                      disabled={!canMutate}
                      className="inline-flex items-center gap-1 rounded border border-rose-200 px-2 py-1 text-[10px] text-rose-700 cursor-pointer disabled:opacity-50"
                    >
                      <Square className="w-3 h-3" /> Hủy
                    </button>
                  )}
                  {job.completedCount < job.totalCount && (
                    <button
                      onClick={() => void handleResumeBatch(job.id)}
                      disabled={!canMutate}
                      className="inline-flex items-center gap-1 rounded border border-blue-200 px-2 py-1 text-[10px] text-blue-700 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" /> Tiếp tục
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Owner Checkpoint Center (6 categories) */}
      {checkpoints && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              {tr(lang, `Owner Checkpoint Center — 6 nhóm (${checkpoints.totalItems} mục)`, `Owner Checkpoint Center — 6 Categories (${checkpoints.totalItems})`)}
            </h3>
          </div>
          <p className="text-[11px] text-emerald-700 dark:text-emerald-400">{checkpoints.preservedCompletedNoteVi}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] font-mono tabular-nums">
            <div className="rounded border border-slate-200 dark:border-slate-800 p-2">Thiếu quyền: <strong>{checkpoints.byCategory.missing_permission}</strong></div>
            <div className="rounded border border-slate-200 dark:border-slate-800 p-2">Thiếu khóa: <strong>{checkpoints.byCategory.missing_credentials}</strong></div>
            <div className="rounded border border-slate-200 dark:border-slate-800 p-2">Mapping mơ hồ: <strong>{checkpoints.byCategory.ambiguous_resource_mapping}</strong></div>
            <div className="rounded border border-slate-200 dark:border-slate-800 p-2">OTP / TK: <strong>{checkpoints.byCategory.otp_account_verification}</strong></div>
            <div className="rounded border border-slate-200 dark:border-slate-800 p-2">Duyệt phí: <strong>{checkpoints.byCategory.paid_service_approval}</strong></div>
            <div className="rounded border border-slate-200 dark:border-slate-800 p-2">Duyệt Prod: <strong>{checkpoints.byCategory.production_change_approval}</strong></div>
          </div>
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {checkpoints.items.length === 0 ? (
              <p className="text-[11px] text-slate-500">Không có mục nào cần Owner xử lý ngay.</p>
            ) : (
              checkpoints.items.map((item) => (
                <div key={item.id} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-[11px] space-y-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-900 dark:text-white">
                      [{item.priority}] {item.title}
                    </span>
                    <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400">{item.categoryLabelVi}</span>
                  </div>
                  <p className="text-slate-500">{item.reasonVi}</p>
                  <p className="text-slate-700 dark:text-slate-300">Hướng dẫn: {item.instructionVi}</p>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
};
