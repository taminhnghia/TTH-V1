/**
 * TIM TECH HUB V3.8.3 — Intelligent Wiki (W01–W20).
 *
 * Truthful, Vietnamese-first documentation strictly aligned with REAL implemented features.
 * Planned items (e.g. V3.9 Autonomous Orchestrator) and sandbox-blocked checks are labeled honestly.
 */

import type { ModuleId } from './types.ts';

export interface WikiSection {
  id: string;
  heading: string;
  body: string;
  steps?: string[];
}

export interface WikiFaqItem {
  q: string;
  a: string;
}

export interface WikiChapter {
  id: string; // W01–W20
  slug: string;
  category: 'Bắt đầu' | 'AI & Sản phẩm' | 'Hạ tầng & Dữ liệu' | 'Vận hành & Bảo mật' | 'Tham chiếu';
  title: string;
  summary: string;
  versionUpdated: string;
  linkedModules: Array<{ id: ModuleId; label: string }>;
  sections: WikiSection[];
  faq: WikiFaqItem[];
  troubleshooting: Array<{ issue: string; fix: string }>;
  samplePrompts?: string[];
}

export const WIKI_VERSION = '4.0.0';

export const WIKI_CHAPTERS: WikiChapter[] = [
  {
    id: 'W01',
    slug: 'gioi-thieu-tth',
    category: 'Bắt đầu',
    title: 'Giới thiệu TIM TECH HUB (TTH)',
    summary: 'Tổng quan tầm nhìn, 10 trung tâm chức năng và kiến trúc Customer Zero của TTH V3.8.3.',
    versionUpdated: '3.8.3',
    linkedModules: [
      { id: 'overview', label: 'Trang chủ Arcade Dashboard' },
      { id: 'portfolio', label: 'Danh mục 44 dự án' },
    ],
    sections: [
      {
        id: 'vision',
        heading: 'Tầm nhìn & 3 Bộ máy cốt lõi',
        body: 'TIM TECH HUB theo đuổi tầm nhìn ONE IDEA. ONE COMMAND. ONE EXCEPTIONAL PRODUCT., vận hành dựa trên 3 bộ máy cốt lõi: Autonomous Software Factory, Premium Design Engine và Product Quality Gate (chuẩn Signature 95/100).',
      },
      {
        id: 'centers',
        heading: 'Cấu trúc 10 trung tâm chức năng',
        body: 'Toàn bộ 30 tuyến màn hình được gom gọn vào 10 trung tâm: Điều hành (01), Trung tâm AI (02), Dự án (03), Phát triển (04), Hạ tầng & Triển khai (05), Tài nguyên & Chi phí (06), Vận hành & Nhật ký (07), Media & SOCIVI (08), Trung tâm tri thức (09) và Quản trị & Bảo mật (10).',
      },
    ],
    faq: [
      { q: 'TTH có tự tạo dịch vụ trả phí mới không?', a: 'Không. TTH tuân thủ nguyên tắc không tự tạo dịch vụ mới hoặc phát sinh chi phí khi chưa có phê duyệt từ Owner.' },
    ],
    troubleshooting: [
      { issue: 'Không thấy đầy đủ menu bên trái', fix: 'Nhấn nút mở rộng thanh bên (Accordion Sidebar) hoặc thu nhỏ zoom trình duyệt để hiển thị đủ 10 trung tâm.' },
    ],
  },
  {
    id: 'W02',
    slug: 'bat-dau-nhanh',
    category: 'Bắt đầu',
    title: 'Bắt đầu nhanh trong 5 phút',
    summary: 'Lộ trình thao tác nhanh cho Owner từ Arcade Dashboard đến kiểm toán chỉ đọc an toàn.',
    versionUpdated: '3.8.3',
    linkedModules: [
      { id: 'overview', label: 'Arcade Dashboard' },
      { id: 'factory', label: 'AI Software Factory' },
    ],
    sections: [
      {
        id: 'steps',
        heading: 'Quy trình 4 bước đầu tiên',
        body: 'Bạn có thể kiểm tra sức khỏe toàn hệ sinh thái mà không làm thay đổi bất kỳ dữ liệu production nào.',
        steps: [
          'Bước 1: Mở Trang chủ (01) để xem KPI tổng quan, cảnh báo và 10 thẻ trung tâm.',
          'Bước 2: Mở AI Software Factory (02) và chọn chế độ Kiểm toán (chỉ đọc).',
          'Bước 3: Mở Trung tâm tài nguyên (06) → Kho tài nguyên → Trung tâm dọn dẹp để xem báo cáo tài nguyên.',
          'Bước 4: Dùng nút Trợ giúp (?) ở thanh tiêu đề bất cứ lúc nào để mở đúng chương Wiki theo màn hình hiện tại.',
        ],
      },
    ],
    faq: [
      { q: 'Chế độ kiểm toán chỉ đọc có tạo rác dữ liệu không?', a: 'Không. Chế độ audit_project chỉ đọc và không tạo Blueprint hay cổng GATE_01 giả.' },
    ],
    troubleshooting: [
      { issue: 'Báo lỗi thiếu biến môi trường trên Production', fix: 'Kiểm tra tab Biến môi trường (05) để xác minh tên biến cấu hình (không nhập/in giá trị secret ra giao diện).' },
    ],
  },
  {
    id: 'W03',
    slug: 'one-command',
    category: 'AI & Sản phẩm',
    title: 'One Command 2.0 & One Command Workspace (V3.9.0)',
    summary: 'Kết hợp One Command 2.0 (tách Mode & Scope) với One Command Workspace V3.9.0 điều phối DAG, chạy kiểm thử cô lập và theo dõi tiến độ SSE realtime.',
    versionUpdated: '3.9.0',
    linkedModules: [{ id: 'factory', label: 'Mở One Command Workspace' }],
    sections: [
      {
        id: 'modes',
        heading: '6 chế độ One Command 2.0 & 4 chế độ Orchestrator V3.9.0',
        body: 'One Command 2.0 hỗ trợ: Tạo dự án mới, Nâng cấp, Kiểm toán (chỉ đọc), Sửa lỗi, GoLive và Vận hành. Tab Orchestrator V3.9 bổ sung: Tự hành an toàn (autonomous_safe), Chỉ lập kế hoạch (dry_run_plan), Customer Zero (TIM001) và Sinh App mẫu (sandbox_app).',
      },
      {
        id: 'scopes',
        heading: '4 phạm vi thực thi & Chọn tất cả Active',
        body: 'Chọn 1 dự án (SINGLE_PROJECT), Chọn nhiều (SELECTED_PROJECTS), Toàn bộ Active (ALL_ACTIVE_PROJECTS) hoặc Dự án mới (NEW_PROJECT). Mọi tác vụ chạy trong tab Orchestrator V3.9 đều cập nhật realtime qua Server-Sent Events (SSE) sang Portfolio Command Center.',
        steps: [
          'Nhập một ý tưởng sản phẩm hoặc yêu cầu kỹ thuật tại tab Orchestrator V3.9.',
          'Chọn chế độ (ví dụ: Customer Zero TIM001 hoặc Sinh App mẫu) và nhấn thực thi.',
          'Theo dõi từng nhiệm vụ DAG, nhật ký realtime, preview iframe cô lập và bằng chứng SHA-256.',
          'Dùng nút Tạm dừng / Tiếp tục / Khôi phục lease / Hủy an toàn để điều khiển vòng đời tác vụ.',
        ],
      },
    ],
    faq: [
      { q: 'Vì sao trước đây "Chọn nhiều" báo EMPTY_EXECUTION_SCOPE?', a: 'Đã được khắc phục từ V3.8.2: danh sách checkbox luôn hiển thị và gửi chính xác selectedProjectIds lên backend.' },
      { q: 'Khi mất kết nối hoặc worker treo thì xử lý thế nào?', a: 'Mở One Command Workspace và bấm "Khôi phục lease" (recover) để đưa tác vụ hết hạn lease về hàng đợi an toàn từ checkpoint gần nhất.' },
    ],
    troubleshooting: [
      { issue: 'Kết quả hiển thị UNKNOWN', fix: 'Thiếu bằng chứng live (token/quyền API) — dùng nút "Kiểm tra lại" sau khi cấu hình token ở máy chủ.' },
    ],
  },
  {
    id: 'W04',
    slug: 'tao-web-app-tu-y-tuong',
    category: 'AI & Sản phẩm',
    title: 'Tạo web app từ ý tưởng',
    summary: 'Quy trình chuẩn từ mô tả ý tưởng đến Blueprint, Super Mega Prompt và bàn giao.',
    versionUpdated: '3.9.0',
    linkedModules: [
      { id: 'factory', label: 'AI Software Factory' },
      { id: 'templates', label: 'Mẫu dự án' },
    ],
    sections: [
      {
        id: 'flow',
        heading: 'Luồng thực tế V3.9.0 vs Roadmap V3.9.1+',
        body: 'Từ V3.9.0, người dùng có thể nhập một ý tưởng tại Orchestrator V3.9 để sinh ứng dụng mẫu thật trong thư mục sandbox cô lập, chạy kiểm thử node --test thật và xem preview iframe an toàn. Tự động tạo Draft PR trên GitHub, deploy preview Vercel và chấm điểm thị giác Signature 95/100 tự động thuộc cấu hình live/Roadmap V3.9.1+.',
        steps: [
          'Nhập ý tưởng ngắn gọn tại tab Orchestrator V3.9 (hoặc thanh One Command trên Trang chủ).',
          'Chạy Customer Zero TIM001 hoặc Sinh App mẫu để sinh artifact cô lập kèm kiểm thử node --test.',
          'Xem preview HTML cô lập, review diff và mã băm SHA-256 trước khi bàn giao.',
          'Đối chiếu chất lượng bằng Product Quality Gate (chuẩn 95/100) — không chấm khống khi thiếu bằng chứng.',
        ],
      },
    ],
    faq: [
      { q: 'Hệ thống có tự duyệt GATE 01 hoặc tự deploy production không?', a: 'Tuyệt đối không. AI Agent không được phép tự duyệt bất kỳ cổng phê duyệt nào hoặc deploy production.' },
    ],
    troubleshooting: [
      { issue: 'Không chuyển sang bước tiếp theo trong workflow', fix: 'Kiểm tra trạng thái cổng GATE tương ứng trong Trung tâm phê duyệt (01).' },
    ],
  },
  {
    id: 'W05',
    slug: 'doi-ngu-18-ai-agent',
    category: 'AI & Sản phẩm',
    title: 'Đội ngũ 18 AI Agent (Hợp đồng thực thi V3.9.0)',
    summary: '18 vai trò chuẩn hóa với input/output schema, quyền hạn công cụ bất biến, ngân sách token và yêu cầu bằng chứng.',
    versionUpdated: '3.9.0',
    linkedModules: [{ id: 'factory', label: 'Xem hợp đồng 18 AI Agent' }],
    sections: [
      {
        id: 'reality',
        heading: 'Phân quyền bất biến & Trao đổi dữ liệu có cấu trúc',
        body: 'Cả 18 vai trò đều có hợp đồng AgentContractV39 (inputSchema, outputSchema, toolPermissions, forbiddenActions, tokenBudgetPerTask, evidenceRequirementsVi) và cờ canExpandOwnPermissions luôn khóa ở false. Thực thi cục bộ đã hoạt động cho Code Workspace cô lập, Node Test Runner và Documentation Generator; GitHub/Vercel/Playwright CI cần token live hoặc runner GitHub Actions.',
      },
    ],
    faq: [
      { q: 'AI Agent có được xóa tài nguyên, chạy migration hoặc deploy prod không?', a: 'Không. Mọi hành động rủi ro cao bị cấm tự động và trả HTTP 403 nếu vai trò không phải Owner.' },
    ],
    troubleshooting: [
      { issue: 'Gemini báo chưa cấu hình hoặc ở MANUAL_REQUIRED', fix: 'Kiểm tra GEMINI_API_KEY ở môi trường server-side (không nhập key vào UI).' },
    ],
  },
  {
    id: 'W06',
    slug: 'project-360',
    category: 'AI & Sản phẩm',
    title: 'Project 360 (44 hồ sơ chính thức)',
    summary: 'Quản lý danh mục chính thức TIM001–TIM044, dự án Active, dùng chung và bảo toàn Pro.',
    versionUpdated: '3.8.3',
    linkedModules: [
      { id: 'portfolio', label: 'Danh mục dự án' },
      { id: 'projects', label: 'Hồ sơ Project 360' },
    ],
    sections: [
      {
        id: 'rules',
        heading: 'Nguyên tắc bảo toàn danh mục',
        body: 'TIM002 (NEXO ERP) kế thừa bằng chứng nền tảng dùng chung từ TIM004 (NEXO-VinaOffice-Suite). TIM016 (NESTRA Pro) và TIM018 (NTRIP Pro) được bảo toàn độc lập (PRO_PROTECTED), không bao giờ tự gộp vào bản tiêu dùng.',
      },
      {
        id: 'pending',
        heading: 'Các hồ sơ đang rà soát',
        body: 'TIM026 (iMix) cần xác minh liên kết repository Kairo-V1 trước khi chốt chính thức. TIM038 (DOCMAC) đang ở trạng thái NEEDS_REVIEW chờ kiểm tra vai trò và mã nguồn thực tế.',
      },
    ],
    faq: [
      { q: 'Kiểm toán One Command có tạo bản sao Project 360 không?', a: 'Không. Cơ chế đối chiếu sử dụng canonical registry và chặn nhân bản hồ sơ.' },
    ],
    troubleshooting: [
      { issue: 'Số lượng dự án hiển thị khác 44', fix: 'Kiểm tra bộ lọc đã xóa (isDeleted) hoặc hồ sơ kiểm thử cục bộ; bản chuẩn luôn bảo toàn 44 mã TIM001–TIM044.' },
    ],
  },
  {
    id: 'W07',
    slug: 'ai-software-factory',
    category: 'AI & Sản phẩm',
    title: 'AI Software Factory V4.0, V3.9.2 (16 bước), Design Studio & Orchestrator',
    summary: 'Nhà máy phát triển phần mềm tự hành V4.0 (20 ngành, DAG 6 wave / 18 AI Agent, 3 Customer Zero DEMO, Artifact Registry bền vững, Signature Gate 95/100) kế thừa đầy đủ V3.9.2, Design Studio V3.9.1 và Orchestrator V3.9.',
    versionUpdated: '4.0.0',
    linkedModules: [{ id: 'factory', label: 'Mở AI Software Factory' }],
    sections: [
      {
        id: 'factory-v400',
        heading: 'V4.0 — Real Autonomous Software Factory (20 ngành · 3 Customer Zero)',
        body: 'V4.0 điều phối 18 AI Agent duy nhất (agent-01..agent-18) qua DAG 6 wave song song, sinh ứng dụng đa tệp riêng biệt theo từng ngành (BĐS VietMarket Realty, Thương mại điện tử MộcBean Roastery, Giáo dục Lumia Academy và 17 ngành khác), chạy thật node --check, node --test, quét bảo mật tĩnh, kiểm tra RLS/tenant_id, bản địa hóa tiếng Việt và tự sửa lỗi có giới hạn (tối đa 2 vòng).',
      },
      {
        id: 'pipeline-16',
        heading: 'Nhà máy 16 giai đoạn V3.9.2 (18 AI Agent · 0 trùng lặp)',
        body: 'Từ ý tưởng đầu vào: Tiếp nhận (01) → Nghiên cứu (02) → Nghiệp vụ (03) → Blueprint (04) → Brand Kit (05) → UI/UX Premium (06) → Kiến trúc (07) → Frontend (08) → Backend (09) → DB/RLS (10) → Tích hợp (11) → Kiểm thử & Bảo mật thật (12) → Tự sửa lỗi tối đa 2 vòng (13) → Preview cô lập (14) → Signature Gate trung thực (15) → Bàn giao Diff/PR/Wiki chờ Owner duyệt (16).',
      },
      {
        id: 'rubric',
        heading: 'Signature Quality Gate V4.0 (100 điểm · mục tiêu 95/100)',
        body: 'Thương hiệu/UI (20), UX (20), Nghiệp vụ & Backend (20), Hiệu năng (10), Bảo mật & RLS (15), Responsive & A11y (10), Tài liệu & Bàn giao (5). Mục tiêu Signature: 95/100. Lỗi bảo mật mức CRITICAL luôn bị loại trực tiếp.',
      },
      {
        id: 'gate',
        heading: 'Luật trung thực & Điều kiện loại trực tiếp',
        body: 'Hệ thống từ chối tự tạo điểm khi chưa có evidenceRef (giữ NOT_EVALUATED). Lỗi bảo mật nghiêm trọng, lỗi chức năng nghiêm trọng hoặc nguy cơ mất dữ liệu sẽ bị LOẠI TRỰC TIẾP (DISQUALIFIED) bất kể điểm thiết kế.',
      },
      {
        id: 'design-engine',
        heading: 'Design Studio & Bảo toàn CIP',
        body: 'Tạo Brand Kit & CSS tokens Light/Dark riêng cho 12 ngành (ecommerce, erp, realestate, travel, education, recruitment, finance, news, fnb, saas, logistics, healthcare). Hỗ trợ khóa CIP/logo chính thức, xem trước trong iframe sandbox và ánh xạ 8 vai trò review trực tiếp lên 18 AI Agent hiện hữu (không tạo agent trùng).',
      },
    ],
    faq: [
      { q: 'V3.9.2 có tự sửa đổi dự án hiện hữu như NESTRA không?', a: 'Không. Toàn bộ mã nguồn, kiểm thử và preview V3.9.2 chạy cô lập trong os.tmpdir()/tth-v392-factory/<runId> với dữ liệu seed gắn nhãn DEMO.' },
      { q: 'Có thể bàn giao khi chưa đạt 95/100 không?', a: 'Chỉ khi Owner xác nhận ngoại lệ và KHÔNG có lỗi bảo mật, lỗi chức năng hay nguy cơ mất dữ liệu.' },
      { q: 'Hệ thống có tự sinh ảnh thương mại không?', a: 'Chưa tự gọi model sinh ảnh trả phí để bảo vệ quota; ưu tiên logo chính thức, SVG vector và WebP/AVIF có tối ưu.' },
    ],
    troubleshooting: [
      { issue: 'Điểm đánh giá hiển thị NOT_EVALUATED', fix: 'Cung cấp bằng chứng cụ thể (evidenceRef) cho từng tiêu chí trước khi chấm điểm.' },
    ],
  },
  {
    id: 'W08',
    slug: 'github-va-ais',
    category: 'Hạ tầng & Dữ liệu',
    title: 'GitHub và Google AI Studio (AIS)',
    summary: 'Đồng bộ mã nguồn chính thức, nguyên tắc không tạo PR trùng và kiểm soát nhánh main.',
    versionUpdated: '3.8.3',
    linkedModules: [{ id: 'github', label: 'Trung tâm GitHub' }],
    sections: [
      {
        id: 'workflow',
        heading: 'Nguyên tắc GitHub là nguồn mã chính thức',
        body: 'Repository chuẩn là taminhnghia/TTH-V1. Không tạo PR trùng, không tự merge vào nhánh main và không tự deploy production khi chưa được Owner phê duyệt.',
      },
      {
        id: 'sync',
        heading: 'Đồng bộ từ AI Studio',
        body: 'Trong sandbox không có thư mục .git, hãy dùng nút đồng bộ GitHub tích hợp của AI Studio sau khi kiểm tra test sạch.',
      },
    ],
    faq: [
      { q: 'Làm sao biết token GitHub còn hạn?', a: 'Kiểm tra trạng thái trong Trung tâm GitHub (04) hoặc chạy quét chỉ đọc tại Trung tâm dọn dẹp.' },
    ],
    troubleshooting: [
      { issue: 'Quét GitHub trả về 403/404', fix: 'Bổ sung quyền read-only cho GITHUB_TOKEN; các mục thiếu quyền sẽ tự động gắn UNKNOWN_BLOCKED thay vì báo mồ côi.' },
    ],
  },
  {
    id: 'W09',
    slug: 'vercel',
    category: 'Hạ tầng & Dữ liệu',
    title: 'Vercel & Kiểm soát triển khai',
    summary: 'Quản lý dự án Vercel, tên miền production và cơ chế fallback thủ công trung thực.',
    versionUpdated: '3.8.3',
    linkedModules: [{ id: 'vercel', label: 'Trung tâm Vercel' }],
    sections: [
      {
        id: 'protection',
        heading: 'Bảo vệ tên miền Production',
        body: 'Các project gắn domain tùy chỉnh (như roarcoffee.vn, *.roarcoffee.vn) hoặc mã lõi (tth-v1, roar-coffee-v3) bị khóa hoàn toàn khỏi tác vụ dọn dẹp.',
      },
      {
        id: 'pause',
        heading: 'Pause / Resume trung thực',
        body: 'Nếu API Vercel trả về 403/404 (ví dụ giới hạn gói Hobby), hệ thống KHÔNG giả vờ thành công mà trả về hướng dẫn thao tác thủ công chi tiết (manualStepsVi).',
      },
    ],
    faq: [
      { q: 'TTH V3.8.3 có gọi lệnh Delete Vercel không?', a: 'Không. Mọi lệnh xóa bị khóa ở backend với mã 400 DELETE_DISABLED_IN_V3821.' },
    ],
    troubleshooting: [
      { issue: 'Vercel báo ambiguous github_repo_id', fix: 'Đối chiếu project ID, deployment metadata và domain chính xác; tuyệt đối không chọn theo tên na ná.' },
    ],
  },
  {
    id: 'W10',
    slug: 'supabase-neon-firebase',
    category: 'Hạ tầng & Dữ liệu',
    title: 'Supabase, Neon và Firebase',
    summary: 'Phân vai rõ ràng giữa database chính (Supabase), LAB độc lập (Neon) và Firebase.',
    versionUpdated: '3.8.3',
    linkedModules: [
      { id: 'database', label: 'Trung tâm Database' },
      { id: 'services', label: 'Trung tâm Dịch vụ' },
    ],
    sections: [
      {
        id: 'roles',
        heading: 'Tách biệt vai trò tuyệt đối',
        body: 'Supabase là database chính của TIM TECH HUB. Neon LAB (TIM-TECH-HUB-LAB, Singapore, project-scoped) chỉ là database phụ trợ/sandbox độc lập. Cả Supabase, Neon và Firebase đều bị khóa xóa hoàn toàn.',
      },
    ],
    faq: [
      { q: 'Neon API key có quét toàn organization không?', a: 'Không. Key là project-scoped; adapter chỉ gọi các endpoint cho phép trong phạm vi project.' },
    ],
    troubleshooting: [
      { issue: 'Neon báo UNKNOWN hoặc NOT_CONFIGURED trong sandbox', fix: 'Các biến NEON_* chỉ lưu trên Vercel Production; chạy kiểm tra kết nối trực tiếp trên môi trường đã cấu hình.' },
    ],
  },
  {
    id: 'W11',
    slug: 'one-time-setup',
    category: 'Hạ tầng & Dữ liệu',
    title: 'One-Time Setup Engine',
    summary: 'Thiết lập kết nối chuẩn hóa 1 lần, tách bạch 5 tầng kết nối và xem trước biến môi trường an toàn.',
    versionUpdated: '3.8.3',
    linkedModules: [
      { id: 'auto_config', label: 'Cấu hình tự động' },
      { id: 'wizard', label: 'Trình hướng dẫn Setup' },
    ],
    sections: [
      {
        id: 'layers',
        heading: '5 tầng kiểm tra kết nối',
        body: 'Tách biệt sự có mặt của biến môi trường khỏi kết nối live thực sự. Không bao giờ báo CONNECTED chỉ vì thấy tên biến env.',
      },
    ],
    faq: [
      { q: 'Import Env Preview có lưu secret vào database không?', a: 'Không. Chỉ xử lý và hiển thị tên biến (names-only).' },
    ],
    troubleshooting: [
      { issue: 'Cảnh báo thiếu env trên Vercel', fix: 'Kiểm tra đúng tên biến và phạm vi Production/Preview trước khi Redeploy.' },
    ],
  },
  {
    id: 'W12',
    slug: 'kiem-thu-va-tu-sua-loi',
    category: 'Vận hành & Bảo mật',
    title: 'Kiểm thử và tự sửa lỗi',
    summary: 'Chiến lược kiểm thử 4 lớp (typecheck, build, smoke, reliability) và pipeline tự sửa có kiểm duyệt.',
    versionUpdated: '3.8.3',
    linkedModules: [
      { id: 'testing', label: 'Trung tâm kiểm thử' },
      { id: 'ops_center', label: 'Trung tâm vận hành' },
    ],
    sections: [
      {
        id: 'layers',
        heading: 'Các lớp kiểm thử hiện hữu',
        body: 'npm run lint (tsc --noEmit), npm run build (Vite), npm test (16 smoke tests), npm run test:reliability (unit + integration + security + RBAC). Playwright E2E chạy tốt trên GitHub Actions CI.',
      },
    ],
    faq: [
      { q: 'Vì sao Playwright bị chặn trong sandbox này?', a: 'Do lệch phiên bản Chromium cục bộ (1247 so với 1260 mà Playwright yêu cầu); báo cáo luôn ghi trung thực BLOCKED.' },
    ],
    troubleshooting: [
      { issue: 'Test reliability gặp 429 rate limit', fix: 'Sử dụng helper test resetRateLimitBucketsForTests() mà không làm yếu rate limit production.' },
    ],
  },
  {
    id: 'W13',
    slug: 'phe-duyet-va-bao-mat',
    category: 'Vận hành & Bảo mật',
    title: 'Phê duyệt (GATE 01–04) và Bảo mật',
    summary: 'RBAC nghiêm ngặt, TTL phê duyệt 24 giờ, khóa vân tay bằng chứng và che secret toàn diện.',
    versionUpdated: '3.9.0',
    linkedModules: [
      { id: 'approvals', label: 'Trung tâm phê duyệt' },
      { id: 'security', label: 'Bảo mật & RBAC' },
    ],
    sections: [
      {
        id: 'guards',
        heading: 'Các chốt chặn bắt buộc (Cleanup & Orchestrator V3.9.0)',
        body: 'Đề xuất dọn dẹp hết hạn sau 24 giờ (409 APPROVAL_EXPIRED), đối chiếu evidenceFingerprint (409 STALE_APPROVAL_EVIDENCE), chặn thực thi trùng (409 DUPLICATE_EXECUTION_BLOCKED) và chặn AI Agent (403 AI_EXECUTION_FORBIDDEN). Trong Orchestrator V3.9.0, mọi cờ rủi ro cao (production_deploy, live_payment, production_migration, dns_change, rotate_secret, delete_resource, auto_merge, upgrade_paid_plan) tự dừng ở cổng Owner Checkpoint và chỉ vai trò Owner mới duyệt được (HTTP 403 cho vai trò khác).',
      },
    ],
    faq: [
      { q: 'Dữ liệu xuất JSON/CSV có thể chứa token không?', a: 'Không. sanitizeExportString và stripSecretsDeep tự động xóa trường nhạy cảm và che ghp_, github_pat_, sk-, vcp_, AIza, JWT, Bearer và DSN.' },
    ],
    troubleshooting: [
      { issue: 'Nhận lỗi 409 APPROVAL_EXPIRED hoặc 403 chỉ Owner được duyệt', fix: 'Tạo đề xuất mới từ bản quét gần nhất hoặc chuyển sang tài khoản Owner hợp lệ để xác nhận.' },
    ],
  },
  {
    id: 'W14',
    slug: 'don-dep-tai-nguyen',
    category: 'Vận hành & Bảo mật',
    title: 'Dọn dẹp tài nguyên & Deep Scan Queue',
    summary: '8 lớp phân loại, bảo vệ exact ID cho Pro, sửa logic evidenceComplete và hàng đợi Deep Scan theo batch.',
    versionUpdated: '3.8.3',
    linkedModules: [{ id: 'services', label: 'Mở Kho tài nguyên & Dọn dẹp' }],
    sections: [
      {
        id: 'classes',
        heading: '8 phân loại an toàn',
        body: 'ACTIVE_PROTECTED, SHARED_PROTECTED, PRO_PROTECTED (bảo vệ bằng exact resource ID cho TIM016 NESTRA Pro & TIM018 NTRIP Pro), HISTORICAL_ARCHIVE, DUPLICATE_CANDIDATE, TEST_CANDIDATE, ORPHAN_CANDIDATE và UNKNOWN_BLOCKED.',
      },
      {
        id: 'queue',
        heading: 'Hàng đợi Deep Scan chia batch & kiểm soát rate limit',
        body: 'Thay vì yêu cầu TIM kiểm tra thủ công từng tài nguyên, hàng đợi Deep Scan chia nhỏ thành các batch (lưu tiến độ bền vững, kiểm soát tốc độ gọi API, cho phép Tạm dừng / Tiếp tục / Chạy từng batch).',
        steps: [
          'Quét toàn bộ tài nguyên (chỉ đọc) tại Kho tài nguyên → Trung tâm dọn dẹp.',
          'Khởi tạo Hàng đợi Deep Scan với batchSize mong muốn (mặc định 10 tài nguyên/batch).',
          'Nhấn Chạy batch tiếp theo hoặc Tạm dừng bất kỳ lúc nào — tiến độ được lưu lại.',
          'Xuất báo cáo JSON/CSV theo 6 phạm vi sau khi hoàn tất.',
        ],
      },
    ],
    faq: [
      { q: 'Khi nào evidenceComplete được đặt là true?', a: 'Chỉ khi KHÔNG còn bất kỳ chiều phụ thuộc bắt buộc nào ở trạng thái UNKNOWN/null và danh sách missingEvidenceReasons rỗng.' },
    ],
    troubleshooting: [
      { issue: 'Chênh lệch giữa tổng kho (198) và quét trực tiếp GitHub/Vercel (178)', fix: 'Dùng bảng Đối chiếu kiểm kê (Reconciliation) ngay trong Trung tâm dọn dẹp — phần chênh lệch được giải thích trung thực (dịch vụ ngoài GitHub/Vercel, hồ sơ thiếu ID hoặc chưa xác minh như TIM026/TIM038).' },
    ],
  },
  {
    id: 'W15',
    slug: 'chi-phi-va-han-muc',
    category: 'Vận hành & Bảo mật',
    title: 'Chi phí và Hạn mức',
    summary: 'Nguyên tắc trung thực về chi phí thực tế — tuyệt đối không bịa số tiền tiết kiệm.',
    versionUpdated: '3.9.0',
    linkedModules: [{ id: 'costs', label: 'Trung tâm chi phí' }],
    sections: [
      {
        id: 'honesty',
        heading: 'Quy tắc hiển thị null / UNKNOWN & Quota Pause V3.9.0',
        body: 'Khi API nhà cung cấp (GitHub, Vercel, Neon) chưa trả dữ liệu billing thực tế, hệ thống hiển thị null / UNKNOWN thay vì ước lượng giả định. Khi Orchestrator chạm trần quota miễn phí (token hoặc số lượt gọi API), tác vụ tự lưu checkpoint, chuyển sang paused_quota, hiển thị nguyên nhân và cho phép tiếp tục sau khi Owner khôi phục hạn mức.',
      },
    ],
    faq: [
      { q: 'TTH có tự nâng cấp gói trả phí không?', a: 'Không. Cờ autoUpgradeAllowed luôn khóa ở false trên cả Cleanup Engine và Orchestrator V3.9.0.' },
    ],
    troubleshooting: [
      { issue: 'Run dừng ở trạng thái paused_quota', fix: 'Mở tab Adapters & Chi phí trong One Command Workspace để xem nguyên nhân và khôi phục hạn mức miễn phí khi sẵn sàng.' },
    ],
  },
  {
    id: 'W16',
    slug: 'go-live-va-thuong-mai-hoa',
    category: 'Vận hành & Bảo mật',
    title: 'Go Live và Thương mại hóa',
    summary: 'Checklist kiểm định trước khi phát hành production và mở thanh toán thực tế.',
    versionUpdated: '3.8.3',
    linkedModules: [
      { id: 'readiness', label: 'Độ sẵn sàng Go Live' },
      { id: 'release_center', label: 'Trung tâm phát hành' },
      { id: 'payments', label: 'Cổng thanh toán' },
    ],
    sections: [
      {
        id: 'checklist',
        heading: 'Điều kiện tiên quyết',
        body: 'Đạt build sạch, kiểm thử đầy đủ, secret scan sạch, không lỗi bảo mật nghiêm trọng, và có phê duyệt rõ ràng từ Owner tại GATE 04.',
      },
    ],
    faq: [
      { q: 'Link đã xác minh có đồng nghĩa sẵn sàng Go Live không?', a: 'Không. Xác minh liên kết repo/Vercel tách biệt hoàn toàn với độ sẵn sàng vận hành và thương mại hóa.' },
    ],
    troubleshooting: [
      { issue: 'Dự án bị chặn phát hành', fix: 'Kiểm tra danh sách điều kiện còn thiếu tại trang Độ sẵn sàng (03) hoặc Product Quality Gate.' },
    ],
  },
  {
    id: 'W17',
    slug: 'giam-sat-va-bao-tri',
    category: 'Vận hành & Bảo mật',
    title: 'Giám sát và Bảo trì',
    summary: 'Theo dõi sức khỏe hệ thống (/api/health/ready), nhật ký audit và sao lưu trước mọi thay đổi.',
    versionUpdated: '3.8.3',
    linkedModules: [
      { id: 'ops_center', label: 'Trung tâm vận hành' },
      { id: 'audit', label: 'Nhật ký Audit' },
    ],
    sections: [
      {
        id: 'probes',
        heading: 'Các endpoint kiểm tra sức khỏe chuẩn',
        body: '/api/health/live trả về trạng thái sống và phiên bản hiện tại; /api/health/ready trả về tình trạng kết nối database và snapshot đã nạp.',
      },
    ],
    faq: [
      { q: 'Nhật ký audit có bị xóa khi nâng cấp phiên bản không?', a: 'Không. Mọi bản nâng cấp đều giữ tương thích ngược và bảo toàn lịch sử audit.' },
    ],
    troubleshooting: [
      { issue: 'Cảnh báo persistenceMode = local_json', fix: 'Đây là chế độ dev cục bộ. Trên Vercel Production phải kết nối Supabase PostgreSQL.' },
    ],
  },
  {
    id: 'W18',
    slug: 'xu-ly-su-co',
    category: 'Tham chiếu',
    title: 'Cẩm nang xử lý sự cố thường gặp',
    summary: 'Bảng tra cứu nhanh mã lỗi HTTP 400/403/409 và cách khôi phục an toàn.',
    versionUpdated: '3.8.3',
    linkedModules: [
      { id: 'audit', label: 'Xem nhật ký lỗi' },
      { id: 'ops_center', label: 'Trung tâm sự cố' },
    ],
    sections: [
      {
        id: 'codes',
        heading: 'Mã lỗi an toàn quan trọng',
        body: '400 DELETE_DISABLED_IN_V3821 (chức năng xóa đang khóa) · 403 AI_EXECUTION_FORBIDDEN (AI không được thực thi) · 409 APPROVAL_EXPIRED (hết hạn 24h) · 409 STALE_APPROVAL_EVIDENCE (bằng chứng đã thay đổi) · 409 DUPLICATE_EXECUTION_BLOCKED (chống chạy trùng).',
      },
    ],
    faq: [
      { q: 'Rollback phiên bản thực hiện như thế nào?', a: 'Redeploy commit ổn định trước đó trên Vercel; các trường schema mới đều tùy chọn và tương thích ngược.' },
    ],
    troubleshooting: [
      { issue: 'Lỗi 409 khi lưu dữ liệu (optimistic lock)', fix: 'Tải lại dữ liệu mới nhất rồi áp dụng lại thay đổi.' },
    ],
  },
  {
    id: 'W19',
    slug: 'thu-vien-cau-lenh-mau',
    category: 'Tham chiếu',
    title: 'Thư viện câu lệnh mẫu (One Command)',
    summary: 'Các câu lệnh thực tế sẵn sàng dùng ngay cho kiểm toán, rà soát tài nguyên và đánh giá chất lượng.',
    versionUpdated: '3.8.3',
    linkedModules: [{ id: 'factory', label: 'Mở One Command 2.0' }],
    sections: [
      {
        id: 'usage',
        heading: 'Cách dùng hiệu quả',
        body: 'Sao chép câu lệnh mẫu bên dưới, chọn đúng Mode & Scope trong One Command 2.0 để có kết quả chính xác và an toàn.',
      },
    ],
    faq: [
      { q: 'Câu lệnh mẫu có làm thay đổi dữ liệu thật không?', a: 'Không nếu chọn chế độ Kiểm toán (chỉ đọc) hoặc giữ Dry-Run ON.' },
    ],
    troubleshooting: [
      { issue: 'Kết quả quá rộng', fix: 'Thu hẹp Scope sang SELECTED_PROJECTS và chọn cụ thể mã TIM cần rà soát.' },
    ],
    samplePrompts: [
      'Kiểm toán chỉ đọc toàn bộ 20 dự án Active: đối chiếu GitHub, Vercel, CI, Database và liệt kê các điểm UNKNOWN cần xác minh.',
      'Rà soát TIM026 (iMix) và liên kết Kairo-V1: chỉ báo bằng chứng xác minh thật, không tự gán liên kết nếu chưa đủ dữ kiện.',
      'Đánh giá chất lượng Signature 100 điểm cho TIM001 (TTH-V1): liệt kê rõ tiêu chí nào đã có bằng chứng và tiêu chí nào NOT_EVALUATED.',
      'Quét dọn dẹp tài nguyên ở chế độ Dry-Run: phân loại rõ PRO_PROTECTED (TIM016/TIM018), ACTIVE_PROTECTED và UNKNOWN_BLOCKED.',
    ],
  },
  {
    id: 'W20',
    slug: 'nhat-ky-phien-ban',
    category: 'Tham chiếu',
    title: 'Nhật ký phiên bản & Autonomous Software Factory V4.0 (V3.8.0 → V4.0.0)',
    summary: 'Lịch sử phát hành, hướng dẫn Nhà máy V4.0 (20 ngành, 3 Customer Zero, DAG 6 wave), V3.9.2, Design Engine V3.9.1, Orchestrator V3.9.0 và phân biệt trung thực tính năng thực thi thật vs chờ env.',
    versionUpdated: '4.0.0',
    linkedModules: [
      { id: 'factory', label: 'AI Software Factory' },
      { id: 'release_center', label: 'Trung tâm phát hành' },
    ],
    sections: [
      {
        id: 'v400-guide',
        heading: 'V4.0.0 — Real Autonomous Software Factory (Idea to Production)',
        body: 'V4.0 nâng cấp toàn diện thành nhà máy 20 ngành nghề, 18 AI Agent chạy theo DAG 6 wave song song, Durable Artifact Registry lưu SHA-256 trong store (khôi phục được khi tmpdir bị xóa), Signature Quality Gate 95/100 (20/20/20/10/15/10/5), trung tâm One-Time Setup kiểm tra tên biến an toàn, bản chụp danh mục 08:30/13:30/21:00 VN, đề xuất cải tiến sandbox và 3 ứng dụng Customer Zero tách biệt (VietMarket Realty, MộcBean Roastery, Lumia Academy).',
        steps: [
          'ĐÃ THỰC THI THẬT: Phân tích ý tưởng heuristic_local, DAG 6 wave / 18 agent, sinh ứng dụng đa tệp riêng ngành, node --check, node --test, static security scan, RLS check, VI localization check, bounded self-repair 2 vòng, SSE /api/v400/stream, preview iframe cho cả 3 Customer Zero & nút in/xuất Wiki.',
          'CHỜ ENV NGOÀI (TRUNG THỰC): GITHUB_TOKEN (push/worker tự động), VERCEL_TOKEN (triển khai preview/prod), SUPABASE_URL/KEY (migration thật), NEON_DATABASE_URL (LAB DB). Không bao giờ tự nâng cấp gói trả phí.',
        ],
      },
      {
        id: 'v392-guide',
        heading: 'V3.9.2 — Autonomous Software Factory (thực thi thật vs chờ env)',
        body: 'V3.9.2 hoàn thiện dây chuyền 16 giai đoạn kết nối toàn bộ 18 AI Agent (agent-01..agent-18), tự sinh ứng dụng đa tệp thật tích hợp Design System V3.9.1 (Light/Dark, VI/EN, SVG charts), chạy node --check, node --test, quét bảo mật tĩnh, self-repair 2 vòng, live preview iframe, SSE realtime và xuất gói Diff/PR/Checklist One-Time Setup.',
        steps: [
          'ĐÃ THỰC THI THẬT: Sinh mã đa tệp trong sandbox cô lập, kiểm tra cú pháp node --check, chạy unit test node --test, quét bảo mật tĩnh, tự sửa lỗi có giới hạn, Customer Zero BĐS Việt Nam (DEMO, không chạm NESTRA), SSE /api/v392/factory/stream, RBAC 403 & Owner-only approval gate.',
          'CHỜ CẤU HÌNH ENV (TRUNG THỰC): Đẩy Pull Request GitHub từ xa (thiếu GITHUB_TOKEN), Vercel Preview công khai (thiếu VERCEL_TOKEN), Supabase production migration (thiếu SUPABASE_*), Neon LAB (thiếu NEON_*). Hệ thống luôn gợi ý lộ trình miễn phí (GitHub Free, Vercel Hobby, Supabase Free, Neon Free).',
        ],
      },
      {
        id: 'v391-guide',
        heading: 'V3.9.1 — Signature Premium Design Engine (đã hoạt động vs giới hạn)',
        body: 'V3.9.1 bổ sung Brand Intelligence Engine, Design System Generator (Light/Dark tokens), 12 hệ thiết kế ngành nghề riêng biệt, UX Intelligence, iframe sandbox preview, 8 vai trò review trên 18 AI Agent hiện hữu, Signature Quality Gate 95/100 trung thực và vòng lặp cải tiến có giới hạn vòng/token.',
        steps: [
          'ĐÃ HOẠT ĐỘNG: Tab Design Studio trong AI Software Factory, 6 API /api/v391/design/* có kiểm tra RBAC 403, khóa bảo toàn CIP hiện hữu, preview HTML cô lập CSP chặt, Signature Gate từ chối điểm thiếu bằng chứng và loại trực tiếp lỗi bảo mật/chức năng/mất dữ liệu.',
          'GIỚI HẠN TRUNG THỰC: Visual Asset Engine chưa tự gọi API sinh ảnh (ưu tiên tài nguyên chính thức, SVG/WebP); external durable worker chưa gắn nên tác vụ nhiều bước xếp hàng không tự chạy tiếp sau khi đóng trình duyệt trên Vercel serverless.',
        ],
      },
      {
        id: 'history',
        heading: 'Các mốc phát hành gần đây',
        body: 'Mỗi phiên bản đều kế thừa dữ liệu và bảo toàn 44 hồ sơ, 18 AI Agents, Supabase chính và Neon LAB độc lập.',
        steps: [
          'V4.0.0: Real Autonomous Software Factory (20 ngành, DAG 6 wave / 18 agent, Durable Artifact Registry, Signature Gate 95/100 đúng trọng số, One-Time Setup an toàn, báo cáo 08:30/13:30/21:00 VN & 3 Customer Zero: VietMarket Realty, MộcBean Roastery, Lumia Academy).',
          'V3.9.2: Autonomous Software Factory 16 giai đoạn / 18 AI Agent, sinh mã đa tệp thật, kiểm thử node --test, quét bảo mật tĩnh, self-repair 2 vòng, SSE Realtime Command Center, Preview iframe sống & Customer Zero BĐS Việt Nam (DEMO cô lập).',
          'V3.9.1: Signature Premium Design Engine (12 ngành nghề, Brand Kit, Light/Dark CSS tokens, UX Intelligence, 8/18 review roles, honest Signature 95/100 Gate, bounded improvement loop) & Customer Zero UI polish.',
          'V3.9.0: Autonomous AI Orchestrator, Real Execution Engine (8 adapter), Durable Job Engine (kèm Rollback checkpoint & Global Quota), 18-Agent structured contracts, One Command Workspace với SSE realtime, Customer Zero TIM001 & Sandbox Sample App.',
          'V3.8.3: Final Resource Hardening (reconciliation, exact Pro IDs, strict evidenceComplete, Deep Scan Queue), Intelligent Wiki (W01–W20 + nút Trợ giúp theo ngữ cảnh), Premium Product DNA (95/100) & Autonomous Factory Foundation.',
          'V3.8.2.1: Arcade Dashboard 10 trung tâm, 11 Shared UI Kit components, Export Hotfix 6 phạm vi, TTL 24h & khóa Delete.',
          'V3.8.2: Trung tâm dọn dẹp tài nguyên & Hotfix One Command 2.0 SELECTED_PROJECTS.',
          'V3.8.1: Tích hợp Neon PostgreSQL LAB chỉ đọc tách biệt Supabase.',
          'V3.8.0: One-Time Setup Engine, tách Mode & Scope One Command.',
        ],
      },
    ],
    faq: [
      { q: 'Khi hết quota miễn phí thì hệ thống có tự nâng cấp gói trả phí không?', a: 'Không. Cả Orchestrator và vòng lặp cải tiến thiết kế đều giữ autoUpgradeAllowed: false, tự lưu checkpoint và chờ Owner khôi phục hạn mức.' },
      { q: 'Đóng trình duyệt thì tác vụ xếp hàng có tiếp tục chạy nền không?', a: 'Chưa hỗ trợ durable worker bên ngoài (serverless dừng khi kết thúc HTTP request). Cần giữ phiên mở hoặc kích hoạt lại từ checkpoint khi quay lại.' },
      { q: 'Tác vụ có tự merge hoặc deploy production không?', a: 'Không. Mọi hành động rủi ro cao bị chặn cứng sau Owner Checkpoint.' },
    ],
    troubleshooting: [
      { issue: 'Chưa thấy số phiên bản mới trên Production', fix: 'Xác nhận đã đồng bộ mã lên GitHub main và Vercel hoàn tất triển khai bản 3.9.1.' },
      { issue: 'Worker bị treo hoặc mất kết nối', fix: 'Vào One Command Workspace và bấm "Khôi phục lease" (recover) hoặc "Rollback" về checkpoint an toàn.' },
    ],
  },
];

const MODULE_TO_WIKI_ID: Partial<Record<ModuleId, string>> = {
  overview: 'W02',
  approvals: 'W13',
  release_center: 'W16',
  factory: 'W03',
  ai_ops: 'W05',
  workflows: 'W04',
  portfolio: 'W06',
  projects: 'W06',
  readiness: 'W16',
  templates: 'W04',
  github: 'W08',
  testing: 'W12',
  vercel: 'W09',
  database: 'W10',
  payments: 'W16',
  auto_config: 'W11',
  wizard: 'W11',
  service_accounts: 'W11',
  env_vars: 'W11',
  services: 'W14',
  costs: 'W15',
  ops_center: 'W17',
  audit: 'W18',
  socivi: 'W06',
  knowledge_base: 'W01',
  docs: 'W01',
  drive_registry: 'W06',
  identity: 'W13',
  security: 'W13',
  modules_catalog: 'W01',
};

export function getWikiTopicForModule(moduleId: ModuleId): WikiChapter {
  const id = MODULE_TO_WIKI_ID[moduleId] || 'W01';
  return WIKI_CHAPTERS.find((c) => c.id === id) || WIKI_CHAPTERS[0];
}
