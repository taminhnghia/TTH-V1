# TIM TECH HUB V4.0 — BÁO CÁO NGHIỆM THU CUỐI (FINAL ACCEPTANCE REPORT)

- **Phiên bản:** `4.0.0` (nâng cấp từ baseline V3.9.2 `a5a866556bb630489c144397f55632d255779bd0`)
- **Repository:** `https://github.com/taminhnghia/TTH-V1`
- **Production URL:** `https://tth-v1.vercel.app/`
- **Thời điểm nghiệm thu:** `2027-01-01`
- **Nguyên tắc vận hành:** `CODE FIRST – SERVICES LAST – ONE-TIME SETUP – GO LIVE` • Không nâng cấp trả phí (`autoUpgradeAllowed: false`)

---

## 1. Commit SHA & Remote CI

- **Commit SHA trong sandbox:** `NO_GIT_IN_SANDBOX` (môi trường sandbox hiện tại không có thư mục `.git`; cần đồng bộ qua nút GitHub của AI Studio).
- **CI Run ID từ xa:** `NOT_RUN_REMOTE` (chưa đẩy commit lên `taminhnghia/TTH-V1`).
- **Workflow worker miễn phí đã tạo sẵn:** `.github/workflows/tth-v400-worker.yml` (`workflow_dispatch` + cron `01:30 / 06:30 / 14:00` UTC tương ứng `08:30 / 13:30 / 21:00` VN).

## 2. Danh sách tệp thay đổi & bổ sung chính (V4.0)

- `v400IdeaEngine.ts` — Bộ phân tích ý tưởng 20 ngành nghề, 3 preset Customer Zero, nghiên cứu thị trường gắn nhãn trung thực `heuristic_local`, hàm **tùy chọn** `enrichSpecWithGemini` (sử dụng `@google/genai`, model `gemini-helium`, timeout 12s, fallback an toàn `template_fallback`).
- `v400UniversalGenerator.ts` — Bộ sinh ứng dụng đa kiến trúc (`architectural_studio`, `editorial_storefront`, `edtech_discovery`, + 17 ngành khác); **MộcBean Roastery** có 6 minh họa sản phẩm SVG riêng + hero scene + sửa đồng bộ trường đơn hàng `itemsCount`/`createdAt`; **VietMarket Realty** sửa tiêu đề động `spec.productName`; tối ưu thanh điều hướng di động 390px cho cả 3 app.
- `v400DurableFactory.ts` — DAG 18 AI Agent (`agent-01..agent-18`, 0 trùng lặp) chạy 6 wave (0..5), registry artifact bền vững SHA-256, QA thật (`node --check`, `node --test`, static security scan, RLS/multi-tenant check, bản địa hóa VI), self-repair có giới hạn (tối đa 2 lần), **Signature Quality Gate 95/100** (nhận diện cả `--accent`/`--tth-accent` và `html.dark`/`.dark`), hỗ trợ `useAi?: boolean`, xuất gói bàn giao Markdown `buildV400HandoffMarkdown(run)`.
- `server.ts` — Các route `/api/v400/*` (overview, stream SSE, analyze-idea, runs, customer-zero/:slot, artifact, `handoff-doc`, `qa-evidence` có RBAC + kiểm toán, preview-app proxy kèm `nosniff`, control, approve Owner-only, setup/check-env chỉ kiểm tra tên biến, portfolio/prepare-report, improvements/:id/status). Khởi động `app.listen` song song với Vite (`viteReady`) giúp tránh timeout cold-start.
- `src/api.ts` — Helper typed cho V4.0 (`useAi`, `recordV400QaEvidence`).
- `src/components/FactoryView.tsx` & `src/components/FactoryV400View.tsx` — Giao diện Nhà máy V4.0 (tab mặc định), nút **Trợ giúp V4.0** (mở thẳng Intelligent Wiki chương `W07`), liên kết **Tải gói bàn giao (.md)**, tùy chọn **Tăng cường Gemini AI (tùy chọn)**, và màu trạng thái ngữ nghĩa (`PASSED_SIGNATURE` xanh lá).
- `.github/workflows/tth-v400-worker.yml` — Worker GitHub Actions miễn phí.
- `tests/reliability.test.mjs` — Mở rộng Test 55 kiểm chứng `handoff-doc`, RBAC/Recalc cho `qa-evidence`, và đồng bộ `itemsCount`/`createdAt` khi đặt đơn hàng Cà phê.

## 3. Kết quả kiểm thử thực tế (Verified in Sandbox)

- `compile_applet` (`vite build`): **PASS**
- `lint_applet` (`tsc --noEmit`): **PASS**
- Static security scan (`v400*.ts`, `FactoryV400View.tsx`): **PASS** (0 lỗ hổng critical/high; không `dangerouslySetInnerHTML`, `eval`, secret hardcode)
- `npm test`: **16/16 PASS**
- `npm run test:reliability`: **55/55 PASS** (bao gồm Test 55 V4.0 đầy đủ)
- `Playwright Smoke E2E` (`tests/e2e/smoke.spec.ts`, Desktop 1440px + Mobile 390px `isMobile: true, hasTouch: true`): **6/6 PASS**
- Bảo toàn dữ liệu nền: **44 hồ sơ Project 360**, **18 AI Agent duy nhất** (`uniqueAgentIds = 18`), `existingProjectsTouched = false`, `productionMutated = false`.

