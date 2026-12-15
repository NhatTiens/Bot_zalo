# G2 local/test runbook

## Local setup
Yêu cầu Node 22.x, Docker Compose v2, npm registry truy cập được. Kiểm tra `node -v`, `docker version`, `docker compose version`.

Windows PowerShell, ở thư mục gốc dự án:
```powershell
Copy-Item infrastructure/.env.example infrastructure/.env
Copy-Item apps/api/.env.example apps/api/.env
```
Ubuntu/macOS:
```bash
cp infrastructure/.env.example infrastructure/.env
cp apps/api/.env.example apps/api/.env
```
Thay hai password mẫu bằng hai chuỗi ngẫu nhiên riêng (ký tự chữ/số, dài >=24). Giữ khớp password trong cả hai file và URL; DB port mặc định 55432, API 3000. Không commit .env. Dùng môi trường mới; PostgreSQL init roles chỉ chạy khi volume mới. Không đổi password env rồi kỳ vọng volume cũ tự cập nhật.

```bash
npm ci
npm test
npm --prefix apps/api install
npm --prefix apps/api run generate
npm --prefix apps/api run schema:validate
npm --prefix apps/api run typecheck
npm --prefix apps/api run build
docker compose --env-file infrastructure/.env up -d --wait db
npm --prefix apps/api run migrate
npm start
```
Lần đầu `npm install` sinh backend lockfile; kiểm tra dependency audit, lưu lockfile và dùng `npm ci` các lần sau. Không có lockfile backend trong RC vì registry không truy cập được. `prisma generate`/`validate` cần DATABASE_URL cho validate; CLI tự đọc `.env` tại apps/api. Các lệnh migration dùng `MIGRATION_DATABASE_URL`; app chỉ dùng `DATABASE_URL` role runtime, không đọc khóa migrator để chạy query. Khi chạy container API, không truyền secret migrator vào container API.

PowerShell: `Invoke-RestMethod http://127.0.0.1:3000/health/live`; `Invoke-RestMethod http://127.0.0.1:3000/health/ready`; `Invoke-RestMethod http://127.0.0.1:3000/api/v1/meta`. Ubuntu: curl cùng URL. Kỳ vọng live/ready 200 {"status":"ok"}; ready 503 {code:"NOT_READY",message:...,requestId:...} khi DB không sẵn sàng. Metadata phase G2, productionReady=false, externalActions=false. GET không có auth ở 3 endpoint vì không có dữ liệu cá nhân.

Tạo OpenAPI thật: `npm --prefix apps/api run openapi`. Bật `DOCS_ENABLED=true` chỉ local nếu cần `/docs-json`, không có Swagger UI mặc định. G1 full OpenAPI chỉ là design.

## Docker full stack
Sau khi đã sinh backend lockfile:
```bash
docker compose --env-file infrastructure/.env --profile backend up -d --build
```
Không chạy song song với API host đang chiếm cổng 3000. DB và API publish loopback; API chạy user node. Dừng `docker compose --env-file infrastructure/.env --profile backend down` (giữ volume).

## Integration test (isolated)
CI tự tạo volume mới tutor_test, chạy migration hai lần, integration test, outage, audit và build. Có thể chạy riêng local với một compose project mới và port khác (vd `docker compose -p tutor-g2-test ...`), DB_NAME=tutor_test, DB_PORT=55433, đổi `.env` backend test phù hợp hoặc đặt biến môi trường shell. APP_ENV=test; URL runtime và migration phải trỏ tutor_test. Không dùng dữ liệu thật, không chạy trên dev database. Dùng `npm --prefix apps/api test` sau build. Script outage thiết kế cho CI compose mặc định có tutor_test; không dùng cho compose project khác nếu chưa sửa tham số. Dọn volume test sau khi kiểm thử bằng `docker compose -p tutor-g2-test down -v` chỉ nếu xác nhận đúng project và toàn bộ dữ liệu có thể bỏ.

## Backup/rollback
Migration đầu tiên có BEGIN/COMMIT; PostgreSQL rollback nếu SQL thất bại. Không tự `migrate resolve` hoặc `db push` để vượt lỗi. G2 local empty DB có thể tạo lại volume mới sau khi xác nhận không có dữ liệu cần giữ. Nếu có dữ liệu dev, export `pg_dump` bằng migration role, lưu ngoài repo và thử restore DB cô lập. Không drop volume chứa dữ liệu cá nhân. G2 chưa thực hiện restore drill; phải làm trước gate G2 đầy đủ. Không có down migration tự động cho database đã ghi dữ liệu; triển khai thực dùng forward fix hoặc restore bản đã kiểm tra.

## CI và lỗi
- EAI_AGAIN/ENOTFOUND: kiểm tra DNS/Internet và npm registry; không tắt TLS.
- Prisma chưa generate: chạy generate rồi build.
- 503: kiểm tra `docker compose ... ps`, migration status, runtime user đúng, RLS/role được tạo từ volume mới.
- 404 auth/login: bình thường, G3 chưa làm.
- GitHub Actions: đưa source lên repo private, xem cả hai job. Nếu thiếu quyền scan/action thì xử lý CI, không bỏ gate. Download backend-lockfile artifact và review trước commit; chạy lại CI với lockfile đã commit. Chưa có deployment production.
