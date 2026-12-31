# TIM TECH HUB V3.9.0 — Production Acceptance Report

- **Phiên bản:** `3.9.0` (`package.json`, `package-lock.json`, `data/tim-tech-hub.json`, `/api/health/ready`)
- **Ngày nghiệm thu:** `2026-12-31`
- **Repository chính thức:** `https://github.com/taminhnghia/TTH-V1`
- **Nguyên tắc:** Code First – Services Last – One-Time Setup – Go Live · Không tạo app mới · Không xóa dữ liệu · Không phát sinh chi phí · Không đánh dấu PASS khi thiếu bằng chứng.

---

## 1. Bảng kết quả nghiệm thu 10 nhóm (PASS / FAIL / BLOCKED)

| # | Hạng mục nghiệm thu | Trạng thái | Bằng chứng & ghi chú trung thực |
|---|---------------------|-----------|----------------------------------|
| 1 | **Autonomous AI Orchestrator** (phân tích, lập kế hoạch DAG, phân công 18 AI Agent, thực thi, retry, resume, checkpoint, rollback) | **PASS** | Đã sửa thiếu **Rollback về checkpoint** (`rollbackOrchestratorRunToCheckpoint`, action `rollback`), thêm kiểm soát **Global Quota** (tokens & API calls toàn cục), kiểm tra vòng lặp DAG, atomic lease claim, heartbeat, expired-lease recovery, exponential backoff retry, DLQ, pause/resume/cancel. Xác minh bởi Test 50, 51, 52 (`52/52 PASS`). |
| 2 | **One Command** (từ 1 câu lệnh tạo kế hoạch & tác vụ thực tế, có bằng chứng thật, không giả lập) | **PASS** | `POST /api/v39/orchestrator/customer-zero` (`TIM001`) và `/sandbox-app` chạy pipeline thật trong `os.tmpdir()/tth-v39-sandbox/<runId>`, thực thi `node --test` qua `execFile` (`exitCode: 0`), xuất `EVIDENCE_REPORT.md` kèm SHA-256. Không giả lập điểm `Signature 95/100` (`PARTIAL_EVIDENCE` / `NOT_EVALUATED_NO_EVIDENCE`). |
| 3 | **Portfolio Command Center** (tiến độ, phiên bản, GitHub, CI/CD, Vercel, DB, lỗi, hành động tiếp theo) | **PASS** | Đã nâng cấp bảng `Master 44` trong `PortfolioView.tsx` tự động tổng hợp cột `Dự án & Phiên bản`, `Tiến độ`, `GH / CI / Vercel / DB`, `Phân loại`, `Vòng đời`, `Lỗi & Hành động tiếp theo` và tiến độ `Orch %` từ dữ liệu thật (chưa xác minh hiển thị `?` trung thực). |
| 4 | **Background Execution** (tác vụ có tiếp tục khi đóng trình duyệt không) | **BLOCKED (Giới hạn kiến trúc)** | **Chưa hỗ trợ durable worker nền 24/7.** Trên Vercel Serverless, tác vụ xếp hàng nhiều bước **KHÔNG** tự chạy tiếp sau khi đóng trình duyệt; trên Node Express đơn lẻ chỉ pipeline đồng bộ trong cùng HTTP request mới chạy hết. Đã bổ sung trường trung thực `backgroundExecution` trên `/api/v39/orchestrator/overview` và hiển thị cảnh báo rõ trên `OneCommandWorkspace`. |
| 5 | **Premium UI/UX** (1 khung nhìn, giảm khoảng trắng, không cuộn ngang, responsive desktop & mobile) | **PASS** | Xác minh Playwright thực tế trên Desktop (`1440×900`) và Mobile (`390×844`) qua 4 tuyến (`/#/overview`, `/#/portfolio`, `/#/factory` + tab `Orchestrator V3.9`, `/#/knowledge_base`): `overflowX: false` 100%, `consoleErrors: 0`, `pageErrors: 0`. |
| 6 | **Intelligent Wiki** (hướng dẫn khớp tính năng thực tế) | **PASS** | Đã cập nhật `W20` (cùng `W03/W04/W05/W07/W13/W15`) trong `src/wikiData.ts` bổ sung Rollback về checkpoint, Global Quota, chống trùng lặp và **giới hạn thực tế của Background Execution** tách biệt rõ Roadmap V3.9.1+. |
| 7 | **Security** (RBAC, Owner Approval, bảo mật API key, chống thực thi trùng, bảo toàn dữ liệu) | **PASS** | `viewer` bị chặn `403` khi tạo/chạy run; `operator` bị chặn `403` khi approve checkpoint (chỉ Owner). Bổ sung **deterministic deduplication** trên `POST /api/v39/orchestrator/runs` ngay cả khi client không gửi `idempotencyKey`. `SECRET_SCAN: CLEAN_SECRETS`, `HTML_INJECTION_SCAN: CLEAN_HTML`. `autoUpgradeAllowed: false`. Không ghi đè repo hay DB production. |
| 8 | **Regression** (bảo toàn V3.8.3, Resource Cleanup, One-Time Setup, Neon LAB, Supabase Production) | **PASS** | `44` hồ sơ Project 360, `18` AI Agents, `4` Approval Gates giữ nguyên. Toàn bộ bài kiểm thử hồi quy V3.2→V3.8.3 (Neon LAB tách biệt Supabase, Cleanup anti-delete & dry-run, One Command 2.0 `SELECTED_PROJECTS` & `ALL_ACTIVE_PROJECTS`, Deep Scan Queue, Product DNA) đều `PASS` trong suite `52/52`. |
| 9 | **Quality Gate** (typecheck, lint, build, unit, integration, E2E) | **PASS** | `tsc --noEmit` (`npm run lint`): `0 lỗi`. `vite build` (`compile_applet`): **PASS**. `npm ci --no-audit --no-fund --dry-run`: **PASS**. `npm test`: **16/16 PASS**. `npm run test:reliability`: **52/52 PASS**. Playwright E2E `tests/e2e/smoke.spec.ts` (Desktop & Mobile qua Chromium `1247`): **6/6 PASS** (`8.4s`). |
| 10 | **Release Report & GitHub Sync** | **BLOCKED (Đồng bộ ngoài)** | Báo cáo đã xuất tại `docs/TTH_V390_ACCEPTANCE_REPORT.md`. Môi trường sandbox hiện tại không có `.git`, `GITHUB_TOKEN`, `VERCEL_TOKEN`, `DATABASE_URL` hoặc `NEON_*` nên cần chủ sở hữu bấm nút **GitHub** trong AIS để đồng bộ lên `taminhnghia/TTH-V1`. |