## 4. URL triển khai & Môi trường

- **Local/Dev Server:** `http://127.0.0.1:3000` (HTTP 200 trên `/`, `/api/health/live`, `/api/v400/overview`)
- **AI Studio Dev App:** `https://ais-dev-cuhzww2uhgb757gg2ofswh-289638637559.asia-southeast1.run.app`
- **Production Vercel:** `https://tth-v1.vercel.app/` (chưa triển khai lại từ sandbox do thiếu `GITHUB_TOKEN` / `VERCEL_TOKEN`)

## 5. Ảnh chụp màn hình kiểm chứng (`docs/screenshots/v400/`)

- `cz-a-realestate-1440.png` & `cz-a-realestate-390.png` (`VietMarket Realty` — đã sạch chữ cũ `VietEstate Pulse`)
- `cz-b-coffee-1440.png` (`MộcBean Roastery` — 6 minh họa SVG sản phẩm riêng + hero scene)
- `cz-b-coffee-dark-1440.png` (`MộcBean Roastery` Dark Mode — đơn hàng `DH-104` thật với mã `MOC10` giảm 10% từ `245.000đ` còn `220.500đ`, 0 `undefined`)
- `cz-b-coffee-390.png` (`MộcBean Roastery` Mobile 390px — thanh nav gọn 1 hàng, 0 overflow)
- `cz-c-education-1440.png` & `cz-c-education-390.png` (`Lumia Academy` — đã test ghi danh thật trừ `seatsLeft`)
- `v400-factory-center-1440.png` (Trung tâm Nhà máy V4.0 với 18 Agent DAG, nút Trợ giúp V4.0, Tải gói bàn giao `.md`, tùy chọn Gemini AI)
- `v400-signature-gate-1440.png` (Bảng điểm Signature Gate 95/100 thực tế sau khi ghi nhận bằng chứng Playwright)

## 6. Kết quả 3 ứng dụng Customer Zero (DEMO cô lập)

| Slot | Ứng dụng | Kiến trúc | Artifacts | Nghiệp vụ tương tác đã kiểm chứng | OverflowX (1440 / 390) | Console Errors | Handoff `.md` |
| :--- | :--- | :--- | ---: | :--- | :--- | ---: | :--- |
| `A_REAL_ESTATE` | **VietMarket Realty** | `architectural_studio` | 12 | Tiêu đề động sạch, KPI & biểu đồ hiển thị đầy đủ | `false / false` | `0` | HTTP 200 (6,395B, SHA-256) |
| `B_COFFEE_ECOMMERCE` | **MộcBean Roastery** | `editorial_storefront` | 11 | Giỏ hàng → mã `MOC10` → Đặt COD → tab **Đơn hàng** (`DH-104`, 0 `undefined`) | `false / false` | `0` | HTTP 200 (6,339B, SHA-256) |
| `C_EDUCATION` | **Lumia Academy** | `edtech_discovery` | 11 | Ghi danh học viên thật giảm `seatsLeft` đúng 1 chỗ | `false / false` | `0` | HTTP 200 (6,236B, SHA-256) |

*Ghi chú cô lập:* Không kết nối hay chỉnh sửa `NESTRA`, `ROAR Coffee`, hoặc `Học Hành`.

## 7. Điểm Signature Quality Gate 95/100 thực tế (Sau Playwright QA)

| Ứng dụng | Điểm có bằng chứng | Trọng số đã đánh giá | Trạng thái | Chi tiết |
| :--- | ---: | ---: | :--- | :--- |
| **VietMarket Realty** | **98** | `100` | `PASSED_SIGNATURE` | Brand 19/20, UX 19/20, Biz 20/20, Perf 10/10, Sec 15/15, Resp 10/10, Docs 5/5 |
| **MộcBean Roastery** | **98** | `100` | `PASSED_SIGNATURE` | Brand 19/20, UX 19/20, Biz 20/20, Perf 10/10, Sec 15/15, Resp 10/10, Docs 5/5 |
| **Lumia Academy** | **98** | `100` | `PASSED_SIGNATURE` | Brand 19/20, UX 19/20, Biz 20/20, Perf 10/10, Sec 15/15, Resp 10/10, Docs 5/5 |

*Ghi chú trung thực:* Các phiên chạy mới chưa có kiểm chứng trình duyệt vẫn giữ `NOT_EVALUATED` cho tiêu chí UX (20đ) và Responsive (10đ) — hiển thị `69/70 PARTIAL_EVIDENCE` cho đến khi `POST /api/v400/runs/:id/qa-evidence` ghi nhận kết quả thật từ Playwright.

