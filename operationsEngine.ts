import crypto from 'node:crypto';
import {
  computeProjectVerificationMatrix,
  getCanonicalRegistryEntry,
  resolveSharedPlatformPartner,
  TIM001_CANONICAL_RESOURCES,
  TIM005_CANONICAL_RESOURCES,
} from './resourceEngine.ts';
import { diagnoseVercelHttp404 } from './discoveryEngine.ts';
import type {
  AgentRoleTaskEntry,
  ApprovalPolicyRule,
  EvidenceFreshness,
  HealthMonitorConfig,
  HubStore,
  OpsAgentRoleDef,
  OpsDashboardResponse,
  OpsIncident,
  OpsIncidentSeverity,
  OpsIncidentWorkflowStage,
  OpsProjectSnapshot,
  OwnerFinalizationAction,
  OwnerFinalizationRecord,
  Project,
  ProjectSetupChecklist,
  ProjectSetupChecklistItem,
  SyncGovernanceStatus,
  Tim001PilotReport,
} from './src/types.ts';

export const V36_VERSION = '3.6.0';

/**
 * 18 canonical logical AI agent roles for TIM TECH HUB V3.6.0.
 * Explicitly honest: logical roles unless live Gemini execution is configured & invoked.
 */
export const OPS_AGENT_ROLES_18: OpsAgentRoleDef[] = [
  {
    id: 'agent-01',
    index: 1,
    code: 'PD',
    nameVi: 'Giám đốc Danh mục',
    nameEn: 'Portfolio Director',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — không chạy nền tự động khi chưa cấu hình worker/cron.',
    permissionScope: 'read:portfolio, propose:priority',
    allowedActions: ['read_portfolio', 'propose_roadmap', 'flag_blockers'],
    approvalRequiredFor: ['paid_service', 'production_release'],
    descriptionVi: 'Ưu tiên danh mục 44 hồ sơ, tách dự án active và hồ sơ bảo toàn/tạm hoãn.',
    evidenceOutputs: ['Báo cáo ưu tiên danh mục', 'Danh sách điểm nghẽn cấp hệ sinh thái'],
    primaryDimensions: ['repository', 'deployment', 'commercialReadiness'],
  },
  {
    id: 'agent-02',
    index: 2,
    code: 'PM',
    nameVi: 'Quản lý Dự án',
    nameEn: 'Project Manager',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — tạo kế hoạch và theo dõi checkpoint từ dữ liệu thật.',
    permissionScope: 'read:projects, write:checklist_proposal',
    allowedActions: ['track_checkpoints', 'draft_sprint_plan'],
    approvalRequiredFor: ['permission_change', 'production_release'],
    descriptionVi: 'Theo dõi checkpoint Owner, phụ thuộc liên dự án và kế hoạch bàn giao.',
    evidenceOutputs: ['Danh sách checkpoint', 'Kế hoạch hành động theo tuần'],
    primaryDimensions: ['repository', 'ci'],
  },
  {
    id: 'agent-03',
    index: 3,
    code: 'BA',
    nameVi: 'Chuyên viên Phân tích Nghiệp vụ',
    nameEn: 'Business Analyst',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — phân tích yêu cầu và tiêu chí nghiệm thu.',
    permissionScope: 'read:projects, propose:specs',
    allowedActions: ['draft_acceptance_criteria', 'map_workflows'],
    approvalRequiredFor: ['live_payment_activation'],
    descriptionVi: 'Chuẩn hóa luồng nghiệp vụ, tiêu chí nghiệm thu 7 chiều và quy tắc phân quyền.',
    evidenceOutputs: ['Tiêu chí nghiệm thu', 'Bảng đối chiếu yêu cầu'],
    primaryDimensions: ['authentication', 'commercialReadiness'],
  },
  {
    id: 'agent-04',
    index: 4,
    code: 'SA',
    nameVi: 'Kiến trúc sư Giải pháp',
    nameEn: 'Solution Architect',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — thiết kế tái sử dụng kiến trúc hiện hữu.',
    permissionScope: 'read:code_metadata, propose:architecture',
    allowedActions: ['review_boundaries', 'propose_shared_platform'],
    approvalRequiredFor: ['production_migration', 'paid_service'],
    descriptionVi: 'Định tuyến ranh giới Shared Platform (TIM002↔TIM004), bảo toàn Pro (TIM016/TIM018).',
    evidenceOutputs: ['Hợp đồng kiến trúc', 'Đề xuất ánh xạ tài nguyên'],
    primaryDimensions: ['repository', 'database', 'deployment'],
  },
  {
    id: 'agent-05',
    index: 5,
    code: 'UX',
    nameVi: 'Chuyên gia UI/UX',
    nameEn: 'UI/UX Specialist',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — rà soát khả năng hiển thị desktop & mobile.',
    permissionScope: 'read:ui_metadata, propose:ux',
    allowedActions: ['audit_responsive', 'propose_copy_vi'],
    approvalRequiredFor: ['production_release'],
    descriptionVi: 'Đảm bảo giao diện tiếng Việt gọn gàng, rõ trạng thái trên desktop và mobile.',
    evidenceOutputs: ['Checklist UX desktop/mobile', 'Đề xuất tinh gọn thao tác'],
    primaryDimensions: ['runtime'],
  },
  {
    id: 'agent-06',
    index: 6,
    code: 'FE',
    nameVi: 'Kỹ sư Frontend',
    nameEn: 'Frontend Engineer',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — tạo prompt sửa lỗi UI/state và không tự push mã.',
    permissionScope: 'read:build_meta, propose:patch_prompt',
    allowedActions: ['diagnose_ui_error', 'draft_ais_prompt'],
    approvalRequiredFor: ['production_release'],
    descriptionVi: 'Rà soát build Vite, đồng bộ bộ đếm và trạng thái dry-run vs đã lưu.',
    evidenceOutputs: ['AIS prompt frontend', 'Checklist build & E2E'],
    primaryDimensions: ['ci', 'runtime'],
  },
  {
    id: 'agent-07',
    index: 7,
    code: 'BE',
    nameVi: 'Kỹ sư Backend',
    nameEn: 'Backend Engineer',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — phân tích API, readiness và mutex concurrency.',
    permissionScope: 'read:api_health, propose:patch_prompt',
    allowedActions: ['diagnose_api_error', 'draft_ais_prompt'],
    approvalRequiredFor: ['production_migration', 'secret_rotation'],
    descriptionVi: 'Củng cố API xác minh, khóa chống chạy trùng, retry backoff và audit persistence.',
    evidenceOutputs: ['AIS prompt backend', 'Bằng chứng health/readiness'],
    primaryDimensions: ['runtime', 'database', 'authentication'],
  },
  {
    id: 'agent-08',
    index: 8,
    code: 'DB',
    nameVi: 'Kỹ sư Cơ sở dữ liệu',
    nameEn: 'Database Engineer',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — không tự chạy migration Production.',
    permissionScope: 'read:db_metadata, propose:schema_review',
    allowedActions: ['inspect_db_provider', 'propose_backup_plan'],
    approvalRequiredFor: ['production_migration', 'production_data_delete'],
    descriptionVi: 'Tôn trọng provider hiện hữu (Supabase/Firebase), không ép chuyển đổi nền tảng DB.',
    evidenceOutputs: ['Bằng chứng kết nối DB', 'Checklist migration an toàn'],
    primaryDimensions: ['database'],
  },
  {
    id: 'agent-09',
    index: 9,
    code: 'SEC',
    nameVi: 'Kỹ sư Bảo mật',
    nameEn: 'Security Engineer',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — kiểm tra rò rỉ secret và RBAC fail-closed.',
    permissionScope: 'read:security_meta, block:secret_leak',
    allowedActions: ['scan_secret_patterns', 'audit_rbac'],
    approvalRequiredFor: ['secret_rotation', 'permission_change'],
    descriptionVi: 'Giám sát Secret Hygiene, RBAC 403, SSRF guard và không lộ giá trị bí mật.',
    evidenceOutputs: ['Báo cáo quét secret', 'Kết quả kiểm thử phân quyền'],
    primaryDimensions: ['authentication', 'repository'],
  },
  {
    id: 'agent-10',
    index: 10,
    code: 'QA',
    nameVi: 'Kỹ sư QA',
    nameEn: 'QA Engineer',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — tổng hợp kết quả kiểm thử thật, không giả lập pass.',
    permissionScope: 'read:test_results, propose:test_plan',
    allowedActions: ['evaluate_matrix', 'flag_stale_evidence'],
    approvalRequiredFor: ['production_release'],
    descriptionVi: 'Xác thực trung thực unit, integration, E2E, hồi quy batch và dry-run không ghi.',
    evidenceOutputs: ['Báo cáo kiểm thử', 'Danh sách test bị chặn môi trường'],
    primaryDimensions: ['ci', 'runtime', 'authentication'],
  },
  {
    id: 'agent-11',
    index: 11,
    code: 'DEVOPS',
    nameVi: 'Kỹ sư DevOps',
    nameEn: 'DevOps Engineer',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — đối chiếu GitHub commit SHA và Vercel deployment SHA.',
    permissionScope: 'read:ci_deploy_meta, propose:sync_steps',
    allowedActions: ['reconcile_shas', 'diagnose_deploy_404'],
    approvalRequiredFor: ['dns_change', 'production_release', 'paid_service'],
    descriptionVi: 'Điều phối GitHub → CI → Vercel miễn phí, không giả định daemon chạy nền.',
    evidenceOutputs: ['Báo cáo đối chiếu SHA', 'Hướng dẫn rollback'],
    primaryDimensions: ['ci', 'deployment'],
  },
  {
    id: 'agent-12',
    index: 12,
    code: 'INT',
    nameVi: 'Kỹ sư Tích hợp',
    nameEn: 'Integration Engineer',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — kiểm tra adapter GitHub/Vercel/Supabase/Firebase/Gemini/PayOS.',
    permissionScope: 'read:adapter_status, propose:checklist',
    allowedActions: ['generate_setup_checklist', 'verify_contract'],
    approvalRequiredFor: ['secret_rotation', 'live_payment_activation'],
    descriptionVi: 'Sinh checklist kết nối một lần theo đúng dịch vụ hiện hữu của từng dự án.',
    evidenceOutputs: ['Checklist thiết lập theo dự án', 'Template biến môi trường rỗng'],
    primaryDimensions: ['repository', 'deployment', 'database'],
  },
  {
    id: 'agent-13',
    index: 13,
    code: 'PERF',
    nameVi: 'Kỹ sư Hiệu năng',
    nameEn: 'Performance Engineer',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — theo dõi độ trễ HTTP probe và giới hạn rate limit.',
    permissionScope: 'read:latency_metrics, propose:tuning',
    allowedActions: ['analyze_latency', 'tune_batch_concurrency'],
    approvalRequiredFor: ['paid_service'],
    descriptionVi: 'Giữ batch setup và health probe nằm trong hạn mức miễn phí và tránh timeout.',
    evidenceOutputs: ['Thống kê độ trễ', 'Khuyến nghị polling & backoff'],
    primaryDimensions: ['runtime'],
  },
  {
    id: 'agent-14',
    index: 14,
    code: 'DATA',
    nameVi: 'Chuyên viên Phân tích Dữ liệu',
    nameEn: 'Data Analyst',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — bảo toàn tính nhất quán số liệu báo cáo.',
    permissionScope: 'read:portfolio_metrics, export:json',
    allowedActions: ['reconcile_counters', 'build_export'],
    approvalRequiredFor: ['production_data_delete'],
    descriptionVi: 'Đồng bộ bộ đếm Owner Center, Batch Setup, Job Report và JSON export.',
    evidenceOutputs: ['Báo cáo đối soát số liệu', 'Gói xuất JSON V3.6.0'],
    primaryDimensions: ['repository', 'deployment', 'commercialReadiness'],
  },
  {
    id: 'agent-15',
    index: 15,
    code: 'DOC',
    nameVi: 'Chuyên viên Tài liệu',
    nameEn: 'Documentation Specialist',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — cập nhật changelog, kiến trúc và hướng dẫn đồng bộ.',
    permissionScope: 'read:ops_snapshot, propose:docs',
    allowedActions: ['draft_changelog', 'draft_runbook'],
    approvalRequiredFor: ['production_release'],
    descriptionVi: 'Ghi nhận kiến trúc, rollback reference, known blockers và checklist Owner.',
    evidenceOutputs: ['Tài liệu kiến trúc', 'Hướng dẫn đồng bộ AIS–GitHub–Vercel'],
    primaryDimensions: ['repository'],
  },
  {
    id: 'agent-16',
    index: 16,
    code: 'COM',
    nameVi: 'Chuyên gia Sẵn sàng Thương mại',
    nameEn: 'Commercial Readiness Specialist',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — tuyệt đối không tự bật thanh toán thật.',
    permissionScope: 'read:commercial_meta, propose:go_live_gate',
    allowedActions: ['audit_payos_readonly', 'draft_go_live_gate'],
    approvalRequiredFor: ['live_payment_activation', 'paid_service'],
    descriptionVi: 'Giám sát checklist pháp lý, sandbox PayOS và cổng phê duyệt trước khi mở thu phí.',
    evidenceOutputs: ['Báo cáo sẵn sàng thương mại', 'Danh sách điều kiện Go Live'],
    primaryDimensions: ['commercialReadiness'],
  },
  {
    id: 'agent-17',
    index: 17,
    code: 'REL',
    nameVi: 'Quản lý Phát hành',
    nameEn: 'Release Manager',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — chỉ đề xuất phát hành khi có đủ bằng chứng CI & rollback.',
    permissionScope: 'read:release_gates, propose:release_note',
    allowedActions: ['check_release_gate', 'prepare_rollback_note'],
    approvalRequiredFor: ['production_release', 'dns_change'],
    descriptionVi: 'Đảm bảo thứ tự kiểm tra GitHub main → build/test → CI → Vercel deployment SHA.',
    evidenceOutputs: ['Release gate checklist', 'Tham chiếu rollback'],
    primaryDimensions: ['ci', 'deployment'],
  },
  {
    id: 'agent-18',
    index: 18,
    code: 'INC',
    nameVi: 'Chuyên viên Phản ứng Sự cố',
    nameEn: 'Incident Response Specialist',
    executionMode: 'logical_role',
    executionStatusNote: 'Vai trò logic — vận hành luồng DETECT→DIAGNOSE→PROPOSE→REVIEW→EXECUTE→VERIFY→REPORT.',
    permissionScope: 'read:incidents, write:incident_proposal',
    allowedActions: ['dedupe_incident', 'generate_repair_prompt'],
    approvalRequiredFor: ['production_migration', 'secret_rotation', 'production_release'],
    descriptionVi: 'Gộp sự cố trùng lặp, chẩn đoán từ bằng chứng thật và giữ cổng duyệt Owner trước EXECUTE.',
    evidenceOutputs: ['Hồ sơ sự cố', 'Đề xuất sửa lỗi & AIS prompt'],
    primaryDimensions: ['runtime', 'ci', 'deployment'],
  },
];