---

## 2. Các lỗi phát hiện & đã tự sửa trong đợt nghiệm thu

1. **Thiếu tính năng Rollback về checkpoint (`orchestratorEngine.ts`, `server.ts`, `src/types.ts`, `src/api.ts`, `OneCommandWorkspace.tsx`):**
   - Đã thêm `rolled_back` checkpoint, hàm `rollbackOrchestratorRunToCheckpoint`, action `rollback` trên API `/api/v39/orchestrator/runs/:id/control`, dọn dẹp an toàn thư mục sandbox tạm khi rollback qua bước `build`, và nút **Rollback** trực tiếp trên giao diện.
2. **Chưa chặn trần ngân sách toàn cục (`orchestratorEngine.ts`, `server.ts`):**
   - `claimNextRunnableTask`, `executeNextOrchestratorStep` và `runFullOrchestratorPipeline` trước đây chỉ kiểm tra quota từng run. Đã bổ sung kiểm tra `globalQuota` (`totalTokensUsed >= globalTokenBudget` hoặc `globalApiCallsUsed >= globalApiCallsLimit`) để tự động chuyển `paused_quota`, không tự nâng cấp gói trả phí.
3. **Chưa chống tạo trùng run khi thiếu `idempotencyKey` (`server.ts`, `orchestratorEngine.ts`):**
   - Đã tách hàm `computeIdeaIdempotencyKey(projectId, mode, idea)` và áp dụng deduplication mặc định trên `POST /api/v39/orchestrator/runs` cho mọi run chưa bị hủy (trừ khi truyền `forceNew: true`).
4. **Chưa công bố giới hạn thực tế Background Execution (`server.ts`, `src/api.ts`, `OneCommandWorkspace.tsx`, `src/wikiData.ts`):**
   - Đã bổ sung object `backgroundExecution` từ server (`persistentAfterBrowserClose: false`, `externalWorkerConfigured: false`), hiển thị cảnh báo ngay trong One Command Workspace và cập nhật Wiki `W20`.
5. **Bảng Portfolio Command Center thiếu cột vận hành tổng hợp (`src/components/PortfolioView.tsx`):**
   - Đã bổ sung cột `Phiên bản`, `Tiến độ`, `GH / CI / Vercel / DB`, `Lỗi & Hành động tiếp theo` và chỉ báo `Orch %` từ dữ liệu thật.
   - Đã sửa lỗi TypeScript strict-enum khi đối chiếu `p.resources.github.ciStatus`, `DatabaseResourceStatus`, `OpsIncident.status` và `ProjectClassification`.

---

## 3. Kết quả kiểm thử & Adapter Live thực tế

