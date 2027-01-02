# TIM TECH HUB V4.0.1 — IDEA FIDELITY & REAL IDEA-TO-APP ACCEPTANCE REPORT

- **Phiên bản**: `V4.0.1` (`SCHEMA_VERSION = '4.0.0'`, `V401_ENGINE_VERSION = '4.0.1'`)
- **Baseline Production**: `V4.0.0` (commit `4a60a074fd8b77cd17d978ec6c2fbae46ac0f7e8`, CI `53184985618 SUCCESS`)
- **Repository**: `https://github.com/taminhnghia/TTH-V1`
- **Production URL**: `https://tth-v1.vercel.app/` (chưa được push/deploy từ sandbox — xem mục Blockers)
- **Thời điểm nghiệm thu**: `2027-01-02`
- **Trạng thái nghiệm thu cục bộ (Sandbox)**: **PASS** (đã khắc phục triệt để lỗi P0, xác minh Gemini live + Playwright + 78 bài test tự động xanh)

---

## 1. Phân tích nguyên nhân gốc rễ sự cố P0 (NOVA Retail 360 → MộcBean Roastery)

Ở V4.0.0, hai phiên chạy Production cho ý tưởng **NOVA Retail 360** đều trả về **MộcBean Roastery** với `generationMode: template_fallback` dù DAG báo `100%`. Nguyên nhân gốc rễ:

1. **Regex first-match sai thứ tự** trong `detectV400Industry`: từ khóa *"cửa hàng"* bị khớp trước vào ngành `ecommerce` thay vì `retail_chain`.
2. **Ghi đè thương hiệu bằng tên mẫu Customer Zero**: `analyzeIdeaToSpec` fallback thẳng sang `profile.defaultProductName` (`MộcBean Roastery`) khi không có `productNameOverride`, không trích xuất tên thương hiệu từ ý tưởng người dùng.
3. **Gemini adapter lệch model**: mã cũ gọi cứng `gemini-helium` thay vì dùng adapter chung `runGeminiGenerateContent` có live model discovery trong `aiGateway.ts`.
4. **Thiếu generator riêng cho `retail_chain`**: mọi ngành bán lẻ đều rơi vào template `ecommerce` của `MộcBean Roastery`.
5. **Thiếu Idea Fidelity Gate & fallback gate**: DAG `100%` bị đồng nhất với *"sản phẩm đúng yêu cầu"*; khi Gemini lỗi hệ thống âm thầm fallback sang template mà không báo lỗi hay xin xác nhận.
6. **Worker chưa có lease bền vững**: thiếu giao thức claim/heartbeat/complete thực thi hàng đợi bền vững.

---

## 2. Các khắc phục cốt lõi đã triển khai trong V4.0.1

| Hạng mục | Tệp chính | Nội dung |
|---|---|---|
| Idea Intelligence Engine | `v400IdeaEngine.ts` | Phân loại ngành có trọng số `classifyV400Industry`, trích xuất thương hiệu `extractBrandNameFromIdea`, khóa tên Customer Zero (`V400_CUSTOMER_ZERO_RESERVED_NAMES`), xây dựng Ma trận truy vết yêu cầu (`buildRequirementTraceabilityMatrix`), nâng cấp `enrichSpecWithGemini` dùng `runGeminiGenerateContent` (`aiGateway.ts`) + `responseJsonSchema` + ẩn bí mật + cổng xác nhận `confirmFallback`. |
| Generator riêng `retail_chain` | `v400RetailChainGenerator.ts`, `v400UniversalGenerator.ts` | Sinh trọn bộ 11 tệp ứng dụng **NOVA Retail 360** độc lập hoàn toàn (0 byte chứa `MộcBean`/`mocbean`/`roastery`/`espresso`), DOM API an toàn (`createElement`/`textContent`), song ngữ VI/EN, Light/Dark, RBAC 4 vai trò (`owner`, `branch_manager`, `warehouse`, `cashier`), biểu đồ SVG doanh thu chi nhánh, nhập/xuất/chuyển kho nguyên tử, đơn hàng kèm công nợ, thanh toán công nợ, xuất CSV an toàn công thức. |
| Idea Fidelity Gate & 4 cờ trạng thái | `v400DurableFactory.ts`, `src/types.ts` | Đánh giá 9 tiêu chí khớp ý tưởng (`IDEA_MATCHED` / `PARTIAL_MATCH` / `IDEA_MISMATCH`), tách bạch 4 cờ: `DAG_COMPLETED`, `IDEA_MATCHED`, `QA_PASSED`, `RELEASE_READY`. Chặn phê duyệt (`422 IDEA_FIDELITY_NOT_MATCHED`) nếu chưa khớp ý tưởng. |
| Fallback Confirmation Gate & API | `server.ts`, `src/api.ts` | Trả `422 AI_FALLBACK_CONFIRMATION_REQUIRED` kèm `errorCode` thật khi Gemini lỗi và chưa xác nhận fallback. Bổ sung Customer Zero `D_RETAIL_CHAIN`, proxy Preview API đầy đủ cho `retail_chain`, và API worker `/api/v400/worker/{claim,heartbeat,complete}` bảo vệ bằng timing-safe `TTH_WORKER_TOKEN` Bearer hoặc RBAC privileged. |
| Durable Worker | `scripts/v400-worker.mjs`, `.github/workflows/tth-v400-worker.yml` | **SAFETY GATE ONLY**: dry-run chỉ đọc queue; live mode bị chặn cho tới khi có DAG executor thật. Không tuyên bố hoàn thành bằng heartbeat hoặc digest giả. |
| Factory Center V4.0.1 UI | `src/components/FactoryV400View.tsx` | Bổ sung lưới 4 Customer Zero, nút điền mẫu `NOVA Retail 360`, banner xác nhận fallback inline, Observability Strip V4.0.1 + 4 cờ tách biệt, bảng Idea Fidelity Gate 9 tiêu chí và Ma trận truy vết yêu cầu 13 mục trong tab chất lượng. |