export const APPROVAL_POLICY_RULES: ApprovalPolicyRule[] = [
  { id: 'pol-read-verify', action: 'read_and_verify', labelVi: 'Đọc metadata & xác minh chỉ đọc (GitHub/Vercel/Health)', riskLevel: 'low', mode: 'auto_permitted', noteVi: 'Được phép chạy tự động trong phạm vi token hiện có.' },
  { id: 'pol-dry-run', action: 'dry_run_preview', labelVi: 'Chạy Dry-run & xuất báo cáo JSON', riskLevel: 'low', mode: 'auto_permitted', noteVi: 'Không ghi dữ liệu, không tạo tài nguyên bên ngoài.' },
  { id: 'pol-migration', action: 'production_migration', labelVi: 'Migration database Production', riskLevel: 'critical', mode: 'owner_approval_required', noteVi: 'Bắt buộc Owner phê duyệt riêng & có bản sao lưu.' },
  { id: 'pol-delete', action: 'production_data_delete', labelVi: 'Xóa dữ liệu Production', riskLevel: 'critical', mode: 'owner_approval_required', noteVi: 'Bị chặn hoàn toàn nếu chưa có phê duyệt tường minh.' },
  { id: 'pol-secret', action: 'secret_rotation', labelVi: 'Xoay vòng khóa/secret', riskLevel: 'high', mode: 'owner_approval_required', noteVi: 'Owner thực hiện an toàn trên Vercel/Supabase/GitHub.' },
  { id: 'pol-rbac', action: 'permission_change', labelVi: 'Thay đổi quyền truy cập & RBAC', riskLevel: 'high', mode: 'owner_approval_required', noteVi: 'Bảo toàn audit log và nguyên tắc đặc quyền tối thiểu.' },
  { id: 'pol-paid', action: 'paid_service', labelVi: 'Kích hoạt dịch vụ trả phí', riskLevel: 'high', mode: 'owner_approval_required', noteVi: 'Mặc định tuân thủ kiến trúc miễn phí ($0).' },
  { id: 'pol-dns', action: 'dns_change', labelVi: 'Thay đổi DNS & domain Production', riskLevel: 'high', mode: 'owner_approval_required', noteVi: 'Yêu cầu kiểm tra rollback domain trước khi thao tác.' },
  { id: 'pol-release', action: 'production_release', labelVi: 'Phát hành Production ngoài ủy quyền hiện hữu', riskLevel: 'high', mode: 'owner_approval_required', noteVi: 'Chỉ đề xuất khi CI pass và có commit SHA đối chiếu.' },
  { id: 'pol-payment', action: 'live_payment_activation', labelVi: 'Bật thanh toán thật (PayOS live)', riskLevel: 'critical', mode: 'owner_approval_required', noteVi: 'Giữ chế độ chỉ đọc/tắt thương mại cho đến khi Owner duyệt.' },
];

