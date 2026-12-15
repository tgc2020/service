# Elektrofoni Teknik Servis — Full-Stack Cloudflare Workers + D1

نظام متكامل لإدارة مراكز الصيانة والدعم الفني، مبني بالكامل ليعمل على **Cloudflare Workers** وقاعدة بيانات **Cloudflare D1** دون الحاجة لخوادم خارجية.

## هيكل المشروع
- `wrangler.jsonc` — إعدادات الربط مع Cloudflare Workers و Static Assets وقاعدة بيانات D1 (`DB`).
- `schema.sql` — هيكل جداول قاعدة البيانات (`tickets`, `ticket_logs`, `users`, `sessions`, `settings`).
- `src/index.js` — الواجهة الخلفية (REST API) والمصادقة والتخزين التلقائي في D1.
- `public/index.html` — واجهة المستخدم الكاملة باللغتين التركية والعربية مع قوالب الطباعة.

## خطوات التشغيل والنشر على Cloudflare

1. ارفع محتويات هذا المجلد إلى مستودع GitHub المربوط بمشروعك `tgc2027` في Cloudflare Workers & Pages.
2. في لوحة تحكم **Cloudflare**:
   - انتقل إلى **Storage & Databases > D1 SQL Database** وأنشئ قاعدة بيانات جديدة باسم `teknik-servis-db`.
   - افتح مشروعك `tgc2027` وانتقل إلى **Settings > Bindings** ثم اضغط **Add > D1 Database**:
     - **Variable name:** `DB`
     - **D1 database:** اختر `teknik-servis-db`
3. اضغط **Retry deployment** (أو ارفع تحديثاً لـ GitHub) وسيتم بناء الجداول تلقائياً عند أول تشغيل!

## حسابات الدخول الافتراضية (كلمة المرور للجميع: `1234`)
- `bilgisayar` — موظف فرع المركز (صلاحية قسم الشحن)
- `admin` — مدير النظام (صلاحيات كاملة + إدارة الموظفين والإعدادات)
- `ikna1` — موظف وحدة المتابعة والموافقة على الأسعار (`İKNA BİRİMİ`)
- `teknik1` — فني الصيانة (`OFİS TAMİR`)
