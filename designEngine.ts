/**
 * TIM TECH HUB V3.9.1 — Signature Premium Design Engine.
 *
 * Single source of truth for:
 * 1. Brand Intelligence Engine (preserves existing CIP & official logo when present).
 * 2. Industry Design Intelligence (12 distinct domain-native design systems, never cloned templates).
 * 3. Design System Generator (Light + Dark tokens, typography pairs, spacing/radius math, preview HTML).
 * 4. UX Intelligence (personas, journey, IA, flows, friction points, A11y, One-Screen rules).
 * 5. Visual Asset Engine (honest capability state, WebP/AVIF/lazy/responsive/cache policies).
 * 6. Design Review Agents (8 specialist roles mapped onto existing 18 canonical agents — ZERO duplicates).
 * 7. Honest Signature Quality Gate (100 points, target 95/100, evidence-required, security disqualifier).
 * 8. Bounded Automated Design Improvement Loop (Research -> Design -> Implement -> Preview -> Audit -> Improve -> Verify).
 */

import crypto from 'node:crypto';
import type {
  DesignBrandKit,
  DesignImprovementRun,
  DesignIndustryId,
  DesignIndustryProfile,
  DesignReviewAgentMapping,
  DesignStudioState,
  DesignSystemSpec,
  SignatureQualityCriterion,
  SignatureQualityEvaluation,
  SignatureQualityEvaluationItem,
  UxIntelligenceSpec,
  VisualAssetPlan,
} from './src/types.ts';

export const DESIGN_ENGINE_VERSION = '3.9.1';
export const SIGNATURE_TARGET_SCORE = 95;

