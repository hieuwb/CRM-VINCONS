# Tao tai khoan va license

Chay lenh tren VPS:

```bash
cd /opt/vincons-hr
docker compose exec backend npm run admin:create-company-user -- \
  --company="Vincons" \
  --email="admin@vincons.local" \
  --password="DoiMatKhauManh" \
  --name="Quan tri Vincons" \
  --seats=20 \
  --days=365
```

Ket qua se in ra:

- `companyId`
- `email`
- `licenseKey`
- ngay het han

## Vai tro

- `SUPER_ADMIN`: quan tri toan he thong, dung cho chu phan mem.
- `COMPANY_OWNER`: chu cong ty, quan ly user trong cong ty.
- `LEADER`: truong nhom tuyen dung.
- `RECRUITER`: nhan vien tuyen dung.

## Phan quyen thuc te

`SUPER_ADMIN` la quyen IT duy nhat, dung de:

- Tao cong ty moi.
- Tao license key.
- Cau hinh VPS, backup, restore, database, docker.
- Ho tro khi cong ty mat tai khoan Owner hoac can thu hoi license.

`COMPANY_OWNER` khong can biet IT. Trong phan mem Windows, Owner co nut `Quan ly user` de:

- Xem danh sach tai khoan trong cong ty minh.
- Tao tai khoan `LEADER`.
- Tao tai khoan `RECRUITER`.
- Doi vai tro giua `LEADER` va `RECRUITER`.
- Khoa/mo lai tai khoan nhan su trong cong ty.

`COMPANY_OWNER` khong duoc:

- Tao `SUPER_ADMIN`.
- Tao cong ty/license.
- Sua tai khoan Owner khac.
- Truy cap VPS, Docker, database, API secret.
- Xem du lieu cong ty khac.

Quy trinh khuyen dung:

1. IT/Super Admin tao cong ty + Owner + license.
2. Gui cho Owner: link/server, tai khoan Owner, license key.
3. Owner dang nhap phan mem.
4. Owner bam `Quan ly user`.
5. Owner tao Leader/Recruiter va gui tai khoan cho nhan su cua minh.
6. Leader/Recruiter dang nhap bang tai khoan rieng va dung chung du lieu cong ty theo quyen duoc cap.

## License

License key chi hien thi mot lan khi tao. Database chi luu hash, khong luu key goc.

Neu mat key, tao license moi va thu hoi license cu.

## Co che ban quyen trong app Windows

Phan mem Windows can du 3 thong tin de su dung online:

- Tai khoan dang nhap.
- Mat khau.
- License key cua cong ty.

Lan dau dang nhap tren mot may moi, nguoi dung nhap license key vao o `License key`. Server se ghi nhan ma thiet bi cua may do vao bang `LicenseActivation`.

Tu lan sau, cung may do co the dang nhap lai ma khong can nhap license key nua, mien la:

- License con hieu luc.
- May do chua bi khoa kich hoat.
- So may kich hoat chua vuot `seatLimit`.

Neu copy phan mem sang may khac, may moi van phai co tai khoan hop le va license key hop le moi kich hoat duoc. API key AI va du lieu cong ty khong luu trong client Windows.

## Xu ly khi doi may hoac mat may

Dang nhap VPS va khoa kich hoat cu:

```bash
cd /opt/vincons-hr
docker compose exec -T postgres sh -lc 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
update "LicenseActivation"
set "isActive" = false, note = 'Thu hoi kich hoat'
where "deviceName" = 'TEN_MAY_CAN_THU_HOI';
SQL
```

Sau do nguoi dung dang nhap tren may moi va nhap lai license key.

## Kiem tra so may da kich hoat

```bash
cd /opt/vincons-hr
docker compose exec -T postgres sh -lc 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
select
  la."deviceName",
  u.email,
  la."firstSeenAt",
  la."lastSeenAt",
  la."isActive"
from "LicenseActivation" la
left join "User" u on u.id = la."userId"
order by la."lastSeenAt" desc;
SQL
```
