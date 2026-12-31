/**
 * TIM TECH HUB V3.8.3 — Premium Product DNA & Autonomous Factory Foundation.
 *
 * Single source of truth for:
 * 1. Strategic Vision & 3 Core Engines (Signature Standard 95/100).
 * 2. Honest 100-point rubric evaluation (NEVER fabricates scores without evidence;
 *    critical security failures or broken core functionality ALWAYS block handover).
 * 3. Execution capability inventory for all 18 AI Agent roles across 7 real dimensions.
 * 4. V3.9 Autonomous Orchestrator architecture blueprint (no mandatory prompt copy-paste).
 */

import type {
  AgentCapabilityStatus,
  AgentExecutionCapabilityKey,
  ProductDnaCriterion,
  ProductDnaEvaluation,
  ProductDnaEvaluationItem,
} from './src/types.ts';

export const V383_VERSION = '3.8.3';

export const PRODUCT_DNA_VISION = 'ONE IDEA. ONE COMMAND. ONE EXCEPTIONAL PRODUCT.';
export const PRODUCT_DNA_TARGET_SCORE = 95;

export interface ProductDnaCoreEngine {
  id: 'autonomous_factory' | 'premium_design' | 'quality_gate';
  order: number;
  nameVi: string;
  nameEn: string;
  roleVi: string;
  currentStatus: 'ACTIVE_FOUNDATION' | 'PARTIAL' | 'PLANNED_V39';
}

export const PRODUCT_DNA_CORE_ENGINES: ProductDnaCoreEngine[] = [
  {
    id: 'autonomous_factory',
    order: 1,
    nameVi: 'Autonomous Software Factory',
    nameEn: 'Autonomous Software Factory',
    roleVi: 'Điều phối vòng đời từ ý tưởng → blueprint → mã nguồn → kiểm thử → PR GitHub → phát hành có cổng phê duyệt Owner.',
    currentStatus: 'ACTIVE_FOUNDATION',
  },
  {
    id: 'premium_design',
    order: 2,
    nameVi: 'Premium Design Engine',
    nameEn: 'Premium Design Engine',
    roleVi: 'Chuẩn hóa UX/UI, bản sắc thương hiệu Navy/light, responsive mobile, accessibility và chuyển động tinh tế ở mức Signature.',
    currentStatus: 'PARTIAL',
  },
  {
    id: 'quality_gate',
    order: 3,
    nameVi: 'Product Quality Gate',
    nameEn: 'Product Quality Gate',
    roleVi: 'Chặn bàn giao tự động khi thiếu bằng chứng kiểm thử, lỗi bảo mật nghiêm trọng, hoặc chức năng cốt lõi không hoạt động.',
    currentStatus: 'ACTIVE_FOUNDATION',
  },
];

