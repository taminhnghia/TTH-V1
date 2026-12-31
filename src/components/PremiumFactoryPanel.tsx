import React, { useEffect, useState } from 'react';
import { Award, Cpu, Layers, ShieldAlert, CheckCircle2, AlertCircle, Clock, XCircle } from 'lucide-react';
import { fetchFactoryCapabilities, fetchProductDnaConfig } from '../api.ts';
import type { AgentCapabilityStatus, AgentExecutionCapabilityKey, Lang, ProductDnaCriterion, ProductDnaEvaluation } from '../types.ts';
import { tr } from '../i18n.ts';

function capBadge(status: AgentCapabilityStatus) {
  switch (status) {
    case 'ACTIVE':
      return { label: 'ACTIVE', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' };
    case 'PARTIAL':
      return { label: 'PARTIAL', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' };
    case 'MANUAL_HANDOFF':
      return { label: 'HANDOFF', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' };
    default:
      return { label: 'MISSING', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' };
  }
}

export const PremiumFactoryPanel: React.FC<{ lang: Lang }> = ({ lang }) => {
  const [dna, setDna] = useState<{
    vision: string;
    targetScore: number;
    coreEngines: Array<{ id: string; order: number; nameVi: string; nameEn: string; roleVi: string; currentStatus: string }>;
    rubric: ProductDnaCriterion[];
    defaultEvaluation: ProductDnaEvaluation;
  } | null>(null);
  const [caps, setCaps] = useState<{
    capabilityLabels: Array<{ key: AgentExecutionCapabilityKey; labelVi: string; labelEn: string }>;
    inventory: {
      totalAgents: number;
      agents: Array<{
        roleCode: string;
        roleNameVi: string;
        capabilities: Record<AgentExecutionCapabilityKey, AgentCapabilityStatus>;
        gapForV39Vi: string;
      }>;
      workedCapabilitiesVi: string[];
      missingCapabilitiesVi: string[];
      v39Architecture: {
        targetVersion: string;
        titleVi: string;
        components: Array<{ id: string; nameVi: string; provider: string; status: string; noteVi: string }>;
        executionFlowVi: string[];
        safetyRulesVi: string[];
      };
    };
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([fetchProductDnaConfig(), fetchFactoryCapabilities()])
      .then(([d, c]) => {
        if (!active) return;
        setDna(d);
        setCaps(c);
      })
      .catch((e) => {
        if (!active) return;
        setErr(e instanceof Error ? e.message : 'Không thể tải cấu hình Product DNA.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-xs text-slate-500">
        {tr(lang, 'Đang tải Premium Product DNA & ma trận 18 AI Agent...', 'Loading Premium Product DNA & 18 AI Agent matrix...')}
      </div>
    );
  }
  if (err || !dna || !caps) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4 text-xs text-rose-800 dark:text-rose-200">
        {err || tr(lang, 'Chưa tải được dữ liệu.', 'Failed to load.')}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Vision Banner */}
      <div className="rounded-xl bg-[#0B1E3B] text-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-widest text-blue-200">
              TIM TECH HUB V3.9.0 · PREMIUM PRODUCT DNA
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight mt-1">{dna.vision}</h2>
          </div>
          <div className="rounded-lg bg-white/10 border border-white/15 px-4 py-2 text-center">
            <div className="text-[10px] uppercase tracking-wider text-blue-200">Mục tiêu Signature</div>
            <div className="text-2xl font-mono font-bold tabular-nums">{dna.targetScore}/100</div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          {dna.coreEngines.map((eng) => (
            <div key={eng.id} className="rounded-lg bg-white/10 border border-white/10 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">
                  {eng.order}. {eng.nameVi}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/15">{eng.currentStatus}</span>
              </div>
              <p className="text-[11px] text-blue-100 leading-relaxed">{eng.roleVi}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 100-Point Signature Rubric */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#0B1E3B] dark:text-blue-300" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr(lang, 'Bộ tiêu chuẩn chất lượng 100 điểm (Signature ≥ 95/100)', '100-Point Signature Quality Rubric (Target ≥ 95/100)')}
            </h3>
          </div>
          <span className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded px-2 py-0.5 inline-flex items-center gap-1">
            <ShieldAlert className="w-3 h-3" />
            {tr(lang, 'Không tự tạo điểm khi chưa có bằng chứng', 'No fabricated scores without evidence')}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {dna.rubric.map((c) => {
            const evalItem = dna.defaultEvaluation.items.find((x) => x.criterionId === c.id);
            return (
              <div key={c.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{c.labelVi}</span>
                  <span className="font-mono text-xs font-bold text-[#0B1E3B] dark:text-blue-300 tabular-nums">{c.maxPoints} đ</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">{c.descriptionVi}</p>
                <div className="text-[10px] font-mono text-slate-400 pt-1">
                  Trạng thái mặc định: {evalItem?.status || 'NOT_EVALUATED'} (score: null)
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 18 AI Agent Capability Inventory */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#0B1E3B] dark:text-blue-300" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr(lang, `Kiểm kê năng lực thực thi của ${caps.inventory.totalAgents} AI Agent (7 chiều)`, `${caps.inventory.totalAgents} AI Agent Execution Matrix (7 dims)`)}
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-1.5">
            <div className="font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Đã hoạt động thật
            </div>
            <ul className="list-disc pl-4 space-y-1 text-emerald-800 dark:text-emerald-300">
              {caps.inventory.workedCapabilitiesVi.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </div>
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-1.5">
            <div className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5" />
              Còn thiếu (chuẩn bị cho V3.9)
            </div>
            <ul className="list-disc pl-4 space-y-1 text-amber-800 dark:text-amber-300">
              {caps.inventory.missingCapabilitiesVi.map((m, i) => <li key={i}>{m}</li>)}
            </ul>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-[11px] text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-2 px-2.5 font-semibold">Vai trò</th>
                {caps.capabilityLabels.map((lbl) => (
                  <th key={lbl.key} className="py-2 px-1.5 font-semibold text-center whitespace-nowrap">
                    {lbl.labelVi}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {caps.inventory.agents.map((ag) => (
                <tr key={ag.roleCode} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <div className="font-medium text-slate-800 dark:text-slate-100">{ag.roleNameVi}</div>
                    <div className="text-[10px] font-mono text-slate-400">{ag.roleCode}</div>
                  </td>
                  {caps.capabilityLabels.map((lbl) => {
                    const b = capBadge(ag.capabilities[lbl.key]);
                    return (
                      <td key={lbl.key} className="py-2 px-1.5 text-center">
                        <span className={`inline-block px-1.5 py-0.5 rounded font-mono text-[9px] font-semibold ${b.cls}`}>
                          {b.label}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* V3.9 Autonomous Orchestrator Architecture */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#0B1E3B] dark:text-blue-300" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {caps.inventory.v39Architecture.titleVi}
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {caps.inventory.v39Architecture.components.map((comp) => (
            <div key={comp.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{comp.nameVi}</span>
                <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                  {comp.status === 'READY' ? <CheckCircle2 className="w-3 h-3 inline mr-0.5 text-emerald-600" /> : comp.status === 'DESIGN_READY' ? <Clock className="w-3 h-3 inline mr-0.5 text-blue-600" /> : <XCircle className="w-3 h-3 inline mr-0.5 text-amber-600" />}
                  {comp.status}
                </span>
              </div>
              <div className="text-[10px] font-mono text-slate-400">{comp.provider}</div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{comp.noteVi}</p>
            </div>
          ))}
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3 space-y-1 text-xs">
          <div className="font-semibold text-slate-800 dark:text-slate-100">Luồng thực thi V3.9 (không bắt buộc sao chép prompt sang AIS)</div>
          <ol className="space-y-1 text-slate-600 dark:text-slate-300">
            {caps.inventory.v39Architecture.executionFlowVi.map((step, i) => <li key={i}>{step}</li>)}
          </ol>
        </div>
      </div>
    </div>
  );
};
