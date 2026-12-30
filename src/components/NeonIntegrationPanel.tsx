import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Database,
  Gauge,
  History,
  Layers,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type {
  Lang,
  NeonBranchInfo,
  NeonDatabaseInfo,
  NeonEndpointInfo,
  NeonLogEntry,
  NeonStatusSnapshot,
  NeonUsageQuota,
  RoleId,
} from '../types.ts';
import {
  fetchDatabaseProviders,
  fetchNeonLogs,
  fetchNeonQuota,
  fetchNeonResources,
  fetchNeonStatus,
  refreshNeonMetadata,
  verifyNeonConnection,
} from '../api.ts';
import { formatDateTime, tr } from '../i18n.ts';

interface NeonIntegrationPanelProps {
  lang: Lang;
  role: RoleId;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

type NeonDetailTab = 'none' | 'resources' | 'quota' | 'logs';

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'VERIFIED':
    case 'AVAILABLE':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900';
    case 'PARTIAL':
    case 'CONFIGURED':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900';
    case 'PERMISSION_REQUIRED':
    case 'RATE_LIMITED':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900';
    case 'ERROR':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900';
    default:
      return 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700';
  }
}

export const NeonIntegrationPanel: React.FC<NeonIntegrationPanelProps> = ({
  lang,
  role,
  onNotify,
}) => {
  const [snapshot, setSnapshot] = useState<NeonStatusSnapshot | null>(null);
  const [providersSummary, setProvidersSummary] = useState<
    Array<{ id: string; label: string; role: string; projectCount: number; status?: string }>
  >([]);
  const [activeTab, setActiveTab] = useState<NeonDetailTab>('none');
  const [resources, setResources] = useState<{
    branches: NeonBranchInfo[];
    databases: NeonDatabaseInfo[];
    endpoints: NeonEndpointInfo[];
    note: string;
  } | null>(null);
  const [quota, setQuota] = useState<NeonUsageQuota | null>(null);
  const [logs, setLogs] = useState<NeonLogEntry[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canMutate = role === 'owner' || role === 'administrator';

  const loadBase = useCallback(async () => {
    try {
      const [statusRes, provRes] = await Promise.all([
        fetchNeonStatus(),
        fetchDatabaseProviders(),
      ]);
      setSnapshot(statusRes.snapshot);
      setProvidersSummary(provRes.providers || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải trạng thái Neon.');
    }
  }, []);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  const handleVerify = async () => {
    setBusyAction('verify');
    try {
      const res = await verifyNeonConnection();
      setSnapshot(res.snapshot);
      setResources({
        branches: res.snapshot.branches,
        databases: res.snapshot.databases,
        endpoints: res.snapshot.endpoints,
        note:
          res.snapshot.apiStatus === 'VERIFIED'
            ? `Đã đồng bộ từ project ${res.snapshot.projectId || 'unknown'}.`
            : 'Chưa xác minh được Neon Management API.',
      });
      setQuota(res.snapshot.usageQuota);
      onNotify(
        `Neon: API=${res.snapshot.apiStatus}, SQL=${res.snapshot.sqlStatus}`,
        res.snapshot.overallStatus === 'ERROR' ? 'error' : 'info'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Kiểm tra kết nối Neon thất bại.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefresh = async () => {
    setBusyAction('refresh');
    try {
      const res = await refreshNeonMetadata();
      setSnapshot(res.snapshot);
      onNotify(`Đã làm mới metadata Neon (API=${res.snapshot.apiStatus}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Làm mới thông tin Neon thất bại.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleViewResources = async () => {
    setBusyAction('resources');
    try {
      const res = await fetchNeonResources();
      setResources({
        branches: res.branches,
        databases: res.databases,
        endpoints: res.endpoints,
        note: res.note,
      });
      setActiveTab('resources');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tải tài nguyên Neon.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleViewQuota = async () => {
    setBusyAction('quota');
    try {
      const res = await fetchNeonQuota();
      setQuota(res.usageQuota);
      setActiveTab('quota');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tải hạn mức Neon.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleViewLogs = async () => {
    setBusyAction('logs');
    try {
      const res = await fetchNeonLogs();
      setLogs(res.logs || []);
      setActiveTab('logs');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tải nhật ký Neon.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {tr(
              lang,
              'Neon PostgreSQL — Database phụ trợ / LAB (chỉ đọc · tách biệt khỏi Supabase chính)',
              'Neon PostgreSQL — Secondary LAB Database (Read-Only · Isolated from Primary Supabase)'
            )}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {tr(
              lang,
              'Không lộ connection string hoặc API key. Không gọi org-wide discovery với project-scoped key. Chỉ chạy SELECT 1 và đọc metadata được cấp phép.',
              'Zero credential exposure. Project-scoped API allowlist only; read-only SELECT 1 probe.'
            )}
          </p>
        </div>
        {snapshot && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono shrink-0">
            <span className={`rounded border px-2 py-0.5 ${statusBadgeClass(snapshot.apiStatus)}`}>
              API: {snapshot.apiStatus}
            </span>
            <span className={`rounded border px-2 py-0.5 ${statusBadgeClass(snapshot.sqlStatus)}`}>
              SQL: {snapshot.sqlStatus}
            </span>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {snapshot && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 p-2.5">
              <p className="text-[10px] text-slate-500">Project / ID</p>
              <p className="font-medium text-slate-900 dark:text-white truncate">
                {snapshot.projectName || 'UNKNOWN'}
              </p>
              <p className="font-mono text-[10px] text-slate-500 truncate">
                {snapshot.projectId || 'Chưa cấu hình'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 p-2.5">
              <p className="text-[10px] text-slate-500">Region & Plan</p>
              <p className="font-mono text-slate-900 dark:text-white truncate">
                {snapshot.regionId || 'UNKNOWN'}
              </p>
              <p className="text-[10px] text-slate-500 truncate">
                Plan: {snapshot.plan || 'UNKNOWN'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 p-2.5">
              <p className="text-[10px] text-slate-500">Branch & Database</p>
              <p className="font-mono text-slate-900 dark:text-white truncate">
                {snapshot.defaultBranchName || 'UNKNOWN'}
              </p>
              <p className="font-mono text-[10px] text-slate-500 truncate">
                DB: {snapshot.defaultDatabaseName || 'UNKNOWN'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 p-2.5">
              <p className="text-[10px] text-slate-500">Scope & Latency</p>
              <p className="font-mono text-slate-900 dark:text-white flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                {snapshot.authorizedScope}
              </p>
              <p className="font-mono text-[10px] text-slate-500 truncate">
                API {snapshot.apiLatencyMs ?? '—'}ms · SQL {snapshot.sqlLatencyMs ?? '—'}ms
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
            <span className="font-mono">
              {snapshot.lastVerifiedAt
                ? `Xác minh gần nhất: ${formatDateTime(snapshot.lastVerifiedAt, lang)}`
                : 'Chưa xác minh trực tiếp (có biến môi trường chỉ báo CONFIGURED).'}
            </span>
            {snapshot.missingEnvKeys.length > 0 && (
              <span className="font-mono text-amber-700 dark:text-amber-400">
                Thiếu env (chỉ tên): {snapshot.missingEnvKeys.join(', ')}
              </span>
            )}
          </div>

          {snapshot.lastError && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 px-3 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
              {snapshot.lastError}
            </div>
          )}

          {/* Required 5 Vietnamese Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => void handleVerify()}
              disabled={!canMutate || busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 px-3 py-1.5 text-[11px] font-medium text-white disabled:opacity-50 cursor-pointer"
            >
              {busyAction === 'verify' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
              Kiểm tra kết nối
            </button>
            <button
              onClick={() => void handleRefresh()}
              disabled={!canMutate || busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {busyAction === 'refresh' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Làm mới thông tin
            </button>
            <button
              onClick={() => void handleViewResources()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              Xem tài nguyên
            </button>
            <button
              onClick={() => void handleViewQuota()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Gauge className="w-3.5 h-3.5" />
              Xem hạn mức
            </button>
            <button
              onClick={() => void handleViewLogs()}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              Xem nhật ký
            </button>
          </div>

          {/* Detail Tabs */}
          {activeTab === 'resources' && resources && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 p-3 space-y-2 text-[11px]">
              <p className="text-slate-600 dark:text-slate-400">{resources.note}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Branches ({resources.branches.length})
                  </p>
                  {resources.branches.length === 0 ? (
                    <p className="text-slate-500">UNKNOWN</p>
                  ) : (
                    resources.branches.map((b) => (
                      <p key={b.id} className="font-mono text-[10px] text-slate-700 dark:text-slate-300">
                        {b.name} {b.primary ? '(primary)' : ''} · {b.currentState || 'unknown'}
                      </p>
                    ))
                  )}
                </div>
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Databases ({resources.databases.length})
                  </p>
                  {resources.databases.length === 0 ? (
                    <p className="text-slate-500">UNKNOWN</p>
                  ) : (
                    resources.databases.map((d) => (
                      <p key={String(d.id)} className="font-mono text-[10px] text-slate-700 dark:text-slate-300">
                        {d.name} (owner: {d.ownerName || 'unknown'})
                      </p>
                    ))
                  )}
                </div>
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Compute Endpoints ({resources.endpoints.length})
                  </p>
                  {resources.endpoints.length === 0 ? (
                    <p className="text-slate-500">UNKNOWN</p>
                  ) : (
                    resources.endpoints.map((e) => (
                      <p key={e.id} className="font-mono text-[10px] text-slate-700 dark:text-slate-300">
                        {e.id} · {e.currentState || 'unknown'} · CU {e.minCu ?? '?'}-{e.maxCu ?? '?'}
                      </p>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'quota' && quota && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 p-3 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Usage & Quota</span>
                <span className={`font-mono text-[10px] rounded border px-2 py-0.5 ${statusBadgeClass(quota.status)}`}>
                  {quota.status}
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-400">{quota.note}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10px] text-slate-700 dark:text-slate-300">
                <div>Compute: {quota.computeTimeSeconds ?? 'UNKNOWN'}s</div>
                <div>Active: {quota.activeTimeSeconds ?? 'UNKNOWN'}s</div>
                <div>Written: {quota.writtenDataBytes ?? 'UNKNOWN'} B</div>
                <div>Storage: {quota.syntheticStorageSizeBytes ?? 'UNKNOWN'} B</div>
              </div>
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 p-3 space-y-1.5 text-[11px] max-h-48 overflow-y-auto">
              {logs.length === 0 ? (
                <p className="text-slate-500">Chưa có nhật ký xác minh Neon nào.</p>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="border-b border-slate-200/60 dark:border-slate-800 pb-1 last:border-b-0">
                    <p className="font-mono text-[10px] text-slate-500">
                      {formatDateTime(entry.at, lang)} · {entry.action.toUpperCase()} · {entry.actor}
                    </p>
                    <p className="text-slate-800 dark:text-slate-200">{entry.summary}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Multi-Provider Foundation Strip */}
          {providersSummary.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-[10px] font-mono">
              <span className="text-slate-500">Đa nhà cung cấp DB (không tự đổi):</span>
              {providersSummary.map((p) => (
                <span
                  key={p.id}
                  className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-slate-700 dark:text-slate-300"
                >
                  {p.label}: {p.projectCount}
                  {p.role === 'primary' ? ' (primary)' : p.role === 'secondary_lab' ? ' (LAB)' : ''}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
};