export const PRODUCT_DNA_RUBRIC_100: ProductDnaCriterion[] = [
  {
    id: 'ux',
    labelVi: 'Trải nghiệm người dùng (UX)',
    labelEn: 'User Experience (UX)',
    maxPoints: 25,
    descriptionVi: 'Luồng thao tác rõ ràng, ít ma sát, thông tin đúng ngữ cảnh, giảm thao tác thủ công cho người dùng cuối.',
    evidenceRequiredVi: 'Bản đồ luồng người dùng đã kiểm chứng hoặc kết quả nghiệm thu thực tế.',
  },
  {
    id: 'ui',
    labelVi: 'Giao diện thị giác (UI)',
    labelEn: 'User Interface (UI)',
    maxPoints: 20,
    descriptionVi: 'Bố cục sạch, phân cấp thị giác rõ, hệ màu nhất quán, khoảng trắng hợp lý và không lỗi tràn khung.',
    evidenceRequiredVi: 'Ảnh chụp màn hình desktop/mobile hoặc báo cáo kiểm tra giao diện thực tế.',
  },
  {
    id: 'brand_identity',
    labelVi: 'Bản sắc thương hiệu',
    labelEn: 'Brand Identity',
    maxPoints: 10,
    descriptionVi: 'Ngôn ngữ thiết kế, giọng điệu tiếng Việt/Anh và bộ nhận diện nhất quán trên toàn bộ ứng dụng.',
    evidenceRequiredVi: 'Design tokens & đối chiếu nhận diện sản phẩm.',
  },
  {
    id: 'functionality',
    labelVi: 'Chức năng cốt lõi',
    labelEn: 'Core Functionality',
    maxPoints: 10,
    descriptionVi: 'Mọi luồng nghiệp vụ chính hoạt động chính xác, không nút giả, không báo thành công sai sự thật.',
    evidenceRequiredVi: 'Kết quả unit/integration tests hoặc biên bản kiểm tra API thực tế.',
  },
  {
    id: 'mobile_experience',
    labelVi: 'Trải nghiệm di động',
    labelEn: 'Mobile Experience',
    maxPoints: 10,
    descriptionVi: 'Hiển thị và thao tác chạm mượt mà trên màn hình nhỏ, menu rõ ràng, không vỡ bảng hoặc che khuất CTA.',
    evidenceRequiredVi: 'Kết quả kiểm tra viewport di động (Playwright/thiết bị thật).',
  },
  {
    id: 'performance',
    labelVi: 'Hiệu năng',
    labelEn: 'Performance',
    maxPoints: 10,
    descriptionVi: 'Tải nhanh, lazy loading các module lớn, tránh re-render dư thừa và phản hồi API trong ngưỡng an toàn.',
    evidenceRequiredVi: 'Kết quả build bundle, thời gian phản hồi API hoặc Lighthouse.',
  },
  {
    id: 'security_stability',
    labelVi: 'Bảo mật & Ổn định',
    labelEn: 'Security & Stability',
    maxPoints: 5,
    descriptionVi: 'RBAC nghiêm ngặt, không lộ secret, sanitize dữ liệu xuất, xử lý lỗi rõ ràng và rollback an toàn.',
    evidenceRequiredVi: 'Kết quả secret scan, kiểm thử RBAC và xử lý lỗi API.',
  },
  {
    id: 'accessibility',
    labelVi: 'Khả năng tiếp cận (A11y)',
    labelEn: 'Accessibility',
    maxPoints: 5,
    descriptionVi: 'Độ tương phản dễ đọc, nhãn aria/alt đầy đủ, điều hướng bàn phím cơ bản.',
    evidenceRequiredVi: 'Kết quả rà soát ARIA/keyboard/contrast.',
  },
  {
    id: 'motion_interaction',
    labelVi: 'Chuyển động & Tương tác',
    labelEn: 'Motion & Interaction',
    maxPoints: 5,
    descriptionVi: 'Phản hồi hover/focus/loading tinh tế, không gây rối mắt hay cản trở tốc độ thao tác.',
    evidenceRequiredVi: 'Xác minh trạng thái loading/empty/error và tương tác trực tiếp.',
  },
];

