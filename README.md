# Souq Style | سوق ستايل

## العربية

مستودع تجهيز غلاف Android لتطبيق **سوق ستايل** المبني باستخدام Capacitor.

- **الموقع المنشور:** https://souq-style.floot.app
- **معرّف Android:** `com.souqstyle.marketplace`
- **البنية الخلفية:** خدمات التطبيق المنشورة، مع قاعدة بيانات ومصادقة التطبيق الحالية.

### اللغات وتحديث الواجهات

التطبيق يدعم العربية والإنجليزية. يتم حفظ اللغة المختارة في `localStorage` تحت المفتاح `souq-style-language`؛ اللغة الافتراضية العربية، ويتم ضبط اتجاه الصفحة تلقائياً إلى RTL للعربية وLTR للإنجليزية.

**مصدر واجهات المستخدم الفعلي هو مشروع Floot**. ملف `capacitor.config.json` يوجّه غلاف Android إلى الموقع المنشور، لذلك تظهر تحديثات واجهات Floot المنشورة عند فتح التطبيق مجدداً مع اتصال بالإنترنت، ولا تحتاج تغييرات الواجهة المنشورة وحدها إلى إعادة بناء APK.

يوجد مجلد `floot-source-snapshot/` كنسخة مرجعية من ملفات المصدر التي تم تحديثها. هذه النسخة للأرشفة والمراجعة فقط؛ ليست مشروع React مستقلاً ولا تدخل في بناء APK. حافظ على Floot كمصدر الحقيقة لتجنب اختلاف نسختين من نفس الواجهة.

### تنزيل التطبيق وبناء APK مجانًا

**رابط التنزيل المباشر لآخر إصدار ناجح (APK):**
https://github.com/Abomoh2027/SouqStyle-Android/releases/latest/download/Souq-Style-Android.apk

صفحة الإصدارات: https://github.com/Abomoh2027/SouqStyle-Android/releases

يُنشئ GitHub Actions الحزمة تلقائيًا عند تحديث إعدادات Android أو عند تشغيل البناء يدويًا. بعد نجاح كل بناء، تُنشر الحزمة في صفحة الإصدارات برابط ثابت لا يعتمد على مدة صلاحية Artifacts.

رابط تشغيل البناء وسجل نتائجه: https://github.com/Abomoh2027/SouqStyle-Android/actions/workflows/android-apk.yml

### ملاحظات مهمة حول هذه الحزمة

- هذه الحزمة غلاف Android مبني باستخدام Capacitor يفتح الموقع المنشور داخل التطبيق؛ **ليست إعادة بناء كاملة لمصدر Floot كتطبيق Android أصلي**.
- يلزم اتصال بالإنترنت للوصول إلى الموقع وخدماته.
- ملف Debug APK مناسب للاختبار والتثبيت المباشر، وليس إصدار Google Play موقّعاً بمفتاح نشر.
- اختبر تسجيل الدخول والمنتجات والسلة والطلبات والتنقل على هاتف Android قبل الاعتماد النهائي.
- إذا تغير عنوان الموقع المنشور، حدّث `server.url` في `capacitor.config.json`.

### التثبيت

نزّل `app-debug.apk` من artifact، وانقله إلى الهاتف، ثم افتحه. قد يطلب Android السماح بالتثبيت من هذا المصدر. لا تثبّت إلا الملف الناتج من تشغيل GitHub Actions لهذا المستودع.

### الأمان

- لا ترفع ملفات `.env` أو كلمات المرور أو مفاتيح Supabase السرية.
- لا تضمّن مفتاح Supabase `service_role` في تطبيق Android.
- لا تضع مفاتيح توقيع النشر أو بيانات اعتماد في المستودع.

---

## English

This repository packages the Android **Capacitor shell** for Souq Style.

- **Published web app:** https://souq-style.floot.app
- **Android application ID:** `com.souqstyle.marketplace`
- **Backend:** the existing published app services, authentication and database.

### Bilingual interface and update flow

The app supports Arabic and English. The selected language is persisted in `localStorage` under `souq-style-language`. Arabic is the default; the document direction switches to RTL for Arabic and LTR for English.

**Floot is the source of truth for the actual user interface.** `capacitor.config.json` points the Android shell to the published website. Once a UI change is published from Floot, the Android shell receives that change the next time it opens with an internet connection. A web UI change alone does not require rebuilding the APK.

The `floot-source-snapshot/` directory is an archival reference of the changed Floot files. It is not a standalone React project and is not included in the APK build. Keep Floot as the canonical UI source to avoid maintaining two competing implementations.

### Download the Android app for free

**Direct download of the latest successful APK:**
https://github.com/Abomoh2027/SouqStyle-Android/releases/latest/download/Souq-Style-Android.apk

Releases page: https://github.com/Abomoh2027/SouqStyle-Android/releases

GitHub Actions builds the Capacitor Debug APK automatically after Android shell/workflow changes or when manually started. Each successful build is attached to a GitHub Release, giving the APK a stable download link instead of a 30-day artifact link.

Build history: https://github.com/Abomoh2027/SouqStyle-Android/actions/workflows/android-apk.yml

### Important limitations

- This is a Capacitor Android wrapper that loads the published website. It is **not a complete native Android rewrite of the Floot source**.
- An internet connection is required for the live UI and app services.
- The Debug APK is for testing and sideloading; it is not a Play Store release signed with a production upload key.
- Test sign-in, products, cart, orders and navigation on an Android phone before release.
- If the published website URL changes, update `server.url` in `capacitor.config.json`.


## مزامنة قاعدة البيانات الخلفية — Supabase

تمت إضافة نسخة كود Edge Function المنشورة `anqah-api` (الإصدار 23 وقت المزامنة)، والأنواع المولّدة من قاعدة البيانات، وملفات التعريف والترحيلات المسجلة ضمن [مجلد supabase](supabase/README.md). قاعدة البيانات الحية موجودة في المشروع `cceszlvajepbwfqfzphj` ولا يجري إعادة إنشائها أو استبدال بياناتها عبر هذا المستودع.

ملاحظة: سجل الترحيلات المرفق هو فهرس بالأسماء والإصدارات المطبقة، وليس ملفات SQL قابلة لإعادة إنشاء قاعدة فارغة. كما أن مجلد `floot-source-snapshot/` ما زال أرشيفًا جزئيًا؛ لم تتم مزامنة كامل مصدر Floot حتى الآن.

## Supabase backend source

The repository mirrors the deployed `anqah-api` Edge Function (version 23 at sync time), generated database types, and database/migration metadata in [supabase/](supabase/README.md). The live database remains in project `cceszlvajepbwfqfzphj`; this commit does not reset or replace its data.

The migration manifest is a catalog, not a set of executable SQL migrations or a full restore backup. The `floot-source-snapshot/` directory remains a partial archive; the complete Floot source has not yet been exported.


### Supabase schema and routine source

GitHub now includes the detailed database schema catalog, public table/security DDL snapshots, and all 215 database routine definitions under `supabase/`. These are source and reconstruction materials, not a ready-to-run restore; see [the Supabase backend notes](supabase/README.md) before using them. Production rows, Auth users, Storage objects and secrets remain in the live Supabase project.
