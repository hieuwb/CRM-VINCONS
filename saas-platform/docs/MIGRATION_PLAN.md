# Lo trinh chuyen offline sang online

## Diem hien tai

App hien dang luu du lieu local qua:

- `shared/store.js`
- `data/phong-van/phones.json`
- `data/nhap-lieu/workers.json`
- `data/cap-ma/workers.json`
- `data/tong-hop/workers.json`
- `data/settings.json`
- `data/_secure/*`

UI goi API noi bo qua:

- `shared/electron/preload-common.js`
- `shared/electron/common.js`

Day la diem cat tot: giu UI, doi tang data provider.

## Refactor khong pha chuc nang

### Buoc 1: Tao interface data provider

Them lop:

```text
shared/data/local-provider.js
shared/data/online-provider.js
shared/data/sync-queue.js
```

Moi handler trong `shared/electron/common.js` goi provider thay vi goi thang `S.store`.

### Buoc 2: Login

Them man Login vao app hop nhat:

- email
- mat khau
- nho dang nhap
- trang thai online/offline

Token luu trong Windows Credential Manager hoac encrypted local store.

### Buoc 3: Cache offline

Client cache:

- danh sach ung vien gan day
- danh muc du an/tay nghe/ngan hang
- queue cac thay doi chua sync

Khong cache:

- API key
- secret/token Facebook/Zalo/OpenAI

### Buoc 4: Dong bo

Moi record co:

- server_id
- local_id
- version
- updated_at
- sync_status

Khi co mang:

1. Push queue local len server.
2. Neu conflict, server tra ve conflict.
3. Client hien thong bao de nguoi dung chon tai lai/ghi chu.
4. Pull thay doi moi ve cache.

### Buoc 5: Module dau tien nen migrate

Thu tu it rui ro:

1. Project/danh muc.
2. Candidate list.
3. Comment/call log.
4. Candidate detail.
5. File upload.
6. OCR/AI.
7. Excel export/import.
8. Facebook/Zalo/TikTok integration.

## Khong lam ngay

- Khong xoa `data` local.
- Khong chuyen tat ca logic cung luc.
- Khong de client gui `company_id` tuy tien.
- Khong luu API key tren client.
