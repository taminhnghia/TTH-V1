/**
 * TIM TECH HUB V4.0 — SUPER MEGA 01: IDEA INTELLIGENCE ENGINE
 *
 * Parses a short sentence or detailed brief into a structured
 * `V400ProductSpecification` across 20 distinct industry profiles.
 * Honest research rule: heuristic classification is explicitly marked
 * `marketResearchMode: 'heuristic_local'` and NEVER presented as live
 * market research data.
 */

import crypto from 'node:crypto';
import type {
  V400AiExecutionMeta,
  V400EntitySpec,
  V400IndustryId,
  V400LayoutArchetype,
  V400ProductSpecification,
  V400RequirementTraceItem,
} from './src/types.ts';
import {
  GatewayError,
  getConfiguredGeminiModel,
  runGeminiGenerateContent,
} from './aiGateway.ts';

export const V400_VERSION = '4.0.0';
export const V401_ENGINE_VERSION = '4.0.1';
export const V410_ENGINE_VERSION = '4.1.0';

/** Names reserved strictly for Customer Zero presets — NEVER leaked onto custom user ideas. */
export const V400_CUSTOMER_ZERO_RESERVED_NAMES = new Set([
  'vietmarket realty',
  'mộcbean roastery',
  'mocbean roastery',
  'lumia academy',
]);

const GENERIC_INDUSTRY_NAMES: Record<V400IndustryId, string> = {
  realestate: 'PropertyDesk Studio',
  ecommerce: 'ShopFlow Studio',
  education: 'EduCore Workspace',
  travel: 'JourneyDesk VN',
  fnb: 'TableOps POS',
  recruitment: 'HireFlow ATS',
  logistics: 'RouteOps Hub',
  manufacturing: 'PlantCore MES',
  enterprise_admin: 'CoreDesk Admin',
  crm: 'ClientFlow CRM',
  erp: 'LedgerCore ERP',
  marketplace: 'MultiVendor Hub',
  affiliate: 'PartnerTrack Hub',
  professional_services: 'ServiceDesk VN',
  media: 'EditorialCore CMS',
  finance: 'FinLedger Core',
  project_management: 'SprintBoard VN',
  saas: 'CloudSuite Core',
  retail_chain: 'RetailChain OS',
  custom: 'CustomApp Studio',
};

export interface V400IndustryProfileDef {
  id: V400IndustryId;
  nameVi: string;
  nameEn: string;
  keywords: RegExp;
  layoutArchetype: V400LayoutArchetype;
  defaultProductName: string;
  marketVi: string;
  targetAudienceVi: string;
  businessModelVi: string;
  userNeedsVi: string[];
  userBehaviorsVi: string[];
  workflowsVi: string[];
  featuresVi: string[];
  integrationsRecommended: string[];
  entities: V400EntitySpec[];
  brand: V400ProductSpecification['brand'];
}

const BASE_OPS_BRAND = (
  lightAccent: string,
  darkAccent: string,
  displayFont: string,
  bodyFont: string,
  taglineVi: string,
  taglineEn: string,
  lightCanvas = '#F8FAFC',
  lightSurface = '#FFFFFF',
  darkCanvas = '#0B1117',
  darkSurface = '#111827',
  radiusPx = 10
): V400ProductSpecification['brand'] => ({
  displayFont,
  bodyFont,
  monoFont: 'JetBrains Mono',
  lightCanvas,
  lightSurface,
  lightBorder: '#E2E8F0',
  lightText: '#0F172A',
  lightMuted: '#64748B',
  lightAccent,
  lightAccentText: '#FFFFFF',
  darkCanvas,
  darkSurface,
  darkBorder: '#243041',
  darkText: '#F1F5F9',
  darkMuted: '#94A3B8',
  darkAccent,
  darkAccentText: '#0B1117',
  taglineVi,
  taglineEn,
  radiusPx,
});