---

## 3. Bằng chứng thực thi Gemini thật & cổng xác nhận Fallback

### 3.1. Gọi Live Gemini qua HTTP API (`POST /api/v400/analyze-idea` với `useAi: true`)
- **HTTP Status**: `200 OK`
- **Model**: `gemini-3.5-flash-lite` (`selectionSource: "auto_discovery"`)
- **Product Name**: `NOVA Retail 360` (`brandSource: "custom_extracted"`)
- **Industry**: `retail_chain` (`industryConfidence: 0.99`)
- **Generation Mode**: `ai_provider`
- **AI Status**: `success` (`errorCode: null`)
- **Latency**: `4601 ms`
- **Tokens**: `tokensIn: 235`, `tokensOut: 498`
- **Timestamp**: `2027-01-02T08:07:41.935Z`
- **Rò rỉ MộcBean**: `false`

### 3.2. Gọi trực tiếp `enrichSpecWithGemini` (`npx tsx`)
- **Model**: `gemini-3.5-flash-lite` (`auto_discovery`), `latencyMs: 1703`, `tokensIn: 263`, `tokensOut: 462`, `generationMode: "ai_provider"`, `marketResearchMode: "ai_enriched"`, `brandSource: "user_explicit"`, `featuresCount: 10`, `traceabilityCount: 13`, `hasMocBean: false`.

### 3.3. Kiểm chứng cổng chặn Fallback trung thực
- Trong một phiên trước đó khi upstream Gemini trả lỗi tạm thời `503` (`UPSTREAM_5XX`), hệ thống **không âm thầm fallback** mà trả về `422 AI_FALLBACK_CONFIRMATION_REQUIRED` với `aiExecution.status: "fallback_blocked"`, `errorCode: "UPSTREAM_5XX"`, kèm hướng dẫn khắc phục tiếng Việt và 0 rò rỉ secret.
- Ngoài ra, Test 56 xác minh đầy đủ các nhánh giả lập Gemini: `success`, `429`, `INVALID_RESPONSE`, `NOT_CONFIGURED`, redaction secret, và `confirmFallback`.

---

## 4. Kết quả kiểm thử tự động & bảo mật

| Hạng mục | Kết quả | Chi tiết |
|---|---|---|
| `compile_applet` (Vite build) | **PASS** | `Build succeeded` |
| `lint_applet` (`tsc --noEmit`) | **PASS** | 0 lỗi kiểu dữ liệu |
| Static security scan (`v400*.ts`, `scripts/v400-worker.mjs`, `FactoryV400View.tsx`) | **CLEAN** | 0 phát hiện nguy hiểm |
| `npm ci --no-audit --no-fund --dry-run` | **PASS** | exit 0 |
| `npm test` | **16/16 PASS** | 0 fail, 0 skipped (~2.2s) |
| `npm run test:reliability` | **56/56 PASS** | Bao gồm Test 55 (4 Customer Zero) & Test 56 (V4.0.1 toàn diện) (~16.7s) |
| Playwright Smoke E2E (`tests/e2e/smoke.spec.ts`) | **6/6 PASS** | Desktop 1440px + Mobile 390px touch (~9.9s) |
| `/api/health` | **OK** | `projectsCount: 44`, `servicesCount: 17`, `agentsCount: 18`, `schemaVersion: "4.0.0"` |

---

## 5. Kết quả Playwright QA thực tế cho `NOVA Retail 360` (`v400-mye50jan-f1918b`)

