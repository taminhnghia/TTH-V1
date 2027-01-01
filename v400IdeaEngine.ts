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
  V400EntitySpec,
  V400IndustryId,
  V400LayoutArchetype,
  V400ProductSpecification,
} from './src/types.ts';

export const V400_VERSION = '4.0.0';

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
    keywords: /(tư vấn|luật|kế toán|kiến trúc|agency|dịch vụ chuyên nghiệp|đặt lịch tư vấn|nha khoa|phòng khám)/i,
    layoutArchetype: 'edtech_discovery',
    defaultProductName: 'ConsultDesk VN',
    marketVi: 'Đặt lịch, quản lý hồ sơ khách & hợp đồng tư vấn.',
    targetAudienceVi: 'Chuyên gia tư vấn, phòng khám/văn phòng và khách hàng.',
    businessModelVi: 'Phí dịch vụ theo gói hoặc theo giờ tư vấn.',
    userNeedsVi: ['Đặt lịch không trùng giờ', 'Lưu lịch sử hồ sơ khách', 'Theo dõi hóa đơn dịch vụ'],
    userBehaviorsVi: ['Chọn chuyên gia & khung giờ', 'Cập nhật ghi chú ca tư vấn', 'Nhắc lịch hẹn'],
    workflowsVi: ['Đặt hẹn → Xác nhận → Thực hiện → Ghi chú kết quả → Thu phí'],
    featuresVi: ['Lịch hẹn chuyên gia', 'Hồ sơ khách hàng', 'Gói dịch vụ & báo giá', 'Báo cáo công suất'],
    integrationsRecommended: ['Supabase Postgres', 'Nhắc lịch email'],
    entities: [
      { id: 'appointments', tableName: 'appointments', labelVi: 'Lịch hẹn', labelEn: 'Appointments', fields: [{ name: 'client', type: 'text', labelVi: 'Khách hàng', labelEn: 'Client' }, { name: 'service', type: 'text', labelVi: 'Dịch vụ', labelEn: 'Service' }, { name: 'date', type: 'date', labelVi: 'Ngày hẹn', labelEn: 'Date' }] },
    ],
    brand: BASE_OPS_BRAND('#1E293B', '#94A3B8', 'Cormorant Garamond', 'Plus Jakarta Sans', 'Lịch hẹn chuẩn xác, hồ sơ bảo mật.', 'Client engagements, bookings, and billing.'),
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

export function detectV400Industry(idea: string, explicitId?: V400IndustryId | null): V400IndustryProfileDef {
  if (explicitId) {
    const found = V400_INDUSTRY_PROFILES_20.find((p) => p.id === explicitId);
    if (found) return found;
  }
  const clean = String(idea || '').trim();
  for (const p of V400_INDUSTRY_PROFILES_20) {
    if (p.id === 'custom') continue;
    if (p.keywords.test(clean)) return p;
  }
  return V400_INDUSTRY_PROFILES_20.find((p) => p.id === 'custom')!;
}

