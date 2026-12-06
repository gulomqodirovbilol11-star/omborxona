# 🛒 3D Mini Magazin va Ombor Nazorati (Real-time & Mobil QR-Pay)

Ushbu loyiha zamonaviy **Three.js (3D interaktiv javon)**, **Python FastAPI Backend**, **SQLite ma'lumotlar bazasi**, **Real-time WebSockets**, **QR-kod generatsiyasi**, **Kamera Skaneri** hamda **Telefon orqali mobil xarid va elektron kassa cheki chiqarish** tizimini o'z ichiga oladi.

---

## 🌟 Yangi Kengaytirilgan Imkoniyatlar

### 1. ⚡ Backend va Real-time Sinxronizatsiya
- **FastAPI + SQLite server:** Mahalliy tarmoqda (`0.0.0.0:8000`) ishlaydi, kompyuter va bitta Wi-Fi tarmog'idagi barcha telefonlarni bog'laydi.
- **WebSocket & 1s Polling:** Telefonda tovar sotib olinganda:
  - Kompyuter ekranidagi 3D javondan o'sha mahsulot modeli silliq animatsiya bilan yuqoriga ko'tarilib yo'qoladi.
  - Ekranda **"📱 Telefondan yangi sotuv: Mahsulot nomi (+Summa)"** bildirishnomasi chiqadi.
  - Kassa qo'ng'irog'i (cha-ching) va bayramona konfetti effekti ishlaydi.
  - Qoldiqlar va umumiy tushum darhol barcha qurilmalarda yangilanadi.

### 2. 📱 Mahsulot QR-kodlari va Sayt Ichidagi Kamera Skaneri
- **QR-kod ko'rish va Chop etish:** Har bir mahsulot kartochkasida **"QR-kod"** tugmasi mavjud. Bosilganda telefon orqali to'g'ridan-to'g'ri xarid qilish sahifasiga olib boruvchi dinamik QR-kod (`http://<LOKAL_IP>:8000/checkout.html?id=...`) va do'kon vitrinasi uchun **"🖨️ Chop etish (Print)"** imkoni chiqadi.
- **📷 Sayt ichidagi QR Skaner:** Headerdagi **"📷 QR Skaner"** tugmasi orqali veb-kamera yoki telefon kamerasi ishga tushadi va qog'ozdagi QR-kodni skaner qilib darhol xarid oynasini ochadi.

### 3. 🧾 Telefon Uchun Xarid va Elektron Kassa Cheki (`/checkout.html`)
Telefon orqali QR-kod skaner qilinganda mobil qurilmalarga to'liq moslashgan zamonaviy sahifa ochiladi:
- Mahsulot nomi, narxi, ombordagi qoldiq indikatori.
- Miqdorni tanlash (`- 1 +`), ombordagi qoldiqdan oshirib bo'lmaydi.
- Mahsulot tugaganda ogohlantirish va tugmaning bloklanishi.
- **Haqiqiy Termal Kassa Cheki (Thermal Receipt):**
  - Chek raqami (masalan: `#CHK-20261121-8392`), sana va vaqt.
  - Mahsulot nomi, miqdori, birlik narxi va umumiy to'langan summa.
  - To'lov turi: *Mobil QR To'lov*.
  - Yashil **"TO'LANDI / PAID"** muhri va shtrix-kod.
  - **"📥 Chekni rasm qilib yuklab olish"** tugmasi (`html2canvas`).

---

## 🚀 Ishga Tushirish Bo'yicha Oddiy Qo'llanma

### 1-qadam: Serverni ishga tushirish
Kompyuteringiz terminalida (PowerShell yoki CMD) loyiha papkasiga kiring va quyidagi buyruqni bering:

```powershell
python server.py
```

Server ishga tushganda terminalda quyidagicha xabar chiqadi:
```text
============================================================
🚀 3D Mini Magazin va Ombor Serveri Ishga Tushmoqda
🖥️  Kompyuter brauzerida: http://localhost:8000
📱 Telefon brauzerida:  http://192.168.80.188:8000
🛒 Telefon xarid havolasi: http://192.168.80.188:8000/checkout.html?id=bread
============================================================
```

> **Eslatma:** Kompyuteringizning joriy lokal IP manzili server tomonidan avtomatik aniqlanadi (masalan: `192.168.80.188`) va saytning yuqori panelida ham ko'rinib turadi.

---

### 2-qadam: Kompyuterda Asosiy 3D Sahifani Ochish
Brauzeringizda (Chrome, Edge yoki Firefox) quyidagi manzilni oching:
👉 **`http://localhost:8000`**

Siz 3D savdo zalini, ko'p qavatli javonlarni, tovarlarni va boshqaruv panelini ko'rasiz.

---

### 3-qadam: Telefon Orqali Skaner Qilish va Xarid Qilish
1. Telefoningiz va kompyuteringiz **bitta Wi-Fi tarmog'iga** ulanganligiga ishonch hosil qiling.
2. Kompyuter ekranidagi istalgan mahsulotning (masalan, **Sut** yoki **Shokolad**) kartochkasidagi **"QR-kod"** tugmasini bosing.
3. Telefoningizning oddiy kamerasini ochib, ekrandagi QR-kodni skaner qiling (yoki telefon brauzeriga `http://192.168.80.188:8000/checkout.html?id=milk` deb yozing).
4. Telefonda xarid sahifasi ochiladi:
   - Miqdorni tanlang (masalan, 2 dona).
   - **"Sotib olish va Chek olish"** tugmasini bosing.
5. **Natija:**
   - Telefoningizda rasmiy **Elektron Kassa Cheki** paydo bo'ladi va uni rasm qilib yuklab olishingiz mumkin.
   - Shu paytning o'zida kompyuter ekranidagi 3D javondan mahsulotlar real-time animatsiya bilan ko'tarilib yo'qoladi, kassa ovozi chalinadi va yangi sotuv bildirishnomasi chiqadi!

---

## 📁 Loyiha Strukturasi

```text
Omborxona/
├── index.html        # Asosiy 3D savdo zali, boshqaruv HUD va QR modallar
├── style.css         # Dark glassmorphism, UI dizayn va print uslublari
├── app.js            # Three.js 3D javon, animatsiyalar, WebSocket va kamera skaneri
├── checkout.html     # Telefon uchun moslashgan xarid va elektron chek sahifasi
├── server.py         # FastAPI backend, SQLite bazasi va real-time WebSocket
├── ombor.db          # SQLite ma'lumotlar bazasi (mahsulotlar va sotuvlar tarixi)
└── README.md         # To'liq hujjatlashtirish va yo'riqnoma
```

---

## 🛠️ Muammolarni Bartaraf Etish (FAQ)

- **Telefon ulanmayapti?**
  1. Telefoningiz va kompyuteringiz bitta Wi-Fi routerga ulanganini tekshiring.
  2. Windows Firewall (Brandmauer) so'rov chiqarganda "Ruxsat berish (Allow access)" tugmasini bosing yoki port 8000 ga ruxsat bering.
- **Veb-kamera skaneri ochilmadi?**
  - Brauzer kamera ruxsatini so'raganda "Allow (Ruxsat berish)" tugmasini bosing. Kamera orqali skaner qilish uchun `localhost` yoki `https` tavsiya etiladi.
