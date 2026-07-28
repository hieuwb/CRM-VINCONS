# VINCONS Recruitment Tools

Bộ công cụ hỗ trợ quy trình tuyển dụng gồm các ứng dụng Electron chạy offline,
website tuyển dụng và scaffold nền tảng SaaS.

## An toàn dữ liệu

Repository public này chỉ chứa mã nguồn và dữ liệu mẫu giả.

- Không commit hồ sơ ứng viên, CCCD, số điện thoại, tài khoản ngân hàng hoặc file xuất.
- Không commit token, API key, `.env`, database cục bộ hoặc credential.
- Không commit danh sách liên hệ nội bộ, media nghiệp vụ, bản build và gói phát hành.
- File Excel mẫu nghiệp vụ phải được cấp riêng cho từng môi trường và không nằm trong repo.

Trước khi commit, kiểm tra danh sách file bằng:

```powershell
git status --short
git diff --cached --name-only
```

## Thành phần

- `1-phong-van`: thu thập và chuẩn hóa số điện thoại.
- `2-nhap-lieu`: nhập hồ sơ, OCR/AI và xuất dữ liệu.
- `3-cap-ma`: theo dõi ký hợp đồng và cấp mã.
- `4-tong-hop`: tổng hợp trạng thái.
- `HoTroTuyenDungVincons`: ứng dụng desktop tích hợp.
- `tuyendungvincons`: website tuyển dụng.
- `saas-platform`: backend, AI gateway và cấu hình triển khai bằng Docker.
- `shared`: thư viện dùng chung.

## Kiểm thử

Yêu cầu Node.js và npm.

```powershell
node shared\selftest.js

cd saas-platform\backend
npm ci
npm test -- --runInBand
npm run build
```

## Chạy ứng dụng

Cài dependency trong thư mục thành phần cần dùng rồi chạy:

```powershell
npm ci
npm start
```

Với nền tảng SaaS, sao chép `saas-platform/.env.example` thành `.env`, thay toàn
bộ giá trị `change_me`, sau đó chạy Docker Compose theo
`saas-platform/README.md`.

## Lưu ý

Mã nguồn public không tự chứa cấu hình vận hành, dữ liệu thật hoặc template Excel
nội bộ. Các tài nguyên đó phải được cung cấp ở runtime từ vị trí riêng tư.