export function analyzeIdeaToSpec(params: {
  idea: string;
  explicitIndustryId?: V400IndustryId | null;
  productNameOverride?: string | null;
  env?: NodeJS.ProcessEnv;
  now?: Date;
}): V400ProductSpecification {
  const idea = String(params.idea || '').trim();
  const profile = detectV400Industry(idea, params.explicitIndustryId);
  const env = params.env || process.env;
  const hasAiKey = Boolean((env.GEMINI_API_KEY || '').trim());
  const id = `spec-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  const shortClean = params.productNameOverride?.trim() || profile.defaultProductName;
  const clarifyingQuestionsVi: string[] = [];
  if (idea.length < 20) {
    clarifyingQuestionsVi.push('Bạn muốn ưu tiên chạy nội bộ trước hay mở cho khách hàng đăng ký công khai?');
  }
  if (/thanh toán|stripe|vnpay|momo|payment/i.test(idea)) {
    clarifyingQuestionsVi.push('Bạn muốn dùng môi trường sandbox hay cổng thanh toán thật (cần Owner phê duyệt riêng)?');
  }

  return {
    id,
    idea: idea || `Tạo ứng dụng ${profile.nameVi}`,
    productName: shortClean,
    industryId: profile.id,
    industryNameVi: profile.nameVi,
    industryNameEn: profile.nameEn,
    layoutArchetype: profile.layoutArchetype,
    marketVi: profile.marketVi,
    targetAudienceVi: profile.targetAudienceVi,
    userNeedsVi: [...profile.userNeedsVi],
    userBehaviorsVi: [...profile.userBehaviorsVi],
    businessModelVi: profile.businessModelVi,
    competitorNoteVi: 'Chưa kết nối công cụ khảo sát đối thủ trực tuyến — giữ ghi chú định tính cục bộ, không bịa số liệu thị trường.',
    marketResearchMode: 'heuristic_local',
    workflowsVi: [...profile.workflowsVi],
    entities: profile.entities.map((e) => ({ ...e, fields: [...e.fields] })),
    roles: [
      { roleKey: 'owner', labelVi: 'Chủ sở hữu', permissionsVi: ['toàn quyền quản trị', 'phê duyệt phát hành', 'xem báo cáo'] },
      { roleKey: 'operator', labelVi: 'Vận hành', permissionsVi: ['tạo/sửa dữ liệu nghiệp vụ', 'xử lý đơn/hồ sơ', 'xuất CSV'] },
      { roleKey: 'viewer', labelVi: 'Chỉ xem', permissionsVi: ['xem tổng quan', 'tìm kiếm', 'không chỉnh sửa'] },
    ],
    featuresVi: [...profile.featuresVi],
    integrationsRecommended: [...profile.integrationsRecommended],
    estimatedMonthlyCostUsd: 0,
    costPlanVi: 'Ưu tiên gói miễn phí: GitHub Free + Actions, Vercel Hobby, Supabase Free (DB chính), Neon Free (LAB độc lập).',
    acceptanceCriteriaVi: [
      'Giao diện thuần tiếng Việt khi chọn VI, không trộn tiếng Anh vào nhãn người dùng.',
      'Hoạt động ổn định trên desktop 1440px và mobile 390px, không tràn ngang.',
      'Có trạng thái đang tải, rỗng, lỗi và hỗ trợ Light/Dark mode đầy đủ.',
      'Kiểm tra cú pháp, kiểm thử tự động, quét bảo mật tĩnh và kiểm tra RLS đạt 100%.',
      'Toàn bộ dữ liệu mẫu gắn nhãn DEMO rõ ràng, không chạm dự án hiện hữu.',
    ],
    clarifyingQuestionsVi,
    brand: { ...profile.brand },
    generationMode: hasAiKey ? 'template_fallback' : 'template_fallback',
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
};

/**
 * Optional, timeout-bounded AI enrichment using @google/genai (`gemini-helium`).
 * Strictly opt-in (`useAi: true`) to protect free-tier quota.
 * Never fabricates live market research metrics (`marketResearchMode` stays
 * `heuristic_local` unless external search grounding is configured).
 */
export async function enrichSpecWithGemini(
  base: V400ProductSpecification,
  env: NodeJS.ProcessEnv = process.env
): Promise<V400ProductSpecification> {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return { ...base, generationMode: 'template_fallback' };

  try {
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      'Bạn là Chuyên viên Phân tích Nghiệp vụ của TIM TECH HUB V4.0.',
      'Hãy làm giàu đặc tả sản phẩm bằng tiếng Việt thuần nhất (KHÔNG bịa số liệu thị trường/đối thủ).',
      `Ý tưởng: ${base.idea}`,
      `Ngành nghề: ${base.industryNameVi}`,
      'Trả về JSON duy nhất gồm các trường: targetAudienceVi (string), businessModelVi (string), taglineVi (string), userNeedsVi (string[3]), featuresVi (string[5]).',
    ].join('\n');

    const response = await Promise.race([
      ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), 12_000)),
    ]);

    const rawText = (response as { output?: Array<{ text?: string }>; outputs?: Array<{ text?: string }> }).outputs?.[0]?.text
      || (response as { output?: Array<{ text?: string }> }).output?.[0]?.text
      || '';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { ...base, generationMode: 'template_fallback' };
    const parsed = JSON.parse(jsonMatch[0]) as {
      targetAudienceVi?: string;
      businessModelVi?: string;
      taglineVi?: string;
      userNeedsVi?: string[];
      featuresVi?: string[];
    };

    return {
      ...base,
      targetAudienceVi: typeof parsed.targetAudienceVi === 'string' && parsed.targetAudienceVi.trim()
        ? parsed.targetAudienceVi.trim()
        : base.targetAudienceVi,
      businessModelVi: typeof parsed.businessModelVi === 'string' && parsed.businessModelVi.trim()
        ? parsed.businessModelVi.trim()
        : base.businessModelVi,
      userNeedsVi: Array.isArray(parsed.userNeedsVi) && parsed.userNeedsVi.length > 0
        ? parsed.userNeedsVi.map(String).slice(0, 5)
        : base.userNeedsVi,
      featuresVi: Array.isArray(parsed.featuresVi) && parsed.featuresVi.length > 0
        ? parsed.featuresVi.map(String).slice(0, 8)
        : base.featuresVi,
      brand: {
        ...base.brand,
        taglineVi: typeof parsed.taglineVi === 'string' && parsed.taglineVi.trim()
          ? parsed.taglineVi.trim()
          : base.brand.taglineVi,
      },
      marketResearchMode: 'ai_enriched',
      generationMode: 'ai_provider',
    };
  } catch {
    return { ...base, generationMode: 'template_fallback' };
  }
}