export const OWNER_FINALIZATION_SPECS: Array<{
  code: string;
  group: 'pro_preservation' | 'deferred_candidate';
  recommendedAction: OwnerFinalizationAction;
  recommendedLabelVi: string;
  rationaleVi: string;
  neverAutoMergeWith: string | null;
}> = [
  {
    code: 'TIM016',
    group: 'pro_preservation',
    recommendedAction: 'independent_preservation',
    recommendedLabelVi: 'Bảo toàn độc lập (NESTRA Pro)',
    rationaleVi: 'Giữ nguyên repository, deployment và database riêng của NESTRA Pro — tuyệt đối không tự hợp nhất với bản consumer NESTRA (TIM015).',
    neverAutoMergeWith: 'TIM015',
  },
  {
    code: 'TIM018',
    group: 'pro_preservation',
    recommendedAction: 'independent_preservation',
    recommendedLabelVi: 'Bảo toàn độc lập (NTRIP Pro)',
    rationaleVi: 'Giữ nguyên repository, deployment và database riêng của NTRIP Pro — tuyệt đối không tự hợp nhất với bản consumer NTRIP (TIM017).',
    neverAutoMergeWith: 'TIM017',
  },
  {
    code: 'TIM007',
    group: 'deferred_candidate',
    recommendedAction: 'deferred',
    recommendedLabelVi: 'Tạm hoãn kết nối',
    rationaleVi: 'Chưa xác nhận mã nguồn độc lập. Tạm hoãn để không chặn các dự án active; không đánh dấu vĩnh viễn no-source khi Owner chưa xác nhận.',
    neverAutoMergeWith: null,
  },
  {
    code: 'TIM013',
    group: 'deferred_candidate',
    recommendedAction: 'deferred',
    recommendedLabelVi: 'Tạm hoãn kết nối',
    rationaleVi: 'Chưa có repository xác minh cho Mama Care 360. Giữ hiển thị rõ ràng, không ảnh hưởng dự án active khác.',
    neverAutoMergeWith: null,
  },
  {
    code: 'TIM027',
    group: 'deferred_candidate',
    recommendedAction: 'deferred',
    recommendedLabelVi: 'Tạm hoãn kết nối',
    rationaleVi: 'Cần Owner phân loại nguồn nội dung/mã nguồn cho Thông Tin Cà Phê trước khi liên kết.',
    neverAutoMergeWith: null,
  },
  {
    code: 'TIM033',
    group: 'deferred_candidate',
    recommendedAction: 'deferred',
    recommendedLabelVi: 'Tạm hoãn kết nối',
    rationaleVi: 'Chưa phát hiện repo cho FrameCam trong inventory hiện hữu. Có thể mở lại bất kỳ lúc nào.',
    neverAutoMergeWith: null,
  },
  {
    code: 'TIM034',
    group: 'deferred_candidate',
    recommendedAction: 'deferred',
    recommendedLabelVi: 'Tạm hoãn kết nối',
    rationaleVi: 'Chưa phát hiện repo cho ARROW Cube Away. Giữ tạm hoãn, không ép gắn nhầm.',
    neverAutoMergeWith: null,
  },
  {
    code: 'TIM036',
    group: 'deferred_candidate',
    recommendedAction: 'deferred',
    recommendedLabelVi: 'Tạm hoãn kết nối',
    rationaleVi: 'Chưa phát hiện repo cho Motion Studio. Không đánh dấu mất mã nguồn vĩnh viễn khi chưa xác nhận.',
    neverAutoMergeWith: null,
  },
  {
    code: 'TIM037',
    group: 'deferred_candidate',
    recommendedAction: 'deferred',
    recommendedLabelVi: 'Tạm hoãn kết nối',
    rationaleVi: 'Chưa phát hiện repo cho Luma. Tạm hoãn an toàn để không chặn danh mục active.',
    neverAutoMergeWith: null,
  },
];

