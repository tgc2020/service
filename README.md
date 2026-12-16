
نظام متكامل لإدارة مراكز الصيانة والدعم الفني، مبني بالكامل ليعمل على **Cloudflare Workers** وقاعدة بيانات **Cloudflare D1** دون الحاجة لخوادم خارجية.

## هيكل المشروع
- `wrangler.jsonc` — إعدادات الربط مع Cloudflare Workers و Static Assets وقاعدة بيانات D1 (`DB`).
- `schema.sql` — هيكل جداول قاعدة البيانات (`tickets`, `ticket_logs`, `users`, `sessions`, `settings`).
- `src/index.js` — الواجهة الخلفية (REST API) والمصادقة والتخزين التلقائي في D1.
- `public/index.html` — واجهة المستخدم الكاملة باللغتين التركية والعربية مع قوالب الطباعة.
