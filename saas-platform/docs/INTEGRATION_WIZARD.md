# Integration Wizard cho khach hang khong biet IT

Khong hien cac tu:

- OAuth
- App Secret
- Graph API
- Redirect URI
- Docker
- Database

## Facebook

Man hinh:

1. Tieu de: Ket noi Facebook Page.
2. Nut: Xem huong dan lay Token.
3. O nhap: Dan ma ket noi Facebook.
4. Nut: Kiem tra ket noi.
5. Trang thai:
   - Da ket noi thanh cong.
   - Token het han, vui long lay lai ma moi.
   - Token khong co quyen doc binh luan/tin nhan.

Thong bao loi de hieu:

- "Ma ket noi Facebook da het han. Vui long tao ma moi theo huong dan."
- "Page nay chua cho phep doc tin nhan. Kiem tra lai quyen Page."
- "Khong ket noi duoc Facebook luc nay. Thu lai sau vai phut."

## OpenAI

Man hinh:

1. Tieu de: Ket noi AI ChatGPT.
2. O nhap: API Key.
3. Nut: Kiem tra.
4. Lua chon model de hieu:
   - Nhanh va tiet kiem.
   - Chinh xac cao.
   - Tuy chon nang cao.

Thong bao:

- "API Key hop le."
- "API Key sai hoac da bi khoa."
- "Tai khoan AI het han muc su dung."

## Claude

Tuong tu OpenAI, chi doi ten nha cung cap.

## Gemini

Them ghi chu:

- "Gemini co goi mien phi, phu hop de bat dau."

## Luu secret

Client chi gui secret len server qua HTTPS.
Server ma hoa secret roi luu `IntegrationCredential.encryptedSecret`.
Client chi nhan ve:

```json
{
  "provider": "OPENAI",
  "status": "connected",
  "lastCheckedAt": "2026-07-04T10:00:00.000Z"
}
```

Khong bao gio tra secret ve client.