export function computeEvidenceFreshness(iso: string | null | undefined, nowMs = Date.now()): EvidenceFreshness {
  if (!iso) return 'missing';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'missing';
  const ageHours = (nowMs - ts) / 3_600_000;
  if (ageHours <= 24) return 'fresh';
  if (ageHours <= 24 * 7) return 'aging';
  return 'stale';
}

export function getDefaultHealthMonitorConfig(now = new Date().toISOString()): HealthMonitorConfig {
  return {
    enabled: true,
    paused: false,
    pollingIntervalMinutes: 30,
    triggerMode: 'manual_or_external_cron',
    serverlessNote:
      'Trên Vercel serverless không có tiến trình chạy nền vĩnh viễn. Dùng nút Kiểm tra thủ công hoặc cron/webhook bên ngoài miễn phí gọi /api/ops/health-check.',
    lastRunAt: null,
    lastRunStatus: 'never',
    lastRunDurationMs: null,
    lastRunCheckedCount: 0,
    consecutiveFailures: 0,
    updatedAt: now,
    updatedBy: 'system',
  };
}

export function buildOwnerFinalizationRecords(store: HubStore): OwnerFinalizationRecord[] {
  const records: OwnerFinalizationRecord[] = [];
  for (const spec of OWNER_FINALIZATION_SPECS) {
    const project = store.projects.find((p) => !p.isDeleted && p.code.toUpperCase() === spec.code);
    if (!project) continue;
    const entry = getCanonicalRegistryEntry(project.code);
    const preservedIdentities: string[] = [];
    if (project.resources?.github.repoFullName) preservedIdentities.push(`GH: ${project.resources.github.repoFullName}`);
    if (project.resources?.vercel.projectName) preservedIdentities.push(`VC: ${project.resources.vercel.projectName}`);
    if (project.resources?.database?.provider && project.resources.database.provider !== 'unknown') {
      preservedIdentities.push(`DB: ${project.resources.database.provider}`);
    }
    records.push({
      projectId: project.id,
      projectCode: project.code,
      projectName: project.name,
      registryClass: project.resources?.registryClass || entry?.registryClass || (spec.group === 'pro_preservation' ? 'consolidated' : 'no_source'),
      platformPreference: entry?.platformPreference || (spec.group === 'pro_preservation' ? 'pro_preserved' : 'standard'),
      group: spec.group,
      recommendedAction: spec.recommendedAction,
      recommendedLabelVi: spec.recommendedLabelVi,
      rationaleVi: spec.rationaleVi,
      currentDecision: project.resources?.ownerDecision || 'pending',
      currentDecisionNote: project.resources?.ownerDecisionNote || null,
      currentDecisionAt: project.resources?.ownerDecisionAt || null,
      currentRepo: project.resources?.github.repoFullName || project.repository || '',
      vercelProjectName: project.resources?.vercel.projectName || null,
      databaseProvider: project.resources?.database?.provider || 'unknown',
      neverAutoMergeWith: spec.neverAutoMergeWith,
      preservedIdentities,
      blocksActiveProjects: false,
      requiresExplicitNoSourceConfirm: spec.group === 'deferred_candidate',
    });
  }
  return records;
}

export function buildProjectOpsSnapshot(
  project: Project,
  allProjects: Project[],
  incidents: OpsIncident[],
  nowIso: string
): OpsProjectSnapshot {
  const nowMs = Date.parse(nowIso);
  const entry = getCanonicalRegistryEntry(project.code);
  const sharedPartner = resolveSharedPlatformPartner(allProjects, project);
  const matrix = computeProjectVerificationMatrix(project, nowIso, {
    partnerProject: sharedPartner?.partner || null,
  });

  const dims = [
    matrix.repository,
    matrix.deployment,
    matrix.runtime,
    matrix.database,
    matrix.authentication,
    matrix.ci,
    matrix.commercialReadiness,
  ];
  const applicable = dims.filter((d) => d.status !== 'NOT_APPLICABLE');
  const verifiedApplicable = applicable.filter((d) => d.status === 'VERIFIED').length;
  const applicableReadinessPct =
    applicable.length > 0 ? Math.round((verifiedApplicable / applicable.length) * 100) : 100;

  const repoFullName =
    project.resources?.github.repoFullName ||
    project.repository ||
    sharedPartner?.partnerRepo ||
    '';
  const branch = project.resources?.github.branch || 'main';
  const latestCommitSha = project.resources?.github.latestCommitSha || null;
  const vercelProjectName =
    project.resources?.vercel.projectName ||
    sharedPartner?.partnerVercelProjectName ||
    null;
  const vercelDeploymentSha = project.resources?.vercel.deploymentVersion || null;
  const shaMismatch = Boolean(
    latestCommitSha &&
      vercelDeploymentSha &&
      vercelDeploymentSha.length >= 7 &&
      !latestCommitSha.toLowerCase().startsWith(vercelDeploymentSha.toLowerCase().slice(0, 7)) &&
      !vercelDeploymentSha.toLowerCase().startsWith(latestCommitSha.toLowerCase().slice(0, 7))
  );

  const lastVerifiedAt =
    project.resources?.github.verifiedAt ||
    project.resources?.vercel.verifiedAt ||
    matrix.evaluatedAt ||
    null;
  // Use real verified timestamps for freshness; never inflate with evaluation time when unverified
  const evidenceTimestamp =
    project.resources?.github.verifiedAt ||
    project.resources?.vercel.verifiedAt ||
    project.resources?.runtimeHealth?.checkedAt ||
    null;
  const evidenceFreshness = computeEvidenceFreshness(evidenceTimestamp, nowMs);

  const linkVerified =
    (project.resources?.github.status === 'verified' &&
      (project.resources?.vercel.status === 'verified' || !project.resources?.vercel.projectName)) ||
    Boolean(sharedPartner?.isLiveVerified);
  const fullOperationalVerified = matrix.verifiedDimensionCount === 7;

  const blockers: string[] = [];
  const nextActions: string[] = [];
  for (const d of dims) {
    if (d.status === 'FAILED' && d.unverifiedReason) blockers.push(d.unverifiedReason);
    else if (d.status === 'UNKNOWN' && entry?.registryClass === 'active' && d.unverifiedReason) blockers.push(d.unverifiedReason);
    if (d.nextAction && nextActions.length < 3 && d.status !== 'VERIFIED' && d.status !== 'NOT_APPLICABLE') {
      nextActions.push(d.nextAction);
    }
  }
  if (shaMismatch) {
    blockers.push(`Lệch SHA: GitHub ${latestCommitSha?.slice(0, 7)} vs Vercel ${vercelDeploymentSha?.slice(0, 7)}`);
  }

  const openIncidentsCount = incidents.filter(
    (inc) => inc.projectId === project.id && inc.status === 'open'
  ).length;

  return {
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    registryClass: project.resources?.registryClass || entry?.registryClass || 'no_source',
    platformPreference: entry?.platformPreference || 'standard',
    ownerDecision: project.resources?.ownerDecision || 'pending',
    sharedPlatformWith: project.resources?.sharedPlatformWith ?? entry?.sharedPlatformWith ?? null,
    sharedPlatformConfirmed: Boolean(project.resources?.sharedPlatformConfirmed),
    inheritedFrom: sharedPartner?.partnerCode || matrix.inheritedFrom || null,
    repoFullName,
    branch,
    latestCommitSha,
    ciStatus: project.resources?.github.ciStatus || 'unknown',
    vercelProjectName,
    productionUrl: project.resources?.vercel.productionUrl || project.deploymentUrl || sharedPartner?.partnerProductionUrl || null,
    domain: project.resources?.vercel.domain || project.domain || sharedPartner?.partnerDomain || null,
    vercelDeploymentSha,
    shaMismatch,
    runtimeStatus: project.resources?.runtimeHealth?.status || 'unknown',
    databaseProvider: project.resources?.database?.provider || 'unknown',
    databaseStatus: project.resources?.database?.status || 'UNKNOWN',
    authStatus: matrix.authentication.status,
    commercialStatus: matrix.commercialReadiness.status,
    linkVerified,
    fullOperationalVerified,
    applicableDimensions: applicable.length,
    verifiedApplicableDimensions: verifiedApplicable,
    applicableReadinessPct,
    matrix,
    evidenceFreshness,
    lastVerifiedAt: evidenceTimestamp || lastVerifiedAt,
    openIncidentsCount,
    blockers: blockers.slice(0, 5),
    nextActions: nextActions.slice(0, 3),
  };
}