export function evaluateProductDna(input?: {
  scores?: Record<string, { score: number | null; evidenceRef?: string | null; noteVi?: string }>;
  criticalSecurityPassed?: boolean | 'UNKNOWN';
  coreFunctionalityPassed?: boolean | 'UNKNOWN';
  now?: Date;
}): ProductDnaEvaluation {
  const totalMaxPoints = PRODUCT_DNA_RUBRIC_100.reduce((sum, c) => sum + c.maxPoints, 0);
  const scoresInput = input?.scores || {};
  const criticalSecurityPassed = input?.criticalSecurityPassed ?? 'UNKNOWN';
  const coreFunctionalityPassed = input?.coreFunctionalityPassed ?? 'UNKNOWN';

  let verifiedSum = 0;
  let evaluatedMax = 0;
  const items: ProductDnaEvaluationItem[] = [];

  for (const criterion of PRODUCT_DNA_RUBRIC_100) {
    const raw = scoresInput[criterion.id];
    const hasEvidence = Boolean(raw?.evidenceRef && String(raw.evidenceRef).trim().length > 0);
    const hasValidScore = typeof raw?.score === 'number' && Number.isFinite(raw.score);

    // Honesty rule: NEVER accept a score without evidence!
    if (!hasEvidence || !hasValidScore) {
      items.push({
        criterionId: criterion.id,
        score: null,
        maxPoints: criterion.maxPoints,
        status: 'NOT_EVALUATED',
        evidenceRef: null,
        noteVi: hasValidScore && !hasEvidence
          ? 'Bị từ chối chấm điểm vì chưa có bằng chứng xác minh (evidenceRef).'
          : 'Chưa đánh giá — không tự tạo điểm khi chưa có bằng chứng.',
      });
      continue;
    }

    const clamped = Math.max(0, Math.min(criterion.maxPoints, raw.score as number));
    verifiedSum += clamped;
    evaluatedMax += criterion.maxPoints;
    items.push({
      criterionId: criterion.id,
      score: clamped,
      maxPoints: criterion.maxPoints,
      status: clamped === 0 && (criterion.id === 'security_stability' || criterion.id === 'functionality') ? 'FAILED' : 'VERIFIED',
      evidenceRef: String(raw.evidenceRef).trim(),
      noteVi: raw.noteVi?.trim() || 'Đã chấm dựa trên bằng chứng cung cấp.',
    });
  }

  const blockingReasonsVi: string[] = [];
  if (criticalSecurityPassed === false) {
    blockingReasonsVi.push('Lỗi bảo mật nghiêm trọng — CHẶN bàn giao bắt buộc (không xét tổng điểm).');
  }
  if (coreFunctionalityPassed === false) {
    blockingReasonsVi.push('Chức năng cốt lõi không hoạt động — CHẶN bàn giao bắt buộc.');
  }
  if (evaluatedMax === 0) {
    blockingReasonsVi.push('Chưa có bằng chứng chấm điểm nào — chưa đủ điều kiện đạt chuẩn Signature 95/100.');
  }

  const evaluatedWeightPct = totalMaxPoints > 0 ? Math.round((evaluatedMax / totalMaxPoints) * 100) : 0;
  const verifiedScore = evaluatedMax > 0 ? verifiedSum : null;
  const deliveryBlocked =
    criticalSecurityPassed === false ||
    coreFunctionalityPassed === false ||
    (evaluatedMax > 0 && verifiedSum < PRODUCT_DNA_TARGET_SCORE && criticalSecurityPassed !== true);
  const meetsSignatureTarget =
    criticalSecurityPassed === true &&
    coreFunctionalityPassed === true &&
    evaluatedMax === totalMaxPoints &&
    verifiedSum >= PRODUCT_DNA_TARGET_SCORE;

  return {
    schemaVersion: V383_VERSION,
    evaluatedAt: (input?.now || new Date()).toISOString(),
    vision: PRODUCT_DNA_VISION,
    targetScore: PRODUCT_DNA_TARGET_SCORE,
    totalMaxPoints,
    verifiedScore,
    evaluatedWeightPct,
    meetsSignatureTarget,
    criticalSecurityPassed,
    coreFunctionalityPassed,
    deliveryBlocked,
    blockingReasonsVi,
    items,
  };
}

export const EXECUTION_CAPABILITY_LABELS: Array<{ key: AgentExecutionCapabilityKey; labelVi: string; labelEn: string }> = [
  { key: 'prompt_generation', labelVi: 'Tạo prompt', labelEn: 'Prompt generation' },
  { key: 'code_generation', labelVi: 'Tạo mã nguồn', labelEn: 'Code generation' },
  { key: 'code_execution', labelVi: 'Thực thi mã nguồn', labelEn: 'Code execution' },
  { key: 'real_testing', labelVi: 'Kiểm thử thực tế', labelEn: 'Real testing' },
  { key: 'github_commit', labelVi: 'Commit GitHub', labelEn: 'GitHub commit' },
  { key: 'vercel_deploy', labelVi: 'Triển khai Vercel', labelEn: 'Vercel deploy' },
  { key: 'browser_qa', labelVi: 'Kiểm tra giao diện trình duyệt', labelEn: 'Browser UI QA' },
];

export interface AgentCapabilityProfile {
  roleCode: string;
  roleNameVi: string;
  executionMode: 'logical_role';
  capabilities: Record<AgentExecutionCapabilityKey, AgentCapabilityStatus>;
  currentRealityVi: string;
  gapForV39Vi: string;
}

const DEFAULT_LOGICAL_CAPS: Record<AgentExecutionCapabilityKey, AgentCapabilityStatus> = {
  prompt_generation: 'ACTIVE',
  code_generation: 'PARTIAL',
  code_execution: 'NOT_AVAILABLE',
  real_testing: 'NOT_AVAILABLE',
  github_commit: 'MANUAL_HANDOFF',
  vercel_deploy: 'MANUAL_HANDOFF',
  browser_qa: 'NOT_AVAILABLE',
};