export const V400_INDUSTRY_PROFILES_20: V400IndustryProfileDef[] = [
  {
    id: 'realestate',
    nameVi: 'Bất động sản',
    nameEn: 'Real Estate',
    keywords: /(bất động sản|bđs|căn hộ|nhà phố|dự án nhà ở|real estate|property|chung cư)/i,
    layoutArchetype: 'architectural_studio',
    defaultProductName: 'VietMarket Realty',
    marketVi: 'Thị trường BĐS Việt Nam (TP.HCM, Hà Nội, Đà Nẵng, Bình Dương).',
    targetAudienceVi: 'Chủ đầu tư, sàn môi giới, bộ phận kinh doanh dự án và ban quản trị.',
    businessModelVi: 'Hoa hồng giao dịch, phí quản lý giỏ hàng và gói thuê bao phân tích thị trường.',
    userNeedsVi: ['Theo dõi tỷ lệ hấp thụ từng dự án', 'Quản lý trạng thái rổ căn hộ tức thì', 'Xuất báo cáo giao dịch chuẩn quản trị'],
    userBehaviorsVi: ['Tra cứu theo khu vực/phân khúc', 'So sánh giá trung bình/m²', 'Chốt giữ chỗ & cập nhật trạng thái căn'],
    workflowsVi: ['Mở bán dự án → Nạp rổ căn hộ → Tư vấn khách → Đặt cọc → Ký hợp đồng → Báo cáo'],
    featuresVi: ['Quản lý dự án & bảng giá', 'Rổ căn hộ đổi trạng thái trực tiếp', 'Hồ sơ khách hàng & phân hạng', 'Theo dõi giao dịch & biểu đồ hấp thụ', 'Báo cáo quản trị & xuất CSV an toàn'],
    integrationsRecommended: ['Supabase Postgres + RLS', 'Vercel Hobby Preview', 'Email thông báo hợp đồng'],
    entities: [
      { id: 'projects', tableName: 'projects', labelVi: 'Dự án', labelEn: 'Projects', fields: [{ name: 'name', type: 'text', labelVi: 'Tên dự án', labelEn: 'Project' }, { name: 'city', type: 'text', labelVi: 'Khu vực', labelEn: 'City' }, { name: 'totalUnits', type: 'number', labelVi: 'Tổng căn', labelEn: 'Total Units' }, { name: 'avgPrice', type: 'currency', labelVi: 'Giá TB (tr/m²)', labelEn: 'Avg Price' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
      { id: 'units', tableName: 'units', labelVi: 'Căn hộ', labelEn: 'Units', fields: [{ name: 'code', type: 'text', labelVi: 'Mã căn', labelEn: 'Unit Code' }, { name: 'areaSqm', type: 'number', labelVi: 'Diện tích (m²)', labelEn: 'Area' }, { name: 'priceBillion', type: 'currency', labelVi: 'Giá (tỷ)', labelEn: 'Price' }, { name: 'status', type: 'status', labelVi: 'Tình trạng', labelEn: 'Status' }] },
      { id: 'customers', tableName: 'customers', labelVi: 'Khách hàng', labelEn: 'Customers', fields: [{ name: 'name', type: 'text', labelVi: 'Khách hàng', labelEn: 'Name' }, { name: 'city', type: 'text', labelVi: 'Khu vực', labelEn: 'City' }, { name: 'budget', type: 'currency', labelVi: 'Ngân sách', labelEn: 'Budget' }] },
      { id: 'transactions', tableName: 'transactions', labelVi: 'Giao dịch', labelEn: 'Transactions', fields: [{ name: 'unitCode', type: 'text', labelVi: 'Mã căn', labelEn: 'Unit' }, { name: 'amount', type: 'currency', labelVi: 'Giá trị (tỷ)', labelEn: 'Amount' }, { name: 'stage', type: 'status', labelVi: 'Giai đoạn', labelEn: 'Stage' }] },
    ],
    brand: {
      displayFont: 'Cormorant Garamond',
      bodyFont: 'Manrope',
      monoFont: 'JetBrains Mono',
      lightCanvas: '#F5F3EE',
      lightSurface: '#FFFFFF',
      lightBorder: '#DFDBD0',
      lightText: '#1A1E1C',
      lightMuted: '#5C635F',
      lightAccent: '#1F3A34',
      lightAccentText: '#F8F7F4',
      darkCanvas: '#0D1110',
      darkSurface: '#151B19',
      darkBorder: '#26312D',
      darkText: '#EDF2F0',
      darkMuted: '#99A8A2',
      darkAccent: '#6EE7B7',
      darkAccentText: '#0D1110',
      taglineVi: 'Điều hành thị trường & rổ căn hộ chuẩn kiến trúc.',
      taglineEn: 'Architectural real estate market intelligence.',
      radiusPx: 10,
    },
  },
  {
    id: 'ecommerce',
    nameVi: 'Thương mại điện tử',
    nameEn: 'E-Commerce',
    keywords: /(thương mại điện tử|bán hàng|cà phê|thực phẩm|cửa hàng|shop|giỏ hàng|e-commerce|ecommerce|coffee|roastery|đơn hàng)/i,
    layoutArchetype: 'editorial_storefront',
    defaultProductName: 'MộcBean Roastery',
    marketVi: 'Bán lẻ cà phê rang xay & thực phẩm đặc sản trực tuyến tại Việt Nam.',
    targetAudienceVi: 'Người tiêu dùng yêu cà phê đặc sản, văn phòng và đội ngũ vận hành kho/đơn.',
    businessModelVi: 'Bán lẻ trực tiếp (D2C), combo định kỳ và mã khuyến mãi giữ chân khách.',
    userNeedsVi: ['Chọn sản phẩm & thêm giỏ hàng mượt mà', 'Quản lý tồn kho, khuyến mãi & trạng thái đơn', 'Báo cáo doanh thu thực tế'],
    userBehaviorsVi: ['Lọc theo dòng sản phẩm', 'Áp mã giảm giá trong giỏ hàng', 'Đặt hàng COD nhanh trên điện thoại'],
    workflowsVi: ['Xem sản phẩm → Thêm giỏ hàng → Áp khuyến mãi → Đặt đơn → Trừ tồn kho → Báo cáo'],
    featuresVi: ['Gian hàng sản phẩm trực quan', 'Giỏ hàng & thanh toán COD', 'Quản lý tồn kho & đơn hàng', 'Khách hàng & mã khuyến mãi', 'Báo cáo doanh thu & xuất CSV'],
    integrationsRecommended: ['Supabase Postgres + Storage', 'Cổng thanh toán (chờ Owner duyệt)', 'Vercel Preview'],
    entities: [
      { id: 'products', tableName: 'products', labelVi: 'Sản phẩm', labelEn: 'Products', fields: [{ name: 'name', type: 'text', labelVi: 'Sản phẩm', labelEn: 'Product' }, { name: 'category', type: 'text', labelVi: 'Danh mục', labelEn: 'Category' }, { name: 'price', type: 'currency', labelVi: 'Giá (đ)', labelEn: 'Price' }, { name: 'stock', type: 'number', labelVi: 'Tồn kho', labelEn: 'Stock' }] },
      { id: 'orders', tableName: 'orders', labelVi: 'Đơn hàng', labelEn: 'Orders', fields: [{ name: 'code', type: 'text', labelVi: 'Mã đơn', labelEn: 'Order' }, { name: 'customer', type: 'text', labelVi: 'Khách hàng', labelEn: 'Customer' }, { name: 'total', type: 'currency', labelVi: 'Tổng tiền', labelEn: 'Total' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
      { id: 'promotions', tableName: 'promotions', labelVi: 'Khuyến mãi', labelEn: 'Promotions', fields: [{ name: 'code', type: 'text', labelVi: 'Mã giảm', labelEn: 'Code' }, { name: 'discountPct', type: 'number', labelVi: 'Giảm (%)', labelEn: 'Discount %' }, { name: 'active', type: 'boolean', labelVi: 'Kích hoạt', labelEn: 'Active' }] },
      { id: 'customers', tableName: 'customers', labelVi: 'Khách hàng', labelEn: 'Customers', fields: [{ name: 'name', type: 'text', labelVi: 'Tên', labelEn: 'Name' }, { name: 'phone', type: 'text', labelVi: 'SĐT', labelEn: 'Phone' }, { name: 'ordersCount', type: 'number', labelVi: 'Số đơn', labelEn: 'Orders' }] },
    ],
    brand: {
      displayFont: 'Playfair Display',
      bodyFont: 'Plus Jakarta Sans',
      monoFont: 'JetBrains Mono',
      lightCanvas: '#FAF7F2',
      lightSurface: '#FFFFFF',
      lightBorder: '#E7DFD3',
      lightText: '#231710',
      lightMuted: '#6D5A4E',
      lightAccent: '#7C2D12',
      lightAccentText: '#FFFBF5',
      darkCanvas: '#140F0C',
      darkSurface: '#1E1712',
      darkBorder: '#352921',
      darkText: '#F5EFE8',
      darkMuted: '#B8A698',
      darkAccent: '#F59E0B',
      darkAccentText: '#140F0C',
      taglineVi: 'Hương vị rang mộc từ cao nguyên đến bàn làm việc.',
      taglineEn: 'Small-batch Vietnamese coffee & artisanal pantry.',
      radiusPx: 12,
    },
  },
  {
    id: 'education',
    nameVi: 'Giáo dục & Đào tạo',
    nameEn: 'Education & Training',
    keywords: /(giáo dục|khóa học|đào tạo|học viên|trung tâm|lịch học|lớp học|education|course|academy|lms|đăng ký học)/i,
    layoutArchetype: 'edtech_discovery',
    defaultProductName: 'Lumia Academy',
    marketVi: 'Thị trường đào tạo kỹ năng, ngoại ngữ & công nghệ tại Việt Nam.',
    targetAudienceVi: 'Học viên tìm khóa học phù hợp, giảng viên và điều phối trung tâm.',
    businessModelVi: 'Học phí theo khóa, gói doanh nghiệp và chứng chỉ hoàn thành.',
    userNeedsVi: ['Tìm kiếm & lọc khóa học nhanh', 'Đăng ký học & giữ chỗ lịch khai giảng', 'Quản lý học viên, lớp học & doanh thu'],
    userBehaviorsVi: ['Lọc theo cấp độ/chủ đề', 'Xem lịch học & số chỗ còn trống', 'Ghi danh trực tuyến và theo dõi tiến độ'],
    workflowsVi: ['Tìm khóa học → Chọn lịch học → Đăng ký học viên → Cập nhật sĩ số → Báo cáo tuyển sinh'],
    featuresVi: ['Tìm kiếm & khám phá khóa học', 'Đăng ký học & quản lý sĩ số', 'Quản lý trung tâm & giảng viên', 'Lịch khai giảng trực quan', 'Hồ sơ học viên & báo cáo tuyển sinh'],
    integrationsRecommended: ['Supabase Auth & Postgres', 'Lịch học ICS / Email xác nhận', 'Vercel Preview'],
    entities: [
      { id: 'courses', tableName: 'courses', labelVi: 'Khóa học', labelEn: 'Courses', fields: [{ name: 'title', type: 'text', labelVi: 'Khóa học', labelEn: 'Course' }, { name: 'category', type: 'text', labelVi: 'Lĩnh vực', labelEn: 'Track' }, { name: 'tuition', type: 'currency', labelVi: 'Học phí', labelEn: 'Tuition' }, { name: 'seatsLeft', type: 'number', labelVi: 'Chỗ trống', labelEn: 'Seats Left' }] },
      { id: 'schedules', tableName: 'schedules', labelVi: 'Lịch học', labelEn: 'Schedules', fields: [{ name: 'course', type: 'text', labelVi: 'Khóa học', labelEn: 'Course' }, { name: 'room', type: 'text', labelVi: 'Cơ sở / Phòng', labelEn: 'Campus' }, { name: 'startDate', type: 'date', labelVi: 'Khai giảng', labelEn: 'Start Date' }] },
      { id: 'students', tableName: 'students', labelVi: 'Học viên', labelEn: 'Students', fields: [{ name: 'name', type: 'text', labelVi: 'Học viên', labelEn: 'Student' }, { name: 'email', type: 'email', labelVi: 'Email', labelEn: 'Email' }, { name: 'progress', type: 'number', labelVi: 'Tiến độ (%)', labelEn: 'Progress %' }] },
      { id: 'enrollments', tableName: 'enrollments', labelVi: 'Đăng ký', labelEn: 'Enrollments', fields: [{ name: 'student', type: 'text', labelVi: 'Học viên', labelEn: 'Student' }, { name: 'course', type: 'text', labelVi: 'Khóa học', labelEn: 'Course' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
    ],
    brand: BASE_OPS_BRAND('#0369A1', '#38BDF8', 'Outfit', 'DM Sans', 'Học tập thực chiến, lộ trình rõ ràng, khai giảng mỗi tháng.', 'Structured courses, schedules, and student progress.', '#F4F7FB', '#FFFFFF', '#0B1220', '#121C2E', 12),
  },
  {
    id: 'travel',
    nameVi: 'Du lịch & Lữ hành',
    nameEn: 'Travel & Hospitality',
    keywords: /(du lịch|tour|khách sạn|đặt phòng|bay|nghỉ dưỡng|travel|booking|hotel|resort)/i,
    layoutArchetype: 'editorial_storefront',
    defaultProductName: 'Sơn Hải Journey',
    marketVi: 'Du lịch nội địa & lữ hành trải nghiệm tại Việt Nam.',
    targetAudienceVi: 'Du khách cá nhân, nhóm gia đình và điều hành tour.',
    businessModelVi: 'Hoa hồng đặt tour/phòng và gói du lịch theo đoàn.',
    userNeedsVi: ['Tìm tour theo điểm đến', 'Quản lý đặt chỗ & hướng dẫn viên', 'Báo cáo tỷ lệ lấp đầy'],
    userBehaviorsVi: ['Lọc theo số ngày & ngân sách', 'Kiểm tra lịch khởi hành', 'Đặt cọc giữ chỗ'],
    workflowsVi: ['Chọn tour → Chọn ngày → Giữ chỗ → Xác nhận → Chăm sóc sau chuyến'],
    featuresVi: ['Danh mục tour', 'Quản lý lịch khởi hành', 'Đặt chỗ & khách đoàn', 'Báo cáo doanh thu mùa'],
    integrationsRecommended: ['Supabase Postgres', 'Bản đồ (tùy chọn)', 'Email xác nhận'],
    entities: [
      { id: 'tours', tableName: 'tours', labelVi: 'Tour', labelEn: 'Tours', fields: [{ name: 'name', type: 'text', labelVi: 'Tên tour', labelEn: 'Tour' }, { name: 'destination', type: 'text', labelVi: 'Điểm đến', labelEn: 'Destination' }, { name: 'price', type: 'currency', labelVi: 'Giá', labelEn: 'Price' }] },
      { id: 'bookings', tableName: 'bookings', labelVi: 'Đặt chỗ', labelEn: 'Bookings', fields: [{ name: 'guest', type: 'text', labelVi: 'Khách', labelEn: 'Guest' }, { name: 'tour', type: 'text', labelVi: 'Tour', labelEn: 'Tour' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
    ],
    brand: BASE_OPS_BRAND('#0F766E', '#2DD4BF', 'Fraunces', 'Plus Jakarta Sans', 'Hành trình bản địa chọn lọc.', 'Curated regional journeys and tour operations.', '#F6FAF9', '#FFFFFF', '#0A1413', '#12211F', 12),
  },
  {
    id: 'fnb',
    nameVi: 'Nhà hàng & Cà phê',
    nameEn: 'Food & Beverage',
    keywords: /(nhà hàng|quán ăn|f&b|bếp|thực đơn|menu|đặt bàn|restaurant|bistro|trà sữa)/i,
    layoutArchetype: 'editorial_storefront',
    defaultProductName: 'Bếp Phố POS',
    marketVi: 'Chuỗi quán cà phê, trà & nhà hàng Việt Nam.',
    targetAudienceVi: 'Chủ quán, thu ngân, bếp và thực khách.',
    businessModelVi: 'Bán tại chỗ, mang đi và giao hàng theo chi nhánh.',
    userNeedsVi: ['Gọi món nhanh trên mobile', 'Theo dõi bàn trống & bếp', 'Kiểm soát nguyên liệu'],
    userBehaviorsVi: ['Chọn món theo nhóm', 'Ghi chú khẩu vị', 'Thanh toán nhanh'],
    workflowsVi: ['Mở bàn → Gọi món → Chuyển bếp → Tính tiền → Chốt ca'],
    featuresVi: ['Thực đơn & combo', 'Quản lý bàn & đơn', 'Tồn kho nguyên liệu', 'Báo cáo ca'],
    integrationsRecommended: ['Supabase Postgres', 'In bill nhiệt'],
    entities: [
      { id: 'menu_items', tableName: 'menu_items', labelVi: 'Thực đơn', labelEn: 'Menu', fields: [{ name: 'name', type: 'text', labelVi: 'Món', labelEn: 'Item' }, { name: 'price', type: 'currency', labelVi: 'Giá', labelEn: 'Price' }] },
      { id: 'orders', tableName: 'orders', labelVi: 'Đơn bàn', labelEn: 'Orders', fields: [{ name: 'table', type: 'text', labelVi: 'Bàn', labelEn: 'Table' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
    ],
    brand: BASE_OPS_BRAND('#B45309', '#FBBF24', 'Playfair Display', 'DM Sans', 'Vận hành quán tinh gọn từ bàn đến bếp.', 'Fast service operations from table to kitchen.', '#FAF7F2', '#FFFFFF', '#14100B', '#1F1911', 12),
  },
  {
    id: 'recruitment',
    nameVi: 'Tuyển dụng & Nhân sự',
    nameEn: 'Recruitment & HR',
    keywords: /(tuyển dụng|nhân sự|ứng viên|việc làm|cv|hr|recruitment|hiring|job board)/i,
    layoutArchetype: 'kanban_workspace',
    defaultProductName: 'TalentBridge VN',
    marketVi: 'Tuyển dụng nhân sự chuyên môn & quản trị ứng viên.',
    targetAudienceVi: 'Phòng nhân sự, headhunter và ứng viên.',
    businessModelVi: 'Thuê bao ATS theo tháng và phí đăng tin.',
    userNeedsVi: ['Lọc ứng viên theo vòng', 'Đặt lịch phỏng vấn', 'Theo dõi tỷ lệ nhận việc'],
    userBehaviorsVi: ['Chuyển trạng thái ứng viên', 'Ghi chú đánh giá phỏng vấn', 'So sánh nguồn tuyển'],
    workflowsVi: ['Mở tin → Nhận CV → Sàng lọc → Phỏng vấn → Đề nghị → Nhận việc'],
    featuresVi: ['Tin tuyển dụng', 'Pipeline ứng viên', 'Lịch phỏng vấn', 'Báo cáo phễu'],
    integrationsRecommended: ['Supabase Auth & Storage', 'Email thông báo'],
    entities: [
      { id: 'jobs', tableName: 'jobs', labelVi: 'Vị trí', labelEn: 'Jobs', fields: [{ name: 'title', type: 'text', labelVi: 'Chức danh', labelEn: 'Title' }, { name: 'dept', type: 'text', labelVi: 'Phòng ban', labelEn: 'Department' }] },
      { id: 'candidates', tableName: 'candidates', labelVi: 'Ứng viên', labelEn: 'Candidates', fields: [{ name: 'name', type: 'text', labelVi: 'Tên', labelEn: 'Name' }, { name: 'stage', type: 'status', labelVi: 'Vòng', labelEn: 'Stage' }] },
    ],
    brand: BASE_OPS_BRAND('#4338CA', '#818CF8', 'Plus Jakarta Sans', 'DM Sans', 'Kết nối đúng nhân tài, rút ngắn thời gian tuyển.', 'Structured hiring pipelines and candidate reviews.'),
  },
  {
    id: 'logistics',
    nameVi: 'Logistics & Vận tải',
    nameEn: 'Logistics & Supply',
    keywords: /(logistics|vận tải|giao hàng|kho bãi|điều phối|shipment|warehouse|fleet|shipper)/i,
    layoutArchetype: 'operations_command',
    defaultProductName: 'VietRoute Ops',
    marketVi: 'Giao nhận hàng hóa, quản lý đội xe & kho trung chuyển.',
    targetAudienceVi: 'Điều phối viên, thủ kho và quản lý vận tải.',
    businessModelVi: 'Phí vận chuyển theo tuyến/trọng lượng và gói SaaS.',
    userNeedsVi: ['Theo dõi vận đơn trực tuyến', 'Kiểm soát SLA giao hàng', 'Đối soát COD'],
    userBehaviorsVi: ['Tra mã vận đơn', 'Gán tài xế', 'Cảnh báo trễ tuyến'],
    workflowsVi: ['Tạo vận đơn → Lấy hàng → Trung chuyển → Giao thành công → Đối soát'],
    featuresVi: ['Quản lý vận đơn', 'Đội xe & tài xế', 'Kho trung chuyển', 'Báo cáo SLA'],
    integrationsRecommended: ['Supabase Postgres', 'Webhook carrier'],
    entities: [
      { id: 'shipments', tableName: 'shipments', labelVi: 'Vận đơn', labelEn: 'Shipments', fields: [{ name: 'code', type: 'text', labelVi: 'Mã vận đơn', labelEn: 'Waybill' }, { name: 'route', type: 'text', labelVi: 'Tuyến', labelEn: 'Route' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
      { id: 'vehicles', tableName: 'vehicles', labelVi: 'Phương tiện', labelEn: 'Fleet', fields: [{ name: 'plate', type: 'text', labelVi: 'Biển số', labelEn: 'Plate' }, { name: 'status', type: 'status', labelVi: 'Tình trạng', labelEn: 'Status' }] },
    ],
    brand: BASE_OPS_BRAND('#0E7490', '#22D3EE', 'Barlow Condensed', 'DM Sans', 'Điều phối vận đơn chính xác từng tuyến.', 'Real-time dispatch and delivery SLA control.', '#F4F8FA', '#FFFFFF', '#091114', '#101C22', 8),
  },
  {
    id: 'manufacturing',
    nameVi: 'Sản xuất',
    nameEn: 'Manufacturing',
    keywords: /(sản xuất|nhà máy|xưởng|lệnh sản xuất|chất lượng|manufacturing|factory|bom|oee)/i,
    layoutArchetype: 'operations_command',
    defaultProductName: 'PlantFlow MES',
    marketVi: 'Điều hành xưởng sản xuất, vật tư & kiểm định chất lượng.',
    targetAudienceVi: 'Quản đốc, kỹ sư QC và kế hoạch sản xuất.',
    businessModelVi: 'Thuê bao MES nội bộ theo dây chuyền.',
    userNeedsVi: ['Lập lệnh sản xuất', 'Theo dõi tỷ lệ lỗi', 'Quản lý định mức vật tư'],
    userBehaviorsVi: ['Nhập sản lượng ca', 'Báo lỗi QC', 'Chốt nhập kho thành phẩm'],
    workflowsVi: ['Kế hoạch → Cấp vật tư → Sản xuất → Kiểm định QC → Nhập kho'],
    featuresVi: ['Lệnh sản xuất', 'Kiểm tra chất lượng', 'Định mức vật tư', 'Báo cáo hiệu suất'],
    integrationsRecommended: ['Supabase Postgres', 'Xuất Excel/CSV'],
    entities: [
      { id: 'work_orders', tableName: 'work_orders', labelVi: 'Lệnh sản xuất', labelEn: 'Work Orders', fields: [{ name: 'code', type: 'text', labelVi: 'Mã lệnh', labelEn: 'WO' }, { name: 'qty', type: 'number', labelVi: 'Sản lượng', labelEn: 'Qty' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
    ],
    brand: BASE_OPS_BRAND('#334155', '#94A3B8', 'Archivo', 'Public Sans', 'Kiểm soát dây chuyền & chất lượng từng ca.', 'Production orders, BOM, and quality tracking.', '#F5F6F8', '#FFFFFF', '#0C0F14', '#161B23', 8),
  },
  {
    id: 'enterprise_admin',
    nameVi: 'Quản trị doanh nghiệp',
    nameEn: 'Enterprise Admin',
    keywords: /(quản trị doanh nghiệp|nội bộ|văn phòng|phê duyệt|quy trình|hành chính|enterprise|intranet)/i,
    layoutArchetype: 'operations_command',
    defaultProductName: 'CoreDesk Admin',
    marketVi: 'Cổng điều hành nội bộ cho doanh nghiệp vừa và nhỏ.',
    targetAudienceVi: 'Ban giám đốc, hành chính và trưởng bộ phận.',
    businessModelVi: 'Thuê bao nội bộ theo người dùng.',
    userNeedsVi: ['Duyệt đề xuất minh bạch', 'Quản lý phòng ban & quyền hạn', 'Lưu nhật ký vận hành'],
    userBehaviorsVi: ['Tạo phiếu đề xuất', 'Ký duyệt điện tử', 'Tra cứu báo cáo tháng'],
    workflowsVi: ['Tạo yêu cầu → Trưởng bộ phận duyệt → Lưu nhật ký → Hoàn tất'],
    featuresVi: ['Đề xuất & phê duyệt', 'Cơ cấu phòng ban', 'Nhật ký kiểm toán', 'Báo cáo điều hành'],
    integrationsRecommended: ['Supabase Auth & RLS', 'SSO / OAuth'],
    entities: [
      { id: 'requests', tableName: 'requests', labelVi: 'Đề xuất', labelEn: 'Requests', fields: [{ name: 'title', type: 'text', labelVi: 'Tiêu đề', labelEn: 'Title' }, { name: 'owner', type: 'text', labelVi: 'Người gửi', labelEn: 'Owner' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
    ],
    brand: BASE_OPS_BRAND('#1E3A5F', '#60A5FA', 'Plus Jakarta Sans', 'Public Sans', 'Điều hành tập trung, phân quyền rõ ràng.', 'Centralized approvals and governance workspace.'),
  },
  {
    id: 'crm',
    nameVi: 'CRM & Chăm sóc khách hàng',
    nameEn: 'CRM',
    keywords: /(crm|chăm sóc khách hàng|lead|bán hàng b2b|cơ hội|pipeline|khách hàng tiềm năng)/i,
    layoutArchetype: 'kanban_workspace',
    defaultProductName: 'PulseCRM VN',
    marketVi: 'Quản lý phễu khách hàng B2B & đội ngũ kinh doanh.',
    targetAudienceVi: 'Nhân viên kinh doanh, trưởng nhóm bán hàng.',
    businessModelVi: 'Thuê bao theo ghế sử dụng (per-seat SaaS).',
    userNeedsVi: ['Không bỏ sót cơ hội bán', 'Theo dõi lịch sử tương tác', 'Dự báo doanh số quý'],
    userBehaviorsVi: ['Kéo thả giai đoạn deal', 'Lên lịch gọi lại', 'Xem giá trị pipeline'],
    workflowsVi: ['Thu lead → Liên hệ → Gửi báo giá → Đàm phán → Chốt hợp đồng'],
    featuresVi: ['Phễu cơ hội', 'Danh bạ khách hàng', 'Nhắc lịch chăm sóc', 'Dự báo doanh thu'],
    integrationsRecommended: ['Supabase Postgres', 'Email/Calendar'],
    entities: [
      { id: 'deals', tableName: 'deals', labelVi: 'Cơ hội', labelEn: 'Deals', fields: [{ name: 'name', type: 'text', labelVi: 'Thương vụ', labelEn: 'Deal' }, { name: 'value', type: 'currency', labelVi: 'Giá trị', labelEn: 'Value' }, { name: 'stage', type: 'status', labelVi: 'Giai đoạn', labelEn: 'Stage' }] },
    ],
    brand: BASE_OPS_BRAND('#0F766E', '#5EEAD4', 'Manrope', 'DM Sans', 'Nắm trọn phễu khách hàng, tăng tốc chốt đơn.', 'Clear sales pipelines and customer follow-ups.'),
  },
  {
    id: 'erp',
    nameVi: 'ERP',
    nameEn: 'ERP',
    keywords: /(\berp\b|tài nguyên doanh nghiệp|tổng thể|mua hàng|kế toán kho|sổ cái)/i,
    layoutArchetype: 'operations_command',
    defaultProductName: 'NexusERP Core',
    marketVi: 'Hệ thống hoạch định nguồn lực hợp nhất tài chính, kho & mua hàng.',
    targetAudienceVi: 'Ban tài chính, mua hàng, kho vận và giám đốc vận hành.',
    businessModelVi: 'Triển khai theo module doanh nghiệp.',
    userNeedsVi: ['Đồng bộ tồn kho & công nợ', 'Kiểm soát ngân sách mua hàng', 'Báo cáo hợp nhất'],
    userBehaviorsVi: ['Lập đơn mua', 'Đối soát hóa đơn', 'Khóa sổ cuối kỳ'],
    workflowsVi: ['Yêu cầu mua → Duyệt PO → Nhập kho → Đối soát → Ghi sổ'],
    featuresVi: ['Mua hàng & nhà cung cấp', 'Kho & vật tư', 'Công nợ & hóa đơn', 'Báo cáo tổng hợp'],
    integrationsRecommended: ['Supabase Postgres + RLS', 'Xuất báo cáo CSV'],
    entities: [
      { id: 'purchase_orders', tableName: 'purchase_orders', labelVi: 'Đơn mua', labelEn: 'Purchase Orders', fields: [{ name: 'code', type: 'text', labelVi: 'Số PO', labelEn: 'PO #' }, { name: 'amount', type: 'currency', labelVi: 'Giá trị', labelEn: 'Amount' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
    ],
    brand: BASE_OPS_BRAND('#1D4ED8', '#60A5FA', 'Public Sans', 'DM Sans', 'Hợp nhất vận hành, tài chính và kho bãi.', 'Unified procurement, inventory, and finance ledger.'),
  },
  {
    id: 'marketplace',
    nameVi: 'Sàn giao dịch (Marketplace)',
    nameEn: 'Marketplace',
    keywords: /(marketplace|sàn giao dịch|đa người bán|gian hàng|kết nối người mua)/i,
    layoutArchetype: 'editorial_storefront',
    defaultProductName: 'ChợSạch Hub',
    marketVi: 'Sàn kết nối nhiều nhà cung cấp với người mua.',
    targetAudienceVi: 'Người mua, người bán và quản trị sàn.',
    businessModelVi: 'Phí hoa hồng mỗi giao dịch & gói gian hàng nổi bật.',
    userNeedsVi: ['Duyệt nhà bán uy tín', 'Tìm kiếm đa gian hàng', 'Đối soát hoa hồng'],
    userBehaviorsVi: ['So sánh nhà bán', 'Đặt hàng nhiều shop', 'Đánh giá sau mua'],
    workflowsVi: ['Đăng ký shop → Kiểm duyệt → Đăng bán → Mua hàng → Đối soát'],
    featuresVi: ['Quản lý gian hàng', 'Danh mục đa nhà bán', 'Đơn hàng & hoa hồng', 'Đánh giá uy tín'],
    integrationsRecommended: ['Supabase Auth & RLS', 'Đối soát tự động'],
    entities: [
      { id: 'vendors', tableName: 'vendors', labelVi: 'Nhà bán', labelEn: 'Vendors', fields: [{ name: 'name', type: 'text', labelVi: 'Gian hàng', labelEn: 'Shop' }, { name: 'rating', type: 'number', labelVi: 'Đánh giá', labelEn: 'Rating' }] },
    ],
    brand: BASE_OPS_BRAND('#047857', '#34D399', 'Bricolage Grotesque', 'Plus Jakarta Sans', 'Sàn giao dịch minh bạch, đối soát tức thì.', 'Multi-vendor storefront and commission tracking.'),
  },
  {
    id: 'affiliate',
    nameVi: 'Tiếp thị liên kết (Affiliate)',
    nameEn: 'Affiliate',
    keywords: /(affiliate|tiếp thị liên kết|hoa hồng|giới thiệu|cộng tác viên|referral|ctv)/i,
    layoutArchetype: 'operations_command',
    defaultProductName: 'LinkShare Pro',
    marketVi: 'Quản trị mạng lưới cộng tác viên & hoa hồng minh bạch.',
    targetAudienceVi: 'Chủ nhãn hàng, marketer và cộng tác viên.',
    businessModelVi: 'Trả hoa hồng theo chuyển đổi thực tế (CPA/CPS).',
    userNeedsVi: ['Tạo mã giới thiệu riêng', 'Theo dõi click & chuyển đổi', 'Duyệt chi trả hoa hồng'],
    userBehaviorsVi: ['Sao chép link chiến dịch', 'Xem bảng xếp hạng CTV', 'Yêu cầu rút hoa hồng'],
    workflowsVi: ['Tạo chiến dịch → CTV chia sẻ → Ghi nhận đơn → Duyệt hoa hồng → Chi trả'],
    featuresVi: ['Chiến dịch & mã giới thiệu', 'Theo dõi chuyển đổi', 'Quản lý CTV', 'Sổ chi trả'],
    integrationsRecommended: ['Supabase Postgres', 'Webhook đơn hàng'],
    entities: [
      { id: 'campaigns', tableName: 'campaigns', labelVi: 'Chiến dịch', labelEn: 'Campaigns', fields: [{ name: 'name', type: 'text', labelVi: 'Chiến dịch', labelEn: 'Campaign' }, { name: 'ratePct', type: 'number', labelVi: 'Hoa hồng %', labelEn: 'Rate %' }] },
    ],
    brand: BASE_OPS_BRAND('#BE123C', '#FB7185', 'Outfit', 'DM Sans', 'Theo dõi chuyển đổi & hoa hồng minh bạch.', 'Affiliate links, conversions, and payouts.'),
  },
  {
    id: 'professional_services',
    nameVi: 'Dịch vụ chuyên nghiệp',
    nameEn: 'Professional Services',
    keywords: /(tư vấn|luật|kế toán|kiến trúc|agency|dịch vụ chuyên nghiệp|đặt lịch tư vấn|nha khoa|phòng khám|thú y)/i,
    layoutArchetype: 'operations_command',
    defaultProductName: 'ConsultDesk VN',
    marketVi: 'Đặt lịch, quản lý hồ sơ khách, dịch vụ, hóa đơn & nhân sự.',
    targetAudienceVi: 'Phòng khám, thú y, chuyên gia tư vấn và khách hàng.',
    businessModelVi: 'Phí dịch vụ theo lượt, gói định kỳ hoặc theo chi nhánh.',
    userNeedsVi: ['Đặt lịch không trùng giờ', 'Lưu lịch sử hồ sơ khách', 'Theo dõi hóa đơn & nhân sự'],
    userBehaviorsVi: ['Chọn chuyên gia & khung giờ', 'Cập nhật ghi chú ca khám/tư vấn', 'Thu phí & báo cáo doanh thu'],
    workflowsVi: ['Tiếp nhận hồ sơ → Đặt hẹn → Thực hiện & Kê đơn/Dịch vụ → Thu phí → Báo cáo'],
    featuresVi: ['Lịch hẹn & Hồ sơ', 'Khách hàng / Chủ nuôi', 'Hóa đơn & Dịch vụ', 'Nhân sự & Phân quyền RBAC'],
    integrationsRecommended: ['Supabase Postgres', 'Nhắc lịch email'],
    entities: [
      { id: 'appointments', tableName: 'appointments', labelVi: 'Lịch hẹn & Ca xử lý', labelEn: 'Appointments & Cases', fields: [{ name: 'name', type: 'text', labelVi: 'Nội dung', labelEn: 'Title' }, { name: 'service', type: 'text', labelVi: 'Dịch vụ', labelEn: 'Service' }, { name: 'date', type: 'date', labelVi: 'Ngày hẹn', labelEn: 'Date' }] },
      { id: 'clients', tableName: 'clients', labelVi: 'Khách hàng & Hồ sơ', labelEn: 'Clients & Records', fields: [{ name: 'name', type: 'text', labelVi: 'Họ tên / Hồ sơ', labelEn: 'Name' }, { name: 'phone', type: 'text', labelVi: 'Liên hệ', labelEn: 'Phone' }] },
      { id: 'invoices', tableName: 'invoices', labelVi: 'Hóa đơn & Thu phí', labelEn: 'Invoices & Billing', fields: [{ name: 'name', type: 'text', labelVi: 'Hạng mục', labelEn: 'Item' }, { name: 'amount', type: 'currency', labelVi: 'Số tiền', labelEn: 'Amount' }] },
      { id: 'staff', tableName: 'staff', labelVi: 'Nhân sự & Chuyên viên', labelEn: 'Staff & Specialists', fields: [{ name: 'name', type: 'text', labelVi: 'Nhân sự', labelEn: 'Staff' }, { name: 'role', type: 'text', labelVi: 'Vai trò', labelEn: 'Role' }] },
    ],
    brand: BASE_OPS_BRAND('#0F766E', '#2DD4BF', 'Outfit', 'Plus Jakarta Sans', 'Lịch hẹn chuẩn xác, hồ sơ bảo mật.', 'Client engagements, bookings, and billing.'),
  },
  {
    id: 'media',
    nameVi: 'Truyền thông & Nội dung',
    nameEn: 'Media & Content',
    keywords: /(truyền thông|báo chí|tin tức|blog|tạp chí|nội dung|video|podcast|media|cms|news)/i,
    layoutArchetype: 'editorial_storefront',
    defaultProductName: 'BiênTập Editorial',
    marketVi: 'Tòa soạn số, quản lý bài viết & lịch xuất bản.',
    targetAudienceVi: 'Biên tập viên, tác giả và độc giả.',
    businessModelVi: 'Quảng cáo chọn lọc, tài trợ và gói hội viên đọc sâu.',
    userNeedsVi: ['Biên tập & duyệt bài rõ quy trình', 'Quản lý chuyên mục & SEO', 'Thống kê lượt đọc'],
    userBehaviorsVi: ['Tìm bài theo chủ đề', 'Lọc bài nháp/chờ duyệt', 'Lên lịch xuất bản'],
    workflowsVi: ['Nháp → Biên tập → Duyệt đăng → Xuất bản → Đo lường'],
    featuresVi: ['Quản lý bài viết', 'Chuyên mục & SEO', 'Lịch xuất bản', 'Báo cáo độc giả'],
    integrationsRecommended: ['Supabase Postgres + Storage', 'SEO OpenGraph'],
    entities: [
      { id: 'articles', tableName: 'articles', labelVi: 'Bài viết', labelEn: 'Articles', fields: [{ name: 'title', type: 'text', labelVi: 'Tiêu đề', labelEn: 'Headline' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
    ],
    brand: BASE_OPS_BRAND('#991B1B', '#F87171', 'Playfair Display', 'Source Serif 4', 'Biên tập sắc bén, đọc sâu trên mọi màn hình.', 'Editorial workflow, publishing calendar, and SEO.'),
  },
  {
    id: 'finance',
    nameVi: 'Quản trị tài chính',
    nameEn: 'Finance & Accounting',
    keywords: /(tài chính|thu chi|dòng tiền|ngân sách|hóa đơn|công nợ|finance|cashflow|billing|ledger)/i,
    layoutArchetype: 'operations_command',
    defaultProductName: 'FinLedger VN',
    marketVi: 'Theo dõi dòng tiền, ngân sách & công nợ doanh nghiệp.',
    targetAudienceVi: 'Chủ doanh nghiệp, kế toán trưởng và phòng tài chính.',
    businessModelVi: 'Thuê bao SaaS bảo mật theo tổ chức.',
    userNeedsVi: ['Nhìn rõ dòng tiền vào/ra', 'Cảnh báo vượt ngân sách', 'Xuất sổ thu chi chuẩn'],
    userBehaviorsVi: ['Ghi phiếu thu/chi', 'Đối chiếu theo tháng', 'Lọc khoản chưa thanh toán'],
    workflowsVi: ['Ghi nhận chứng từ → Phê duyệt → Khớp dòng tiền → Báo cáo P&L'],
    featuresVi: ['Sổ thu chi', 'Ngân sách phòng ban', 'Công nợ phải thu/trả', 'Biểu đồ dòng tiền'],
    integrationsRecommended: ['Supabase Postgres + Audit Log', 'Xuất CSV an toàn'],
    entities: [
      { id: 'entries', tableName: 'entries', labelVi: 'Chứng từ', labelEn: 'Entries', fields: [{ name: 'memo', type: 'text', labelVi: 'Diễn giải', labelEn: 'Memo' }, { name: 'amount', type: 'currency', labelVi: 'Số tiền', labelEn: 'Amount' }, { name: 'kind', type: 'status', labelVi: 'Loại', labelEn: 'Type' }] },
    ],
    brand: BASE_OPS_BRAND('#166534', '#4ADE80', 'Manrope', 'Public Sans', 'Minh bạch dòng tiền, kiểm soát chi phí từng đồng.', 'Cashflow, budgets, and audit-ready ledgers.'),
  },
  {
    id: 'project_management',
    nameVi: 'Quản lý dự án',
    nameEn: 'Project Management',
    keywords: /(quản lý dự án|công việc|task|kanban|sprint|roadmap|tiến độ|project management)/i,
    layoutArchetype: 'kanban_workspace',
    defaultProductName: 'FlowSprint VN',
    marketVi: 'Quản lý tiến độ dự án, công việc và phân bổ nguồn lực.',
    targetAudienceVi: 'PM, trưởng nhóm kỹ thuật và thành viên thực thi.',
    businessModelVi: 'Thuê bao theo nhóm hoặc không gian làm việc.',
    userNeedsVi: ['Thấy rõ việc quá hạn & điểm nghẽn', 'Giao việc có hạn rõ ràng', 'Báo cáo tiến độ tuần'],
    userBehaviorsVi: ['Cập nhật trạng thái việc', 'Lọc theo người phụ trách', 'Xem mốc bàn giao'],
    workflowsVi: ['Lập mốc → Tạo việc → Thực thi → Nghiệm thu → Đóng sprint'],
    featuresVi: ['Danh sách dự án & mốc', 'Bảng công việc', 'Theo dõi tải nhóm', 'Báo cáo tiến độ'],
    integrationsRecommended: ['Supabase Postgres', 'Webhook GitHub'],
    entities: [
      { id: 'tasks', tableName: 'tasks', labelVi: 'Công việc', labelEn: 'Tasks', fields: [{ name: 'title', type: 'text', labelVi: 'Đầu việc', labelEn: 'Task' }, { name: 'assignee', type: 'text', labelVi: 'Phụ trách', labelEn: 'Assignee' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
    ],
    brand: BASE_OPS_BRAND('#0F766E', '#2DD4BF', 'Bricolage Grotesque', 'DM Sans', 'Tiến độ rõ ràng từ kế hoạch đến bàn giao.', 'Milestones, tasks, and delivery tracking.'),
  },
  {
    id: 'saas',
    nameVi: 'SaaS B2B/B2C',
    nameEn: 'SaaS Platform',
    keywords: /(saas|phần mềm|thuê bao|subscription|nền tảng số|platform|b2b|b2c)/i,
    layoutArchetype: 'operations_command',
    defaultProductName: 'CloudPulse SaaS',
    marketVi: 'Nền tảng phần mềm dịch vụ đa khách hàng (multi-tenant).',
    targetAudienceVi: 'Khách hàng thuê bao, đội sản phẩm và vận hành.',
    businessModelVi: 'Gói miễn phí giới hạn + gói trả phí theo tháng/năm.',
    userNeedsVi: ['Đăng ký & phân quyền tenant', 'Theo dõi hạn mức sử dụng', 'Hỗ trợ nhanh trong app'],
    userBehaviorsVi: ['Xem bảng giá', 'Quản lý thành viên', 'Xuất báo cáo sử dụng'],
    workflowsVi: ['Đăng ký → Thiết lập workspace → Mời thành viên → Sử dụng → Gia hạn'],
    featuresVi: ['Quản trị workspace & RBAC', 'Theo dõi quota & gói', 'Nhật ký hoạt động', 'Báo cáo tăng trưởng'],
    integrationsRecommended: ['Supabase Auth + RLS', 'Vercel Production'],
    entities: [
      { id: 'workspaces', tableName: 'workspaces', labelVi: 'Workspace', labelEn: 'Workspaces', fields: [{ name: 'name', type: 'text', labelVi: 'Tổ chức', labelEn: 'Org' }, { name: 'plan', type: 'status', labelVi: 'Gói', labelEn: 'Plan' }] },
    ],
    brand: BASE_OPS_BRAND('#2563EB', '#60A5FA', 'Plus Jakarta Sans', 'DM Sans', 'Nền tảng dịch vụ gọn nhẹ, sẵn sàng mở rộng.', 'Multi-tenant workspaces, RBAC, and usage analytics.'),
  },
  {
    id: 'retail_chain',
    nameVi: 'Quản lý chuỗi bán lẻ',
    nameEn: 'Retail Chain',
    keywords: /(chuỗi bán lẻ|chi nhánh|cửa hàng|tồn kho chuỗi|retail chain|pos|điểm bán)/i,
    layoutArchetype: 'operations_command',
    defaultProductName: 'ChainSight Retail',
    marketVi: 'Vận hành nhiều cửa hàng bán lẻ, luân chuyển tồn kho.',
    targetAudienceVi: 'Quản lý vùng, cửa hàng trưởng và kho trung tâm.',
    businessModelVi: 'Thuê bao theo số điểm bán hàng.',
    userNeedsVi: ['So sánh doanh thu theo chi nhánh', 'Luân chuyển hàng kịp thời', 'Cảnh báo hàng sắp hết'],
    userBehaviorsVi: ['Xem bảng xếp hạng chi nhánh', 'Tạo phiếu chuyển kho', 'Kiểm kê cuối ngày'],
    workflowsVi: ['Nhập kho tổng → Phân bổ chi nhánh → Bán lẻ → Kiểm kê → Báo cáo vùng'],
    featuresVi: ['Hiệu suất chi nhánh', 'Quản lý tồn kho tổng', 'Phiếu điều chuyển', 'Báo cáo doanh thu ngày'],
    integrationsRecommended: ['Supabase Postgres', 'Xuất CSV kiểm kê'],
    entities: [
      { id: 'branches', tableName: 'branches', labelVi: 'Chi nhánh', labelEn: 'Branches', fields: [{ name: 'name', type: 'text', labelVi: 'Chi nhánh', labelEn: 'Store' }, { name: 'revenue', type: 'currency', labelVi: 'Doanh thu', labelEn: 'Revenue' }] },
    ],
    brand: BASE_OPS_BRAND('#0F766E', '#34D399', 'Outfit', 'Plus Jakarta Sans', 'Kiểm soát doanh thu và tồn kho toàn chuỗi.', 'Multi-branch retail performance and transfers.'),
  },
  {
    id: 'custom',
    nameVi: 'Ứng dụng tùy chỉnh',
    nameEn: 'Custom Web App',
    keywords: /.*/i,
    layoutArchetype: 'operations_command',
    defaultProductName: 'StudioApp Custom',
    marketVi: 'Phạm vi nghiệp vụ tùy chỉnh theo đề bài của TIM.',
    targetAudienceVi: 'Người dùng cuối và đội vận hành dự án.',
    businessModelVi: 'Tùy chỉnh theo mục tiêu thương mại cụ thể.',
    userNeedsVi: ['Giao diện gọn dễ dùng', 'Quản lý dữ liệu tập trung', 'Phân quyền & báo cáo rõ ràng'],
    userBehaviorsVi: ['Tìm kiếm & lọc dữ liệu', 'Tạo/cập nhật bản ghi', 'Xuất báo cáo định kỳ'],
    workflowsVi: ['Tiếp nhận → Xử lý → Kiểm tra → Hoàn tất → Báo cáo'],
    featuresVi: ['Tổng quan KPI', 'Quản lý danh mục chính', 'Nhật ký hoạt động', 'Báo cáo & xuất CSV'],
    integrationsRecommended: ['Supabase Postgres + RLS', 'Vercel Preview'],
    entities: [
      { id: 'records', tableName: 'records', labelVi: 'Bản ghi', labelEn: 'Records', fields: [{ name: 'title', type: 'text', labelVi: 'Tiêu đề', labelEn: 'Title' }, { name: 'status', type: 'status', labelVi: 'Trạng thái', labelEn: 'Status' }] },
    ],
    brand: BASE_OPS_BRAND('#1E3A8A', '#60A5FA', 'Plus Jakarta Sans', 'DM Sans', 'Kiến trúc linh hoạt theo đúng ý tưởng sản phẩm.', 'Tailored full-stack application workspace.'),
  },
];

/**
 * Weighted contextual phrase rules so specific multi-branch retail / FMCG ideas
 * (e.g. "NOVA Retail 360: chuỗi cửa hàng và phân phối hàng tiêu dùng") NEVER get
 * hijacked by a generic keyword like "cửa hàng" matching `ecommerce`.
 */
const WEIGHTED_INDUSTRY_SIGNALS: Array<{ id: V400IndustryId; rules: Array<{ re: RegExp; weight: number; label: string }> }> = [
  {
    id: 'retail_chain',
    rules: [
      { re: /chuỗi\s+(cửa hàng|bán lẻ|siêu thị|điểm bán|phân phối)/i, weight: 9, label: 'chuỗi cửa hàng/bán lẻ' },
      { re: /retail\s*chain|multi[- ]?branch|chain\s*management/i, weight: 9, label: 'retail chain' },
      { re: /phân phối\s+hàng\s+tiêu\s+dùng|hàng\s+tiêu\s+dùng|fmcg/i, weight: 8, label: 'phân phối hàng tiêu dùng/FMCG' },
      { re: /nhiều\s+cửa\s+hàng|đa\s+chi\s+nhánh|theo\s+từng\s+chi\s+nhánh|chi\s+nhánh/i, weight: 6, label: 'đa chi nhánh' },
      { re: /điều\s+chuyển\s+(tồn\s+)?kho|nhập\s+xuất\s+hàng|nhà\s+cung\s+cấp/i, weight: 5, label: 'nhập xuất/điều chuyển/NCC' },
      { re: /công\s+nợ/i, weight: 4, label: 'công nợ' },
      { re: /\bretail\b|điểm\s+bán|\bpos\b/i, weight: 3, label: 'retail/POS' },
      { re: /tồn\s+kho|nhân\s+viên|phân\s+quyền/i, weight: 2, label: 'tồn kho/nhân sự/phân quyền' },
    ],
  },
  {
    id: 'ecommerce',
    rules: [
      { re: /thương\s+mại\s+điện\s+tử|e-?commerce/i, weight: 8, label: 'thương mại điện tử' },
      { re: /cà\s+phê|rang\s+xay|roastery|coffee|mộc\s*bean/i, weight: 8, label: 'cà phê/rang xay' },
      { re: /giỏ\s+hàng|cart|checkout|thanh\s+toán\s+online|cod/i, weight: 6, label: 'giỏ hàng/checkout' },
      { re: /mã\s+khuyến\s+mãi|khuyến\s+mãi|voucher|coupon/i, weight: 4, label: 'khuyến mãi' },
      { re: /bán\s+(hàng\s+)?trực\s+tuyến|gian\s+hàng\s+online|shop\s+online/i, weight: 6, label: 'bán hàng trực tuyến' },
      { re: /thực\s+phẩm|đơn\s+hàng/i, weight: 1, label: 'thực phẩm/đơn hàng' },
      { re: /cửa\s+hàng/i, weight: 1, label: 'cửa hàng (trọng số thấp)' },
    ],
  },
  {
    id: 'realestate',
    rules: [
      { re: /bất\s+động\s+sản|real\s*estate|property/i, weight: 9, label: 'bất động sản' },
      { re: /căn\s+hộ|chung\s+cư|nhà\s+phố|rổ\s+căn/i, weight: 7, label: 'căn hộ/dự án nhà ở' },
      { re: /tỷ\s+lệ\s+hấp\s+thụ|dự\s+án\s+nhà\s+ở|môi\s+giới/i, weight: 6, label: 'môi giới/hấp thụ' },
    ],
  },
  {
    id: 'education',
    rules: [
      { re: /khóa\s+học|giáo\s+dục|đào\s+tạo|academy|lms|edtech/i, weight: 9, label: 'giáo dục/khóa học' },
      { re: /học\s+viên|lịch\s+học|đăng\s+ký\s+học|giảng\s+viên|trung\s+tâm\s+đào\s+tạo/i, weight: 7, label: 'học viên/lịch học' },
    ],
  },
  {
    id: 'fnb',
    rules: [
      { re: /nhà\s+hàng|quán\s+ăn|f&b|trà\s+sữa|bistro|restaurant/i, weight: 9, label: 'F&B/nhà hàng' },
      { re: /thực\s+đơn|menu|đặt\s+bàn|bếp/i, weight: 5, label: 'thực đơn/bàn' },
    ],
  },
  {
    id: 'travel',
    rules: [
      { re: /du\s+lịch|lữ\s+hành|tour|khách\s+sạn|resort|đặt\s+phòng|hotel|travel/i, weight: 8, label: 'du lịch/khách sạn' },
    ],
  },
  {
    id: 'recruitment',
    rules: [
      { re: /tuyển\s+dụng|ứng\s+viên|việc\s+làm|hiring|recruitment|ats|job\s*board/i, weight: 8, label: 'tuyển dụng/ATS' },
    ],
  },
  {
    id: 'logistics',
    rules: [
      { re: /logistics|vận\s+tải|vận\s+đơn|điều\s+phối\s+xe|đội\s+xe|shipper|shipment/i, weight: 8, label: 'logistics/vận tải' },
      { re: /kho\s+bãi|warehouse|giao\s+hàng/i, weight: 3, label: 'kho bãi/giao hàng' },
    ],
  },
  {
    id: 'manufacturing',
    rules: [
      { re: /sản\s+xuất|nhà\s+máy|lệnh\s+sản\s+xuất|manufacturing|\bmes\b|\bbom\b|\boee\b/i, weight: 8, label: 'sản xuất/MES' },
    ],
  },
  {
    id: 'finance',
    rules: [
      { re: /tài\s+chính|dòng\s+tiền|thu\s+chi|ngân\s+sách|cashflow|ledger|kế\s+toán/i, weight: 7, label: 'tài chính/dòng tiền' },
      { re: /công\s+nợ|hóa\s+đơn/i, weight: 2, label: 'công nợ/hóa đơn' },
    ],
  },
  {
    id: 'crm',
    rules: [
      { re: /\bcrm\b|chăm\s+sóc\s+khách\s+hàng|khách\s+hàng\s+tiềm\s+năng|\blead\b|pipeline/i, weight: 8, label: 'CRM/lead' },
    ],
  },
  {
    id: 'erp',
    rules: [
      { re: /\berp\b|tài\s+nguyên\s+doanh\s+nghiệp|sổ\s+cái|kế\s+toán\s+kho/i, weight: 8, label: 'ERP' },
    ],
  },
  {
    id: 'marketplace',
    rules: [
      { re: /marketplace|sàn\s+giao\s+dịch|đa\s+người\s+bán/i, weight: 8, label: 'marketplace' },
    ],
  },
  {
    id: 'affiliate',
    rules: [
      { re: /affiliate|tiếp\s+thị\s+liên\s+kết|cộng\s+tác\s+viên|referral/i, weight: 8, label: 'affiliate' },
    ],
  },
  {
    id: 'professional_services',
    rules: [
      { re: /phòng\s+khám|thú\s+y|nha\s+khoa|bệnh\s+viện|\bclinic\b|\bveterinary\b|\bvetcare\b/i, weight: 10, label: 'phòng khám/thú y' },
      { re: /tiêm\s+chủng|khám\s+bệnh|đơn\s+thuốc|bác\s+sĩ|thú\s+cưng|chủ\s+nuôi/i, weight: 8, label: 'nghiệp vụ y tế/thú y' },
      { re: /luật|tư\s+vấn|đặt\s+lịch\s+tư\s+vấn|agency/i, weight: 7, label: 'dịch vụ chuyên nghiệp' },
    ],
  },
  {
    id: 'media',
    rules: [
      { re: /truyền\s+thông|báo\s+chí|tạp\s+chí|tin\s+tức|podcast|blog|\bcms\b/i, weight: 7, label: 'media/CMS' },
    ],
  },
  {
    id: 'project_management',
    rules: [
      { re: /quản\s+lý\s+dự\s+án|kanban|sprint|roadmap|công\s+việc/i, weight: 7, label: 'quản lý dự án' },
    ],
  },
  {
    id: 'saas',
    rules: [
      { re: /\bsaas\b|thuê\s+bao|subscription|multi[- ]?tenant/i, weight: 6, label: 'SaaS' },
    ],
  },
  {
    id: 'enterprise_admin',
    rules: [
      { re: /quản\s+trị\s+doanh\s+nghiệp|nội\s+bộ|phê\s+duyệt|hành\s+chính|intranet/i, weight: 6, label: 'quản trị nội bộ' },
    ],
  },
];

export interface IndustryClassificationResult {
  profile: V400IndustryProfileDef;
  confidence: number;
  candidates: Array<{ id: V400IndustryId; score: number; matchedKeywords: string[] }>;
}

export function classifyV400Industry(idea: string, explicitId?: V400IndustryId | null): IndustryClassificationResult {
  if (explicitId) {
    const found = V400_INDUSTRY_PROFILES_20.find((p) => p.id === explicitId);
    if (found) {
      return {
        profile: found,
        confidence: 1,
        candidates: [{ id: found.id, score: 100, matchedKeywords: ['explicit_user_selection'] }],
      };
    }
  }
  const clean = String(idea || '').trim();
  const scored: Array<{ id: V400IndustryId; score: number; matchedKeywords: string[] }> = [];

  for (const entry of WEIGHTED_INDUSTRY_SIGNALS) {
    let score = 0;
    const matchedKeywords: string[] = [];
    for (const rule of entry.rules) {
      if (rule.re.test(clean)) {
        score += rule.weight;
        matchedKeywords.push(rule.label);
      }
    }
    if (score > 0) scored.push({ id: entry.id, score, matchedKeywords });
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) {
    const fallback = V400_INDUSTRY_PROFILES_20.find((p) => p.id === 'custom')!;
    return { profile: fallback, confidence: 0.25, candidates: [{ id: 'custom', score: 1, matchedKeywords: ['fallback_default'] }] };
  }

  const top = scored[0];
  const second = scored[1]?.score || 0;
  const marginBonus = top.score > second ? Math.min(0.25, (top.score - second) / 20) : 0;
  const strength = Math.min(0.74, top.score / 18);
  const confidence = Number(Math.min(0.99, Math.max(0.35, strength + marginBonus)).toFixed(2));
  const profile = V400_INDUSTRY_PROFILES_20.find((p) => p.id === top.id) || V400_INDUSTRY_PROFILES_20.find((p) => p.id === 'custom')!;
  return { profile, confidence, candidates: scored.slice(0, 5) };
}

export function detectV400Industry(idea: string, explicitId?: V400IndustryId | null): V400IndustryProfileDef {
  return classifyV400Industry(idea, explicitId).profile;
}

/**
 * Extracts explicit user-requested brand/product names (e.g. "NOVA Retail 360")
 * without ever polluting custom projects with Customer Zero names.
 */
export function extractBrandNameFromIdea(idea: string): { name: string | null; source: 'user_explicit' | 'custom_extracted' | null } {
  const text = String(idea || '').trim();
  if (!text) return { name: null, source: null };

  const patterns: RegExp[] = [
    /(?:thương hiệu|tên thương hiệu|tên sản phẩm|tên ứng dụng|tên app|brand(?:\s+name)?|gọi là)\s*[:\-–—]?\s*["“”']?([A-Za-z0-9À-ỹ][A-Za-z0-9À-ỹ\s._-]{1,42}?)(?=["“”']?(?:[.,;:\n]|$|\s+(?:quản lý|ứng dụng|web|app|cho|tại|giúp|với|và|là|hỗ trợ|gồm)))/i,
    /["“”]([A-ZÀ-Ỹ][A-Za-z0-9À-ỹ\s._-]{2,40})["“”]/,
    /^\s*([A-Z][A-Za-z0-9À-ỹ]{1,24}(?:\s+[A-Z0-9][A-Za-z0-9À-ỹ.-]*){0,3})\s*[:\-–—]\s+/,
    /\b([A-Z]{2,}(?:\s+[A-Z][A-Za-z0-9]+){1,2}(?:\s+\d{2,4})?)\b/,
  ];

  for (let i = 0; i < patterns.length; i++) {
    const m = text.match(patterns[i]);
    const raw = m?.[1]?.trim().replace(/[:.,;—–-]+$/, '').trim();
    if (!raw || raw.length < 2 || raw.length > 48) continue;
    // Skip generic Vietnamese/English prompt openings
    if (/^(Tạo|Xây dựng|Làm|Thiết kế|Web App|App|Ứng dụng|Hệ thống|Nền tảng|Một|Build|Create)$/i.test(raw)) continue;
    return { name: raw, source: i === 0 || i === 1 ? 'user_explicit' : 'custom_extracted' };
  }
  return { name: null, source: null };
}

export function extractCapabilitiesFromIdea(idea: string, industryId: V400IndustryId): string[] {
  const s = String(idea || '').toLowerCase();
  const caps = new Set<string>();
  const checks: Array<[string, RegExp]> = [
    ['multi_branch', /nhiều\s+cửa\s+hàng|chi\s+nhánh|chuỗi\s+cửa\s+hàng|đa\s+chi\s+nhánh|branch/i],
    ['suppliers', /nhà\s+cung\s+cấp|supplier|vendor/i],
    ['products', /sản\s+phẩm|hàng\s+tiêu\s+dùng|hàng\s+hóa|sku|product/i],
    ['inventory', /tồn\s+kho|kiểm\s+kê|kho\s+hàng|inventory|stock/i],
    ['stock_movements', /nhập\s+xuất|điều\s+chuyển|chuyển\s+kho|nhập\s+kho|xuất\s+kho|transfer/i],
    ['orders', /đơn\s+hàng|order/i],
    ['debts', /công\s+nợ|phải\s+thu|phải\s+trả|debt/i],
    ['customers', /khách\s+hàng|customer/i],
    ['staff', /nhân\s+viên|nhân\s+sự|staff/i],
    ['rbac', /phân\s+quyền|vai\s+trò|rbac|permission/i],
    ['branch_reports', /báo\s+cáo.*chi\s+nhánh|doanh\s+thu.*chi\s+nhánh|báo\s+cáo\s+doanh\s+thu|report/i],
    ['bilingual_vi_en', /tiếng\s+việt.*tiếng\s+anh|vi.*en|bilingual|song\s+ngữ/i],
    ['dark_mode', /sáng\s*tối|light\s*\/?\s*dark|dark\s*mode/i],
    ['cart_checkout', /giỏ\s+hàng|cart|checkout|khuyến\s+mãi/i],
    ['courses_enroll', /khóa\s+học|học\s+viên|lịch\s+học|đăng\s+ký/i],
    ['property_units', /căn\s+hộ|bất\s+động\s+sản|dự\s+án/i],
  ];
  for (const [key, re] of checks) {
    if (re.test(s)) caps.add(key);
  }
  if (caps.size === 0) {
    if (industryId === 'retail_chain') {
      ['multi_branch', 'suppliers', 'products', 'inventory', 'stock_movements', 'orders', 'debts', 'customers', 'staff', 'rbac', 'branch_reports'].forEach((c) => caps.add(c));
    } else if (industryId === 'ecommerce') {
      ['products', 'cart_checkout', 'orders', 'inventory', 'customers'].forEach((c) => caps.add(c));
    } else if (industryId === 'education') {
      ['courses_enroll'].forEach((c) => caps.add(c));
    } else if (industryId === 'realestate') {
      ['property_units', 'customers'].forEach((c) => caps.add(c));
    } else {
      caps.add('core_crud');
    }
  }
  return Array.from(caps);
}

const CAPABILITY_TRACE_SPECS: Record<string, {
  labelVi: string;
  screenVi: string;
  uiComponent: string;
  entityTable: string;
  apiEndpoint: string;
  businessRuleVi: string;
  roleAccess: string;
  testCoverageRef: string;
}> = {
  multi_branch: { labelVi: 'Quản lý nhiều cửa hàng / chi nhánh', screenVi: 'Chi nhánh', uiComponent: 'renderBranches()', entityTable: 'branches', apiEndpoint: 'POST /api/retail/branches', businessRuleVi: 'Tạo chi nhánh mới tự khởi tạo tồn kho cho toàn bộ SKU.', roleAccess: 'owner', testCoverageRef: 'tests/app.test.mjs#addBranch' },
  suppliers: { labelVi: 'Quản lý nhà cung cấp', screenVi: 'Nhà cung cấp', uiComponent: 'renderSuppliers()', entityTable: 'suppliers', apiEndpoint: 'GET /api/retail', businessRuleVi: 'Theo dõi lead time, SKU cung ứng và công nợ phải trả.', roleAccess: 'owner, branch_manager, warehouse', testCoverageRef: 'tests/app.test.mjs#suppliers' },
  products: { labelVi: 'Quản lý sản phẩm hàng tiêu dùng (SKU)', screenVi: 'Kho & SP', uiComponent: 'renderInventory()', entityTable: 'products', apiEndpoint: 'GET /api/retail', businessRuleVi: 'Hiển thị giá bán, định mức cảnh báo và tổng tồn toàn chuỗi.', roleAccess: 'all_roles', testCoverageRef: 'tests/app.test.mjs#products' },
  inventory: { labelVi: 'Theo dõi tồn kho theo từng chi nhánh', screenVi: 'Kho & SP', uiComponent: 'renderInventory()', entityTable: 'branch_inventory', apiEndpoint: 'GET /api/retail', businessRuleVi: 'Cảnh báo trực quan khi tồn kho dưới ngưỡng reorderPoint.', roleAccess: 'all_roles', testCoverageRef: 'tests/app.test.mjs#inventory' },
  stock_movements: { labelVi: 'Nhập xuất hàng & điều chuyển tồn kho', screenVi: 'Nhập/Xuất/Chuyển', uiComponent: 'renderMovements()', entityTable: 'stock_movements', apiEndpoint: 'POST /api/retail/movements', businessRuleVi: 'Trừ kho nguồn + cộng kho đích nguyên tử, chặn tồn kho âm.', roleAccess: 'owner, branch_manager, warehouse', testCoverageRef: 'tests/app.test.mjs#applyStockMovement' },
  orders: { labelVi: 'Quản lý đơn hàng theo chi nhánh', screenVi: 'Đơn hàng', uiComponent: 'renderOrders()', entityTable: 'orders', apiEndpoint: 'POST /api/retail/orders', businessRuleVi: 'Tạo đơn trừ tồn chi nhánh, cộng doanh thu và tùy chọn ghi nợ.', roleAccess: 'owner, branch_manager, cashier', testCoverageRef: 'tests/app.test.mjs#createBranchOrder' },
  debts: { labelVi: 'Quản lý công nợ phải thu / phải trả', screenVi: 'Công nợ', uiComponent: 'renderDebts()', entityTable: 'debts', apiEndpoint: 'POST /api/retail/debts/:id/pay', businessRuleVi: 'Thu/trả từng phần tự chuyển trạng thái open/partial/paid.', roleAccess: 'owner, branch_manager', testCoverageRef: 'tests/app.test.mjs#payDebt' },
  customers: { labelVi: 'Quản lý khách hàng & hạn mức nợ', screenVi: 'Khách hàng', uiComponent: 'renderCustomers()', entityTable: 'customers', apiEndpoint: 'GET /api/retail', businessRuleVi: 'Phân nhóm B2B Sỉ / Key Account / VIP và theo dõi số đơn.', roleAccess: 'owner, branch_manager, cashier', testCoverageRef: 'tests/app.test.mjs#customers' },
  staff: { labelVi: 'Quản lý nhân viên theo chi nhánh', screenVi: 'Nhân sự & RBAC', uiComponent: 'renderStaff()', entityTable: 'staff', apiEndpoint: 'GET /api/retail', businessRuleVi: 'Gán nhân viên vào chi nhánh phụ trách và vai trò tương ứng.', roleAccess: 'owner', testCoverageRef: 'tests/app.test.mjs#staff' },
  rbac: { labelVi: 'Phân quyền vai trò (RBAC)', screenVi: 'Nhân sự & RBAC + Role Switcher', uiComponent: '#role-select', entityTable: 'staff', apiEndpoint: 'db/AUTH_RBAC.md', businessRuleVi: 'Thu ngân bị khóa điều chuyển kho & công nợ; chỉ Chủ chuỗi tạo chi nhánh.', roleAccess: 'owner (config)', testCoverageRef: 'db/AUTH_RBAC.md + UI role gate' },
  branch_reports: { labelVi: 'Báo cáo doanh thu theo từng chi nhánh', screenVi: 'Tổng quan & Báo cáo', uiComponent: 'renderReports() + renderBarChart()', entityTable: 'branches', apiEndpoint: 'GET /api/reports/retail.csv', businessRuleVi: 'Biểu đồ SVG so sánh chi nhánh + xuất CSV chống formula injection.', roleAccess: 'owner, branch_manager', testCoverageRef: 'tests/app.test.mjs#buildBranchReportCsv' },
  bilingual_vi_en: { labelVi: 'Hỗ trợ song ngữ Việt / Anh', screenVi: 'Topbar', uiComponent: '#lang-btn', entityTable: 'ui_state', apiEndpoint: 'client', businessRuleVi: 'Chuyển đổi tức thì toàn bộ nhãn điều hướng và thao tác VI ↔ EN.', roleAccess: 'all_roles', testCoverageRef: 'Playwright VI/EN check' },
  dark_mode: { labelVi: 'Chế độ sáng / tối (Light/Dark)', screenVi: 'Topbar', uiComponent: '#theme-btn', entityTable: 'ui_state', apiEndpoint: 'public/styles.css', businessRuleVi: 'Token màu riêng cho sáng và tối đạt tương phản chuẩn.', roleAccess: 'all_roles', testCoverageRef: 'Signature Gate brand_ui' },
  cart_checkout: { labelVi: 'Giỏ hàng, mã khuyến mãi & COD', screenVi: 'Cửa hàng & Giỏ', uiComponent: 'renderCart()', entityTable: 'orders', apiEndpoint: 'POST /api/orders', businessRuleVi: 'Áp mã giảm giá và trừ tồn kho ngay khi đặt đơn.', roleAccess: 'customer/operator', testCoverageRef: 'tests/app.test.mjs#orders' },
  courses_enroll: { labelVi: 'Tìm khóa học & đăng ký giữ chỗ', screenVi: 'Khám phá & Đăng ký', uiComponent: 'renderEnroll()', entityTable: 'enrollments', apiEndpoint: 'POST /api/enroll', businessRuleVi: 'Ghi danh trừ sĩ số seatsLeft đúng 1 chỗ.', roleAccess: 'student/admin', testCoverageRef: 'tests/app.test.mjs#enroll' },
  property_units: { labelVi: 'Dự án & rổ căn hộ BĐS', screenVi: 'Dự án & Căn hộ', uiComponent: 'renderUnits()', entityTable: 'units', apiEndpoint: 'PATCH /api/units/:id', businessRuleVi: 'Đổi trạng thái rổ căn và cập nhật tỷ lệ hấp thụ.', roleAccess: 'owner/operator', testCoverageRef: 'tests/app.test.mjs#units' },
  core_crud: { labelVi: 'Quản lý danh mục & báo cáo cơ bản', screenVi: 'Tổng quan', uiComponent: 'render()', entityTable: 'records', apiEndpoint: 'POST /api/records', businessRuleVi: 'CRUD cơ bản có kiểm tra hợp lệ dữ liệu.', roleAccess: 'owner/operator', testCoverageRef: 'tests/app.test.mjs#addRecord' },
};

export function buildRequirementTraceabilityMatrix(
  capabilities: string[],
  industryId: V400IndustryId,
  source: 'original_idea' | 'ai_extracted' = 'original_idea'
): V400RequirementTraceItem[] {
  const retailImplemented = new Set([
    'multi_branch', 'suppliers', 'products', 'inventory', 'stock_movements',
    'orders', 'debts', 'customers', 'staff', 'rbac', 'branch_reports',
    'bilingual_vi_en', 'dark_mode',
  ]);
  const ecomImplemented = new Set(['products', 'inventory', 'orders', 'customers', 'cart_checkout', 'bilingual_vi_en', 'dark_mode']);
  const eduImplemented = new Set(['courses_enroll', 'bilingual_vi_en', 'dark_mode']);
  const reImplemented = new Set(['property_units', 'customers', 'bilingual_vi_en', 'dark_mode']);

  const genericImplemented = new Set([
    'core_crud', 'customers', 'staff', 'rbac', 'branch_reports',
    'bilingual_vi_en', 'dark_mode', 'products', 'inventory', 'orders',
  ]);

  return capabilities.map((cap, idx) => {
    const def = CAPABILITY_TRACE_SPECS[cap] || CAPABILITY_TRACE_SPECS.core_crud;
    let status: 'implemented' | 'partial' | 'missing' = 'missing';
    if (industryId === 'retail_chain') status = retailImplemented.has(cap) ? 'implemented' : 'partial';
    else if (industryId === 'ecommerce' || industryId === 'fnb' || industryId === 'marketplace') status = ecomImplemented.has(cap) ? 'implemented' : 'partial';
    else if (industryId === 'education') status = eduImplemented.has(cap) ? 'implemented' : 'partial';
    else if (industryId === 'realestate') status = reImplemented.has(cap) ? 'implemented' : 'partial';
    else status = genericImplemented.has(cap) ? 'implemented' : 'partial';

    return {
      id: `REQ-${String(idx + 1).padStart(2, '0')}`,
      capabilityKey: cap,
      requirementVi: def.labelVi,
      source,
      screenVi: def.screenVi,
      uiComponent: def.uiComponent,
      entityTable: def.entityTable,
      apiEndpoint: def.apiEndpoint,
      businessRuleVi: def.businessRuleVi,
      roleAccess: def.roleAccess,
      testCoverageRef: def.testCoverageRef,
      status,
    };
  });
}

// A narrow, read-only CV intent; explicit non-custom industries retain priority.
export function isPersonalPortfolioIdea(idea: string): boolean {
  const text = idea.normalize('NFC');
  return /(?:\bcv\b|résumé|\bresume\b|curriculum vitae|hồ sơ cá nhân|portfolio cá nhân|personal portfolio|personal website)/iu.test(text)
    && !/applicants|recruitment|job board|candidate tracking|hồ sơ ứng viên|tuyển dụng|quản lý ứng viên/iu.test(text);
}

export function isCoffeeIdea(idea: string): boolean {
  return /cà\s*phê|ca\s*phe|coffee|roast(?:ery|ing)?|espresso|arabica|robusta|\bcafe\b|café/i.test(idea.normalize('NFC'));
}

export function analyzeIdeaToSpec(params: {
  idea: string;
  explicitIndustryId?: V400IndustryId | null;
  productNameOverride?: string | null;
  isCustomerZeroPreset?: boolean;
  env?: NodeJS.ProcessEnv;
  now?: Date;
}): V400ProductSpecification {
  const idea = String(params.idea || '').trim();
  const classification = classifyV400Industry(idea, params.explicitIndustryId);
  const personal = (!params.explicitIndustryId || params.explicitIndustryId === 'custom') && isPersonalPortfolioIdea(idea);
  const foodDiscovery = !personal && classification.profile.id === 'fnb' && !isCoffeeIdea(idea);
  const profile: V400IndustryProfileDef = personal ? {
    ...classification.profile,
    id: 'custom',
    nameVi: 'Hồ sơ cá nhân',
    nameEn: 'Personal portfolio',
    layoutArchetype: 'personal_portfolio',
    defaultProductName: 'Personal Portfolio',
    marketVi: 'Hồ sơ chuyên nghiệp công khai do chủ sở hữu duyệt.',
    targetAudienceVi: 'Nhà tuyển dụng, khách hàng và đối tác.',
    businessModelVi: 'Giới thiệu năng lực; không thu phí, không quản lý ứng viên.',
    userNeedsVi: ['Xem kinh nghiệm, kỹ năng và dự án', 'In hồ sơ một trang'],
    userBehaviorsVi: ['Đọc trên điện thoại hoặc máy tính', 'Chọn ngôn ngữ và in hồ sơ'],
    workflowsVi: ['Xem hồ sơ → chọn ngôn ngữ → in hoặc lưu PDF'],
    featuresVi: ['Giới thiệu cá nhân', 'Kinh nghiệm', 'Kỹ năng', 'Dự án tiêu biểu', 'In hoặc lưu PDF một trang', 'Chuyển ngôn ngữ VI/EN'],
    integrationsRecommended: [],
    entities: [],
    brand: BASE_OPS_BRAND('#705927', '#E8C77D', 'Georgia', 'Arial', 'Hồ sơ chuyên nghiệp', 'Professional portfolio', '#F1F3F6', '#FFFFFF', '#0B172A', '#14253B', 8),
  } : foodDiscovery ? {
    ...classification.profile,
    nameVi: 'Khám phá món ăn', nameEn: 'Food discovery', layoutArchetype: 'food_discovery',
    defaultProductName: 'Food Discovery',
    marketVi: 'Bản minh họa khám phá thực đơn; không cung cấp địa điểm hoặc giao dịch thật.',
    targetAudienceVi: 'Thực khách muốn khám phá món ăn theo sở thích.',
    businessModelVi: 'Trải nghiệm minh họa chỉ đọc, chưa hỗ trợ đặt món hoặc thanh toán.',
    userNeedsVi: ['Xem và lọc món ăn', 'Gợi ý món theo nhóm', 'Đọc mô tả món'],
    userBehaviorsVi: ['Chọn nhóm món và tìm kiếm', 'Xem gợi ý trên điện thoại'],
    workflowsVi: ['Chọn nhóm → tìm kiếm → xem món → nhận gợi ý khác'],
    featuresVi: ['Thực đơn minh họa', 'Lọc và tìm kiếm món', 'Gợi ý món', 'Chi tiết món', 'Giao diện VI/EN', 'Giao diện sáng/tối'],
    integrationsRecommended: [], entities: [],
    brand: BASE_OPS_BRAND('#9A3412', '#FDBA74', 'Georgia', 'Arial', 'Hôm nay ăn gì?', 'What sounds good today?', '#FFF8EF', '#FFFFFF', '#17110C', '#272018', 18),
  } : classification.profile;
  const id = `spec-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  // Brand resolution priority:
  // 1. Explicit override (preset or UI override)
  // 2. Extracted brand from the user's idea (e.g. "NOVA Retail 360")
  // 3. Neutral industry generic name (NEVER Customer Zero preset name like MộcBean Roastery!)
  let productName = '';
  let brandSource: V400ProductSpecification['brandSource'] = 'industry_generic';
  const override = params.productNameOverride?.trim();
  if (override) {
    productName = override;
    brandSource = params.isCustomerZeroPreset ? 'customer_zero_preset' : 'user_explicit';
  } else {
    const extracted = extractBrandNameFromIdea(idea);
    if (extracted.name) {
      productName = extracted.name;
      brandSource = extracted.source || 'custom_extracted';
    } else {
      const generic = personal || foodDiscovery ? profile.defaultProductName : GENERIC_INDUSTRY_NAMES[profile.id] || 'CustomApp Studio';
      productName = V400_CUSTOMER_ZERO_RESERVED_NAMES.has(generic.toLowerCase())
        ? `${profile.nameEn} Studio`
        : generic;
      brandSource = 'industry_generic';
    }
  }

  const deferredFoodCapabilities = foodDiscovery ? [
    ...(/đặt món|gọi món|đặt bàn|đơn hàng|đặt hàng|order|checkout|booking|reservation/i.test(idea) ? ['food_ordering'] : []),
    ...(/thanh toán|payment|payos|momo/i.test(idea) ? ['food_payment'] : []),
    ...(/tồn kho|quản lý bàn|chuyển bếp|inventory|pos|kitchen|table management/i.test(idea) ? ['food_operations'] : []),
    ...(/gần tôi|vị trí|bản đồ|nearby|location|map/i.test(idea) ? ['food_location'] : []),
  ] : [];
  const requiredCapabilities = personal ? ['portfolio_overview', 'portfolio_experience', 'portfolio_skills', 'portfolio_projects', 'portfolio_print', 'bilingual_vi_en', 'dark_mode']
    : foodDiscovery ? ['food_menu','food_search','food_suggestion','food_detail','bilingual_vi_en','dark_mode', ...deferredFoodCapabilities] : extractCapabilitiesFromIdea(idea, profile.id);
  const traceabilityMatrix = personal ? requiredCapabilities.map((cap, idx): V400RequirementTraceItem => ({
    id: `REQ-${String(idx + 1).padStart(2, '0')}`,
    capabilityKey: cap, requirementVi: profile.featuresVi[idx] || 'Giao diện sáng/tối', source: 'original_idea',
    screenVi: 'Hồ sơ cá nhân', uiComponent: cap === 'portfolio_print' ? '#print' : '#cv',
    entityTable: 'N/A', apiEndpoint: 'client', businessRuleVi: 'Dữ liệu minh họa chỉ đọc, không công bố nội dung cá nhân.',
    roleAccess: 'viewer', testCoverageRef: 'tests/app.test.mjs', status: 'implemented',
  })) : foodDiscovery ? requiredCapabilities.map((cap, idx): V400RequirementTraceItem => ({
    id: `REQ-${String(idx + 1).padStart(2, '0')}`, capabilityKey: cap,
    requirementVi: profile.featuresVi[idx] || ({food_ordering:'Đặt món hoặc đặt bàn',food_payment:'Thanh toán',food_operations:'Vận hành nhà hàng',food_location:'Vị trí và bản đồ'} as Record<string,string>)[cap] || cap,
    source:'original_idea', screenVi:'Khám phá món ăn', uiComponent: deferredFoodCapabilities.includes(cap) ? 'N/A' : '#food-menu',
    entityTable:'N/A', apiEndpoint:'client', businessRuleVi: deferredFoodCapabilities.includes(cap) ? 'Chưa triển khai; không giao dịch hoặc thu thập vị trí.' : 'Dữ liệu minh họa chỉ đọc.',
    roleAccess:'viewer', testCoverageRef: deferredFoodCapabilities.includes(cap) ? 'N/A' : 'tests/app.test.mjs',
    status: deferredFoodCapabilities.includes(cap) ? 'missing' : 'implemented',
  })) : buildRequirementTraceabilityMatrix(requiredCapabilities, profile.id, 'original_idea');

  const clarifyingQuestionsVi: string[] = [];
  if (idea.length < 20) {
    clarifyingQuestionsVi.push('Bạn muốn ưu tiên chạy nội bộ trước hay mở cho khách hàng đăng ký công khai?');
  }
  if (/thanh toán|stripe|vnpay|momo|payment/i.test(idea)) {
    clarifyingQuestionsVi.push('Bạn muốn dùng môi trường sandbox hay cổng thanh toán thật (cần Owner phê duyệt riêng)?');
  }

  const entities = profile.id === 'retail_chain'
    ? [
        { id: 'branches', tableName: 'branches', labelVi: 'Chi nhánh', labelEn: 'Branches', fields: [{ name: 'name', type: 'text' as const, labelVi: 'Chi nhánh', labelEn: 'Branch' }, { name: 'city', type: 'text' as const, labelVi: 'Khu vực', labelEn: 'City' }, { name: 'revenue', type: 'currency' as const, labelVi: 'Doanh thu', labelEn: 'Revenue' }] },
        { id: 'suppliers', tableName: 'suppliers', labelVi: 'Nhà cung cấp', labelEn: 'Suppliers', fields: [{ name: 'name', type: 'text' as const, labelVi: 'Nhà cung cấp', labelEn: 'Supplier' }, { name: 'payable', type: 'currency' as const, labelVi: 'Phải trả', labelEn: 'Payable' }] },
        { id: 'products', tableName: 'products', labelVi: 'Sản phẩm', labelEn: 'Products', fields: [{ name: 'sku', type: 'text' as const, labelVi: 'SKU', labelEn: 'SKU' }, { name: 'salePrice', type: 'currency' as const, labelVi: 'Giá bán', labelEn: 'Price' }] },
        { id: 'branch_inventory', tableName: 'branch_inventory', labelVi: 'Tồn kho chi nhánh', labelEn: 'Branch Inventory', fields: [{ name: 'branchId', type: 'text' as const, labelVi: 'Chi nhánh', labelEn: 'Branch' }, { name: 'qty', type: 'number' as const, labelVi: 'Tồn', labelEn: 'Qty' }] },
        { id: 'stock_movements', tableName: 'stock_movements', labelVi: 'Nhập/Xuất/Chuyển', labelEn: 'Stock Movements', fields: [{ name: 'type', type: 'status' as const, labelVi: 'Loại', labelEn: 'Type' }, { name: 'qty', type: 'number' as const, labelVi: 'SL', labelEn: 'Qty' }] },
        { id: 'orders', tableName: 'orders', labelVi: 'Đơn hàng', labelEn: 'Orders', fields: [{ name: 'branchId', type: 'text' as const, labelVi: 'Chi nhánh', labelEn: 'Branch' }, { name: 'total', type: 'currency' as const, labelVi: 'Tổng', labelEn: 'Total' }] },
        { id: 'debts', tableName: 'debts', labelVi: 'Công nợ', labelEn: 'Debts', fields: [{ name: 'kind', type: 'status' as const, labelVi: 'Loại', labelEn: 'Kind' }, { name: 'remainingAmount', type: 'currency' as const, labelVi: 'Còn lại', labelEn: 'Remaining' }] },
        { id: 'customers', tableName: 'customers', labelVi: 'Khách hàng', labelEn: 'Customers', fields: [{ name: 'name', type: 'text' as const, labelVi: 'Khách', labelEn: 'Customer' }, { name: 'debtLimit', type: 'currency' as const, labelVi: 'Hạn mức', labelEn: 'Limit' }] },
        { id: 'staff', tableName: 'staff', labelVi: 'Nhân viên & RBAC', labelEn: 'Staff & RBAC', fields: [{ name: 'name', type: 'text' as const, labelVi: 'Nhân viên', labelEn: 'Staff' }, { name: 'role', type: 'status' as const, labelVi: 'Vai trò', labelEn: 'Role' }] },
      ]
    : profile.entities.map((e) => ({ ...e, fields: [...e.fields] }));

  const featuresVi = profile.id === 'retail_chain'
    ? [
        'Quản lý đa chi nhánh & so sánh doanh thu',
        'Quản lý nhà cung cấp & công nợ phải trả',
        'Danh mục sản phẩm FMCG & ma trận tồn kho từng chi nhánh',
        'Phiếu nhập hàng, xuất kho & điều chuyển nội bộ nguyên tử',
        'Quản lý đơn hàng chi nhánh & ghi nợ tự động',
        'Sổ công nợ phải thu / phải trả & thu/trả từng phần',
        'Khách hàng, nhân viên & phân quyền vai trò RBAC',
        'Báo cáo doanh thu theo chi nhánh & xuất CSV an toàn',
      ]
    : [...profile.featuresVi];

  const aiExecution: V400AiExecutionMeta = {
    requested: false,
    status: 'not_requested',
    model: null,
    selectionSource: null,
    latencyMs: null,
    errorCode: null,
    fallbackReasonVi: null,
    remediationVi: null,
    tokensIn: null,
    tokensOut: null,
    executedAt: null,
  };

  return {
    id,
    idea: idea || `Tạo ứng dụng ${profile.nameVi}`,
    productName,
    brandSource,
    industryId: profile.id,
    industryNameVi: profile.nameVi,
    industryNameEn: profile.nameEn,
    industryConfidence: personal ? 0.95 : classification.confidence,
    industryCandidates: personal ? [{ id: 'custom', score: 100, matchedKeywords: ['personal_portfolio_intent'] }] : classification.candidates,
    requiredCapabilities,
    traceabilityMatrix,
    aiExecution,
    layoutArchetype: profile.layoutArchetype,
    marketVi: profile.marketVi,
    targetAudienceVi: profile.targetAudienceVi,
    userNeedsVi: [...profile.userNeedsVi],
    userBehaviorsVi: [...profile.userBehaviorsVi],
    businessModelVi: profile.businessModelVi,
    competitorNoteVi: 'Chưa kết nối công cụ khảo sát đối thủ trực tuyến — giữ ghi chú định tính cục bộ, không bịa số liệu thị trường.',
    marketResearchMode: 'heuristic_local',
    workflowsVi: [...profile.workflowsVi],
    entities,
    roles: personal ? [{ roleKey: 'viewer', labelVi: 'Người xem', permissionsVi: ['đọc hồ sơ và in'] }] : foodDiscovery ? [{roleKey:'viewer',labelVi:'Thực khách',permissionsVi:['xem và tìm món minh họa']}] : profile.id === 'retail_chain'
      ? [
          { roleKey: 'owner', labelVi: 'Chủ chuỗi', permissionsVi: ['toàn quyền', 'thêm chi nhánh', 'phê duyệt phát hành', 'xuất CSV'] },
          { roleKey: 'branch_manager', labelVi: 'Cửa hàng trưởng', permissionsVi: ['tạo đơn', 'điều chuyển kho', 'thu/trả công nợ', 'xem báo cáo'] },
          { roleKey: 'warehouse', labelVi: 'Thủ kho', permissionsVi: ['nhập kho', 'xuất kho', 'điều chuyển tồn kho'] },
          { roleKey: 'cashier', labelVi: 'Thu ngân', permissionsVi: ['tạo đơn bán lẻ', 'xem tồn kho'] },
        ]
      : [
          { roleKey: 'owner', labelVi: 'Chủ sở hữu', permissionsVi: ['toàn quyền quản trị', 'phê duyệt phát hành', 'xem báo cáo'] },
          { roleKey: 'operator', labelVi: 'Vận hành', permissionsVi: ['tạo/sửa dữ liệu nghiệp vụ', 'xử lý đơn/hồ sơ', 'xuất CSV'] },
          { roleKey: 'viewer', labelVi: 'Chỉ xem', permissionsVi: ['xem tổng quan', 'tìm kiếm', 'không chỉnh sửa'] },
        ],
    featuresVi,
    integrationsRecommended: [...profile.integrationsRecommended],
    estimatedMonthlyCostUsd: 0,
    costPlanVi: personal || foodDiscovery ? 'Không cần cơ sở dữ liệu, dịch vụ AI hoặc thanh toán cho bản xem trước tĩnh.' : 'Ưu tiên gói miễn phí: GitHub Free + Actions, Vercel Hobby, Supabase Free (DB chính), Neon Free (LAB độc lập).',
    acceptanceCriteriaVi: [
      `Đúng tên thương hiệu "${productName}" và đúng ngành "${profile.nameVi}".`,
      'Giao diện thuần tiếng Việt khi chọn VI (song ngữ VI/EN khi yêu cầu), hỗ trợ Light/Dark mode.',
      'Hoạt động ổn định trên desktop 1440px và mobile 390px, không tràn ngang.',
      foodDiscovery || personal ? 'Kiểm thử cú pháp, API chỉ đọc và bảo mật tĩnh; RLS không áp dụng nếu không có DB.' : 'Kiểm tra cú pháp, kiểm thử tự động, quét bảo mật tĩnh và kiểm tra RLS đạt 100%.',
      'Toàn bộ dữ liệu mẫu gắn nhãn DEMO rõ ràng, không chạm dự án hiện hữu.',
    ],
    clarifyingQuestionsVi,
    brand: { ...profile.brand },
    generationMode: 'template_fallback',
    createdAt: (params.now || new Date()).toISOString(),
  };
}

export const V400_CUSTOMER_ZERO_IDEAS = {
  A_REAL_ESTATE: {
    slot: 'A_REAL_ESTATE' as const,
    industryId: 'realestate' as V400IndustryId,
    productName: 'VietMarket Realty',
    idea: 'Tạo Web App quản lý thị trường bất động sản Việt Nam, quản lý dự án, căn hộ, khách hàng, giao dịch, biểu đồ thị trường và báo cáo quản trị.',
  },
  B_COFFEE_ECOMMERCE: {
    slot: 'B_COFFEE_ECOMMERCE' as const,
    industryId: 'ecommerce' as V400IndustryId,
    productName: 'MộcBean Roastery',
    idea: 'Tạo Web App bán cà phê và thực phẩm, quản lý sản phẩm, giỏ hàng, đơn hàng, tồn kho, khách hàng, chương trình khuyến mãi và báo cáo.',
  },
  C_EDUCATION: {
    slot: 'C_EDUCATION' as const,
    industryId: 'education' as V400IndustryId,
    productName: 'Lumia Academy',
    idea: 'Tạo Web App tìm kiếm khóa học, quản lý trung tâm đào tạo, học viên, lịch học, đăng ký khóa học và báo cáo.',
  },
  D_RETAIL_CHAIN: {
    slot: 'D_RETAIL_CHAIN' as const,
    industryId: 'retail_chain' as V400IndustryId,
    productName: 'NOVA Retail 360',
    idea: 'Tạo Web App quản lý chuỗi cửa hàng và phân phối hàng tiêu dùng tại Việt Nam, thương hiệu NOVA Retail 360. Quản lý nhiều cửa hàng, nhà cung cấp, sản phẩm, tồn kho, nhập xuất hàng, đơn hàng, công nợ, khách hàng, nhân viên, phân quyền và báo cáo doanh thu theo từng chi nhánh. Hỗ trợ tiếng Việt và tiếng Anh, chế độ sáng tối.',
  },
};

function sanitizeSecretText(msg: string, secret?: string): string {
  let clean = String(msg || '');
  if (secret && secret.length >= 6) clean = clean.replaceAll(secret, '[REDACTED]');
  clean = clean.replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]');
  return clean.slice(0, 260);
}

const GEMINI_SPEC_SCHEMA = {
  type: 'OBJECT',
  properties: {
    productName: { type: 'STRING' },
    industryId: { type: 'STRING' },
    targetAudienceVi: { type: 'STRING' },
    businessModelVi: { type: 'STRING' },
    taglineVi: { type: 'STRING' },
    userNeedsVi: { type: 'ARRAY', items: { type: 'STRING' } },
    workflowsVi: { type: 'ARRAY', items: { type: 'STRING' } },
    featuresVi: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['targetAudienceVi', 'businessModelVi', 'taglineVi', 'userNeedsVi', 'featuresVi'],
};

/**
 * Shared Real Gemini Provider Adapter — delegates to `aiGateway.ts`
 * `runGeminiGenerateContent` (same adapter verified by One-Time Setup on
 * `gemini-3.5-flash-lite`, zero hardcoded `gemini-helium`, zero paid upgrades).
 * Never reports `ai_provider` without a genuine validated JSON response.
 */
export async function enrichSpecWithGemini(
  base: V400ProductSpecification,
  env: NodeJS.ProcessEnv = process.env,
  options?: {
    timeoutMs?: number;
    confirmFallback?: boolean;
    geminiRunner?: typeof runGeminiGenerateContent;
  }
): Promise<V400ProductSpecification> {
  const startedAt = Date.now();
  const configuredModel = getConfiguredGeminiModel();
  const runner = options?.geminiRunner || runGeminiGenerateContent;
  const apiKey = env.GEMINI_API_KEY?.trim();

  if (!apiKey && !options?.geminiRunner) {
    const aiExecution: V400AiExecutionMeta = {
      requested: true,
      status: options?.confirmFallback ? 'fallback_confirmed' : 'fallback_blocked',
      model: configuredModel,
      selectionSource: null,
      latencyMs: Date.now() - startedAt,
      errorCode: 'NOT_CONFIGURED',
      fallbackReasonVi: 'GEMINI_API_KEY chưa được cấu hình trên máy chủ.',
      remediationVi: 'Thêm GEMINI_API_KEY vào biến môi trường server rồi thử lại (không cần nâng cấp gói trả phí).',
      tokensIn: null,
      tokensOut: null,
      executedAt: new Date().toISOString(),
    };
    return { ...base, generationMode: 'template_fallback', aiExecution };
  }

  try {
    const prompt = [
      'Bạn là Chuyên viên Phân tích Nghiệp vụ của TIM TECH HUB V4.0.1.',
      'Hãy trả về đặc tả sản phẩm đầy đủ bằng tiếng Việt thuần nhất (KHÔNG bịa số liệu thị trường/đối thủ).',
      `Ý tưởng gốc: ${base.idea}`,
      `Tên thương hiệu bắt buộc giữ nguyên: ${base.productName}`,
      `Ngành nghề đã phân loại: ${base.industryId} (${base.industryNameVi})`,
      `Các năng lực yêu cầu: ${(base.requiredCapabilities || []).join(', ')}`,
      'Chỉ trả về JSON hợp lệ theo schema yêu cầu.',
    ].join('\n');

    const result = await runner({
      model: configuredModel || undefined,
      prompt,
      system: 'Return strictly structured JSON matching the provided schema in concise Vietnamese. Never invent fake market numbers or rename explicit user brands.',
      responseJsonSchema: GEMINI_SPEC_SCHEMA,
      maxOutputTokens: 900,
      temperature: 0.2,
      timeoutMs: options?.timeoutMs ?? 15_000,
    });

    const rawText = String(result.text || '').trim();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new GatewayError({
        code: 'INVALID_RESPONSE',
        httpStatus: 200,
        message: 'Gemini không trả về JSON đặc tả hợp lệ.',
        remediation: 'Thử lại hoặc xác nhận dùng template fallback.',
        retryable: false,
      });
    }

    const parsed = JSON.parse(jsonMatch[0]) as {
      productName?: string;
      industryId?: string;
      targetAudienceVi?: string;
      businessModelVi?: string;
      taglineVi?: string;
      userNeedsVi?: string[];
      workflowsVi?: string[];
      featuresVi?: string[];
    };

    if (!parsed.targetAudienceVi || !Array.isArray(parsed.featuresVi) || parsed.featuresVi.length === 0) {
      throw new GatewayError({
        code: 'INVALID_RESPONSE',
        httpStatus: 200,
        message: 'Phản hồi JSON từ Gemini thiếu trường bắt buộc (targetAudienceVi / featuresVi).',
        remediation: 'Thử lại hoặc xác nhận chuyển sang template fallback.',
        retryable: false,
      });
    }

    // Protect explicit user brand & Customer Zero presets from AI renaming!
    const preserveBrand =
      base.brandSource === 'user_explicit' ||
      base.brandSource === 'customer_zero_preset' ||
      base.brandSource === 'custom_extracted';
    const nextProductName = preserveBrand
      ? base.productName
      : (typeof parsed.productName === 'string' &&
          parsed.productName.trim().length >= 2 &&
          !V400_CUSTOMER_ZERO_RESERVED_NAMES.has(parsed.productName.trim().toLowerCase())
          ? parsed.productName.trim()
          : base.productName);

    const aiExecution: V400AiExecutionMeta = {
      requested: true,
      status: 'success',
      model: result.model || configuredModel || 'gemini-auto',
      selectionSource: result.selectionSource || 'auto_discovery',
      latencyMs: typeof result.latencyMs === 'number' ? result.latencyMs : (Date.now() - startedAt),
      errorCode: null,
      fallbackReasonVi: null,
      remediationVi: null,
      tokensIn: result.inputTokens ?? null,
      tokensOut: result.outputTokens ?? null,
      executedAt: new Date().toISOString(),
    };

    return {
      ...base,
      productName: nextProductName,
      targetAudienceVi: String(parsed.targetAudienceVi).trim() || base.targetAudienceVi,
      businessModelVi: typeof parsed.businessModelVi === 'string' && parsed.businessModelVi.trim()
        ? parsed.businessModelVi.trim()
        : base.businessModelVi,
      userNeedsVi: Array.isArray(parsed.userNeedsVi) && parsed.userNeedsVi.length > 0
        ? parsed.userNeedsVi.map(String).slice(0, 6)
        : base.userNeedsVi,
      workflowsVi: Array.isArray(parsed.workflowsVi) && parsed.workflowsVi.length > 0
        ? parsed.workflowsVi.map(String).slice(0, 5)
        : base.workflowsVi,
      featuresVi: parsed.featuresVi.map(String).slice(0, 10),
      brand: {
        ...base.brand,
        taglineVi: typeof parsed.taglineVi === 'string' && parsed.taglineVi.trim()
          ? parsed.taglineVi.trim()
          : base.brand.taglineVi,
      },
      marketResearchMode: 'ai_enriched',
      generationMode: 'ai_provider',
      aiExecution,
    };
  } catch (err: unknown) {
    const isGw = err instanceof GatewayError;
    const errorCode = isGw ? err.code : 'AI_PROVIDER_ERROR';
    const rawMsg = isGw ? err.message : (err instanceof Error ? err.message : String(err));
    const remediation = isGw
      ? err.remediation
      : 'Kiểm tra trạng thái Gemini trong One-Time Setup hoặc xác nhận dùng template fallback.';
    const aiExecution: V400AiExecutionMeta = {
      requested: true,
      status: options?.confirmFallback ? 'fallback_confirmed' : 'fallback_blocked',
      model: configuredModel,
      selectionSource: configuredModel ? 'env_override' : 'auto_discovery',
      latencyMs: Date.now() - startedAt,
      errorCode,
      fallbackReasonVi: sanitizeSecretText(rawMsg, apiKey),
      remediationVi: sanitizeSecretText(remediation, apiKey),
      tokensIn: null,
      tokensOut: null,
      executedAt: new Date().toISOString(),
    };
    return {
      ...base,
      generationMode: 'template_fallback',
      aiExecution,
    };
  }
}

