# Du lieu ung vien de lai o dau?

## Ban chay local tren may tinh

Neu mo website bang `tuyendungvincons/start.bat`, ho so ung vien duoc luu tai:

- `tuyendungvincons/data/applications.json`
- `tuyendungvincons/data/applications.csv`

File CSV co the mo bang Excel.

## Ban online tren Vercel

Vercel khong luu file du lieu ben vung tren server. API online hien dang gui ho so den bien moi truong:

```text
APPLICATION_WEBHOOK_URL
```

Neu chua cau hinh webhook nay trong Vercel, ung vien bam gui form se thay thong bao website online chua cau hinh noi nhan ho so, va ban se khong co du lieu moi.

## Cach nen lam de lay du lieu online

Nen tao mot webhook luu vao Google Sheet, Airtable, Notion, CRM noi bo hoac mot API rieng. Sau do vao Vercel:

1. Mo project `tuyendungvincons`.
2. Vao Settings > Environment Variables.
3. Them bien `APPLICATION_WEBHOOK_URL`.
4. Gia tri la duong link webhook nhan ho so.
5. Redeploy website.

Sau khi cau hinh xong, moi form ung vien tren website se duoc POST JSON ve webhook do.
