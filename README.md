# Souq Style | سوق ستايل

## الحالة الحالية — اعتماد KMSVN

**آخر تحديث: 30 ديسمبر 2026**

قاعدة الإنتاج المستهدفة والمعتمدة هي **Supabase project `kmsvnkjethemjvwtafgp`**، وواجهة التطبيق على فرع `migration/kmsvn-adoption` تتصل بخدمة `souqstyle-api` المنشورة في هذا المشروع بالإصدار **7**.

- معرّف Android: `com.souqstyle.marketplace`.
- واجهة Android المحلية داخل `www/` ومبنية باستخدام Capacitor.
- عنوان الخدمة: `https://kmsvnkjethemjvwtafgp.supabase.co/functions/v1/souqstyle-api`.
- المصادقة: Supabase Auth، Bearer access token، وتجديد الجلسة باستخدام refresh token.
- بيانات الحساب والصورة الشخصية وكلمة المرور تُدار عبر Supabase Auth و`profiles` وStorage الخاص، مع حماية حقول الدور والمطوّر والاعتماد.
- عزل بيانات كل متجر وصلاحيات الفريق تفرضها سياسات RLS ودوال KMSVN، وليس إخفاء عناصر الواجهة فقط.
- الأدوار تشمل المبيعات والتسويق وخدمة العملاء والتوصيل، مع تقييد موظف التوصيل بالطلبات ذات الشحنات المسندة إليه.

**حد مهم:** فرع `migration/kmsvn-adoption` يحتوي على تحويل العميل إلى KMSVN. أما `main` والإصدار العام Build 57 فما زالا يمثلان APK السابق المتصل بمشروع `cceszlvajepbwfqfzphj`. لم يُنشر بعد APK عام مبني على KMSVN. لا تعتبر Build 57 النسخة المحولة إلى قاعدة KMSVN.

### آخر APK عام منشور — النسخة السابقة فقط