- **Nguồn phiên chạy**: Customer Zero `D_RETAIL_CHAIN` (ổn định để chụp kiểm thử)
- **Tiêu đề trang**: `NOVA Retail 360 — Quản lý chuỗi cửa hàng (DEMO)`
- **Khớp thương hiệu & sạch từ khóa cũ**: `hasNova: true`, `hasMocBean: false`, `hasRoastery: false`
- **Desktop 1440×900 (Light)**: `scrollWidth: 1440`, `clientWidth: 1440`, `overflowX: false`, `consoleErrors: 0`, `pageErrors: 0`
- **Desktop 1440×900 (Dark + EN)**: `darkModeActive: true`, `overflowX: false`, `langToggledToEn: true`
- **Mobile 390×844 (`isMobile: true, hasTouch: true`)**: `scrollWidth: 390`, `clientWidth: 390`, `overflowX: false`, `consoleErrors: 0`, `pageErrors: 0`
- **RBAC UI (tab `Nhập/Xuất/Chuyển`, chọn vai trò `cashier`)**: nút `Thực hiện phiếu` chuyển sang `disabled`, hiển thị thông báo quyền chỉ xem (`noticeText: true`).
- **Preview API (`retail_chain`)**:
  - `GET /api/retail`: `200` (4 chi nhánh, 6 SKU hàng tiêu dùng)
  - `POST /api/retail/movements` (xuất âm kho 999999): `400` (chặn đúng)
  - `POST /api/retail/debts/:debtId/pay`: `200`
  - `GET /api/reports/retail.csv`: `200` (`id,name,city,manager,ordersCount,revenue,status`, `hasMocBean: false`)
  - *Ghi chú*: hai payload thử nhanh `transfer`/`order` trong script phụ gửi khác tên trường DTO nên trả `400`; logic nghiệp vụ đầy đủ của chuyển kho, đặt hàng kèm công nợ và CSV formula-safe đã được kiểm chứng xanh trong Test 56 (`npm run test:reliability`).
- **Ghi nhận QA Evidence (`POST /api/v400/runs/v400-mye50jan-f1918b/qa-evidence`)**: `200 OK`
  - **Idea Fidelity Gate**: **`9/9 (100%) — IDEA_MATCHED`**
  - **Signature Quality Gate 95/100**: **`98/100 — PASSED_SIGNATURE`**
    - Thương hiệu & UI: `19/20` (`VERIFIED`)
    - Trải nghiệm UX: `19/20` (`VERIFIED`, `Playwright E2E consoleErrors=0`)
    - Nghiệp vụ & Backend: `20/20` (`VERIFIED`, `syntax=true, unit=true, api=true`)
    - Hiệu năng: `10/10` (`VERIFIED`, `bundle=53KB`)
    - Bảo mật & RLS: `15/15` (`VERIFIED`, `scan=true, rls=true, critical=0`)
    - Responsive & A11y: `10/10` (`VERIFIED`, `desktopOverflowX=false, mobileOverflowX=false`)
    - Tài liệu & Bàn giao: `5/5` (`VERIFIED`, `db/schema.sql + db/AUTH_RBAC.md + manifest + worker.yml`)
  - **4 cờ trạng thái tách biệt**: `DAG_COMPLETED: true`, `IDEA_MATCHED: true`, `QA_PASSED: true`, `RELEASE_READY: true`

### Ảnh chụp màn hình kiểm chứng
- `docs/screenshots/v400/cz-d-nova-retail-1440.png` — Desktop 1440px Light (Tổng quan, biểu đồ SVG doanh thu chi nhánh, cảnh báo tồn kho)
- `docs/screenshots/v400/cz-d-nova-retail-dark-1440.png` — Desktop 1440px Dark + English (ma trận tồn kho theo chi nhánh)
- `docs/screenshots/v400/cz-d-nova-retail-390.png` — Mobile 390px Light (không cuộn ngang)
- `docs/screenshots/v400/v401-factory-observability-1440.png` — TTH Factory Center V4.0.1 Observability Strip + 4 cờ + 18-Agent DAG 6 wave
- `docs/screenshots/v400/v401-traceability-1440.png` — Idea Fidelity Gate `9/9`, Ma trận truy vết 13 mục, Signature Quality Gate `98/100 PASSED_SIGNATURE`

---

## 6. Ma trận truy vết yêu cầu (`NOVA Retail 360` — 13 mục)