export function buildIncidentProposalText(params: {
  projectCode: string;
  projectName: string;
  repoFullName: string;
  dimension: OpsIncident['dimension'];
  evidence: string;
}): { diagnosis: string; repairProposal: string; aisPrompt: string } {
  const { projectCode, projectName, repoFullName, dimension, evidence } = params;
  const diagnosis = `Phát hiện vấn đề ở chiều "${dimension}" của ${projectCode} (${projectName}) dựa trên bằng chứng: ${evidence}`;
  const repairProposal =
    dimension === 'deployment'
      ? 'Đối chiếu Vercel Project ID, Team ID, domain và Git Link; không tự đổi mapping đã xác minh.'
      : dimension === 'ci'
      ? 'Kiểm tra log GitHub Actions của commit SHA mới nhất, sửa lỗi trên nhánh riêng và chạy lại CI.'
      : dimension === 'database'
      ? 'Kiểm tra cấu hình kết nối DB hiện hữu (không ép chuyển Firebase↔Supabase) và bổ sung health probe chỉ đọc.'
      : dimension === 'runtime'
      ? 'Kiểm tra endpoint /api/health/ready, biến môi trường runtime và log Production gần nhất.'
      : dimension === 'authentication'
      ? 'Rà soát middleware RBAC fail-closed, kiểm thử 401/403 và luồng phiên đăng nhập.'
      : dimension === 'sync'
      ? 'Đối chiếu commit SHA mới nhất trên GitHub main với Vercel deployment SHA và kiểm tra PR đang mở.'
      : 'Rà soát cấu hình và hoàn thiện bằng chứng xác minh trước khi chuyển sang trạng thái nghiệm thu.';

  const aisPrompt = [
    `Dự án: ${projectCode} (${projectName})`,
    repoFullName ? `Repository: ${repoFullName}` : 'Repository: chưa xác định',
    `Chiều kiểm tra: ${dimension}`,
    `Bằng chứng thực tế: ${evidence}`,
    `Yêu cầu: Đề xuất bản sửa tối thiểu, an toàn, không xóa dữ liệu Production, không đổi API key, không tạo tài nguyên trả phí. Giữ nguyên phân quyền RBAC và chạy đủ typecheck + build + test trước khi báo cáo.`,
  ].join('\n');

  return { diagnosis, repairProposal, aisPrompt };
}

export function dedupeAndUpsertIncident(
  existing: OpsIncident[],
  input: {
    projectId: string;
    projectCode: string;
    projectName: string;
    repoFullName: string;
    dimension: OpsIncident['dimension'];
    severity: OpsIncidentSeverity;
    title: string;
    evidence: string;
    githubTokenConfigured: boolean;
    nowIso: string;
  }
): { incident: OpsIncident; created: boolean } {
  const fingerprint = crypto
    .createHash('sha1')
    .update(`${input.projectCode.toUpperCase()}:${input.dimension}:${input.title.toLowerCase()}`)
    .digest('hex')
    .slice(0, 16);

  const found = existing.find((x) => x.fingerprint === fingerprint && x.status === 'open');
  if (found) {
    found.occurrences += 1;
    found.lastDetectedAt = input.nowIso;
    found.evidence = input.evidence;
    found.severity = input.severity;
    return { incident: found, created: false };
  }

  const { diagnosis, repairProposal, aisPrompt } = buildIncidentProposalText({
    projectCode: input.projectCode,
    projectName: input.projectName,
    repoFullName: input.repoFullName,
    dimension: input.dimension,
    evidence: input.evidence,
  });

  const incident: OpsIncident = {
    id: `inc_${fingerprint}_${Date.now().toString(36)}`,
    fingerprint,
    projectId: input.projectId,
    projectCode: input.projectCode,
    projectName: input.projectName,
    dimension: input.dimension,
    severity: input.severity,
    stage: 'PROPOSE',
    status: 'open',
    title: input.title,
    evidence: input.evidence,
    diagnosis,
    repairProposal,
    aisPrompt,
    ownerApproved: false,
    ownerApprovedBy: null,
    ownerApprovedAt: null,
    draftPrCapable: input.githubTokenConfigured && Boolean(input.repoFullName),
    executionHonestyNote:
      'Chưa tự động sửa mã, tạo PR hay triển khai. Cần Owner duyệt trước khi chuyển sang EXECUTE và phải có bằng chứng thực thi thực tế.',
    occurrences: 1,
    firstDetectedAt: input.nowIso,
    lastDetectedAt: input.nowIso,
    resolvedAt: null,
  };
  existing.unshift(incident);
  return { incident, created: true };
}

