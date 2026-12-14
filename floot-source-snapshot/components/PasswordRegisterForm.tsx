import React, { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import * as z from "zod";
import {
  Form, FormControl, FormItem, FormLabel, FormMessage, FormDescription, useForm,
} from "./Form";
import { Input } from "./Input";
import { Button } from "./Button";
import { Spinner } from "./Spinner";
import styles from "./PasswordRegisterForm.module.css";
import { useAuth } from "../helpers/useAuth";
import { schema, postRegister } from "../endpoints/auth/register_with_password_POST.schema";
import { useAppLanguage } from "../helpers/useAppLanguage";

export type RegisterFormData = z.infer<typeof schema>;
interface PasswordRegisterFormProps {
  className?: string;
  defaultValues?: Partial<RegisterFormData>;
}

export const PasswordRegisterForm: React.FC<PasswordRegisterFormProps> = ({ className, defaultValues }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { onLogin } = useAuth();
  const { en } = useAppLanguage();
  const formSchema = useMemo(() => z.object({
    email: z.string().email(en ? "Enter a valid email address." : "أدخل بريدًا إلكترونيًا صحيحًا."),
    password: z.string().min(8, en ? "Use at least 8 characters." : "استخدم 8 أحرف على الأقل."),
    displayName: z.string().min(1, en ? "Enter your display name." : "أدخل الاسم الظاهر."),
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
    schema: formSchema,
    defaultValues: defaultValues || { email: "", password: "", displayName: "" },
  });

  const handleSubmit = async (data: z.infer<typeof schema>) => {
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const result = await postRegister(data);
      if (result.confirmationRequired) {
        setNotice(en
          ? (result.message || "Check your email to confirm your account, then sign in.")
          : "تم إنشاء طلب التسجيل. تحقق من بريدك الإلكتروني لتأكيد الحساب ثم سجّل الدخول.");
        return;
      }
      if (!result.user) throw new Error(en ? "The account session could not be created." : "تعذر إنشاء جلسة الحساب.");
      onLogin(result.user);
      navigate(returnTo(), { replace: true });
    } catch (err) {
      console.error("Registration error:", err);
      setError(err instanceof Error ? err.message : (en ? "Registration failed. Please try again." : "تعذر إنشاء الحساب. حاول مرة أخرى."));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => handleSubmit(data as z.infer<typeof schema>))}
        className={`${styles.form} ${className || ""}`}>
        {notice && <div className={styles.noticeMessage || styles.errorMessage}>{notice}</div>}
        {error && <div className={styles.errorMessage}>{error}</div>}
        <FormItem name="email">
          <FormLabel>{en ? "Email" : "البريد الإلكتروني"}</FormLabel>
          <FormControl>
            <Input type="email" autoComplete="email" placeholder="your@email.com" disabled={isLoading}
              value={form.values.email || ""}
              onChange={(e) => form.setValues((prev: any) => ({ ...prev, email: e.target.value }))} />
          </FormControl>
          <FormMessage />
        </FormItem>
        <FormItem name="displayName">
          <FormLabel>{en ? "Display name" : "الاسم الظاهر"}</FormLabel>
          <FormControl>
            <Input id="register-display-name" placeholder={en ? "Your name" : "اسمك"} disabled={isLoading}
              value={form.values.displayName || ""}
              onChange={(e) => form.setValues((prev: any) => ({ ...prev, displayName: e.target.value }))} />
          </FormControl>
          <FormDescription>{en ? "Spaces, emojis, and special characters are all allowed" : "يمكنك استخدام المسافات والرموز التعبيرية والأحرف الخاصة."}</FormDescription>
          <FormMessage />
        </FormItem>
        <FormItem name="password">
          <FormLabel>{en ? "Password" : "كلمة المرور"}</FormLabel>
          <FormControl>
            <Input type="password" placeholder="••••••••" autoComplete="new-password" disabled={isLoading}
              value={form.values.password || ""}
              onChange={(e) => form.setValues((prev: any) => ({ ...prev, password: e.target.value }))} />
          </FormControl>
          <FormDescription>{en ? "At least 8 characters with uppercase, lowercase, and number" : "8 أحرف على الأقل، تشمل حرفًا كبيرًا وحرفًا صغيرًا ورقمًا."}</FormDescription>
          <FormMessage />
        </FormItem>
        <Button type="submit" disabled={isLoading} className={styles.submitButton}>
          {isLoading ? <><Spinner size="sm" /> {en ? "Creating account..." : "جارٍ إنشاء الحساب…"}</> : (en ? "Create account" : "إنشاء حساب")}
        </Button>
      </form>
    </Form>
  );
};