| ID | Yêu cầu | Màn hình | Bảng DB | API | RBAC | Trạng thái |
|---|---|---|---|---|---|---|
| REQ-01 | Quản lý nhiều cửa hàng / chi nhánh | Chi nhánh | `branches` | `POST /api/retail/branches` | `owner` | `implemented` |
| REQ-02 | Quản lý nhà cung cấp | Nhà cung cấp | `suppliers` | `GET /api/retail` | `owner, branch_manager, warehouse` | `implemented` |
| REQ-03 | Quản lý sản phẩm hàng tiêu dùng (SKU) | Kho & SP | `products` | `GET /api/retail` | `all_roles` | `implemented` |
| REQ-04 | Theo dõi tồn kho theo từng chi nhánh | Kho & SP | `branch_inventory` | `GET /api/retail` | `all_roles` | `implemented` |
| REQ-05 | Nhập xuất hàng & điều chuyển tồn kho | Nhập/Xuất/Chuyển | `stock_movements` | `POST /api/retail/movements` | `owner, branch_manager, warehouse` | `implemented` |
| REQ-06 | Quản lý đơn hàng theo chi nhánh | Đơn hàng | `orders` | `POST /api/retail/orders` | `owner, branch_manager, cashier` | `implemented` |
| REQ-07 | Quản lý công nợ phải thu / phải trả | Công nợ | `debts` | `POST /api/retail/debts/:id/pay` | `owner, branch_manager` | `implemented` |
| REQ-08 | Quản lý khách hàng & hạn mức nợ | Khách hàng | `customers` | `GET /api/retail` | `owner, branch_manager, cashier` | `implemented` |
| REQ-09 | Quản lý nhân viên theo chi nhánh | Nhân sự & RBAC | `staff` | `GET /api/retail` | `owner` | `implemented` |
| REQ-10 | Phân quyền vai trò (RBAC) | Nhân sự & RBAC + Role Switcher | `staff` | `db/AUTH_RBAC.md` | `owner (config)` | `implemented` |
| REQ-11 | Báo cáo doanh thu theo từng chi nhánh | Tổng quan & Báo cáo | `branches` | `GET /api/reports/retail.csv` | `owner, branch_manager` | `implemented` |
| REQ-12 | Hỗ trợ song ngữ Việt / Anh | Topbar | `ui_state` | client | `all_roles` | `implemented` |
| REQ-13 | Chế độ sáng / tối (Light/Dark) | Topbar | `ui_state` | `public/styles.css` | `all_roles` | `implemented` |

---

## 7. Bảo toàn dữ liệu & Blockers trung thực

- **Bảo toàn nền tảng**: giữ nguyên **44 hồ sơ Project 360**, **18 AI Agent chuẩn**, **10 trung tâm quản trị**, Customer Zero **A/B/C** cùng mới **D (`NOVA Retail 360`)**, `SCHEMA_VERSION = '4.0.0'`, `autoUpgradeAllowed = false`, không phát sinh chi phí.
- **Blockers triển khai Production từ sandbox**:
  1. `NO_GIT_IN_SANDBOX`: môi trường sandbox không có `.git` nên không thể trực tiếp `git commit` / `git push` lên `taminhnghia/TTH-V1`.
  2. Thiếu biến môi trường triển khai ngoài trong sandbox: `GITHUB_TOKEN`, `VERCEL_TOKEN`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
  3. **Hệ quả trung thực**: Bản `V4.0.1` **chưa được push lên GitHub và chưa deploy lên `https://tth-v1.vercel.app/`** từ sandbox. Owner chỉ cần bấm nút **GitHub** ở cuối phiên chat để đồng bộ mã nguồn lên repository và kích hoạt CI/Vercel triển khai Production.


---

## 8. Post-merge re-audit — Durable Worker correction (2027-01-02)

A source-level re-audit after the V4.0.1 merge found that the first worker implementation did not execute the application DAG:
- The remote path claimed a run, sent a heartbeat, then called `/complete` with `heartbeat_only`. The server's completion endpoint could consequently move a run to `waiting_owner_approval` without any DAG execution.
- The local path used an ephemeral runner temp file and marked a placeholder job completed after writing a synthetic SHA-256 digest. This was not durable execution evidence.
- The scheduled workflow defaults to dry-run, so it did not provide a live remote executor.

**Safety correction prepared in PR:** replace both paths with fail-closed behavior. Dry-run reports queue counts and performs no mutation. Live remote and non-dry-run local modes exit with an explicit `*_EXECUTOR_NOT_IMPLEMENTED` error before claiming any job. Reliability tests assert that queue state remains unchanged.

**Acceptance impact:** the Idea-to-App engine, Gemini integration, generated NOVA Retail app, and existing QA evidence remain separate from this worker finding. V4.0.1 must not be described as having a production-ready autonomous durable worker until a real executor consumes the claimed run, executes/resumes DAG nodes, persists checkpoints/heartbeats, respects cancellation/quota, and only marks completion after independent readiness gates pass.

**Current status:** Worker implementation = `BLOCKED — EXECUTOR NOT IMPLEMENTED`; safe dry-run = `PASS`; production deployment = `NOT VERIFIED`.
