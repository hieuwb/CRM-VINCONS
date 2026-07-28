# VINCONS HR SaaS Platform

Thu muc nay la lop Client-Server moi cho phan mem tuyen dung HR.

No khong thay doi 4 phan mem offline hien tai. Muc dich la tao nen tang online de migrate dan.

## Thanh phan

- Nginx
- NestJS Backend API
- PostgreSQL
- Redis
- File Storage
- AI Gateway
- Backup Service
- Auto Update Service

## Chay tren VPS Ubuntu

Sau khi co IP/SSH:

```bash
cd /opt/vincons-hr
cp .env.example .env
nano .env
docker compose up -d --build
docker compose ps
```

Ban scaffold dau tien dung `prisma db push` de tao schema nhanh. Khi di vao san pham that, tao migration chinh thuc va doi lai lenh khoi dong backend sang `npm run prisma:migrate`.

## Cau hinh bat buoc

Trong `.env`, doi cac gia tri:

- `APP_DOMAIN`
- `POSTGRES_PASSWORD`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `ENCRYPTION_MASTER_KEY`
- `BACKUP_REMOTE_*`

Tao encryption key 32 byte base64:

```bash
openssl rand -base64 32
```

## Backup

PostgreSQL backup moi 6 gio.

File storage backup hang ngay.

Backup local nam o:

```text
backups/
```

Backup remote day len S3/R2/B2 theo bien `BACKUP_REMOTE_*`.

Restore:

```bash
./scripts/restore.sh ./backups/postgres/postgres-YYYYMMDD-HHMMSS.sql.gz ./backups/files/storage-YYYYMMDD-HHMMSS.tar.gz
```

## Thu muc file

```text
storage/
  company_<company_id>/
    cccd/
    contract/
    medical/
    excel/
```

## Tai lieu

- `docs/ARCHITECTURE.md`
- `docs/MIGRATION_PLAN.md`
- `docs/CLIENT_ADAPTER_PLAN.md`
- `docs/API_CONTRACT.md`
- `docs/INTEGRATION_WIZARD.md`
- `docs/DATABASE_POLICY.md`
- `docs/ADMIN_ACCOUNT_LICENSE.md`

Tren VPS, cap quyen chay script:

```bash
chmod +x scripts/*.sh
```

## Nguyen tac bao mat

- API key AI/Facebook/Zalo chi luu tren server.
- API key duoc ma hoa bang `ENCRYPTION_MASTER_KEY`.
- Client Electron khong duoc biet secret.
- Moi API phai filter theo `company_id`.
