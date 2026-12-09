# Souq Style | سوق ستايل

مستودع تجهيز حزمة Android لتطبيق **سوق ستايل**.

- **الموقع المنشور:** https://souq-style.floot.app
- **معرّف Android:** `com.souqstyle.marketplace`
- **البنية الخلفية:** Supabase عبر خدمات التطبيق المنشورة.

## بناء APK تلقائيًا مجانًا

تم إعداد GitHub Actions لبناء حزمة Android تجريبية (Debug APK) باستخدام Capacitor، دون استهلاك رصيد بناء Floot.

1. افتح تبويب **Actions** في المستودع.
2. اختر **Build Android APK**.
3. اضغط **Run workflow** ثم **Run workflow** مرة أخرى.
4. انتظر حتى تنتهي المهمة بنجاح.
5. افتح تشغيل workflow الناجح، ثم نزّل artifact باسم **Souq-Style-Android-debug**.

رابط التشغيل: https://github.com/Abomoh2027/SouqStyle-Android/actions/workflows/android-apk.yml

## ملاحظات مهمة حول هذه الحزمة

- هذه الحزمة عبارة عن غلاف Android مبني باستخدام Capacitor يفتح الموقع المنشور داخل التطبيق؛ **ليست إعادة بناء كاملة لمصدر Floot كتطبيق Android أصلي**.
- يلزم اتصال بالإنترنت للوصول إلى الموقع وخدماته.
- ملف Debug APK مناسب للاختبار والتثبيت المباشر، وليس إصدار متجر Google Play موقّعًا بمفتاح نشر.
- قبل اعتماد التطبيق نهائيًا، اختبر تسجيل الدخول والمنتجات والسلة والطلبات والتنقل على هاتف Android.
- إذا تغير عنوان الموقع المنشور، يجب تحديث `server.url` في `capacitor.config.ts`.

## التثبيت

نزّل ملف `app-debug.apk` من artifact، انقله إلى الهاتف، وافتحه. قد يطلب Android السماح بالتثبيت من هذا المصدر. لا تثبّت إلا الملف الناتج من تشغيل GitHub Actions لهذا المستودع.

## الأمان

- لا ترفع ملفات `.env` أو كلمات المرور أو مفاتيح Supabase السرية.
- لا تضمّن مفتاح Supabase `service_role` في تطبيق Android.
- لا تضع مفاتيح توقيع النشر أو بيانات اعتماد في المستودع.
