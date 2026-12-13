import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Globe2, ShoppingBag, Sparkles } from "lucide-react";
import { PasswordLoginForm } from "../components/PasswordLoginForm";
import { PasswordRegisterForm } from "../components/PasswordRegisterForm";
import { Button } from "../components/Button";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./login.module.css";

export default function LoginPage() {
  const { language, setLanguage, en } = useAppLanguage();
  const [mode, setMode] = useState<"login" | "register">("login");
  return (
    <main className={styles.page} dir={en ? "ltr" : "rtl"}>
      <aside className={styles.visual}>
        <img src="https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1200&q=90" alt="Fashion editorial" />
        <div className={styles.visualShade} />
        <Link to="/" className={styles.brand}><span className={styles.brandMark}>S<span>.</span></span><span className={styles.brandName}>SOUQ <b>STYLE</b></span></Link>
        <div className={styles.visualCopy}><Sparkles size={19} /><h1>{en ? <>A world of style,<br /><em>closer to you.</em></> : <>عالم من الأناقة،<br /><em>أقرب إليك.</em></>}</h1><p>{en ? "Discover independent fashion stores and the pieces that tell your story." : "اكتشف متاجر الأزياء المستقلة والقطع التي تحمل شيئًا من حكايتك."}</p></div>
        <div className={styles.visualFoot}>{en ? "THE FASHION MARKETPLACE · SINCE 2026" : "سوق الأزياء المختار · منذ ٢٠٢٦"}</div>
      </aside>
      <section className={styles.formSide}>
        <header className={styles.formTop}><Link to="/" className={styles.backLink}>{en ? <><ArrowLeft size={16} /> Back to store</> : <><ArrowRight size={16} /> العودة إلى المتجر</>}</Link><button className={styles.language} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={15} />{en ? "العربية" : "English"}</button></header>
        <div className={styles.formWrap}>
          <div className={styles.mobileBrand}><ShoppingBag size={22} /><span>SOUQ STYLE</span></div>
          <div className={styles.eyebrow}>{en ? "WELCOME TO SOUQ STYLE" : "مرحبًا بك في سوق ستايل"}</div>
          <h2>{mode === "login" ? (en ? "Good to see you again." : "سعداء بعودتك.") : (en ? "Make yourself at home." : "أنشئ حسابك وابدأ." )}</h2>
          <p className={styles.intro}>{mode === "login" ? (en ? "Sign in to continue your shopping journey." : "سجّل الدخول لمتابعة تجربة التسوق الخاصة بك.") : (en ? "Join the marketplace as a shopper. You can apply to open a store later." : "انضم إلى السوق كمشتري، ويمكنك التقدم لفتح متجرك لاحقًا.")}</p>
          <div className={styles.tabs}><button className={mode === "login" ? styles.tabActive : ""} onClick={() => setMode("login")}>{en ? "Sign in" : "تسجيل الدخول"}</button><button className={mode === "register" ? styles.tabActive : ""} onClick={() => setMode("register")}>{en ? "Create account" : "حساب جديد"}</button></div>
          {mode === "login" ? <PasswordLoginForm /> : <PasswordRegisterForm />}
          <p className={styles.terms}>{en ? "By continuing, you agree to our terms and privacy policy." : "بمتابعة التسجيل، فإنك توافق على شروط الاستخدام وسياسة الخصوصية."}</p>
          <div className={styles.supportNote}>{en ? "Need help? Contact the Souq Style team." : "تحتاج إلى مساعدة؟ تواصل مع فريق سوق ستايل."}</div>
        </div>
        <footer className={styles.formFooter}><span>© 2026 SOUQ STYLE</span><span>{en ? "Thoughtfully chosen. Personally yours." : "اختيارات بعناية.. وأسلوب يشبهك."}</span></footer>
      </section>
    </main>
  );
}