- **Typecheck (`tsc --noEmit`):** PASS (0 lỗi)
- **Production Build (`vite build`):** PASS
- **Dependency Lock (`npm ci --no-audit --no-fund --dry-run`):** PASS
- **Security Scan (hardcoded keys & raw HTML injection):** `CLEAN_SECRETS`, `CLEAN_HTML`
- **Smoke Tests (`npm test`):** **16/16 PASS** (`1.89s`)
- **Reliability & Integration (`npm run test:reliability`):** **52/52 PASS** (`8.40s`)
- **Playwright E2E (`tests/e2e/smoke.spec.ts` Desktop + Mobile, Chromium `1247`):** **6/6 PASS** (`8.4s`)
- **Live Server Check (`/api/health/ready`):** `ok: true`, `schemaVersion: "3.9.0"`, `status: "ready"`, `dbReady: true`
- **Ma trận 8 Adapter thực thi live (`/api/v39/orchestrator/overview`):**
  - `code_workspace`: `EXECUTABLE`
  - `test_runner`: `EXECUTABLE`
  - `documentation_generator`: `EXECUTABLE`
  - `browser_testing`: `AVAILABLE`
  - `gemini_ai`: `CONFIGURED`
  - `database`: `AVAILABLE` (Supabase chính · Neon LAB độc lập; thiếu live credentials trong sandbox)
  - `github`: `MANUAL_REQUIRED` (thiếu `GITHUB_TOKEN` trong sandbox)
  - `vercel`: `MANUAL_REQUIRED` (thiếu `VERCEL_TOKEN` trong sandbox)

---

## 4. Danh sách file thay đổi trong đợt nghiệm thu

- `src/types.ts` — Bổ sung `'rolled_back'` vào `OrchestratorCheckpoint['reason']`.
- `orchestratorEngine.ts` — Thêm `computeIdeaIdempotencyKey`, `GlobalQuotaSnapshot`, `rollbackOrchestratorRunToCheckpoint`, và tích hợp `rollback` + `globalQuota`.
- `server.ts` — Bổ sung `backgroundExecution` trên `/overview`, deterministic dedup trên `POST /runs`, truyền `globalQuota` vào `/step` · `/customer-zero` · `/sandbox-app`, hỗ trợ `rollback` trên `/control`.
- `src/api.ts` — Cập nhật kiểu `backgroundExecution` và action `rollback` kèm `checkpointId`.
- `src/components/OneCommandWorkspace.tsx` — Thêm nút **Rollback** và dòng thông báo trung thực **Giới hạn chạy nền**.
- `src/components/PortfolioView.tsx` — Nâng cấp bảng `Master 44` hiển thị phiên bản, tiến độ, `GH / CI / Vercel / DB`, lỗi & hành động tiếp theo từ dữ liệu thật.
- `src/wikiData.ts` — Cập nhật `W20` về Rollback, Global Quota, dedup và giới hạn chạy nền.
- `tests/reliability.test.mjs` — Thêm **Test 52** kiểm thử Rollback, Global Quota, deterministic dedup và `backgroundExecution`.
- `docs/TTH_V390_ACCEPTANCE_REPORT.md` — Báo cáo nghiệm thu này.

---

## 5. Vấn đề còn tồn tại (Blockers) & Checklist Owner

| Mục | Loại | Hướng xử lý miễn phí đề xuất |
|-----|------|-----------------------------|
| Chưa có `.git` và live tokens (`GITHUB_TOKEN`, `VERCEL_TOKEN`, `DATABASE_URL`, `NEON_*`) trong sandbox | Blocker môi trường | Đồng bộ mã lên `taminhnghia/TTH-V1` qua nút **GitHub**, chạy CI & kiểm tra live trên Vercel Production |
| Chưa có durable background worker chạy nền 24/7 khi đóng trình duyệt | Giới hạn kiến trúc (P2) | Khi cần chạy nền thật, nối GitHub Actions workflow dispatch hoặc Supabase `pg_cron` + worker miễn phí |
| SQL migration V3.9.0 (`supabase/migrations/20261231_v390_orchestrator_proposal.sql`) chưa áp dụng lên Production | Chờ Owner duyệt | Review SQL proposal và tự apply khi sẵn sàng (hệ thống không tự động chạy migration prod) |
| Local container có Chromium `1247` (Playwright `1.66.1` mặc định gọi `1260`) | Môi trường local | CI GitHub Actions cài đúng revision `1260` tự động; local đã xác minh trực tiếp bằng `1247` (`6/6 PASS`) |

---

## 6. Kế hoạch chuyển sang V3.9.1

- **Đánh giá mức sẵn sàng:** **Không còn lỗi nghiêm trọng (P0/P1) trong mã nguồn V3.9.0.**
- **Khuyến nghị:** Sau khi Owner đồng bộ mã lên `taminhnghia/TTH-V1` và xác nhận GitHub Actions CI + Vercel Preview/Production xanh trên commit `3.9.0`, có thể an toàn chuyển sang **V3.9.1** (Premium Design Engine & Visual QA tự động chấm điểm Signature `95/100` kèm bằng chứng ảnh/UX thực tế).
