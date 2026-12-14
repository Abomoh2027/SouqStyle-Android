import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Globe2 } from "lucide-react";
import {
  Form, FormControl, FormItem, FormLabel, FormMessage, useForm,
} from "../components/Form";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { postResetPassword } from "../endpoints/auth/reset_password_POST.schema";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./login.module.css";

type ResetFormValues = { newPassword: string; confirmPassword: string };

export default function ResetPasswordPage() {
  const { en, setLanguage } = useAppLanguage();
  const [accessToken, setAccessToken] = useState("");
  const [linkError, setLinkError] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkedLink, setCheckedLink] = useState(false);
  const navigate = useNavigate();
  const resetSchema = useMemo(() => z.object({
    newPassword: z.string().min(8, en ? "Use at least 8 characters" : "استخدم 8 أحرف على الأقل."),
    confirmPassword: z.string().min(8, en ? "Repeat your new password" : "أعد إدخال كلمة المرور."),
  }), [en]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = params.get("access_token") || "";
    const type = params.get("type") || "";
    const authError = params.get("error_description") || params.get("error") || "";

    if (token && type === "recovery") {
      setAccessToken(token);
      // Remove the recovery token from the browser address bar and history.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    } else {
      setLinkError(authError);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setCheckedLink(true);
  }, []);

  const form = useForm({
    schema: resetSchema,
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const submit = async (values: ResetFormValues) => {
    setError(null);
    if (!accessToken) {
      setError(en ? "The reset link is invalid or expired. Request a new one." : "رابط الاستعادة غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.");
      return;
    }
    if (values.newPassword !== values.confirmPassword) {
      setError(en ? "The two passwords do not match." : "كلمتا المرور غير متطابقتين.");
      return;
    }

    setLoading(true);
    try {
      await postResetPassword({
        accessToken,
        newPassword: values.newPassword,
      });
      setSuccess(true);
      setAccessToken("");
      window.history.replaceState(null, "", window.location.pathname);
      setTimeout(() => navigate("/login"), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : (en ? "Could not update your password" : "تعذر تحديث كلمة المرور."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.page} dir={en ? "ltr" : "rtl"}>
      <section className={styles.formSide}>
        <header className={styles.formTop}>
          <Link to="/" className={styles.backLink}>{en ? "Back to store" : "العودة إلى المتجر"}</Link>
          <button type="button" className={styles.language} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={15}/>{en ? "العربية" : "English"}</button>
        </header>
        <div className={styles.formWrap}>
          <div className={styles.eyebrow}>{en ? "ACCOUNT SECURITY" : "حماية حسابك"}</div>
          <h2>{en ? "Create a new password" : "إنشاء كلمة مرور جديدة"}</h2>
          <p className={styles.intro}>{en ? "Choose a strong password for your Souq Style account." : "اختر كلمة مرور قوية لحسابك في سوق ستايل."}</p>
          {!checkedLink ? (
            <p className={styles.intro}>{en ? "Checking your recovery link…" : "جارٍ التحقق من رابط الاستعادة…"}</p>
          ) : success ? (
            <div className={styles.noticeMessage}>{en ? "Your password has been updated. Redirecting you to sign in." : "تم تحديث كلمة المرور بنجاح. سيتم تحويلك إلى تسجيل الدخول."}</div>
          ) : !accessToken ? (
            <div className={styles.errorMessage}>
              {linkError || (en ? "The password reset link is invalid or expired. Request a new one." : "رابط استعادة كلمة المرور غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.")}
              <p><Link to="/login">{en ? "Return to sign in and request a new link" : "العودة إلى تسجيل الدخول وطلب رابط جديد"}</Link></p>
            </div>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(submit)} className={styles.formWrap}>
                {error && <div className={styles.errorMessage}>{error}</div>}
                <FormItem name="newPassword">
                  <FormLabel>{en ? "New password" : "كلمة المرور الجديدة"}</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="new-password" disabled={loading}
                      value={form.values.newPassword}
                      onChange={(e) => form.setValues((prev) => ({ ...prev, newPassword: e.target.value }))} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
                <FormItem name="confirmPassword">
                  <FormLabel>{en ? "Confirm password" : "تأكيد كلمة المرور"}</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="new-password" disabled={loading}
                      value={form.values.confirmPassword}
                      onChange={(e) => form.setValues((prev) => ({ ...prev, confirmPassword: e.target.value }))} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
                <Button type="submit" disabled={loading}>
                  {loading ? (en ? "Saving…" : "جارٍ الحفظ…") : (en ? "Save password" : "حفظ كلمة المرور")}
                </Button>
              </form>
            </Form>
          )}
        </div>
      </section>
    </main>
  );
}