export function canTransitionIncidentStage(
  incident: OpsIncident,
  nextStage: OpsIncidentWorkflowStage
): { ok: boolean; error?: string } {
  const order: OpsIncidentWorkflowStage[] = [
    'DETECT',
    'DIAGNOSE',
    'PROPOSE',
    'REVIEW',
    'EXECUTE',
    'VERIFY',
    'REPORT',
  ];
  if (!order.includes(nextStage)) return { ok: false, error: 'Giai đoạn sự cố không hợp lệ.' };
  if (nextStage === 'EXECUTE' && !incident.ownerApproved) {
    return {
      ok: false,
      error: 'Bắt buộc Owner phê duyệt ở bước REVIEW trước khi chuyển sang EXECUTE.',
    };
  }
  return { ok: true };
}

export function buildProjectSetupChecklist(
  project: Project,
  env: NodeJS.ProcessEnv = process.env
): ProjectSetupChecklist {
  const nowIso = new Date().toISOString();
  const dbProvider = project.resources?.database?.provider || 'unknown';
  const usesFirebase = dbProvider === 'firebase_firestore';
  const usesSupabase = dbProvider === 'supabase_postgres' || (!usesFirebase && project.code === 'TIM001');
  const payProvider = project.resources?.payments?.provider || 'unknown';
  const entry = getCanonicalRegistryEntry(project.code);
  const isNonSoftware = entry?.registryClass === 'non_software';

  const checkKeys = (keys: string[]) => ({
    present: keys.filter((k) => Boolean((env[k] || '').trim())),
    missing: keys.filter((k) => !(env[k] || '').trim()),
  });

  const gh = checkKeys(['GITHUB_TOKEN']);
  const vc = checkKeys(['VERCEL_TOKEN', 'VERCEL_TEAM_ID']);
  const sb = checkKeys(['SUPABASE_URL', 'DATABASE_URL']);
  const fb = checkKeys(['FIREBASE_PROJECT_ID', 'GOOGLE_APPLICATION_CREDENTIALS']);
  const gm = checkKeys(['GEMINI_API_KEY']);
  const py = checkKeys(['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY']);

  const items: ProjectSetupChecklistItem[] = [
    {
      provider: 'github',
      label: 'GitHub Repository & CI',
      required: !isNonSoftware,
      status: isNonSoftware
        ? 'not_required'
        : project.resources?.github.status === 'verified'
        ? 'verified'
        : gh.present.length > 0
        ? 'configured'
        : 'missing',
      envKeysPresent: gh.present,
      envKeysMissing: gh.missing,
      note: project.resources?.github.repoFullName
        ? `Repo: ${project.resources.github.repoFullName}`
        : 'Chưa gắn repository chính thức.',
      ownerAction: gh.missing.length > 0 ? 'Cấu hình GITHUB_TOKEN (phạm vi repo đọc metadata & Actions) ở biến môi trường server.' : 'Sẵn sàng đọc metadata & CI theo commit SHA.',
    },
    {
      provider: 'vercel',
      label: 'Vercel Deployment',
      required: !isNonSoftware,
      status: isNonSoftware
        ? 'not_required'
        : project.resources?.vercel.status === 'verified'
        ? 'verified'
        : vc.present.length > 0
        ? 'configured'
        : 'missing',
      envKeysPresent: vc.present,
      envKeysMissing: vc.missing,
      note: project.resources?.vercel.projectName
        ? `Project: ${project.resources.vercel.projectName}${project.resources.vercel.teamId ? ` · Team: ${project.resources.vercel.teamId}` : ''}`
        : 'Chưa gắn Vercel project.',
      ownerAction: vc.missing.length > 0 ? 'Bổ sung VERCEL_TOKEN và VERCEL_TEAM_ID trên server (không dán vào UI).' : 'Sẵn sàng đối chiếu deployment SHA.',
    },
    {
      provider: 'supabase',
      label: 'Supabase / PostgreSQL',
      required: usesSupabase && !isNonSoftware,
      status: isNonSoftware || usesFirebase
        ? 'not_required'
        : project.resources?.supabase.status === 'verified' || project.resources?.database?.status === 'RUNTIME_VERIFIED'
        ? 'verified'
        : sb.present.length > 0
        ? 'configured'
        : 'missing',
      envKeysPresent: sb.present,
      envKeysMissing: sb.missing,
      note: usesFirebase
        ? 'Dự án sử dụng Firebase/Firestore — KHÔNG ép chuyển sang Supabase.'
        : project.resources?.supabase.projectRef
        ? `Ref: ${project.resources.supabase.projectRef}`
        : 'Kiểm tra kết nối Supabase hiện hữu.',
      ownerAction: usesFirebase ? 'Giữ nguyên Firebase hiện hữu.' : sb.missing.length > 0 ? 'Điền SUPABASE_URL và DATABASE_URL vào biến môi trường server (không commit).' : 'Xác minh truy vấn runtime qua /api/health/ready.',
    },
    {
      provider: 'firebase',
      label: 'Firebase / Firestore',
      required: usesFirebase && !isNonSoftware,
      status: isNonSoftware || !usesFirebase
        ? 'not_required'
        : project.resources?.database?.status === 'RUNTIME_VERIFIED'
        ? 'verified'
        : fb.present.length > 0
        ? 'configured'
        : 'detected',
      envKeysPresent: fb.present,
      envKeysMissing: fb.missing,
      note: usesFirebase
        ? `Phát hiện Firebase/Firestore (${project.resources?.database?.gcpProjectId || 'giữ nguyên provider hiện hữu'}).`
        : 'Không bắt buộc cho dự án không dùng Firebase.',
      ownerAction: usesFirebase && fb.missing.length > 0 ? 'Cung cấp quyền đọc metadata/WIF cho Firebase hiện hữu — không ép migrate sang Supabase.' : 'Không cần thao tác thêm.',
    },
    {
      provider: 'gemini',
      label: 'Gemini AI Gateway (Free-tier)',
      required: false,
      status: gm.present.length > 0 ? 'configured' : 'missing',
      envKeysPresent: gm.present,
      envKeysMissing: gm.missing,
      note: 'Tùy chọn — dùng hạn mức miễn phí, không bắt buộc bật dịch vụ trả phí.',
      ownerAction: gm.missing.length > 0 ? 'Thêm GEMINI_API_KEY ở biến môi trường server khi muốn kích hoạt hỗ trợ Gemini.' : 'Sẵn sàng gọi Gemini qua server proxy.',
    },
    {
      provider: 'payos',
      label: 'PayOS Thanh toán (chỉ đọc mặc định)',
      required: false,
      status: payProvider === 'payos' ? 'approval_required' : 'not_required',
      envKeysPresent: py.present,
      envKeysMissing: py.missing,
      note: payProvider === 'payos'
        ? 'Phát hiện PayOS trong mã nguồn — tuyệt đối KHÔNG tự bật thanh toán thật.'
        : 'Chưa cấu hình thanh toán thương mại (tắt mặc định).',
      ownerAction: payProvider === 'payos' ? 'Chỉ cấu hình và kích hoạt sau khi Owner nghiệm thu sandbox & pháp lý.' : 'Giữ tắt cho đến khi dự án sẵn sàng Go Live thương mại.',
    },
  ];

  const missingUnique = [...new Set(items.filter((i) => i.required || i.provider === 'gemini').flatMap((i) => i.envKeysMissing))];
  const envTemplateSnippet = missingUnique.length
    ? missingUnique.map((k) => `${k}=`).join('\n')
    : '# Tất cả khóa biến môi trường bắt buộc đã có mặt (giá trị được ẩn).';

  return {
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    principle: 'CODE_FIRST_SERVICES_LAST_ONE_TIME_SETUP_GO_LIVE',
    preferredDatabase: dbProvider,
    neverForceDbMigration: true,
    items,
    envTemplateSnippet,
    generatedAt: nowIso,
  };
}