function nowIso(now?: Date): string {
  return (now || new Date()).toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function escHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- 1. Industry Design Intelligence (12 Distinct Domains) ---

export const INDUSTRY_DESIGN_RULES_12: DesignIndustryProfile[] = [
  {
    id: 'ecommerce',
    nameVi: 'E-commerce & Bán lẻ',
    nameEn: 'E-commerce & Retail',
    keywords: ['shop', 'store', 'ecommerce', 'bán hàng', 'mua sắm', 'giỏ hàng', 'sản phẩm', 'đặt hàng', 'retail', 'roar', 'pureoils'],
    positioningArchetypeVi: 'Khám phá trực quan, minh bạch giá và chuyển đổi nhanh.',
    personalityVi: ['Sắc nét', 'Đáng tin cậy', 'Trực quan'],
    displayFont: 'Fraunces',
    bodyFont: 'Plus Jakarta Sans',
    monoFont: 'JetBrains Mono',
    lightPalette: { canvas: '#FAF9F6', surface: '#FFFFFF', border: '#E7E5E4', text: '#1C1917', muted: '#57534E', accent: '#1E3A5F', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#0C0A09', surface: '#1C1917', border: '#292524', text: '#FAFAF9', muted: '#A8A29E', accent: '#60A5FA', accentText: '#0F172A' },
    layoutPatternVi: 'Lưới sản phẩm cân đối, lọc nhanh 1 chạm, drawer giỏ hàng trượt cạnh.',
    primaryFlowsVi: ['Tìm kiếm & lọc danh mục', 'Xem chi tiết & biến thể', 'Thêm giỏ & thanh toán tối giản'],
    keyMetricsVi: ['Tỷ lệ chuyển đổi', 'Giá trị đơn trung bình', 'Tỷ lệ bỏ giỏ'],
    photoDirectionVi: 'Ảnh studio nền trung tính, ánh sáng tản đều, tỷ lệ 4:3 hoặc 1:1.',
  },
  {
    id: 'erp',
    nameVi: 'ERP & Quản trị doanh nghiệp',
    nameEn: 'ERP & Enterprise Operations',
    keywords: ['erp', 'quản trị', 'nhân sự', 'kho', 'kế toán', 'quy trình', 'nexo', 'vinaoffice', 'tim tech hub', 'doanh nghiệp'],
    positioningArchetypeVi: 'Mật độ thông tin cao, kiểm soát tức thì trên một màn hình.',
    personalityVi: ['Chính xác', 'Kỷ luật', 'Tốc độ'],
    displayFont: 'Plus Jakarta Sans',
    bodyFont: 'Plus Jakarta Sans',
    monoFont: 'JetBrains Mono',
    lightPalette: { canvas: '#F8FAFC', surface: '#FFFFFF', border: '#E2E8F0', text: '#0F172A', muted: '#475569', accent: '#0B1E3B', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#020617', surface: '#0F172A', border: '#1E293B', text: '#F8FAFC', muted: '#94A3B8', accent: '#3B82F6', accentText: '#FFFFFF' },
    layoutPatternVi: 'Sidebar thu gọn + Header tối giản + Bảng mật độ cao + Drawer chi tiết 360°.',
    primaryFlowsVi: ['Lọc & xử lý công việc hàng loạt', 'Phê duyệt theo vai trò', 'Theo dõi tiến độ realtime'],
    keyMetricsVi: ['Thời gian xử lý SLA', 'Tỷ lệ hoàn thành đúng hạn', 'Sai lệch dữ liệu'],
    photoDirectionVi: 'Hạn chế ảnh trang trí; ưu tiên sơ đồ, bảng dữ liệu và chữ số thẳng hàng.',
  },
  {
    id: 'realestate',
    nameVi: 'Bất động sản',
    nameEn: 'Real Estate',
    keywords: ['bất động sản', 'nhà đất', 'căn hộ', 'dự án nhà', 'real estate', 'property', 'nestra', 'môi giới'],
    positioningArchetypeVi: 'Sang trọng, giàu cảm xúc không gian và minh bạch pháp lý.',
    personalityVi: ['Đĩnh đạc', 'Tinh tế', 'An tâm'],
    displayFont: 'Cormorant Garamond',
    bodyFont: 'Manrope',
    monoFont: 'IBM Plex Mono',
    lightPalette: { canvas: '#F6F5F2', surface: '#FFFFFF', border: '#E2DFD9', text: '#18181B', muted: '#52525B', accent: '#1F3A34', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#0D1110', surface: '#171E1C', border: '#26302D', text: '#F4F4F5', muted: '#A1A1AA', accent: '#6EE7B7', accentText: '#0D1110' },
    layoutPatternVi: 'Tách đôi bản đồ & danh sách tin, mặt bằng lớn, lịch hẹn xem nhà 1 chạm.',
    primaryFlowsVi: ['Lọc theo khu vực & ngân sách', 'So sánh mặt bằng & pháp lý', 'Đặt lịch tham quan'],
    keyMetricsVi: ['Lượt đặt lịch xem nhà', 'Chất lượng lead', 'Tỷ lệ giữ chỗ'],
    photoDirectionVi: 'Ảnh kiến trúc góc rộng giờ vàng, chiều sâu tự nhiên, không chỉnh màu gắt.',
  },
  {
    id: 'travel',
    nameVi: 'Du lịch & Đặt phòng',
    nameEn: 'Travel & Hospitality',
    keywords: ['du lịch', 'tour', 'khách sạn', 'booking', 'travel', 'ntrip', 'vé', 'lịch trình'],
    positioningArchetypeVi: 'Truyền cảm hứng điểm đến nhưng đặt chỗ gọn trong 3 bước.',
    personalityVi: ['Cởi mở', 'Sáng rõ', 'Thân thiện'],
    displayFont: 'DM Sans',
    bodyFont: 'DM Sans',
    monoFont: 'JetBrains Mono',
    lightPalette: { canvas: '#F5F9FC', surface: '#FFFFFF', border: '#DCE6EF', text: '#0C1E2C', muted: '#4B6378', accent: '#0369A1', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#07131C', surface: '#0E202E', border: '#1B364A', text: '#F0F9FF', muted: '#93B4CC', accent: '#38BDF8', accentText: '#07131C' },
    layoutPatternVi: 'Thanh tìm kiếm ngày/khách nổi bật, thẻ điểm đến 16:9, tóm tắt giá cuối cùng rõ ràng.',
    primaryFlowsVi: ['Tìm điểm đến & ngày trống', 'Chọn phòng/tour & phụ thu rõ ràng', 'Xác nhận đặt chỗ'],
    keyMetricsVi: ['Tỷ lệ hoàn tất booking', 'Thời gian tìm được phòng', 'Tỷ lệ đặt lại'],
    photoDirectionVi: 'Ảnh phong cảnh chân thực độ phân giải cao, scrim tương phản >= 4.5:1 khi phủ chữ.',
  },
  {
    id: 'education',
    nameVi: 'Giáo dục & EdTech',
    nameEn: 'Education & EdTech',
    keywords: ['giáo dục', 'học tập', 'khóa học', 'edtech', 'sinh viên', 'trường', 'education', 'lms'],
    positioningArchetypeVi: 'Dễ tiếp thu, tập trung vào tiến bộ và phản hồi tức thời.',
    personalityVi: ['Gần gũi', 'Rõ ràng', 'Khích lệ'],
    displayFont: 'Bricolage Grotesque',
    bodyFont: 'Public Sans',
    monoFont: 'JetBrains Mono',
    lightPalette: { canvas: '#F7F8FC', surface: '#FFFFFF', border: '#E1E5F0', text: '#111827', muted: '#4B5563', accent: '#1D4ED8', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#0B1020', surface: '#141B33', border: '#242E4F', text: '#F3F4F6', muted: '#9CA3AF', accent: '#60A5FA', accentText: '#0B1020' },
    layoutPatternVi: 'Khung bài học tập trung, thanh tiến độ học phần, bảng điểm & bài tập ngay bên cạnh.',
    primaryFlowsVi: ['Chọn lộ trình học', 'Học bài & làm kiểm tra ngắn', 'Theo dõi tiến bộ'],
    keyMetricsVi: ['Tỷ lệ hoàn thành khóa học', 'Điểm trung bình', 'Số ngày học liên tiếp'],
    photoDirectionVi: 'Minh họa phẳng có hệ thống, ảnh lớp học sáng tự nhiên, chữ to dễ đọc.',
  },
  {
    id: 'recruitment',
    nameVi: 'Tuyển dụng & HR Tech',
    nameEn: 'Recruitment & Talent',
    keywords: ['tuyển dụng', 'việc làm', 'ứng viên', 'cv', 'hr', 'recruitment', 'talent', 'phỏng vấn'],
    positioningArchetypeVi: 'Minh bạch yêu cầu công việc, nộp hồ sơ một chạm.',
    personalityVi: ['Chuyên nghiệp', 'Nhanh gọn', 'Công bằng'],
    displayFont: 'Manrope',
    bodyFont: 'Manrope',
    monoFont: 'IBM Plex Mono',
    lightPalette: { canvas: '#F8FAFC', surface: '#FFFFFF', border: '#E2E8F0', text: '#0F172A', muted: '#475569', accent: '#0F766E', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#091112', surface: '#121E20', border: '#223336', text: '#F1F5F9', muted: '#94A3B8', accent: '#2DD4BF', accentText: '#091112' },
    layoutPatternVi: 'Danh sách việc làm tách đôi với khung chi tiết, pipeline ứng viên dạng cột.',
    primaryFlowsVi: ['Lọc vị trí & mức lương', 'Nộp CV nhanh 1 bước', 'Xếp lịch & chấm phỏng vấn'],
    keyMetricsVi: ['Tỷ lệ hoàn tất ứng tuyển', 'Thời gian tuyển trung bình', 'Chất lượng ứng viên'],
    photoDirectionVi: 'Chân dung môi trường làm việc chân thực, tông lạnh chuyên nghiệp.',
  },
  {
    id: 'finance',
    nameVi: 'Tài chính & Fintech',
    nameEn: 'Finance & Fintech',
    keywords: ['tài chính', 'ngân hàng', 'thanh toán', 'finance', 'fintech', 'kế hoạch tài chính', 'thu chi', 'ledger', 'đầu tư'],
    positioningArchetypeVi: 'Chuẩn mực bảo mật, số liệu đối soát không sai lệch.',
    personalityVi: ['Vững chãi', 'Minh bạch', 'Điềm tĩnh'],
    displayFont: 'Public Sans',
    bodyFont: 'Public Sans',
    monoFont: 'IBM Plex Mono',
    lightPalette: { canvas: '#F8FAFB', surface: '#FFFFFF', border: '#DCE2E8', text: '#0A1929', muted: '#475569', accent: '#0F2942', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#060D14', surface: '#0E1A26', border: '#1C2E40', text: '#F0F4F8', muted: '#8FA3B8', accent: '#38BDF8', accentText: '#060D14' },
    layoutPatternVi: 'Bảng số dư monospace căn phải, biểu đồ dòng tiền tinh giản, nhật ký giao dịch xác thực.',
    primaryFlowsVi: ['Xem tổng quan dòng tiền', 'Đối soát & phân loại giao dịch', 'Phê duyệt chuyển tiền 2 lớp'],
    keyMetricsVi: ['Độ trễ đối soát', 'Sai số giao dịch', 'Tỷ lệ xác thực thành công'],
    photoDirectionVi: 'Tối giản tối đa ảnh trang trí; tôn vinh typography số học và khoảng thở sạch.',
  },
  {
    id: 'news',
    nameVi: 'Tin tức & Xuất bản',
    nameEn: 'News & Editorial',
    keywords: ['tin tức', 'báo', 'tạp chí', 'news', 'blog', 'media', 'nội dung', 'xuất bản', 'socivi'],
    positioningArchetypeVi: 'Nhịp đọc báo chí chuẩn mực, phân cấp tiêu đề sắc sảo.',
    personalityVi: ['Sắc bén', 'Khách quan', 'Dễ đọc'],
    displayFont: 'Playfair Display',
    bodyFont: 'Source Serif 4',
    monoFont: 'IBM Plex Mono',
    lightPalette: { canvas: '#FCFBF8', surface: '#FFFFFF', border: '#E4E2DC', text: '#141413', muted: '#57534E', accent: '#991B1B', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#111110', surface: '#1B1B19', border: '#2E2E2B', text: '#F5F4F0', muted: '#A8A59E', accent: '#F87171', accentText: '#111110' },
    layoutPatternVi: 'Lưới broadsheet bất đối xứng, độ rộng cột đọc 65–72ch, không popup che bài.',
    primaryFlowsVi: ['Đọc tiêu điểm theo chuyên mục', 'Tìm kiếm lưu trữ nhanh', 'Lưu bài & đọc tiếp'],
    keyMetricsVi: ['Thời gian đọc trung bình', 'Tỷ lệ đọc hết bài', 'Tỷ lệ quay lại'],
    photoDirectionVi: 'Ảnh phóng sự tương phản tự nhiên, chú thích ảnh rõ nguồn.',
  },
  {
    id: 'fnb',
    nameVi: 'F&B & Quán cà phê',
    nameEn: 'F&B & Hospitality',
    keywords: ['f&b', 'cà phê', 'coffee', 'nhà hàng', 'bakery', 'bakera', 'món', 'menu', 'trà', 'đồ uống', 'pos'],
    positioningArchetypeVi: 'Kích thích vị giác kết hợp gọi món tại quầy/bàn trong vài giây.',
    personalityVi: ['Ấm áp', 'Thủ công', 'Gần gũi'],
    displayFont: 'Fraunces',
    bodyFont: 'DM Sans',
    monoFont: 'JetBrains Mono',
    lightPalette: { canvas: '#FBF8F3', surface: '#FFFFFF', border: '#E7DFD3', text: '#241C15', muted: '#6B5B4B', accent: '#3F2E21', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#14100C', surface: '#1F1812', border: '#352A21', text: '#FAF5EF', muted: '#B8A695', accent: '#E5B67E', accentText: '#14100C' },
    layoutPatternVi: 'Menu nhóm theo khẩu vị, nút tùy chỉnh đá/đường 1 chạm, theo dõi đơn bếp realtime.',
    primaryFlowsVi: ['Xem thực đơn & món bán chạy', 'Chọn topping & đặt trước', 'Tích điểm thành viên'],
    keyMetricsVi: ['Thời gian tạo đơn tại quầy', 'Tỷ lệ khách quay lại', 'Giá trị combo'],
    photoDirectionVi: 'Ảnh món ăn ánh sáng bên tự nhiên, nền gỗ/đá mờ, góc chụp cận chân thực.',
  },
  {
    id: 'saas',
    nameVi: 'SaaS & Developer Tools',
    nameEn: 'SaaS & Developer Platforms',
    keywords: ['saas', 'api', 'developer', 'platform', 'ai', 'automation', 'dashboard', 'console', 'orchestrator', 'tool'],
    positioningArchetypeVi: 'Nhanh như công cụ kỹ sư, tinh tế như sản phẩm thương mại.',
    personalityVi: ['Sắc sảo', 'Nhẹ nhanh', 'Hiện đại'],
    displayFont: 'Urbanist',
    bodyFont: 'Plus Jakarta Sans',
    monoFont: 'JetBrains Mono',
    lightPalette: { canvas: '#F8FAFC', surface: '#FFFFFF', border: '#E2E8F0', text: '#0F172A', muted: '#475569', accent: '#2563EB', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#090D16', surface: '#111827', border: '#1F2937', text: '#F9FAFB', muted: '#9CA3AF', accent: '#60A5FA', accentText: '#090D16' },
    layoutPatternVi: 'Bảng lệnh Ctrl+K, tab phân đoạn 1 dòng, xem trước trực tiếp & log rõ ràng.',
    primaryFlowsVi: ['Khởi tạo nhanh trong 1 lệnh', 'Cấu hình & kiểm thử trực tiếp', 'Theo dõi trạng thái & chi phí'],
    keyMetricsVi: ['Thời gian kích hoạt đầu tiên', 'Tỷ lệ hoàn tất tác vụ', 'Độ ổn định hệ thống'],
    photoDirectionVi: 'Ưu tiên minh họa UI thật, sơ đồ kiến trúc đường nét mảnh.',
  },
  {
    id: 'logistics',
    nameVi: 'Logistics & Vận tải',
    nameEn: 'Logistics & Supply Chain',
    keywords: ['logistics', 'vận tải', 'giao hàng', 'vận đơn', 'kho bãi', 'chuỗi cung ứng', 'shipping', 'tracking'],
    positioningArchetypeVi: 'Theo dõi hành trình theo thời gian thực, xử lý ngoại lệ tức thì.',
    personalityVi: ['Thực dụng', 'Chính xác', 'Bền bỉ'],
    displayFont: 'Barlow Condensed',
    bodyFont: 'Public Sans',
    monoFont: 'JetBrains Mono',
    lightPalette: { canvas: '#F4F6F8', surface: '#FFFFFF', border: '#D9E0E6', text: '#111827', muted: '#4B5563', accent: '#1E3A8A', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#0A0F14', surface: '#131C24', border: '#24323F', text: '#F3F4F6', muted: '#9CA3AF', accent: '#F59E0B', accentText: '#0A0F14' },
    layoutPatternVi: 'Bảng vận đơn mật độ cao, dòng thời gian trạng thái rõ, bộ lọc ngoại lệ 1 chạm.',
    primaryFlowsVi: ['Tra cứu mã vận đơn', 'Điều phối tuyến & tài xế', 'Cảnh báo trễ & xử lý sự cố'],
    keyMetricsVi: ['Tỷ lệ giao đúng hẹn', 'Tỷ lệ hoàn hàng', 'Chi phí mỗi đơn'],
    photoDirectionVi: 'Ảnh vận hành kho/đội xe rõ nét, hạn chế hiệu ứng trang trí.',
  },
  {
    id: 'healthcare',
    nameVi: 'Y tế & Sức khỏe',
    nameEn: 'Healthcare & Wellness',
    keywords: ['y tế', 'bệnh viện', 'phòng khám', 'bác sĩ', 'sức khỏe', 'healthcare', 'medical', 'spa', 'mama care'],
    positioningArchetypeVi: 'An toàn, rõ ràng, dễ đọc cho mọi độ tuổi và thiết bị di động.',
    personalityVi: ['Tin cậy', 'Dịu mắt', 'Chu đáo'],
    displayFont: 'Plus Jakarta Sans',
    bodyFont: 'Manrope',
    monoFont: 'IBM Plex Mono',
    lightPalette: { canvas: '#F4F9F9', surface: '#FFFFFF', border: '#D6E6E6', text: '#0F292B', muted: '#466466', accent: '#0F766E', accentText: '#FFFFFF' },
    darkPalette: { canvas: '#071415', surface: '#0E2224', border: '#1B3A3D', text: '#ECFEFF', muted: '#94B8BA', accent: '#2DD4BF', accentText: '#071415' },
    layoutPatternVi: 'Cỡ chữ lớn >= 15px, tương phản cao >= 4.5:1, nút đặt lịch >= 48px cho cảm ứng.',
    primaryFlowsVi: ['Đặt lịch khám nhanh', 'Xem hồ sơ & nhắc lịch', 'Tra cứu kết quả dễ hiểu'],
    keyMetricsVi: ['Tỷ lệ đúng hẹn', 'Độ hài lòng bệnh nhân', 'Tỷ lệ lỗi nhập liệu'],
    photoDirectionVi: 'Ảnh chăm sóc sức khỏe sáng dịu, ấm áp, tránh màu đỏ gắt gây lo lắng.',
  },
];

export function detectIndustryFromText(text: string): DesignIndustryProfile {
  const lower = String(text || '').toLowerCase();
  let best = INDUSTRY_DESIGN_RULES_12.find((i) => i.id === 'saas')!;
  let bestScore = 0;
  for (const industry of INDUSTRY_DESIGN_RULES_12) {
    let score = 0;
    for (const kw of industry.keywords) {
      if (lower.includes(kw)) score += kw.length > 5 ? 2 : 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = industry;
    }
  }
  return best;
}

export function getIndustryProfile(industryId?: DesignIndustryId | null, fallbackText?: string): DesignIndustryProfile {
  if (industryId) {
    const match = INDUSTRY_DESIGN_RULES_12.find((i) => i.id === industryId);
    if (match) return match;
  }
  return detectIndustryFromText(fallbackText || '');
}

// --- 2. Brand Intelligence Engine ---

export function generateBrandIdentity(params: {
  idea: string;
  projectCode?: string | null;
  projectName?: string | null;
  industryId?: DesignIndustryId | null;
  preserveExistingCip?: boolean;
  existingLogoUrl?: string | null;
  existingAccentHex?: string | null;
  now?: Date;
}): DesignBrandKit {
  const createdAt = nowIso(params.now);
  const industry = getIndustryProfile(params.industryId, `${params.projectName || ''} ${params.idea}`);
  const preserveCip = Boolean(params.preserveExistingCip || params.existingLogoUrl);
  const name =
    params.projectName?.trim() ||
    params.idea
      .replace(/^(hãy|tạo|xây dựng|thiết kế|nâng cấp)\s+/i, '')
      .split(/[.,;\n]/)[0]
      ?.trim()
      .slice(0, 42) ||
    'TTH Signature Product';

  const lightPalette = {
    ...industry.lightPalette,
    ...(preserveCip && params.existingAccentHex ? { accent: params.existingAccentHex } : {}),
  };

  return {
    id: makeId('brand'),
    projectCode: params.projectCode?.trim() || null,
    productName: name,
    industryId: industry.id,
    industryNameVi: industry.nameVi,
    preserveExistingCip: preserveCip,
    logoLocked: preserveCip,
    existingLogoUrl: params.existingLogoUrl || null,
    positioningVi: `${name} — ${industry.positioningArchetypeVi}`,
    targetAudienceVi: `Người dùng và đội ngũ vận hành thuộc lĩnh vực ${industry.nameVi.toLowerCase()} cần thao tác nhanh, đáng tin cậy trên desktop & mobile.`,
    personalityVi: industry.personalityVi,
    visualLanguageVi: `Phong cách ${industry.nameEn}: hệ màu 60-30-10 kỷ luật, viền mảnh 1px, số liệu tabular-nums, không lạm dụng badge/pill.`,
    logoConceptVi: preserveCip
      ? 'GIỮ NGUYÊN logo & CIP chính thức hiện hữu (không tự ý thay đổi).'
      : `Wordmark hình học sạch kết hợp biểu tượng đơn giản nét mảnh 1.5px phù hợp ${industry.nameVi}.`,
    typography: {
      displayFont: industry.displayFont,
      bodyFont: industry.bodyFont,
      monoFont: industry.monoFont,
      ruleVi: 'Quy tắc 2+1: tối đa 2 họ font chữ chính + 1 monospace cho bảng dữ liệu & mã định danh.',
    },
    lightPalette,
    darkPalette: industry.darkPalette,
    iconographyVi: 'Dùng icon vector nét mảnh đồng nhất (Lucide), chỉ gắn vào nút thao tác có chức năng thực tế.',
    photographyDirectionVi: industry.photoDirectionVi,
    guidelinesVi: [
      'Phân bổ màu 60% nền trung tính, 30% bề mặt cấu trúc, 10% màu nhấn cho hành động chính.',
      'Đảm bảo tương phản văn bản WCAG AA (>= 4.5:1 văn bản thường, >= 3:1 chữ lớn).',
      'Không biểu thị trạng thái chỉ bằng màu sắc — luôn đi kèm nhãn chữ rõ ràng.',
      preserveCip ? 'KHÓA CIP: bảo toàn logo và màu nhận diện chính thức của dự án hiện hữu.' : 'Độc bản hóa hệ màu và cặp chữ theo ngành, không sao chép template chung.',
    ],
    createdAt,
  };
}

// --- 3. Design System Generator ---

export function generateDesignSystem(brand: DesignBrandKit, now?: Date): DesignSystemSpec {
  const industry = getIndustryProfile(brand.industryId);
  const outerRadiusPx = brand.industryId === 'erp' || brand.industryId === 'finance' || brand.industryId === 'logistics' ? 10 : 12;
  const paddingPx = 16;
  const innerRadiusPx = Math.max(4, outerRadiusPx - 4);

  const cssVariables = `:root {
  --tth-canvas: ${brand.lightPalette.canvas};
  --tth-surface: ${brand.lightPalette.surface};
  --tth-border: ${brand.lightPalette.border};
  --tth-text: ${brand.lightPalette.text};
  --tth-muted: ${brand.lightPalette.muted};
  --tth-accent: ${brand.lightPalette.accent};
  --tth-accent-text: ${brand.lightPalette.accentText};
  --tth-font-display: "${brand.typography.displayFont}", system-ui, sans-serif;
  --tth-font-body: "${brand.typography.bodyFont}", system-ui, sans-serif;
  --tth-font-mono: "${brand.typography.monoFont}", ui-monospace, monospace;
  --tth-radius-outer: ${outerRadiusPx}px;
  --tth-radius-inner: ${innerRadiusPx}px;
  --tth-space-unit: 4px;
}
.dark {
  --tth-canvas: ${brand.darkPalette.canvas};
  --tth-surface: ${brand.darkPalette.surface};
  --tth-border: ${brand.darkPalette.border};
  --tth-text: ${brand.darkPalette.text};
  --tth-muted: ${brand.darkPalette.muted};
  --tth-accent: ${brand.darkPalette.accent};
  --tth-accent-text: ${brand.darkPalette.accentText};
}`;

  return {
    id: makeId('ds'),
    brandKitId: brand.id,
    industryId: brand.industryId,
    supportsLightDark: true,
    spacingScalePx: [4, 8, 12, 16, 24, 32, 48],
    radiusMath: { outerPx: outerRadiusPx, innerPx: innerRadiusPx, containerPaddingPx: paddingPx },
    breakpointsPx: { mobile: 390, tablet: 768, laptop: 1366, desktop: 1440, wide: 1920 },
    componentsVi: [
      'Navigation (Sidebar thu gọn trên desktop + Bottom bar 5 mục cảm ứng trên mobile)',
      'Header tối giản 1 dòng (breadcrumb + tối đa 1–2 hành động chính)',
      'Form controls (focus-visible rõ, nhãn tiếng Việt rõ ràng, lỗi ngay cạnh trường)',
      'Cards đơn tầng (hairline border 1px, không lồng card trong card)',
      'Data tables (tabular-nums, hàng gọn 36–44px, cuộn nội bộ không tràn trang)',
      'Charts & Drawers (chi tiết ngữ cảnh trượt ngang, giữ ngữ cảnh danh sách)',
      'Dialogs & Feedback states (loading skeleton, empty state, error state có hướng dẫn sửa)',
    ],
    interactionStatesVi: ['default', 'hover (<=180ms)', 'focus-visible', 'active', 'disabled', 'loading', 'error'],
    oneScreenPatternVi: industry.layoutPatternVi,
    cssVariables,
    generatedAt: nowIso(now),
  };
}

export function renderDesignSystemPreviewHtml(brand: DesignBrandKit, ds: DesignSystemSpec): string {
  const industry = getIndustryProfile(brand.industryId);
  const safeName = escHtml(brand.productName);
  const safePos = escHtml(brand.positioningVi);
  const safeLayout = escHtml(ds.oneScreenPatternVi);
  const metrics = industry.keyMetricsVi.map((m, idx) =>
    `<div class="kpi"><div class="label">${escHtml(m)}</div><div class="val">${idx === 0 ? '—' : idx === 1 ? 'N/A' : '0'}</div><div class="hint">Chờ dữ liệu thật</div></div>`
  ).join('');
  const flows = industry.primaryFlowsVi.map((f, idx) =>
    `<li><span class="num">0${idx + 1}</span><span>${escHtml(f)}</span><span class="meta">Sẵn sàng thiết kế</span></li>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${safeName} — Design Preview</title>
  <style>
    ${ds.cssVariables}
    * { box-sizing: border-box; }
    body { margin: 0; font-family: var(--tth-font-body); background: var(--tth-canvas); color: var(--tth-text); padding: 20px; }
    .frame { max-width: 920px; margin: 0 auto; background: var(--tth-surface); border: 1px solid var(--tth-border); border-radius: var(--tth-radius-outer); overflow: hidden; }
    header { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 20px; border-bottom: 1px solid var(--tth-border); }
    .brand { font-family: var(--tth-font-display); font-weight: 700; font-size: 16px; letter-spacing: -0.01em; }
    .cta { background: var(--tth-accent); color: var(--tth-accent-text); border: none; border-radius: var(--tth-radius-inner); padding: 8px 14px; font-size: 12px; font-weight: 600; }
    main { padding: 20px; display: grid; gap: 18px; }
    .hero h1 { font-family: var(--tth-font-display); margin: 0 0 6px; font-size: 22px; line-height: 1.25; }
    .hero p { margin: 0; font-size: 13px; color: var(--tth-muted); line-height: 1.5; max-width: 68ch; }
    .swatches { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; font-family: var(--tth-font-mono); font-size: 11px; color: var(--tth-muted); }
    .sw { display: inline-flex; align-items: center; gap: 6px; }
    .dot { width: 14px; height: 14px; border-radius: 3px; border: 1px solid var(--tth-border); }
    .kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    .kpi { border: 1px solid var(--tth-border); border-radius: var(--tth-radius-inner); padding: 12px 14px; background: var(--tth-canvas); }
    .label { font-size: 11px; color: var(--tth-muted); }
    .val { font-family: var(--tth-font-mono); font-size: 20px; font-weight: 600; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .hint { font-size: 10px; color: var(--tth-muted); margin-top: 2px; }
    ul { list-style: none; padding: 0; margin: 0; border: 1px solid var(--tth-border); border-radius: var(--tth-radius-inner); overflow: hidden; }
    li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 14px; font-size: 12px; border-top: 1px solid var(--tth-border); }
    li:first-child { border-top: none; }
    .num { font-family: var(--tth-font-mono); color: var(--tth-muted); }
    .meta { font-family: var(--tth-font-mono); font-size: 11px; color: var(--tth-muted); }
    footer { padding: 10px 20px; border-top: 1px solid var(--tth-border); font-size: 11px; color: var(--tth-muted); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
    @media (max-width: 600px) { .kpis { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="frame">
    <header>
      <div class="brand">${safeName}</div>
      <div class="swatches">
        <span>${escHtml(brand.industryNameVi)}</span>
        <span aria-hidden="true">·</span>
        <span>${escHtml(brand.typography.displayFont)} / ${escHtml(brand.typography.bodyFont)}</span>
      </div>
      <button type="button" class="cta">Bắt đầu</button>
    </header>
    <main>
      <section class="hero">
        <h1>${safeName}</h1>
        <p>${safePos}</p>
      </section>
      <section class="swatches">
        <span class="sw"><span class="dot" style="background:${brand.lightPalette.canvas}"></span>${brand.lightPalette.canvas}</span>
        <span class="sw"><span class="dot" style="background:${brand.lightPalette.surface}"></span>${brand.lightPalette.surface}</span>
        <span class="sw"><span class="dot" style="background:${brand.lightPalette.text}"></span>${brand.lightPalette.text}</span>
        <span class="sw"><span class="dot" style="background:${brand.lightPalette.accent}"></span>${brand.lightPalette.accent}</span>
      </section>
      <section class="kpis">${metrics}</section>
      <section>
        <p style="font-size:12px;color:var(--tth-muted);margin:0 0 8px;">Bố cục đề xuất: ${safeLayout}</p>
        <ul>${flows}</ul>
      </section>
    </main>
    <footer>
      <span>Preview tĩnh cô lập (Design System V${DESIGN_ENGINE_VERSION})</span>
      <span>${brand.preserveExistingCip ? 'CIP đã khóa bảo toàn' : 'Hệ nhận diện độc bản theo ngành'}</span>
    </footer>
  </div>
</body>
</html>`;
}

// --- 4. UX Intelligence Engine ---

export function analyzeUxIntelligence(brand: DesignBrandKit): UxIntelligenceSpec {
  const industry = getIndustryProfile(brand.industryId);
  return {
    industryId: industry.id,
    personasVi: [
      `Người dùng chính (${industry.nameVi}): cần hoàn thành tác vụ cốt lõi trong ít bước nhất trên cả desktop và mobile.`,
      'Chủ sở hữu / Quản lý: cần nhìn tổng quan trạng thái, cảnh báo rủi ro và phê duyệt 1 chạm.',
    ],
    journeyStagesVi: ['Khám phá nhanh', 'Hiểu giá trị & cấu trúc', 'Thực thi thao tác chính', 'Xác nhận kết quả & quay lại'],
    informationArchitectureVi: [
      'Tổng quan trong 1 khung nhìn (mục tiêu, trạng thái chính, hành động ưu tiên).',
      'Khu vực nghiệp vụ trọng tâm (tab phân đoạn 1 dòng + lọc trực tiếp).',
      'Drawer / panel ngữ cảnh (không mất vị trí danh sách khi mở chi tiết).',
    ],
    userFlowsVi: industry.primaryFlowsVi,
    frictionPointsVi: [
      'Tránh nhồi quá nhiều nút và thông tin phụ trên màn hình đầu tiên.',
      'Tránh cắt cụt nhãn nút hoặc cuộn ngang toàn trang trên mobile 390px.',
      'Tránh yêu cầu nhập lại dữ liệu đã có trong hệ thống.',
    ],
    accessibilityChecksVi: [
      'Tương phản WCAG AA >= 4.5:1 cho chữ thường và >= 3:1 cho chữ lớn.',
      'Mọi nút biểu tượng phải có aria-label rõ ràng và điều hướng bàn phím được.',
      'Mục tiêu chạm mobile >= 44×44px, tôn trọng prefers-reduced-motion.',
    ],
    conversionOpportunitiesVi: [
      'Đặt 1 hành động chính duy nhất nổi bật trên màn hình trọng tâm.',
      'Hiển thị bằng chứng xác thực ngay cạnh cam kết hoặc nút quyết định.',
    ],
    oneScreenRulesVi: [
      'Tối ưu đồng thời 1366×768, 1440×900 và 1920×1080 với sidebar thu gọn.',
      'Dùng cuộn nội bộ cho bảng dài/nhật ký thay vì kéo dài toàn trang vô tận.',
      'Mobile dùng điều hướng cảm ứng riêng (bottom nav <= 15% chiều cao màn hình).',
    ],
  };
}

// --- 5. Visual Asset Engine (Honest Capability Status) ---

export function buildVisualAssetPlan(brand: DesignBrandKit, env: NodeJS.ProcessEnv = process.env): VisualAssetPlan {
  const hasGemini = Boolean((env.GEMINI_API_KEY || '').trim());
  const imageCapability: VisualAssetPlan['imageGenerationCapability'] = hasGemini ? 'CONFIGURED_NOT_LIVE_VERIFIED' : 'MANUAL_REQUIRED';
  return {
    brandKitId: brand.id,
    imageGenerationCapability: imageCapability,
    honestNoteVi: hasGemini
      ? 'Đã có GEMINI_API_KEY ở server nhưng V3.9.1 chưa gọi sinh ảnh tự động trong Design Engine để tránh phát sinh chi phí/quota; ưu tiên tài nguyên thương hiệu hiện hữu và SVG/WebP.'
      : 'Chưa kết nối dịch vụ sinh ảnh tự động — không giả lập khả năng tạo ảnh. Ưu tiên logo/ảnh chính thức có bản quyền và vector SVG sạch.',
    slots: [
      { id: 'logo', labelVi: 'Logo / Wordmark', strategy: brand.preserveExistingCip ? 'PRESERVE_OFFICIAL' : 'VECTOR_SVG', format: 'SVG', loading: 'eager', status: brand.existingLogoUrl ? 'AVAILABLE' : 'NEEDS_ASSET' },
      { id: 'icons', labelVi: 'Hệ thống biểu tượng UI', strategy: 'VECTOR_SVG', format: 'SVG (Lucide)', loading: 'eager', status: 'AVAILABLE' },
      { id: 'hero', labelVi: 'Ảnh Hero / Bìa thương hiệu', strategy: 'EXISTING_OR_MANUAL', format: 'WebP / AVIF', loading: 'eager', status: 'MANUAL_REQUIRED' },
      { id: 'cards', labelVi: 'Ảnh thẻ / sản phẩm', strategy: 'EXISTING_OR_MANUAL', format: 'WebP / AVIF', loading: 'lazy', status: 'MANUAL_REQUIRED' },
      { id: 'illustrations', labelVi: 'Minh họa trạng thái trống', strategy: 'CSS_SVG_COMPOSED', format: 'SVG', loading: 'lazy', status: 'AVAILABLE' },
    ],
    optimizationPoliciesVi: [
      'Ưu tiên WebP/AVIF với thuộc tính width/height để tránh nhảy bố cục (CLS).',
      'Bật loading="lazy" và decoding="async" cho ảnh ngoài khung nhìn đầu tiên.',
      'Dùng responsive srcSet và cache dài hạn cho tài nguyên tĩnh đã băm tên file.',
      'Luôn có khung fallback sạch, không để hiển thị icon ảnh vỡ.',
    ],
  };
}

// --- 6. Design Review Agents (Mapped onto 18 Existing Canonical Agents — ZERO Duplicates!) ---

export const DESIGN_REVIEW_AGENT_ROLES_8: DesignReviewAgentMapping[] = [
  { roleKey: 'brand_strategist', titleVi: 'Brand Strategist', mappedAgentId: 'agent-01', mappedAgentCode: 'PD', focusVi: 'Định vị thương hiệu, bảo toàn CIP & tránh lặp template.', outputSchemaVi: 'BrandKit JSON + CIP lock status', evidenceRequiredVi: 'Đối chiếu nhận diện & bảng màu 60-30-10' },
  { roleKey: 'ux_researcher', titleVi: 'UX Researcher', mappedAgentId: 'agent-03', mappedAgentCode: 'BA', focusVi: 'Personas, hành trình người dùng & điểm ma sát.', outputSchemaVi: 'UxIntelligenceSpec JSON', evidenceRequiredVi: 'Bản đồ luồng & danh sách điểm ma sát' },
  { roleKey: 'product_designer', titleVi: 'Product Designer', mappedAgentId: 'agent-05', mappedAgentCode: 'UX', focusVi: 'Cấu trúc một khung nhìn, luồng 1 chạm & mật độ thông tin.', outputSchemaVi: 'OneScreenBlueprint JSON', evidenceRequiredVi: 'Kiểm tra desktop 1366/1440/1920 + mobile 390' },
  { roleKey: 'ui_designer', titleVi: 'UI Designer', mappedAgentId: 'agent-05', mappedAgentCode: 'UX', focusVi: 'Typography 2+1, bảng màu Light/Dark, radius math & trạng thái.', outputSchemaVi: 'DesignSystemSpec JSON + CSS tokens', evidenceRequiredVi: 'Preview sandbox HTML + screenshot thực tế' },
  { roleKey: 'frontend_engineer', titleVi: 'Frontend Engineer', mappedAgentId: 'agent-06', mappedAgentCode: 'FE', focusVi: 'Áp dụng token sạch, không inline style thừa, build xanh.', outputSchemaVi: 'Component patch + build status', evidenceRequiredVi: 'vite build + tsc --noEmit PASS' },
  { roleKey: 'accessibility_reviewer', titleVi: 'Accessibility Reviewer', mappedAgentId: 'agent-10', mappedAgentCode: 'QA', focusVi: 'WCAG AA, nhãn aria/alt, focus bàn phím & vùng chạm >= 44px.', outputSchemaVi: 'A11yReport JSON', evidenceRequiredVi: 'Kết quả quét DOM/Playwright A11y thật' },
  { roleKey: 'performance_reviewer', titleVi: 'Performance Reviewer', mappedAgentId: 'agent-13', mappedAgentCode: 'PERF', focusVi: 'Lazy loading, tốc độ tải trang, CLS & không giật cuộn.', outputSchemaVi: 'PerfMetrics JSON', evidenceRequiredVi: 'Số đo tải trang / bundle thực tế' },
  { roleKey: 'design_quality_auditor', titleVi: 'Design Quality Auditor', mappedAgentId: 'agent-16', mappedAgentCode: 'COM', focusVi: 'Chấm điểm Signature 95/100 trung thực & kiểm tra điều kiện loại.', outputSchemaVi: 'SignatureQualityEvaluation JSON', evidenceRequiredVi: 'Bằng chứng đầy đủ cho mọi tiêu chí được chấm' },
];

// --- 7. Signature Quality Gate (Exact V3.9.1 Weights = 100, Target = 95) ---

export const SIGNATURE_QUALITY_RUBRIC_V391: SignatureQualityCriterion[] = [
  { id: 'ux', labelVi: 'Trải nghiệm người dùng (UX)', labelEn: 'UX', maxPoints: 20, evidenceRequiredVi: 'Kiểm chứng luồng chính & giảm thao tác thừa.' },
  { id: 'visual_design', labelVi: 'Thiết kế thị giác (Visual Design)', labelEn: 'Visual Design', maxPoints: 20, evidenceRequiredVi: 'Ảnh chụp desktop thực tế + đối chiếu 60-30-10 & typography.' },
  { id: 'mobile_experience', labelVi: 'Trải nghiệm di động (Mobile)', labelEn: 'Mobile Experience', maxPoints: 15, evidenceRequiredVi: 'Ảnh chụp & đo overflowX trên viewport 390×844.' },
  { id: 'performance', labelVi: 'Hiệu năng (Performance)', labelEn: 'Performance', maxPoints: 15, evidenceRequiredVi: 'Kết quả đo load time / build bundle thực tế.' },
  { id: 'brand_identity', labelVi: 'Bản sắc thương hiệu (Brand)', labelEn: 'Brand Identity', maxPoints: 10, evidenceRequiredVi: 'Đối chiếu Brand Kit & khóa CIP hiện hữu.' },
  { id: 'design_consistency', labelVi: 'Tính nhất quán (Consistency)', labelEn: 'Design Consistency', maxPoints: 10, evidenceRequiredVi: 'Đối chiếu Design tokens & trạng thái component.' },
  { id: 'accessibility', labelVi: 'Khả năng tiếp cận (A11y)', labelEn: 'Accessibility', maxPoints: 5, evidenceRequiredVi: 'Quét ARIA/alt/heading/keyboard bằng Playwright.' },
  { id: 'interaction_quality', labelVi: 'Chất lượng tương tác (Interaction)', labelEn: 'Interaction Quality', maxPoints: 5, evidenceRequiredVi: 'Kiểm tra hover/focus/loading/empty/error states.' },
];

export function evaluateSignatureQualityGate(input?: {
  scores?: Record<string, { score: number | null; evidenceRef?: string | null; noteVi?: string }>;
  criticalSecurityIssue?: boolean;
  criticalFunctionalIssue?: boolean;
  dataLossRisk?: boolean;
  now?: Date;
}): SignatureQualityEvaluation {
  const scoresInput = input?.scores || {};
  const totalMaxPoints = SIGNATURE_QUALITY_RUBRIC_V391.reduce((s, c) => s + c.maxPoints, 0);
  const items: SignatureQualityEvaluationItem[] = [];
  let sum = 0;
  let evaluatedMax = 0;

  for (const c of SIGNATURE_QUALITY_RUBRIC_V391) {
    const raw = scoresInput[c.id];
    const hasEvidence = Boolean(raw?.evidenceRef && String(raw.evidenceRef).trim().length > 0);
    const hasScore = typeof raw?.score === 'number' && Number.isFinite(raw.score);
    if (!hasEvidence || !hasScore) {
      items.push({
        criterionId: c.id,
        labelVi: c.labelVi,
        score: null,
        maxPoints: c.maxPoints,
        status: 'NOT_EVALUATED',
        evidenceRef: null,
        noteVi: hasScore && !hasEvidence
          ? 'Từ chối điểm vì thiếu bằng chứng xác minh (evidenceRef).'
          : 'Chưa đo/chưa có bằng chứng — không tự tạo điểm.',
      });
      continue;
    }
    const clamped = Math.max(0, Math.min(c.maxPoints, Number(raw.score)));
    sum += clamped;
    evaluatedMax += c.maxPoints;
    items.push({
      criterionId: c.id,
      labelVi: c.labelVi,
      score: clamped,
      maxPoints: c.maxPoints,
      status: 'VERIFIED',
      evidenceRef: String(raw.evidenceRef).trim(),
      noteVi: raw.noteVi?.trim() || 'Đã chấm dựa trên bằng chứng cung cấp.',
    });
  }

  const disqualifiersVi: string[] = [];
  if (input?.criticalSecurityIssue) disqualifiersVi.push('Lỗi bảo mật nghiêm trọng — LOẠI TRỰC TIẾP bất kể điểm thiết kế.');
  if (input?.criticalFunctionalIssue) disqualifiersVi.push('Lỗi chức năng nghiêm trọng — LOẠI TRỰC TIẾP bất kể điểm thiết kế.');
  if (input?.dataLossRisk) disqualifiersVi.push('Nguy cơ mất dữ liệu — LOẠI TRỰC TIẾP bất kể điểm thiết kế.');

  const disqualified = disqualifiersVi.length > 0;
  const evaluatedWeightPct = totalMaxPoints > 0 ? Math.round((evaluatedMax / totalMaxPoints) * 100) : 0;
  const verifiedScore = evaluatedMax > 0 ? sum : null;
  const meetsSignatureTarget = !disqualified && evaluatedMax === totalMaxPoints && sum >= SIGNATURE_TARGET_SCORE;
  const status: SignatureQualityEvaluation['status'] = disqualified
    ? 'DISQUALIFIED'
    : evaluatedMax === 0
      ? 'NOT_EVALUATED'
      : meetsSignatureTarget
        ? 'PASSED_SIGNATURE'
        : evaluatedMax < totalMaxPoints
          ? 'PARTIAL_EVIDENCE'
          : 'BELOW_TARGET';

  return {
    id: makeId('sig'),
    schemaVersion: DESIGN_ENGINE_VERSION,
    evaluatedAt: nowIso(input?.now),
    targetScore: SIGNATURE_TARGET_SCORE,
    totalMaxPoints,
    verifiedScore,
    evaluatedWeightPct,
    status,
    disqualified,
    disqualifiersVi,
    meetsSignatureTarget,
    items,
  };
}

// --- 8. Bounded Automated Design Improvement Loop ---

const IMPROVEMENT_PHASES = ['Research', 'Design', 'Implement', 'Preview', 'Audit', 'Improve', 'Verify'] as const;

export function runDesignImprovementLoop(params: {
  brandKit: DesignBrandKit;
  maxIterations?: number;
  tokenBudget?: number;
  evidenceScores?: Record<string, { score: number | null; evidenceRef?: string | null; noteVi?: string }>;
  now?: Date;
}): DesignImprovementRun {
  const startedAt = nowIso(params.now);
  const maxIterations = Math.max(1, Math.min(5, params.maxIterations || 3));
  const tokenBudget = Math.max(2_000, Math.min(80_000, params.tokenBudget || 20_000));
  const tokensPerIteration = 3_500;
  let tokensUsed = 0;

  const iterations: DesignImprovementRun['iterations'] = [];
  let stopReason: DesignImprovementRun['stopReason'] = 'max_iterations_reached';
  let latestEval = evaluateSignatureQualityGate({ now: params.now });

  for (let i = 1; i <= maxIterations; i++) {
    if (tokensUsed + tokensPerIteration > tokenBudget) {
      stopReason = 'token_budget_exhausted';
      break;
    }
    tokensUsed += tokensPerIteration;
    latestEval = evaluateSignatureQualityGate({
      scores: params.evidenceScores,
      now: params.now,
    });
    const missingCriteria = latestEval.items.filter((x) => x.status === 'NOT_EVALUATED').map((x) => x.labelVi);
    iterations.push({
      iteration: i,
      phasesCompleted: [...IMPROVEMENT_PHASES],
      tokensUsed: tokensPerIteration,
      checkpointId: makeId('dcp'),
      scoreSnapshot: latestEval.verifiedScore,
      status: latestEval.meetsSignatureTarget ? 'passed' : 'checkpoint_saved',
      noteVi: latestEval.meetsSignatureTarget
        ? 'Đạt chuẩn Signature 95/100 với đầy đủ bằng chứng xác minh.'
        : missingCriteria.length > 0
          ? `Lưu checkpoint (chưa đạt 95/100 do thiếu bằng chứng đo thật ở: ${missingCriteria.slice(0, 4).join(', ')}${missingCriteria.length > 4 ? '…' : ''}).`
          : `Lưu checkpoint (điểm hiện tại ${latestEval.verifiedScore ?? 'N/A'}/100 < 95).`,
      at: nowIso(params.now),
    });
    if (latestEval.meetsSignatureTarget) {
      stopReason = 'target_reached';
      break;
    }
  }

  return {
    id: makeId('dimp'),
    brandKitId: params.brandKit.id,
    projectCode: params.brandKit.projectCode,
    maxIterations,
    iterationsCompleted: iterations.length,
    tokenBudget,
    tokensUsed,
    autoUpgradeAllowed: false,
    stopReason,
    finalStatus: latestEval.status,
    finalScore: latestEval.verifiedScore,
    iterations,
    startedAt,
    completedAt: nowIso(params.now),
  };
}

export function createDefaultDesignStudioState(): DesignStudioState {
  return {
    schemaVersion: DESIGN_ENGINE_VERSION,
    brandKits: [],
    designSystems: [],
    uxReports: [],
    assetPlans: [],
    qualityReports: [],
    improvementRuns: [],
  };
}
