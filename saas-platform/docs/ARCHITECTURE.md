# Kien truc SaaS HR Multi-tenant

Muc tieu: nang cap tu app offline Windows sang Client-Server/SaaS ma khong pha cac chuc nang hien co.

## Nguyen tac chinh

- Giu UI/UX Electron hien tai.
- Khong xoa luong offline ngay lap tuc.
- Them lop `Online Data Adapter` de thay dan `shared/store.js`.
- Moi ban ghi nghiep vu deu co `company_id`.
- Client khong giu API key AI/Facebook/Zalo.
- Server la noi duy nhat thuc thi logic nghiep vu quan trong.
- Backup bat buoc theo 3-2-1.

## Thanh phan

### Client Windows Electron

Client chi lam:

- Login.
- Render UI.
- Upload anh/file.
- Goi Backend API.
- Cache khi mat mang.
- Dong bo khi co mang.

Client khong lam:

- Khong luu API key that.
- Khong quyet dinh phan quyen.
- Khong ghi de du lieu neu version tren server da thay doi.

### Nginx

- Reverse proxy cho Backend API va websocket.
- Gioi han dung luong upload.
- Phuc vu file public neu can.
- Sau nay gan SSL Let's Encrypt.

### NestJS Backend

Module doc lap:

- Auth
- Tenancy
- Candidates
- Projects
- Comments
- Calls
- Files
- OCR
- Notifications
- Integrations
- Activity Logs
- Backup Orchestration

Backend bat buoc:

- Kiem tra JWT.
- Kiem tra `company_id` moi API.
- Ghi ActivityLog voi hanh dong quan trong.
- Dung Repository Pattern, khong goi Prisma truc tiep tu controller.
- Dung version/lock de tranh xung dot.

### PostgreSQL

Nguon du lieu chinh. Cac bang nghiep vu co `company_id`.

Ngoai le:

- `Company` la bang goc cua tenant.
- `User.company_id` co the null voi Super Admin.

### Redis

- Session/cache ngan han.
- Websocket presence.
- Candidate lock TTL.
- Queue nhe cho notification/sync.

### File Storage

Khong luu file vao DB.

Duong dan:

```text
storage/
  company_<company_id>/
    cccd/
    contract/
    medical/
    excel/
```

DB chi luu `storage_path`, `mime_type`, `size`, `category`.

### AI Gateway

Service noi bo, khong expose Internet.

Backend lay key cua cong ty tu DB, giai ma trong server, goi AI Gateway. Client khong bao gio nhin thay key.

## Multi-tenant Security

Moi request co:

- JWT user id
- role
- company_id

Moi query phai filter:

```ts
where: {
  companyId: user.companyId,
}
```

Khong nhan `company_id` tu body client cho user thuong. Server lay tu JWT/session.

## Chong xung dot khi nhieu HR cung sua

Dung 2 lop:

1. Candidate Lock
   - Khi HR mo chi tiet de sua, server tao lock 5 phut.
   - HR khac thay trang thai "dang duoc xu ly boi ...".
   - Lock duoc gia han khi user con thao tac.

2. Optimistic Version
   - Moi Candidate co `version`.
   - Client gui `version` khi luu.
   - Neu server version da doi, tra loi: "Ho so da duoc nguoi khac sua, vui long tai lai".

## Realtime

Dung Socket.IO qua NestJS Gateway:

- candidate.created
- candidate.updated
- candidate.locked
- candidate.unlocked
- comment.created
- callLog.created
- notification.created

Room websocket theo company:

```text
company:<company_id>
candidate:<candidate_id>
```

## Backup 3-2-1

- 3 ban sao: database hien tai, backup local, backup remote.
- 2 loai luu tru: VPS disk + object storage.
- 1 ban ngoai VPS: R2/B2/S3.

Lich:

- PostgreSQL: moi 6 gio.
- File Storage: moi ngay.
- Log ket qua backup vao `/backups/logs/backup.log`.
- Restore bang script `scripts/restore.sh`.

## Migration an toan

Giai doan 1: Dong goi online platform, chua sua client.

Giai doan 2: Them login vao Electron.

Giai doan 3: Them `OnlineApiAdapter` song song voi `LocalJsonStore`.

Giai doan 4: Dong bo 1 chieu local -> server cho du lieu cu.

Giai doan 5: Bat realtime/collaboration.

Giai doan 6: Tat logic nghiep vu quan trong tren client, chuyen sang server.

Giai doan 7: Chi giu offline cache/sync queue tren client.