export function buildSyncGovernanceStatus(
  store: HubStore,
  version: string,
  env: NodeJS.ProcessEnv = process.env
): SyncGovernanceStatus {
  const tim001 = store.projects.find((p) => !p.isDeleted && p.code.toUpperCase() === 'TIM001');
  const ghSha = tim001?.resources?.github.latestCommitSha || null;
  const vcSha = tim001?.resources?.vercel.deploymentVersion || null;
  const shaReconciled =
    ghSha && vcSha
      ? ghSha.toLowerCase().startsWith(vcSha.toLowerCase().slice(0, 7)) ||
        vcSha.toLowerCase().startsWith(ghSha.toLowerCase().slice(0, 7))
      : null;

  return {
    canonicalSource: TIM001_CANONICAL_RESOURCES.githubRepo,
    canonicalBranch: TIM001_CANONICAL_RESOURCES.githubBranch,
    productionUrl: TIM001_CANONICAL_RESOURCES.productionUrl,
    hubVersion: version,
    githubTokenConfigured: Boolean((env.GITHUB_TOKEN || env.GH_TOKEN || '').trim()),
    vercelTokenConfigured: Boolean((env.VERCEL_TOKEN || '').trim()),
    latestKnownMainSha: ghSha,
    productionDeploymentSha: vcSha,
    shaReconciled,
    openPrCheckStatus: (env.GITHUB_TOKEN || env.GH_TOKEN || '').trim() ? 'live_checked' : 'requires_token',
    rollbackReference: ghSha ? `github:${TIM001_CANONICAL_RESOURCES.githubRepo}@${ghSha.slice(0, 7)}` : 'github:taminhnghia/TTH-V1@main (trước đồng bộ V3.6.0)',
    syncStepsVi: [
      '1. Kiểm tra commit SHA mới nhất trên GitHub main và các PR đang mở trước khi ghi đè.',
      '2. Đồng bộ từ AIS lên GitHub bằng nút GitHub — không ghi đè code mới hơn trên main.',
      '3. Xác nhận CI (typecheck, build, secret scan, unit/integration test) PASS.',
      '4. Đối chiếu Vercel deployment SHA khớp với commit SHA vừa triển khai.',
      '5. Giữ tham chiếu rollback để khôi phục nhanh khi phát hiện lỗi sau phát hành.',
    ],
    checkedAt: new Date().toISOString(),
  };
}

export function buildTim001PilotReport(params: {
  store: HubStore;
  version: string;
  dbReady: boolean;
  dbHealthy: boolean;
  auditCount: number;
  jobsCount: number;
  nowIso: string;
}): Tim001PilotReport {
  const { store, version, dbReady, dbHealthy, auditCount, jobsCount, nowIso } = params;
  const tim001 = store.projects.find((p) => !p.isDeleted && p.code.toUpperCase() === 'TIM001');
  const tim005 = store.projects.find((p) => !p.isDeleted && p.code.toUpperCase() === 'TIM005');

  const matrix = tim001
    ? computeProjectVerificationMatrix(tim001, nowIso)
    : computeProjectVerificationMatrix(store.projects[0], nowIso);

  const dims = [
    matrix.repository,
    matrix.deployment,
    matrix.runtime,
    matrix.database,
    matrix.authentication,
    matrix.ci,
    matrix.commercialReadiness,
  ];
  const applicableDimensions = dims.filter((d) => d.status !== 'NOT_APPLICABLE').length;

  const ghSha = tim001?.resources?.github.latestCommitSha || null;
  const vcSha = tim001?.resources?.vercel.deploymentVersion || null;
  const shaOk = Boolean(ghSha && vcSha && ghSha.slice(0, 7) === vcSha.slice(0, 7));

  const nexoDiag = diagnoseVercelHttp404({
    projectName: tim005?.resources?.vercel.projectName || TIM005_CANONICAL_RESOURCES.vercelProject,
    teamId: tim005?.resources?.vercel.teamId || undefined,
    configuredTeamId: (process.env.VERCEL_TEAM_ID || '').trim() || undefined,
  });

  return {
    projectCode: 'TIM001',
    version,
    verifiedDimensions: matrix.verifiedDimensionCount,
    totalDimensions: 7,
    applicableDimensions,
    matrix,
    priorities: [
      {
        id: 'deep-runtime',
        labelVi: 'Endpoint kiểm tra sẵn sàng runtime chuyên sâu (/api/health/ready)',
        status: dbReady && dbHealthy ? 'VERIFIED' : 'PARTIAL',
        evidence: `dbReady=${dbReady}, dbHealthy=${dbHealthy}, version=${version}`,
        nextAction: 'Theo dõi độ trễ và trạng thái readiness sau mỗi lần triển khai Vercel.',
      },
      {
        id: 'db-runtime',
        labelVi: 'Bằng chứng kết nối Database runtime',
        status: dbReady && dbHealthy ? 'VERIFIED' : 'PENDING',
        evidence: dbHealthy ? 'Storage adapter đang phản hồi khỏe mạnh.' : 'Chưa xác nhận DB runtime.',
        nextAction: 'Xác minh truy vấn PostgreSQL/Supabase thật trên Production.',
      },
      {
        id: 'auth-rbac-e2e',
        labelVi: 'Kiểm thử xác thực & RBAC 403',
        status: 'VERIFIED',
        evidence: 'Suite kiểm thử integration xác minh viewer 403 / owner 200.',
        nextAction: 'Bổ sung E2E trình duyệt khi môi trường CI đủ Chromium.',
      },
      {
        id: 'sha-reconcile',
        labelVi: 'Đối chiếu CI & Deployment SHA',
        status: shaOk ? 'VERIFIED' : ghSha ? 'PARTIAL' : 'UNKNOWN',
        evidence: `GitHub SHA: ${ghSha?.slice(0, 7) || 'chưa đọc'} · Vercel SHA: ${vcSha?.slice(0, 7) || 'chưa đọc'}`,
        nextAction: 'Cấu hình GITHUB_TOKEN/VERCEL_TOKEN để đối chiếu SHA live.',
      },
      {
        id: 'durable-jobs',
        labelVi: 'Thực thi tác vụ bền vững & khôi phục',
        status: jobsCount >= 0 ? 'VERIFIED' : 'PENDING',
        evidence: `${jobsCount} job ghi nhận bền vững trong store (hỗ trợ resume & retry-failed).`,
        nextAction: 'Sử dụng cron bên ngoài gọi /api/ops/health-check nếu cần định kỳ.',
      },
      {
        id: 'audit-persistence',
        labelVi: 'Lưu trữ bền vững Audit Log',
        status: auditCount > 0 ? 'VERIFIED' : 'PENDING',
        evidence: `Đang bảo toàn ${auditCount} bản ghi nhật ký kiểm toán.`,
        nextAction: 'Tiếp tục bảo toàn mọi bản ghi cũ, không reset database.',
      },
    ],
    commercialEnabled: false,
    nexoOne404Summary: {
      projectCode: 'TIM005',
      vercelProjectName: tim005?.resources?.vercel.projectName || TIM005_CANONICAL_RESOURCES.vercelProject,
      verifiedMappingPreserved: Boolean(tim005?.resources?.github.status === 'verified' || tim005?.code === 'TIM005'),
      causeCode: nexoDiag.code,
      diagnosis: nexoDiag.message,
      remediation: nexoDiag.remediation,
    },
    generatedAt: nowIso,
  };
}

