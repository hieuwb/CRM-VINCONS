# Client Adapter Plan

Muc tieu: giu UI Electron hien tai, chi thay lop doc/ghi du lieu.

## Diem cat hien tai

Ung dung dang goi du lieu qua preload `window.api`.

Lop can refactor truoc:

- `shared/store.js`
- `shared/settings.js`
- `shared/candidate.js`
- `shared/electron/preload-common.js`

## Lop moi

Tao `shared/data-provider/`:

```text
shared/data-provider/
  index.js
  local-provider.js
  remote-provider.js
  sync-queue.js
  cache-db.js
```

## Che do chay

- Offline cu: `DATA_MODE=local`
- Online moi: `DATA_MODE=remote`
- Lai/cache: `DATA_MODE=hybrid`

Mac dinh giai doan dau nen de `hybrid`:

- Co mang: goi API server.
- Mat mang: doc cache local.
- Sua khi mat mang: ghi vao sync queue.
- Co mang lai: dong bo len server theo `version`.

## Quy tac chong mat du lieu

- Moi ung vien co `version`.
- Client gui `version` khi sua.
- Server chi chap nhan neu version khop.
- Neu khong khop, tra ve conflict de UI hien: "Ho so nay vua duoc nguoi khac cap nhat, vui long tai lai truoc khi luu."

## Thu tu migrate an toan

1. Them login va token storage tren Electron.
2. Them remote provider nhung chua bat mac dinh.
3. Dong bo danh muc du an, tay nghe, ngan hang.
4. Dong bo ung vien chi doc.
5. Bat sua ung vien qua API voi candidate lock.
6. Bat upload file qua API.
7. Tat ghi truc tiep local cho cac may online.

Khong xoa data local cu. Khi can rollback, doi `DATA_MODE=local`.