## 8. Ma trận năng lực (Capability Matrix)

| Năng lực | Trạng thái thật | Bằng chứng |
| :--- | :--- | :--- |
| Phân tích ý tưởng 20 ngành + Preset Customer Zero | `LIVE` | `v400IdeaEngine.ts`, `/api/v400/analyze-idea` |
| Tăng cường đặc tả bằng Gemini AI (`gemini-helium`) | `LIVE (opt-in)` | `GEMINI_API_KEY` có sẵn; bật thủ công qua checkbox |
| Nghiên cứu thị trường trực tuyến (Web Search thật) | `OFFLINE` | Mặc định `heuristic_local`, không bịa số liệu |
| 18-Agent 6-Wave DAG + Self-Repair (max 2) | `LIVE` | `v400DurableFactory.ts`, Test 55 |
| Durable Artifact Registry (SHA-256) + Handoff `.md` | `LIVE` | `/api/v400/runs/:id/artifact`, `/handoff-doc` |
| Signature Gate 95/100 (Evidence-only) | `LIVE` | `/api/v400/runs/:id/qa-evidence` + Playwright thật |
| Contextual Wiki Help (`W07`) | `LIVE` | Nút **Trợ giúp V4.0** mở thẳng Wiki chương `W07` |
| GitHub Actions Remote CI / Worker Push | `BLOCKED` | Thiếu `GITHUB_TOKEN`, sandbox không có `.git` |
| Vercel Auto Deploy | `BLOCKED` | Thiếu `VERCEL_TOKEN` |
| Supabase SQL Migration & RLS live | `BLOCKED` | Thiếu `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` |
| Neon LAB isolation live | `BLOCKED` | Thiếu `NEON_API_KEY`, `NEON_DATABASE_URL` |

## 9. Tính năng hoạt động vs. Chưa kiểm chứng từ xa

- **Hoạt động & đã kiểm chứng:** Toàn bộ luồng cục bộ V4.0, 3 Customer Zero app, đặt hàng COD Cà phê có khuyến mãi, ghi danh khóa học, kiểm tra tiêu đề BĐS, DAG 18 agent, QA tự động, RBAC (`viewer` bị chặn `403`, chỉ `owner` mới duyệt gate), SSE `/api/v400/stream`, xuất hồ sơ bàn giao Markdown, Wiki jump `W07`, `overflowX = false` trên 1440px và 390px.
- **Chưa kiểm chứng từ xa:** Đẩy GitHub remote, chạy GitHub Actions `.github/workflows/tth-v400-worker.yml`, deploy Vercel thật, chạy SQL migration trên Supabase/Neon thật, gọi trực tiếp Gemini AI enrichment (giữ opt-in để tránh tốn quota).

## 10. Rào cản (Blockers) & Biến môi trường còn thiếu (chỉ nêu tên)

- **Biến có mặt:** `GEMINI_API_KEY`
- **Biến còn thiếu:** `GITHUB_TOKEN`, `VERCEL_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `NEON_API_KEY`, `NEON_DATABASE_URL`, `APP_MODE`
- **Hạ tầng sandbox:** Không có `.git` trong container sandbox nên chưa thể chạy `git commit`/`git push` trực tiếp từ terminal.

## 11. Chi phí & Bảo vệ Free-Tier

- **Chi phí phát sinh:** `$0` (chỉ chạy kiểm thử cục bộ; không gọi API trả phí tự động; không nâng cấp dịch vụ; `autoUpgradeAllowed: false`).

## 12. Hướng dẫn thiết lập một lần (One-Time Setup)

1. Đồng bộ mã nguồn lên `https://github.com/taminhnghia/TTH-V1` qua nút **GitHub** trong AI Studio.
2. Cấu hình Secrets/Env (giữ gói Free) trên Vercel & GitHub Actions: `GITHUB_TOKEN`, `VERCEL_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` (tùy chọn `NEON_*` cho nhánh LAB).
3. Chạy `db/schema.sql` trên nhánh Staging của Supabase trước khi duyệt lên Production.
4. Kích hoạt `.github/workflows/tth-v400-worker.yml` cho 3 khung giờ báo cáo `08:30 / 13:30 / 21:00` VN.
5. Kiểm tra tại tab **Triển khai & Setup** → **Kiểm tra ngay** (chỉ kiểm tra tên biến, không lộ giá trị).

## 13. Kế hoạch hoàn tác (Rollback Plan)

- Toàn bộ 3 Customer Zero app và các phiên chạy V4.0 đều chạy cô lập trong sandbox (`existingProjectsTouched = false`, `productionMutated = false`).
- Để hoàn tác phiên chạy: nhấn **Cancel** trên Run ID trong tab **Artifact & Hàng đợi** hoặc khôi phục `data/tim-tech-hub.json` trước phiên chạy.
- Không ảnh hưởng bất kỳ dự án nào trong 44 hồ sơ Project 360 hoặc Production `https://tth-v1.vercel.app/`.
