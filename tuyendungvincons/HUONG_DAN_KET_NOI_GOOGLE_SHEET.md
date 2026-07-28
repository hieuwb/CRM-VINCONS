# Ket noi form website voi Google Sheet

Google Sheet nhan ho so:

https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit

## Buoc 1: Tao Apps Script

1. Mo Google Sheet tren.
2. Bam `Extensions` -> `Apps Script`.
3. Xoa code cu neu co.
4. Copy toan bo noi dung file `google-sheet-webhook.gs` vao Apps Script.
5. Bam `Save`.

## Buoc 2: Deploy thanh Web App

1. Bam `Deploy` -> `New deployment`.
2. Chon loai deploy la `Web app`.
3. `Execute as`: chon `Me`.
4. `Who has access`: chon `Anyone`.
5. Bam `Deploy`.
6. Cap quyen Google neu duoc hoi.
7. Copy link `Web app URL`.

## Buoc 3: Gui lai Web App URL

Gui link Web App URL do cho Codex de cau hinh bien Vercel:

```powershell
vercel env add APPLICATION_WEBHOOK_URL production
```

Sau khi cau hinh va deploy lai, ung vien gui form tren website se duoc ghi vao tab `HoSoUngVien` trong Google Sheet.

## Cot du lieu se duoc tao

- ID
- Ngay gui
- Ho ten
- Nam sinh
- Que quan
- So dien thoai
- Du an
- Ngay du kien den
- Tay nghe
- Cap bac tay nghe
- Khac