export function buildAgentCapabilityInventory(
  roles: Array<{ id?: string; code?: string; name?: string; nameVi?: string; role?: string }>
): {
  schemaVersion: string;
  totalAgents: number;
  summaryCounts: Record<AgentExecutionCapabilityKey, Record<AgentCapabilityStatus, number>>;
  agents: AgentCapabilityProfile[];
  workedCapabilitiesVi: string[];
  missingCapabilitiesVi: string[];
  v39Architecture: {
    targetVersion: string;
    titleVi: string;
    eliminatesMandatoryAisCopyPaste: boolean;
    components: Array<{ id: string; nameVi: string; provider: string; status: 'READY' | 'DESIGN_READY' | 'NEEDS_INFRA'; noteVi: string }>;
    executionFlowVi: string[];
    safetyRulesVi: string[];
  };
} {
  const agents: AgentCapabilityProfile[] = roles.map((r, idx) => {
    const code = r.code || r.id || `AGENT-${String(idx + 1).padStart(2, '0')}`;
    const nameVi = r.nameVi || r.name || r.role || code;
    const isPromptOrSpec = /prompt|director|ba|architect|research|docs|product/i.test(`${code} ${nameVi}`);
    const isQaOrSecurity = /qa|test|security|review|audit/i.test(`${code} ${nameVi}`);
    const isDevOrRelease = /code|dev|release|devops|deploy|engineer/i.test(`${code} ${nameVi}`);

    const capabilities: Record<AgentExecutionCapabilityKey, AgentCapabilityStatus> = {
      ...DEFAULT_LOGICAL_CAPS,
      prompt_generation: 'ACTIVE',
      code_generation: isPromptOrSpec ? 'PARTIAL' : isDevOrRelease ? 'PARTIAL' : 'NOT_AVAILABLE',
      real_testing: isQaOrSecurity ? 'PARTIAL' : 'NOT_AVAILABLE',
      github_commit: isDevOrRelease ? 'MANUAL_HANDOFF' : 'NOT_AVAILABLE',
      vercel_deploy: /release|devops|deploy/i.test(`${code} ${nameVi}`) ? 'MANUAL_HANDOFF' : 'NOT_AVAILABLE',
      browser_qa: isQaOrSecurity ? 'NOT_AVAILABLE' : 'NOT_AVAILABLE',
    };

    return {
      roleCode: code,
      roleNameVi: nameVi,
      executionMode: 'logical_role',
      capabilities,
      currentRealityVi: 'Đang chạy ở chế độ logical role trong điều phối TTH; tạo prompt/đặc tả trực tiếp, chưa tự thực thi mã nguồn độc lập.',
      gapForV39Vi: isDevOrRelease
        ? 'Cần sandbox runner cô lập + GitHub branch commit tự động có Owner Gate.'
        : isQaOrSecurity
          ? 'Cần Playwright CI runner thực sự + kiểm tra trình duyệt tự động.'
          : 'Cần hàng đợi bền vững kết nối Gemini API structured output sang bước thực thi.',
    };
  });

  const summaryCounts = {} as Record<AgentExecutionCapabilityKey, Record<AgentCapabilityStatus, number>>;
  for (const cap of EXECUTION_CAPABILITY_LABELS) {
    summaryCounts[cap.key] = { ACTIVE: 0, PARTIAL: 0, MANUAL_HANDOFF: 0, NOT_AVAILABLE: 0 };
    for (const a of agents) {
      summaryCounts[cap.key][a.capabilities[cap.key]] += 1;
    }
  }

  return {
    schemaVersion: V383_VERSION,
    totalAgents: agents.length,
    summaryCounts,
    agents,
    workedCapabilitiesVi: [
      'Tạo prompt, đặc tả kỹ thuật, checklist kiểm toán và điều phối kế hoạch qua 18 vai trò logic (One Command 2.0).',
      'Quét metadata GitHub/Vercel chỉ đọc, đối chiếu bằng chứng, phân loại bảo vệ tài nguyên và tạo báo cáo Dry-run/Export.',
      'Kiểm soát phê duyệt Owner Gate (GATE 01–04), TTL 24 giờ, RBAC và chặn AI tự thực thi.',
    ],
    missingCapabilitiesVi: [
      'Thực thi mã nguồn trong môi trường cô lập (sandbox container/worker) chưa được tích hợp trực tiếp từ TTH.',
      'Commit trực tiếp vào nhánh GitHub (PR tự động, không ghi đè main) đang ở mức bàn giao thủ công qua AI Studio.',
      'Triển khai Vercel tự động từ orchestrator đang ở mức bàn giao thủ công có kiểm duyệt.',
      'Kiểm tra giao diện trình duyệt thật (Playwright CI runner) đang bị lệch binary Chromium trong sandbox cục bộ.',
    ],
    v39Architecture: {
      targetVersion: '3.9.0',
      titleVi: 'V3.9 Autonomous Orchestrator — Kiến trúc thực thi bền vững không phụ thuộc sao chép prompt thủ công',
      eliminatesMandatoryAisCopyPaste: true,
      components: [
        {
          id: 'gemini_planner',
          nameVi: 'Gemini API Structured Planner & Patch Generator',
          provider: 'Gemini API (server-side)',
          status: 'READY',
          noteVi: 'Tạo kế hoạch, bản vá dạng diff/file JSON có schema chặt chẽ từ ngữ cảnh sống.',
        },
        {
          id: 'durable_queue',
          nameVi: 'Hàng đợi công việc bền vững (Durable Job Queue)',
          provider: 'Supabase PostgreSQL (primary)',
          status: 'DESIGN_READY',
          noteVi: 'Lưu checkpoint, retry có giới hạn, idempotency key và chống chạy trùng.',
        },
        {
          id: 'isolated_runner',
          nameVi: 'Môi trường thực thi cô lập (Isolated Runner)',
          provider: 'GitHub Actions Ephemeral Runner',
          status: 'NEEDS_INFRA',
          noteVi: 'Chạy build/typecheck/lint/unit/integration tests trên nhánh feature cô lập (zero cost phụ trợ trên repo sẵn có).',
        },
        {
          id: 'github_branch_pr',
          nameVi: 'GitHub Branch Commit & Draft PR Engine',
          provider: 'GitHub REST API / App',
          status: 'DESIGN_READY',
          noteVi: 'Chỉ đẩy lên nhánh tạm và mở Draft PR — TUYỆT ĐỐI không tự merge vào main khi chưa được Owner duyệt.',
        },
        {
          id: 'browser_qa_ci',
          nameVi: 'Browser UI QA (Playwright CI)',
          provider: 'GitHub Actions Playwright',
          status: 'NEEDS_INFRA',
          noteVi: 'Chạy ảnh chụp màn hình desktop/mobile + kiểm tra luồng thật để cấp bằng chứng cho Product Quality Gate 95/100.',
        },
        {
          id: 'owner_gate',
          nameVi: 'Cổng phê duyệt Owner (GATE 01–04)',
          provider: 'TIM TECH HUB Core',
          status: 'READY',
          noteVi: 'Mọi thao tác merge, deploy production hoặc dọn tài nguyên bắt buộc Owner phê duyệt có TTL.',
        },
      ],
      executionFlowVi: [
        '1. Owner nhập ý tưởng/yêu cầu tại One Command 2.0 (chọn rõ phạm vi & mục tiêu).',
        '2. Durable Queue tạo job, Gemini API sinh kế hoạch + patch JSON có kiểm chứng schema.',
        '3. Hệ thống tạo nhánh feature mới trên GitHub và đẩy thay đổi (không đụng main).',
        '4. GitHub Actions Runner cô lập chạy typecheck, lint, unit, integration & Playwright E2E.',
        '5. Product Quality Gate tổng hợp điểm Signature 100 điểm dựa trên bằng chứng thật (thiếu bằng chứng = NOT_EVALUATED).',
        '6. Nếu đạt kiểm tra, tạo Draft PR & gửi thông báo Owner Approval (GATE 03/04).',
        '7. Chỉ sau khi Owner phê duyệt rõ ràng mới merge và triển khai Vercel Production.',
      ],
      safetyRulesVi: [
        'Không bắt buộc TIM sao chép prompt thủ công sang AI Studio khi V3.9 hoàn tất.',
        'Không tự merge PR, không tự push main, không tự deploy production khi chưa có Owner Approval.',
        'Không tự tạo dịch vụ mới hoặc phát sinh chi phí hạ tầng ngoài hạn mức miễn phí đã duyệt.',
        'Mọi secret chỉ tồn tại server-side; tuyệt đối không lộ trong prompt, log hoặc export.',
      ],
    },
  };
}