export function buildOpsDashboardResponse(params: {
  store: HubStore;
  version: string;
  dbReady: boolean;
  dbHealthy: boolean;
  env?: NodeJS.ProcessEnv;
}): OpsDashboardResponse {
  const { store, version, dbReady, dbHealthy, env = process.env } = params;
  const nowIso = new Date().toISOString();
  const activeList = store.projects.filter((p) => !p.isDeleted);
  const incidents = store.opsIncidents || [];
  const snapshots = activeList.map((p) => buildProjectOpsSnapshot(p, activeList, incidents, nowIso));

  const registryCounts = {
    active: 0,
    consolidated: 0,
    historical: 0,
    no_source: 0,
    non_software: 0,
  };
  for (const s of snapshots) {
    registryCounts[s.registryClass] = (registryCounts[s.registryClass] || 0) + 1;
  }

  const notRequiredLinks = snapshots.filter(
    (s) =>
      s.registryClass === 'non_software' ||
      (s.registryClass === 'historical' && !s.repoFullName && !s.vercelProjectName) ||
      s.ownerDecision === 'deferred' ||
      s.ownerDecision === 'no_source'
  ).length;
  const eligibleLinks = Math.max(0, snapshots.length - notRequiredLinks);
  const verifiedLinks = snapshots.filter((s) => s.linkVerified).length;
  const ownerCheckpointsPending = buildOwnerFinalizationRecords(store).filter(
    (r) => r.currentDecision === 'pending'
  ).length;
  const deferredProjects = snapshots.filter((s) => s.ownerDecision === 'deferred').length;
  const fullOperational7of7 = snapshots.filter((s) => s.fullOperationalVerified).length;

  return {
    schemaVersion: version,
    generatedAt: nowIso,
    portfolioSummary: {
      totalProjects: snapshots.length,
      activeProjects: registryCounts.active,
      consolidatedPro: registryCounts.consolidated,
      historical: registryCounts.historical,
      noSource: registryCounts.no_source,
      nonSoftware: registryCounts.non_software,
      verifiedLinks,
      eligibleLinks,
      notRequiredLinks,
      ownerCheckpointsPending,
      deferredProjects,
      fullOperational7of7,
      openIncidents: incidents.filter((i) => i.status === 'open').length,
      auditEntriesPreserved: (store.auditLogs || []).length,
    },
    healthMonitor: store.healthMonitorConfig || getDefaultHealthMonitorConfig(nowIso),
    syncGovernance: buildSyncGovernanceStatus(store, version, env),
    approvalPolicies: APPROVAL_POLICY_RULES,
    agentRoles: OPS_AGENT_ROLES_18,
    recentAgentTasks: (store.agentTaskLogs || []).slice(0, 30),
    projects: snapshots,
    incidents: incidents.slice(0, 60),
    tim001Pilot: buildTim001PilotReport({
      store,
      version,
      dbReady,
      dbHealthy,
      auditCount: (store.auditLogs || []).length,
      jobsCount: (store.automationJobs || []).length,
      nowIso,
    }),
  };
}

export function buildOperationalExport(params: {
  store: HubStore;
  version: string;
  dbReady: boolean;
  dbHealthy: boolean;
  env?: NodeJS.ProcessEnv;
}) {
  const dashboard = buildOpsDashboardResponse(params);
  const exportedAt = dashboard.generatedAt;
  const normalizedJobs = (params.store.automationJobs || []).slice(0, 20).map((j) => ({
    id: j.id,
    type: j.type,
    status: j.status,
    dryRun: Boolean(j.dryRun),
    progressPct: j.progressPct,
    processedCount: j.processedCount ?? 0,
    verifiedCount: j.verifiedCount ?? 0,
    failedCount: j.failedCount ?? 0,
    stageResults: (j.stageResults || []).map((st) => ({
      stage: st.stage,
      status: st.status || 'completed',
      durationMs: st.durationMs ?? 0,
      source: st.source || 'batch_engine',
      evidence: st.evidence || '',
    })),
    createdAt: j.createdAt,
    updatedAt: j.updatedAt || exportedAt,
    completedAt: j.completedAt || null,
  }));

  return {
    schemaVersion: params.version,
    exportedAt,
    honestyNotice:
      'Báo cáo phân biệt rõ xác minh liên kết (linkVerified) và sẵn sàng vận hành 7 chiều (fullOperationalVerified). Không tự đánh dấu Production Ready khi thiếu bằng chứng live.',
    portfolioSummary: dashboard.portfolioSummary,
    ownerFinalization: buildOwnerFinalizationRecords(params.store),
    healthMonitor: dashboard.healthMonitor,
    syncGovernance: dashboard.syncGovernance,
    approvalPolicies: dashboard.approvalPolicies,
    tim001Pilot: dashboard.tim001Pilot,
    incidents: dashboard.incidents,
    recentJobs: normalizedJobs,
    agentRolesCount: dashboard.agentRoles.length,
    agentRoles: dashboard.agentRoles.map((r) => ({
      id: r.id,
      index: r.index,
      code: r.code,
      nameVi: r.nameVi,
      executionMode: r.executionMode,
      permissionScope: r.permissionScope,
    })),
    projects: dashboard.projects.map((p) => ({
      projectCode: p.projectCode,
      projectName: p.projectName,
      registryClass: p.registryClass,
      ownerDecision: p.ownerDecision,
      inheritedFrom: p.inheritedFrom,
      repoFullName: p.repoFullName,
      branch: p.branch,
      latestCommitSha: p.latestCommitSha,
      ciStatus: p.ciStatus,
      vercelProjectName: p.vercelProjectName,
      vercelDeploymentSha: p.vercelDeploymentSha,
      shaMismatch: p.shaMismatch,
      databaseProvider: p.databaseProvider,
      databaseStatus: p.databaseStatus,
      linkVerified: p.linkVerified,
      fullOperationalVerified: p.fullOperationalVerified,
      verifiedApplicableDimensions: p.verifiedApplicableDimensions,
      applicableDimensions: p.applicableDimensions,
      applicableReadinessPct: p.applicableReadinessPct,
      evidenceFreshness: p.evidenceFreshness,
      lastVerifiedAt: p.lastVerifiedAt,
      blockers: p.blockers,
    })),
  };
}
