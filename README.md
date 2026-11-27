# خطوة بلان · Khatwa Plan 📐

> تطبيق هندسي احترافي لرسم المخططات المعمارية خطوة بخطوة وتصديرها مباشرة إلى برامج الأوتوكاد (DXF)  
> *A professional engineering floor-plan sketching tool, exportable directly to AutoCAD (DXF) and CAD systems.*

---

## ✨ المميزات الرئيسية · Key Features

- **الدقة الهندسية (Engineering Precision)**: رسم الحوائط بالسنتيمتر مع دعم الأرقام العشرية (مثل `125.5` أو `125.25`).
- **نقل القلم لأي نقطة (Adjustable Start / Pen Point)**: إكمال الرسم من أي زاوية موجودة (التقاط تلقائي للزوايا)، أو أي نقطة على اللوحة (تقريب لأقرب 1 سم)، أو بإدخال إحداثيات `(X, Y)` دون بدء صفحة جديدة.
- **الأبواب والشبابيك والارتفاعات وعكس الباب (Doors, Windows, Heights & 4-Way Mirror)**:
  - إدخال العرض (إجباري)، الارتفاع (اختياري)، وارتفاع الجلسة للشبابيك (`Sill Height`).
  - عكس فتح الباب في 4 اتجاهات (`Start / End` × `Left / Right`) مع معاينة حية مطابقة لاتجاه الحائط، وإمكانية تعديل أي باب أو شباك بالضغط عليه لاحقاً.
- **النصوص والقائمة السريعة (Text Labels & Quick Presets)**: إضافة نصوص عربية وإنجليزية في أي مكان على المخطط يدوياً أو من قائمة شائعة جاهزة (`باب / Door`، `شباك / Window`، `غرفة نوم / Bedroom`، `مطبخ / Kitchen`، ...) مع إمكانية سحبها وتحريكها بسهولة.
- **ملاحظات الموقع بالضغط المطوّل (Long-Press Site Notes)**: الضغط المطوّل في أي مكان (أو كليك يمين / زر الملاحظات) لإضافة ملاحظات طويلة تُحفظ كدبابيس مرقّمة (`#1`, `#2`, …) يمكن سحبها وتحريكها أو الضغط عليها للقراءة والتعديل، مع فهرس للانتقال السريع لأي ملاحظة.
- **تصدير DXF و JSON احترافي (AutoCAD DXF & JSON v2 Export)**: ملفات DXF متوافقة مع AutoCAD وLibreCAD وRevit بطبقات منفصلة (`WALL`, `DOOR`, `WINDOW`, `TEXT`, `NOTE`) مع ترميز النصوص العربية (`\U+XXXX` + جدول `STYLE`) وأقواس فتح معكوسة بدقة.
- **حفظ سحابي وسجل مخططات (Cloud Save & History)**: حفظ المخططات عبر Firebase Firestore (مع التحديث التلقائي للمخططات القديمة v1 → v2) وعرض إحصائيات الحوائط والفتحات والنصوص والملاحظات.
- **وضع الزائر الكامل (Full Guest Mode)**: استخدام فوري لجميع أدوات الرسم والتعديل والتصدير دون تسجيل حساب (باستثناء الحفظ السحابي والسجل).
- **ثنائي اللغة بالكامل + دليل استخدام مدمج (Bilingual AR / EN + In-App Guide)**: واجهة عربية أصيلة (RTL) مع تبديل فوري للإنجليزية (LTR)، وزر **«طريقة الاستخدام / How to use»** داخل اللوحة الجانبية.
- **جاهز للموبايل (Mobile-First, Android & iOS Ready)**: تجربة لمس سلسة (السحب، التكبير بإصبعين، الضغط المطوّل، استجابة الاهتزاز) متوافقة مع الهواتف والأجهزة اللوحية، ومهيأة لبناء تطبيقات Android وiOS عبر Capacitor.

---

## 🛠️ التقنيات المستخدمة · Tech Stack

- **Framework**: Svelte 5 (Runes)
- **Language**: TypeScript 6 (Strict Mode)
- **Bundler**: Vite 8
- **Canvas Engine**: HTML5 Canvas 2D (Pure TypeScript)
- **Backend & Auth**: Firebase Auth (Google Provider) & Firestore (`schema v2`)
- **Testing**: Vitest (88 automated tests across 13 suites)
- **Mobile Bridge (Upcoming)**: Capacitor for Android (Google Play) & iOS (App Store)

---

## 🚀 التشغيل والتطوير · Getting Started

### المتطلبات · Prerequisites
- [Node.js](https://nodejs.org/) (v20 أو أحدث)
- npm

### خطوات التشغيل · Steps

1. **تثبيت الحزم (Install Dependencies)**:
   ```bash
   npm install
   ```

2. **تشغيل الخادم المحلي (Start Dev Server)**:
   ```bash
   npm run dev
   ```
   افتح المتصفح على: `http://localhost:5173`  
   *(لاختبار التطبيق على الهاتف عبر نفس شبكة Wi-Fi: `npm run dev -- --host`)*

3. **فحص الأنواع البرمجية (Type Check)**:
   ```bash
   npm run check
   ```

4. **تشغيل الاختبارات التلقائية (Run Tests)**:
   ```bash
   npm test
   ```

5. **بناء النسخة النهائية والمعاينة (Build & Preview Production)**:
   ```bash
   npm run build
   npm run preview
   ```

---

## 📄 التوثيق المعماري · Documentation

للاطلاع على تفاصيل البنية الهندسية، قواعد البيانات (Firestore Rules)، وشرح كل ملف، راجع ملف [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md).