[Souq-Style-Android.apk — Build 57](https://github.com/Abomoh2027/SouqStyle-Android/releases/download/souq-style-android-build-57/Souq-Style-Android.apk)

[فتح سجل Build 57](https://github.com/Abomoh2027/SouqStyle-Android/actions/runs/50929728308)

هذه النسخة منشورة بنجاح، لكنها تستخدم الخلفية القديمة؛ تُذكر هنا للتوثيق فقط، وليست إصدار KMSVN.

### المطوّر وتفعيل الحساب

البريد `eng.allessani2027@gmail.com` موجود في قائمة مطوّري KMSVN المسموحين. لا يوجد له حتى الآن سجل Auth/Profile في المشروع المستهدف. يُنشأ الحساب من واجهة التسجيل ثم يجب تأكيد ملكية البريد عبر رسالة التحقق؛ عند تأكيد البريد يرفع المشغّل المحمي الحساب إلى مطوّر النظام. لا تُخزّن كلمة مرور ثابتة في التطبيق أو GitHub، ولا تُمنح صلاحيات المطوّر قبل التحقق.

### ما تبقى قبل الإصدار العام

1. إكمال البناء السحابي والاختبارات على فرع الترحيل.
2. تجربة تسجيل الدخول والتسجيل وتحديث الجلسة والصورة وكلمة المرور بحسابات اختبار مؤكدة.
3. اختبار حدود الصلاحيات بين متجرين، وبين العميل والبائع والمبيعات والتسويق وخدمة العملاء والتوصيل.
4. مراجعة بيانات حساب المطوّر ومتاجره القديمة قبل أي ترحيل للسجلات من `ccesz...`؛ لا تتم مطابقة المتاجر بالاسم فقط.
5. بعد النجاح، دمج الفرع إلى `main` وإصدار APK جديد متصل بـ KMSVN.

---

## سجل التثبيت وتوقيع APK السابق

سجل Build 14 التاريخي يذكر أن سر التوقيع الثابت `ANDROID_DEBUG_KEYSTORE_BASE64` غير مضبوط. لذلك يستخدم GitHub مفتاح Debug مؤقتاً، وقد يرفض Android تثبيت Build 14 فوق نسخة سابقة موقعة بمفتاح مختلف.

كانت هناك مشكلة توقيع تاريخية عند الانتقال من Build 7 إلى Build 14. أما أول تحديث من Build 14 إلى بناء لاحق بمفتاح مختلف فقد يتطلب إزالة النسخة القديمة مرة واحدة. إزالة التطبيق تمسح بياناته المحلية على الهاتف، بما فيها رمز الدخول المخزن محلياً وسلة الضيف؛ أما الحسابات والطلبات والمنتجات والبيانات المحفوظة في Supabase فتبقى كما هي، وستحتاج إلى تسجيل الدخول مجدداً.

لمنع تكرار ذلك في إصدارات APK القادمة، جهّز مفتاح Debug ثابتاً مرة واحدة على Windows:

1. افتح PowerShell داخل نسخة المستودع.
2. شغّل:
   `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force`
   `./scripts/Prepare-SouqStyleDebugSigning.ps1`
3. افتح إعدادات أسرار GitHub Actions:
   https://github.com/Abomoh2027/SouqStyle-Android/settings/secrets/actions/new
4. أنشئ Secret باسم `ANDROID_DEBUG_KEYSTORE_BASE64` والصق القيمة التي نسخها السكربت إلى الحافظة.
5. شغّل سير العمل يدوياً من تبويب Actions.

لا ترسل ملف keystore أو قيمة Base64 في المحادثة ولا ترفع المفتاح إلى GitHub. احتفظ بنسخة احتياطية آمنة منه. عند الانتقال إلى المفتاح الثابت لأول مرة قد تحتاج إلى إزالة النسخة المثبتة الحالية مرة واحدة.

## الوظائف المضمّنة حالياً

- واجهة متجر عربية متجاوبة مع اختيار العربية والإنجليزية.
- عرض المنتجات والمتاجر والتصنيفات والعروض والبحث وتفاصيل المنتج.
- اختيار المقاسات والألوان والمتغيرات ذات المخزون المستقل.
- المفضلة وسلة ضيف محلية، مع دمجها في السلة الخادمية بعد تسجيل الدخول.
- تسجيل الدخول وإنشاء حساب.
- إتمام الطلب بالدفع عند الاستلام، وإنشاء طلب منفصل لكل متجر بحسب قواعد الخادم.
- طلب فتح متجر ومراجعة طلبات الحسابات والمتاجر.
- مساحة تاجر أساسية لعرض المنتجات وإدارة حالات الطلبات.
- لوحة إدارة محدودة بالمنح المسموحة للحساب الحالي.

## الحدود المعروفة قبل الاعتماد الإنتاجي

- التطبيق مستقل عن موقع Floot من ناحية الواجهة، لكنه ليس إعادة كتابة Native بلغة Kotlin.
- يلزم الإنترنت لجلب بيانات Supabase والصور البعيدة وإتمام تسجيل الدخول والشراء.
- إنشاء المنتج من شاشة التاجر الحالية يحفظ بيانات المنتج الأساسية والمقاسات/الألوان النصية؛ إدارة مخزون كل متغير وإنشاء/تعديل المتغيرات من لوحة التاجر تحتاج إلى استكمال منفصل.
- مساحة التاجر ولوحة الإدارة الحاليتان ليستا بعد بديلاً كاملاً لكل أدوات المخزون والمالية والتقارير المتقدمة.
- لم أتمكن من اختبار التثبيت وتشغيل التطبيق على هاتف Android فعلي من هذه الجلسة. اختبر تسجيل الدخول، عرض المنتجات، اختيار المتغير، السلة، الطلبات وأدوار الحسابات على الهاتف قبل استخدام النسخة في التشغيل الفعلي.

## أمان الخلفية

- لا يتضمن APK مفتاح `service_role` ولا كلمة مرور قاعدة البيانات ولا اتصال PostgreSQL مباشراً.
- التطبيق يتصل بواجهة Supabase Edge Function فقط.
- `verify_jwt = false` إعداد مقصود للبوابة لأن API تستخدم جلسات التطبيق المخصصة. التحقق والصلاحيات والعزل تتم داخل الخادم؛ لا تغيّر هذا الإعداد من دون تحديث واختبار جميع العملاء.

## Source of truth

- واجهة Android المحلية: مجلد `www/` في هذا المستودع.
- API الخلفية: `supabase/functions/anqah-api/`؛ هذه الملفات متزامنة مع الإصدار المنشور 57.
- قاعدة البيانات: مشروع Supabase الحالي `cceszlvajepbwfqfzphj`.
- مجلد `floot-source-snapshot/` نسخة أرشيفية لبعض ملفات Floot السابقة، وليس مصدر الواجهة الذي يبنيه APK الحالي.
- سجل `supabase/migrations/applied-migrations.json` قائمة بالإصدارات وأسماء الترحيلات المطبقة فقط، وليس نسخة SQL كاملة أو نسخة احتياطية قابلة للاستعادة.

---

## English

The Android client now bundles its local UI under `www/` and does not load the Floot website. It uses the existing Supabase project `cceszlvajepbwfqfzphj` and Edge Function `anqah-api` v57 through the custom HTTPS `x-anqah-token` session contract.

**Standalone APK — Build 14:**
https://github.com/Abomoh2027/SouqStyle-Android/releases/download/souq-style-android-build-14/Souq-Style-Android.apk

**Successful GitHub Actions run:**
https://github.com/Abomoh2027/SouqStyle-Android/actions/runs/49692358614

The APK contains local `index.html`, `app.js`, and `styles.css` assets, and its bundled Capacitor configuration has no remote `server.url`. It still needs an internet connection for live Supabase data and remote product images. This is a Capacitor Debug APK, not a production Play Store signing build.

GitHub Actions reported that `ANDROID_DEBUG_KEYSTORE_BASE64` is not configured. Installing over an earlier APK signed with a different debug key may require uninstalling the old APK once. Local app data and the saved session may be cleared; server-side accounts, products and orders remain in Supabase. Configure the stable signing secret using `scripts/Prepare-SouqStyleDebugSigning.ps1` and GitHub Actions Secrets to avoid future signature mismatches.

The current client supports the storefront, product options, guest/server cart, sign-in, checkout, orders, notifications, basic seller workspace and permission-scoped admin views. Variant inventory management and the full seller finance/inventory console still need additional work. Real-device installation and end-to-end testing are still required before production use.


**API gateway headers:** the local Android client uses the project's public publishable key in `apikey` and keeps the opaque app session in `x-anqah-token`. No service-role or database credential is embedded.


### Build 14 verification

- GitHub Actions run: [Build 14](https://github.com/Abomoh2027/SouqStyle-Android/actions/runs/49692358614) — succeeded.
- Release: [souq-style-android-build-14](https://github.com/Abomoh2027/SouqStyle-Android/releases/tag/souq-style-android-build-14).
- APK SHA-256: `100d5b6d71180b2665e836e85de674777ea63fe978237fa03aaffc4a5c291cd6`.
- Packaged assets verified: local UI files, active Capacitor app ID, public `apikey` header and the custom session header. The APK contains no Floot host URL and no service-role key marker.


## Build 14 — per-variant seller inventory

- GitHub Actions: [Build 14 succeeded](https://github.com/Abomoh2027/SouqStyle-Android/actions/runs/49692358614).
- APK: [Souq-Style-Android.apk](https://github.com/Abomoh2027/SouqStyle-Android/releases/download/souq-style-android-build-14/Souq-Style-Android.apk), size 4,080,057 bytes.
- APK SHA-256: `c29a043d2712de516794541fb9e3d109a53f70a3f61ac69f6c846dd3f42bfef1`.
- The seller can create the product and up to 100 size/color stock combinations in one transaction. Duplicate combinations, invalid stock values and malformed color HEX values are rejected server-side.
- New products start with zero reviews and a zero average rating; the client displays “جديد” instead of inventing a rating.
- The workflow now runs `node --check www/app.js` before generating Android.
- APK contents were checked: local HTML/JS/CSS, correct app ID, public `apikey`, custom `x-anqah-token`, no Floot host and no service-role marker.


## آخر نسخة Android — Build 14 / الإصدار 1.3.0

**تنزيل APK:**
https://github.com/Abomoh2027/SouqStyle-Android/releases/download/souq-style-android-build-14/Souq-Style-Android.apk

**سجل البناء:**
https://github.com/Abomoh2027/SouqStyle-Android/actions/runs/49692358614

- بناء GitHub Actions اكتمل بنجاح، بما في ذلك `node --check www/app.js` و`assembleDebug` ونشر APK.
- حجم APK: 4,082,015 بايت.
- SHA-256: `24baba3899c198ba3e84fbe2feb848db1b5aaf297e856a62569ed668a161f8f1`.
- واجهة Android محلية داخل APK؛ لا يوجد عنوان Floot في ملفات العميل أو `server.url` في إعداد Capacitor.
- شاشة التاجر تعرض مخزون كل متغير وتسمح بالزيادة/النقص للحسابات التي تملك `inventory.manage`، مع ملاحظة تدقيق، عبر API v36 وإجراء قاعدة البيانات الرسمي.
- تم إصلاح مشغّل حركة مخزون الفرع حتى يحدّث الصف الموجود أولاً قبل محاولة إدراج صف جديد، واختبار الزيادة والنقص ورفض الرصيد السالب داخل معاملات متراجعة.
- قاعدة البيانات الحالية ما زالت المصدر الوحيد للحسابات والمنتجات والطلبات. لم تُجرَ أي تعديلات فعلية على مخزون العملاء أثناء الاختبارات.

**ملاحظة توقيع:** سر `ANDROID_DEBUG_KEYSTORE_BASE64` غير مضبوط في GitHub Actions؛ قد يتطلب تثبيت Build 14 إزالة النسخة السابقة أولاً إذا اختلف توقيع Debug. إزالة التطبيق تمسح بياناته المحلية فقط، أما بيانات Supabase فتبقى.


## أحدث نسخة Android — Build 14 / الإصدار 1.3.1

**تنزيل APK:**
https://github.com/Abomoh2027/SouqStyle-Android/releases/download/souq-style-android-build-14/Souq-Style-Android.apk

**سجل البناء:**
https://github.com/Abomoh2027/SouqStyle-Android/actions/runs/49692358614

- بناء GitHub Actions اكتمل بنجاح، بما في ذلك فحص `node --check www/app.js` وتجميع Android ونشر APK.
- حجم APK: 4,083,106 بايت.
- SHA-256: `7ee21871e66567966bfc00e49456d90db0371421905973406f8f9833d4ab8713`.
- الإصدار الخلفي: `anqah-api` v57، وقائمة ترحيلات Supabase في المستودع تطابق 98 ترحيلاً مطبقاً.
- مساحة التاجر تتضمن محرر مخزون المتغيرات وتقرير فروقات الكتالوج والفروع للقراءة فقط.
- يظهر تقرير المطابقة 9 فروقات قديمة في أربعة متاجر (زيادة رصيد الفروع عن الكتالوج بمقدار 1–2 وحدة). لم تتم تسويتها تلقائياً؛ يجب التحقق من الرصيد الفعلي واعتماد أي مصالحة لاحقة.
- ملف APK يحتوي الواجهة محلياً ولا يتضمن رابط Floot أو `server.url` أو مفتاح `service_role`.
- قد يتطلب التثبيت فوق نسخة أقدم إزالة التطبيق مرة واحدة بسبب عدم إعداد مفتاح Debug ثابت؛ بيانات الخادم تبقى في Supabase، بينما بيانات الجلسة والسلة المحلية قد تُمسح.


## تحديث أمان الإدارة — 22 ديسمبر 2026

- واجهة `anqah-api` النشطة هي الإصدار 57.
- تمديد فترة التجربة يتطلب صلاحية اعتماد التجار والمتاجر، ولا يقبل إلا مساحة من نوع متجر.
- تفويض صلاحيات الفريق يتحقق من نشاط العضوية والمتجر والحساب، ويقتصر على موظف نشط وصلاحية قابلة للتفويض؛ لا يسمح بتغيير صلاحيات المالك أو حساب الموظف نفسه.
- إعادة اعتماد موظف تنظف تفويضات العضوية السابقة قبل إعادتها إلى الحالة النشطة.
- سجل Supabase الحالي يحتوي على 97 ترحيلاً، وملف `applied-migrations.json` مطابق للسجل الحي بالترتيب.


## تحديث أمان الطلبات والمدفوعات والإرجاع — 22 ديسمبر 2026

- واجهة `anqah-api` النشطة هي الإصدار 57.
- قراءة صور إثباتات الدفع أصبحت مرتبطة بصلاحية `orders.view` الفعلية؛ لا تكفي صفة مدير المنصة وحدها، ويظل مخزن الإثباتات خاصًا.
- قائمة إثباتات الدفع تعيد اسم المستلم من حقل العنوان الصحيح الذي ينشئه مسار إتمام الشراء.
- طلب الإرجاع يظل لصاحب الطلب المكتمل التسليم فقط، بينما المراجعة وإثبات الاسترداد يتطلبان `orders.manage` للمتجر نفسه أو منحة منصة صريحة.
- تحديث حالة الطلب يُمرر هوية منفّذ الجلسة الموثقة إلى مشغلات السجل وإعادة المخزون داخل معاملة واحدة.
- سجل Supabase الحالي يحتوي على 98 ترحيلاً، وملف `applied-migrations.json` مطابق للسجل الحي بالترتيب.


## مسارات الدفع والإرجاع — API v57

- `GET/POST /api/payments`: عرض إثباتات العميل أو متجره، رفع صورة إثبات خاصة مرتبطة بطلب يملكه العميل، إرسال الإيصال، مراجعة الإيصالات، وتسجيل الدفعات المحصلة.
- `GET/POST /api/returns`: عرض مرتجعات العميل أو المتجر أو الإدارة حسب الصلاحيات، طلب إرجاع عناصر طلب مسلّم، مراجعة الطلب، وتسجيل مرجع الاسترداد.
- صور إثبات الدفع تبقى في مخزن خاص، وتُعرض للموظفين المخولين بروابط مؤقتة مدتها 15 دقيقة.
- تستخدم المسارات رمز جلسة التطبيق الحالي، وتعيد ربط الهوية بـ `auth.uid()` داخل معاملة خادمية قصيرة؛ لا يُرسل مفتاح الخدمة إلى Android.
- تم إضافة `supabase/tests/payments_returns_routes_security_static_test.ts` لاختبارات الحراسة الثابتة لمسارات الدفع والإرجاع.


## بناء Android دون Android Studio — الإصدار 1.3.2

- تتم عملية البناء على خوادم GitHub Actions عند تحديث ملفات العميل أو رقم إصدار الحزمة؛ لا يحتاج المطور إلى Android Studio أو Android SDK محليًا.
- ينتج البناء ملف `Souq-Style-Android.apk)، ويرفع نسخة مؤقتة كـ Workflow Artifact، وينشر نسخة قابلة للتنزيل في GitHub Releases.
- يحاول سير العمل استعادة مفتاح توقيع Debug من GitHub Actions cache للمحافظة على توقيع ثابت بين عمليات البناء. لا يُعد هذا توقيع متجر Google Play.
- قد يتطلب أول تحديث فوق Build 14 إزالة النسخة القديمة مرة واحدة، لأن Build 14 استخدم مفتاح Debug مؤقتًا مختلفًا. بيانات الحسابات والمنتجات والطلبات محفوظة على Supabase، لكن إزالة التطبيق تمسح بيانات الجلسة والسلة المحلية.
- لم تُضف أي خدمة بناء مدفوعة أو اشتراك خارجي.


## KMSVN production database — implementation status

The selected target production database is `kmsvnkjethemjvwtafgp`
(`https://kmsvnkjethemjvwtafgp.supabase.co`). The migration branch client now
uses the KMSVN-native `souqstyle-api` (deployed version 6) and the target
project's Auth/RLS model. The public Build 57 APK on `main` still uses the
previous `cceszlvajepbwfqfzphj` backend until this branch passes cloud and
permission tests and is merged. Do not replace only the API URL; the auth
contract, session refresh, profile, catalog, orders and workspace data differ.

### Applied KMSVN database work

- Migration recorded in the target Supabase project:
  `20261230163935_align_store_team_roles_and_assigned_delivery_scope_v1`.
- Added separate least-privilege membership defaults for sales, marketing,
  customer service, and delivery managers/staff.
- Delivery staff read access to an order and its line items is restricted to
  orders containing an active shipment they are assigned to, using
  `private.can_view_shipment(shipment_id)`.

- Added a private `avatars` Storage bucket (3 MiB, JPEG/PNG/WebP only).
  Upload/update/delete require the authenticated user's UUID as the sole parent
  folder; reads are available only to the owner or authorized platform staff.
  The profile row already has `avatar_url` and its self-update policy preserves
  protected role/developer/status fields.
- Migration:
  `supabase/kmsvn-migrations/20261230170000_add_private_profile_avatar_storage_v1.sql`.

- The migration was mirrored in
  `supabase/kmsvn-migrations/20261230163935_align_store_team_roles_and_assigned_delivery_scope_v1.sql`
  on branch `migration/kmsvn-adoption`.
- The migration was guarded so it aborts if existing active memberships use
  one of the revised roles; no existing active store membership was rewritten.


- Added the primary developer email to the trusted `developer_emails` allowlist.
  The account is not created in Auth yet. When that address is registered in the
  KMSVN Auth project and its email is actually verified, the profile trigger
  grants `admin` + `is_developer=true` + `active`; if the email is changed
  away from the allowlisted address, the developer flags are revoked.
- Removed the old global Auth auto-confirm trigger. New accounts must complete
  the configured email-verification flow before normal password sign-in.
- Developer provisioning migration:
  `supabase/kmsvn-migrations/20261230171500_secure_allowlisted_developer_bootstrap_and_email_confirmation_v1.sql`.


- Added private `public.cart_items` with row-level ownership, product/store
  active-state checks, variant-to-product integrity, quantity bounds and
  uniqueness per user/product/variant. Anonymous access is revoked.
- Restricted profile self-update to editable presentation/contact columns;
  verified that authenticated users cannot update `profiles.role` or
  `profiles.is_developer` directly.
- Migration:
  `supabase/kmsvn-migrations/20261230174000_restrict_profile_self_updates_and_add_private_cart_v1.sql`.

### Additional KMSVN implementation completed in this branch

- Dedicated API routes for store-scoped product editing, catalog filters, team management, platform account review, profile/password/avatar, cart, checkout options, private payment proofs, returns, verified-order reviews, and assigned shipments.
- The API validates the Supabase Auth bearer token for protected routes and relies on the target project's RLS and guarded RPC functions for tenant isolation.
- Checkout options are read from active KMSVN payment and shipping reference data.
- Product metadata now includes bilingual names/descriptions, SKU/barcode, gender, age group, material, tags, low-stock threshold, variant SKU/barcode, and HEX color swatches.
- New top-level catalog sections for clothing, furnishings, and household supplies are present in KMSVN.
- Assigned delivery staff can update shipment status; cross-store shipment assignment remains limited to the store owner/authorized shipment manager or full platform admin.
- Admin dashboard store reads now use the target `stores` columns; commission aggregates are intentionally withheld until the ledger's exact financial fields are verified.

### Remaining release requirements

1. Complete branch cloud-build checks and end-to-end testing against KMSVN.
2. Create and verify the allowlisted developer Auth identity; never bypass
   email verification or hardcode a bootstrap password.
3. Reconcile the old CCE account's stores, team memberships, products and order
   history before migrating records. Do not match stores by name alone.
4. After the cross-store and role tests pass, merge the branch into `main` and
   publish a new KMSVN APK. Build 57 remains the previous CCE-connected APK.
