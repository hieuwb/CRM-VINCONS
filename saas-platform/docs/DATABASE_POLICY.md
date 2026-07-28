# Database Policy

## Tenant scope

Moi bang nghiep vu phai co:

```text
company_id
created_at
updated_at
```

Moi query doc/ghi phai co filter theo `company_id`.

## Bang ngoai le

- `Company`: bang goc cua tenant.
- `User`: `company_id` co the null neu la Super Admin.

## Khong luu vao DB

- Anh CCCD.
- Hop dong.
- Giay kham suc khoe.
- File Excel.
- File media lon.

Chi luu duong dan file trong `FileAsset.storagePath`.

## Du lieu nhay cam

Can ma hoa:

- API Key.
- Facebook/Zalo token.
- CCCD neu sau nay yeu cau bao mat cao hon.
- So tai khoan ngan hang neu can.

## Audit

Moi hanh dong sau phai ghi `ActivityLog`:

- Tao/sua/xoa ung vien.
- Doi trang thai.
- Gan nhan su phu trach.
- Import Excel.
- Export Excel.
- Luu/cap nhat integration token.
- Restore backup.
