import React, { useMemo, useState } from "react";
import { z } from "zod";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Form, FormControl, FormItem, FormLabel, FormMessage, useForm,
} from "./Form";
import { Input } from "./Input";
import { Button } from "./Button";
import { Spinner } from "./Spinner";
import { PasswordResetForm } from "./PasswordResetForm";
import styles from "./PasswordLoginForm.module.css";
import { schema, postLogin } from "../endpoints/auth/login_with_password_POST.schema";
import { useAuth } from "../helpers/useAuth";
import { useAppLanguage } from "../helpers/useAppLanguage";

export type LoginFormData = z.infer<typeof schema>;
interface PasswordLoginFormProps { className?: string; }

export const PasswordLoginForm: React.FC<PasswordLoginFormProps> = ({ className }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const { onLogin } = useAuth();
  const { en } = useAppLanguage();
  const formSchema = useMemo(() => z.object({
    email: z.string().email(en ? "Enter a valid email address." : "أدخل بريدًا إلكترونيًا صحيحًا."),
    password: z.string().min(1, en ? "Enter your password." : "أدخل كلمة المرور."),
  }), [en]);
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = () => {
    const from = (location.state as {
      from?: { pathname?: unknown; search?: unknown; hash?: unknown };
    } | null)?.from;
    const validPath = typeof from?.pathname === "string" &&
      from.pathname.startsWith("/") && !from.pathname.startsWith("//");
    const pathname = validPath ? from!.pathname as string : "/";
    const search = validPath && typeof from?.search === "string" ? from.search : "";
    const hash = validPath && typeof from?.hash === "string" ? from.hash : "";
    return pathname + search + hash;
  };

  const form = useForm({
    defaultValues: { email: "", password: "" },
    schema: formSchema,
  });

  const handleSubmit = async (data: LoginFormData) => {
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const result = await postLogin(data);
      if (result.confirmationRequired) {
        setNotice(en
          ? (result.message || "Check your email to confirm your account, then sign in again.")
          : "تم إرسال رسالة تأكيد إلى بريدك الإلكتروني. افتحها لتأكيد الحساب ثم سجّل الدخول.");
        return;
      }
      if (!result.user) throw new Error(en ? "The account session could not be created." : "تعذر إنشاء جلسة الحساب.");
      onLogin(result.user);
      setTimeout(() => navigate(returnTo(), { replace: true }), 200);
    } catch (err) {
      console.error("Login error:", err);
      setError(err instanceof Error ? err.message : (en ? "Login failed. Please try again." : "تعذر تسجيل الدخول. حاول مرة أخرى."));
    } finally {
      setIsLoading(false);
    }
  };

  if (resetting) {
    return (
      <PasswordResetForm
        className={className}
        defaultEmail={form.values.email}
        onCancel={() => setResetting(false)}
        onDone={() => {
          setResetting(false);
          setError(null);
          setNotice(en
            ? "If the account exists, a password reset link has been sent to its email address."
            : "إذا كان الحساب موجودًا، فقد أُرسل رابط إعادة تعيين كلمة المرور إلى بريده الإلكتروني.");
        }}
      />
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className={`${styles.form} ${className || ""}`}>
        {notice && <div className={styles.noticeMessage}>{notice}</div>}
        {error && <div className={styles.errorMessage}>{error}</div>}
        <FormItem name="email">
          <FormLabel>{en ? "Email" : "البريد الإلكتروني"}</FormLabel>
          <FormControl>
            <Input placeholder="your@email.com" type="email" autoComplete="email" disabled={isLoading}
              value={form.values.email}
              onChange={(e) => form.setValues((prev) => ({ ...prev, email: e.target.value }))} />
          </FormControl>
          <FormMessage />
        </FormItem>
        <FormItem name="password">
          <FormLabel>{en ? "Password" : "كلمة المرور"}</FormLabel>
          <FormControl>
            <Input type="password" placeholder="••••••••" autoComplete="current-password" disabled={isLoading}
              value={form.values.password}
              onChange={(e) => form.setValues((prev) => ({ ...prev, password: e.target.value }))} />
          </FormControl>
          <FormMessage />
        </FormItem>
        <button type="button" className={styles.forgotButton} onClick={() => setResetting(true)}>
          {en ? "Forgot password?" : "هل نسيت كلمة المرور؟"}
        </button>
        <Button type="submit" disabled={isLoading} className={styles.submitButton}>
          {isLoading ? <span className={styles.loadingText}><Spinner className={styles.spinner} size="sm" /> {en ? "Logging in..." : "جارٍ تسجيل الدخول…"}</span> : (en ? "Log In" : "تسجيل الدخول")}
        </Button>
      </form>
    </Form>
  );
};
