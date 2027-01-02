# TIM TECH HUB V4.1.0 — Autonomous Software Factory Acceptance Report

**Ngày nghiệm thu:** 2027-01-02
**Repository:** `taminhnghia/TTH-V1`
**Production URL:** `https://tth-v1.vercel.app/`
**Baseline:** V4.0.1 — commit `df4755972b7eed268e09537290d25a1ee5f9ee4c` (CI `53273606068 SUCCESS`, PR #6 & #7 đã merge)
**Phiên bản nâng cấp:** `V410_ENGINE_VERSION = '4.1.0'` (bảo toàn `SCHEMA_VERSION = '4.0.0'`)

---

## 1. Tóm tắt kết quả nghiệm thu

TIM TECH HUB V4.1.0 đã được triển khai trực tiếp trên mã nguồn hiện hữu (không viết lại ứng dụng, không tạo repository trùng, bảo toàn đầy đủ **44 hồ sơ Project 360**, **18 AI Agent**, **17 dịch vụ**, **10 trung tâm quản trị**).

| Hạng mục | Trạng thái | Ghi chú thực tế |
| --- | --- | --- |
| Build & TypeScript (`compile_applet` / `tsc --noEmit`) | **PASS** | 0 lỗi biên dịch, 0 lỗi kiểu |
| Smoke Test (`npm test`) | **PASS** | 16/16 pass (đã sao lưu và khôi phục `data/tim-tech-hub.json`) |
| Reliability Test (`npm run test:reliability`) | **PASS** | **57/57 pass** (bao gồm Test 56 fail-closed & Test 57 V4.1.0 end-to-end) |
| Quét bảo mật tĩnh | **PASS** | 0 mẫu không an toàn trên các module V4.1.0 |
| Hàng đợi bền vững & Remote Worker (V4.1.0) | **PASS (Sandbox)** | Atomic claim/lease, heartbeat, checkpoint, retry/dead-letter, pause/resume/cancel, dedup, SHA-256 strict verification |
| Universal Custom App Engine | **PASS** | Tạo app đa thực thể ngoài preset (`VetCare Clinic 360`) |
| Quality Gate 8 trạng thái & Self-Repair | **PASS** | `productionVerified` luôn trung thực (`false` khi chưa triển khai Production thật) |
| Intelligent Wiki Export | **PASS** | Đã bổ sung `Xuất toàn bộ (.md)` và `In / Xuất PDF` |
| Đồng bộ GitHub / Deploy Vercel / Supabase Migration | **BLOCKED (Sandbox)** | Thiếu `git`, `GITHUB_TOKEN`, `VERCEL_TOKEN`, `SUPABASE_*` trong sandbox |
| `npx playwright test tests/e2e/smoke.spec.ts` | **ENV MISMATCH** | Playwright tìm `chromium_headless_shell-1260`; sandbox có bản `1247` (QA trực tiếp bằng Chromium `1247` đã **PASS**) |

---

## 2. Kiến trúc V4.1.0 đã triển khai

### 2.1. Autonomous Execution Engine & Persistent Queue
- **`v410QueueAndWorker.ts`**: Quản lý hàng đợi công việc bền vững với atomic claim/lease, gia hạn heartbeat (tôn trọng trạng thái `paused`/`cancelled`), checkpoint, retry/dead-letter, pause/resume/cancel, idempotency deduplication, giới hạn token/chi phí và phục hồi lease bị gián đoạn.
- **Xác minh SHA-256 nghiêm ngặt (`isValidRealDigest`)**: Từ chối digest rỗng, digest giả đã biết và bất kỳ chuỗi 64 ký tự hex lặp đơn (`/^([0-9a-f])\1{63}$/`). Thực tế live API trả về `422 INVALID_OR_SYNTHETIC_ARTIFACT_DIGEST` khi gửi digest giả `'b'.repeat(64)`.
- **`supabase/migrations/20270102_v410_autonomous_factory_queue.sql`**: Migration cộng thêm (proposal-only, chưa tự chạy lên Production), đã bật RLS đầy đủ.
- **`scripts/v400-worker.mjs` & `.github/workflows/tth-v400-worker.yml`**: Giữ nguyên cơ chế fail-closed từ PR #7 (`DRY_RUN=true` mặc định; thoát mã `2` với `LOCAL_PLACEHOLDER_EXECUTOR_BLOCKED` khi chạy non-dry-run mà thiếu cấu hình remote). Hỗ trợ gọi real remote executor qua `TTH_API_BASE_URL` và `TTH_WORKER_TOKEN`.
- **API routes (`/api/v410/worker/*`)**: Trạng thái hàng đợi, enqueue, execute-next, heartbeat, recover leases và điều khiển pause/resume/cancel.

### 2.2. Universal Custom App Engine & 8-Flag Quality Gate
- **`v400IdeaEngine.ts`**: Mở rộng trọng số từ khóa ngành phòng khám/thú y (`professional_services`), sửa trích xuất tên thương hiệu khi có dấu `:`, nâng profile lên 4 thực thể (`appointments`, `clients`, `invoices`, `staff`), layout `operations_command`, bảng màu Teal `#0F766E` / `#2DD4BF`.
- **`v400UniversalGenerator.ts`**: Điều hướng `professional_services` sang bộ sinh đa thực thể chung (`buildGenericSpecFiles`), tạo app full-stack với Light/Dark, VI/EN, RBAC read-only switcher, biểu đồ SVG, CRUD + chuyển trạng thái, xuất CSV chống formula injection, RLS `db/schema.sql`, và bài kiểm thử HTTP thật trong `tests/app.test.mjs`.
- **`v400DurableFactory.ts`**: Bổ sung 8 cờ Quality Gate tách biệt bằng chứng thực:
  1. `IDEA_MATCHED`
  2. `CODE_GENERATED`
  3. `BUILD_PASSED`
  4. `FUNCTIONAL_QA_PASSED`
  5. `SECURITY_PASSED`
  6. `PREMIUM_UX_VERIFIED`
  7. `DEPLOYMENT_READY`
  8. `PRODUCTION_VERIFIED`
  Đồng thời nâng cấp Self-Repair Strategies 4–6 (`overflow-x: hidden`, `lang="vi"`, `X-Content-Type-Options: nosniff`) với guard tạo thư mục đệ quy.

### 2.3. One-Time Setup, Factory UI & Intelligent Wiki
- **`GET /api/v400/runs/:id/env-bundle`**: Xuất 1 tệp `.env.example` hợp nhất không chứa bí mật cho từng ứng dụng sinh ra.
- **`src/components/FactoryV400View.tsx`**: Cập nhật tiêu đề `TIM TECH HUB V4.1.0 — Autonomous Software Factory`, nút tạo nhanh `VetCare Clinic 360`, thanh trạng thái 8 cờ Quality Gate, nút tải `.env.example` và bảng **Hàng đợi Worker bền vững V4.1.0** (enqueue / execute-next / recover / pause / resume / cancel).
- **`src/components/IntelligentWikiView.tsx`**: Bổ sung `Xuất toàn bộ (.md)` (gộp toàn bộ `WIKI_CHAPTERS`) và chuẩn hóa nút `In / Xuất PDF`.
- **`src/api.ts`**: Thêm các hàm gọi API typed cho toàn bộ vòng đời Worker V4.1.0.

---

## 3. Bằng chứng kiểm thử & vận hành thực tế

### 3.1. Kiểm tra sức khỏe hệ thống (`GET /api/health`)
- `ok: true`
- `projectsCount: 44`, `servicesCount: 17`, `agentsCount: 18`
- `schemaVersion: "4.0.0"`, `geminiConfigured: true`
- `persistenceMode: "local_json"`
- `githubTokenConfigured: false`, `vercelTokenConfigured: false`
- `missingProductionEnv`: `APP_MODE=production`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`

### 3.2. Customer Zero A–D + Ứng dụng tùy chỉnh thứ 5 (`VetCare Clinic 360`)

| Phiên kiểm thử | Thương hiệu | Kết quả khớp ý tưởng |
| --- | --- | --- |
| A — Real Estate | `VietMarket Realty` | `IDEA_MATCHED` |
| B — Coffee E-Commerce | `MộcBean Roastery` | `IDEA_MATCHED` |
| C — Education | `Lumia Academy` | `IDEA_MATCHED` |
| D — Retail Chain | `NOVA Retail 360` | `IDEA_MATCHED` |
| **5th Custom App (V4.1.0)** | **`VetCare Clinic 360`** | **`IDEA_MATCHED`** (`industryId: professional_services`, `brandSource: user_explicit`) |

Chi tiết phiên chạy thực tế của **`VetCare Clinic 360`**:
- Queue Job ID: `job-mye8aroy-cf7a53` → thực thi qua `POST /api/v410/worker/execute-next`
- Run ID: `v400-mye8arqo-af695c`
- SHA-256 Artifact Bundle Digest: `6dbb0f1eb73856cde72a1d48d693089e00fac855a89b655b7e42a5cf21ed4888`
- Từ chối synthetic digest (`'b'.repeat(64)`): `422 INVALID_OR_SYNTHETIC_ARTIFACT_DIGEST`
- Signature Gate: **`98/100 PASSED_SIGNATURE`**
- Kết quả QA trình duyệt (Chromium `1247`): `hasMocBean: false`, `desktopOverflowX: false`, `mobileOverflowX: false`, `hubOverflowX: false`, `switchedToEn: true`, `readOnlyVisible: true`, `consoleErrorsCount: 0`, `pageErrorsCount: 0`
- **8-Flag Quality Gate sau QA thực tế:**
  - `ideaMatched`: `true`
  - `codeGenerated`: `true`
  - `buildPassed`: `true`
  - `functionalQaPassed`: `true`
  - `securityPassed`: `true`
  - `premiumUxVerified`: `true`
  - `deploymentReady`: `false` (thiếu token GitHub/Vercel/Supabase trong sandbox)
  - `productionVerified`: `false` (chưa triển khai Production thật)

### 3.3. Ảnh chụp màn hình đã xác minh trực quan

| Tệp ảnh | Nội dung xác minh |
| --- | --- |
| `docs/screenshots/v400/v410-custom-vetcare-1440.png` | Giao diện sáng `#0F766E` của `VetCare Clinic 360`, 4 thực thể, KPI `12/4/4/4`, biểu đồ SVG, 0 cuộn ngang |
| `docs/screenshots/v400/v410-custom-vetcare-dark-1440.png` | Giao diện tối `#2DD4BF` độ tương phản rõ |
| `docs/screenshots/v400/v410-custom-vetcare-390.png` | Giao diện mobile 390px, 0 cuộn ngang |
| `docs/screenshots/v400/v410-factory-queue-1440.png` | Trung tâm Factory V4.1.0 hiển thị `SSE live`, `20 ngành`, `18 AI Agent`, `5 phiên chạy`, `4/4 Customer Zero`, `56 artifact` và tệp bền vững kèm mã SHA-256 |
| `docs/screenshots/v400/v410-factory-observability-1440.png` | Màn hình quan sát Factory V4.1.0 |
| `docs/screenshots/v400/cz-a-realestate-1440.png` | Customer Zero A — `VietMarket Realty` |
| `docs/screenshots/v400/cz-b-coffee-1440.png` | Customer Zero B — `MộcBean Roastery` |
| `docs/screenshots/v400/cz-c-education-1440.png` | Customer Zero C — `Lumia Academy` |
| `docs/screenshots/v400/cz-d-nova-retail-1440.png` | Customer Zero D — `NOVA Retail 360` |

*Ghi chú nhỏ về giao diện:* Trên biểu đồ SVG của `VetCare Clinic 360`, nhãn trục ngang được cắt gọn ở 14 ký tự (ví dụ `Khách hàng & H`).

---

## 4. Các lỗi đã phát hiện & sửa triệt để trong V4.1.0

1. **Deadlock `mutationMutex` trên `/api/v410/*`**: Các route gọi `commitStorePatch()` bị khóa vô hạn bởi middleware ngoài → đã thêm `reqPath.startsWith('/v410/')` vào `isExternalNonStoreMutation()` trong `server.ts`.
2. **Lỗ hổng synthetic digest lặp ký tự đơn**: `'b'.repeat(64)` từng lọt qua bộ lọc → đã bổ sung `/^([0-9a-f])\1{63}$/` trong `v410QueueAndWorker.ts`.
3. **Nhận diện sai `VetCare Clinic 360` thành `retail_chain`**: Đã bổ sung từ khóa phòng khám/thú y có trọng số và thêm dấu `:` vào ký tự ngắt tên thương hiệu trong `v400IdeaEngine.ts`.
4. **Điều hướng sai `professional_services` sang bộ sinh Giáo dục**: Đã mở rộng đủ 4 thực thể và chuyển sang `buildGenericSpecFiles` + seed `collections` trong `v400UniversalGenerator.ts`.
5. **Route `export.csv` trùng lặp bị che khuất**: Đã hợp nhất thành 1 handler duy nhất trong `server.ts` hỗ trợ cả bất động sản, `collections` đa thực thể và `records`, kèm chống formula injection CSV và header `X-Content-Type-Options: nosniff`.
6. **Lỗi kế thừa `NODE_TEST_CONTEXT`**: Đã loại bỏ `NODE_TEST_CONTEXT` khỏi biến môi trường tiến trình con khi chạy `node --test` trong `v400DurableFactory.ts` để đọc đúng kết quả TAP.
7. **Lỗi cú pháp test sinh ra (`safeCsvCell`)**: Đã sửa assertion trong `tests/app.test.mjs` sinh tự động và bổ sung bài kiểm thử HTTP thật qua `createSandboxServer()`.
8. **Lỗi guard tạo thư mục ở Self-Repair Strategies 4–6**: Đã thêm `fs.mkdir(..., { recursive: true })` và kiểm tra header JSON trong `v400DurableFactory.ts`.
9. **Lỗi kiểu TypeScript `'ops_dashboard'`**: Đã sửa thành `'operations_command'` trong `v400IdeaEngine.ts`.
10. **Cập nhật Test 56 & bổ sung Test 57**: Khớp đúng mã lỗi `LOCAL_PLACEHOLDER_EXECUTOR_BLOCKED` (exit 2) của PR #7 và kiểm thử toàn diện luồng V4.1.0.

---

## 5. Giới hạn môi trường sandbox & bước tiếp theo cho Owner

- **Sandbox hiện tại không có:** `git` binary (`NO_GIT_IN_SANDBOX`), `GITHUB_TOKEN`, `VERCEL_TOKEN`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEON_*`. Chỉ có `GEMINI_API_KEY` hoạt động.
- **Khác biệt phiên bản Playwright E2E:** `npx playwright test tests/e2e/smoke.spec.ts` thất bại do thiếu `chromium_headless_shell-1260` (sandbox cài bản `1247`). Toàn bộ kịch bản QA thực tế cho V4.1.0 đã chạy đạt bằng Chromium `1247`.
- **Các bước Owner cần thực hiện để bật chạy nền Production hoàn chỉnh:**
  1. Đồng bộ mã nguồn hiện tại lên repository `taminhnghia/TTH-V1` và để GitHub CI + Vercel triển khai.
  2. Áp dụng migration cộng thêm `supabase/migrations/20270102_v410_autonomous_factory_queue.sql` lên dự án Supabase hiện hữu (không chạy tự động từ sandbox).
  3. Cấu hình GitHub Actions secrets `TTH_API_BASE_URL` và `TTH_WORKER_TOKEN` để kích hoạt workflow `.github/workflows/tth-v400-worker.yml` ở chế độ thực thi từ xa (khi chưa có secret, worker luôn fail-closed an toàn ở chế độ `DRY_RUN=true`).
  4. Xác minh lại `productionVerified: true` chỉ sau khi ứng dụng thực tế đã live trên Production URL thật.
