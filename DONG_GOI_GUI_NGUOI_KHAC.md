# Dong goi gui nguoi khac

Chay file:

```bat
package-all.bat
```

Ket qua nam trong thu muc `release`.

Luu y:

- Khong gui thu muc `data` neu khong muon gui API key, Facebook token, Zalo token, ho so, anh CCCD.
- Ban portable build tu `package-all.bat` chi dong goi ma nguon ung dung va `shared`; khong dong goi `data/settings.json`.
- Nguoi nhan nen mo `HoTroTuyenDungVincons` de dung ca 4 phan mem trong 1 cua so. Neu can van co the mo tung phan mem rieng.
- Nguoi nhan vao `Cai dat` va tu nhap key/token rieng:
  - Facebook Page ID / Page Access Token
  - AI key: Gemini, OpenAI hoac Claude
  - Zalo/OCR/diachi.io neu co dung
- Tren may nguoi nhan, key se duoc luu rieng trong thu muc data cua ban portable do.
