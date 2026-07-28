# VINCONS — Phỏng vấn

Lấy SĐT từ Facebook/TikTok, lọc số, theo dõi Zalo/gọi và chuyển hồ sơ sang nhóm nhập liệu.

## Chạy

Bấm đúp **`start.bat`**.

## Tính năng

- **Lấy SĐT**: Facebook (**comment bài viết + tin nhắn Messenger** của Page) / TikTok (dán comment) / nhập danh sách - CSV.
- Tự **lọc trùng / sai / rác** (chuẩn hóa đầu số di động VN).
- Theo dõi mỗi số: Zalo (Có/Không), Kết bạn, Kết quả gọi, Đã nhận CCCD, Đã chuyển nhóm.
- Lọc **Ưu tiên gọi** (có Zalo + chưa gọi lên đầu), tìm kiếm theo SĐT.

## Cài đặt cần điền (nút ⚙️)

- **Facebook**: Page Access Token + Page ID. _Token hết hạn khi logout → lấy long-lived token mới từ Graph API Explorer / System User._
- **TikTok**: token (hoặc dán comment thủ công).
- **Zalo**: theo dõi thủ công (Zalo không có API kết bạn cá nhân).

Chi tiết: xem `..\HUONG_DAN.md`.
