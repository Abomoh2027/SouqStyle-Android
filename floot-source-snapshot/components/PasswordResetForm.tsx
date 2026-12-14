import React, { useMemo, useState } from "react";
import { z } from "zod";
import {
  Form, FormControl, FormItem, FormLabel, FormMessage, useForm,
} from "./Form";
import { Input } from "./Input";
import { Button } from "./Button";
import styles from "./PasswordResetForm.module.css";
import { postRequestPasswordReset } from "../endpoints/auth/request_password_reset_POST.schema";
import { useAppLanguage } from "../helpers/useAppLanguage";

interface PasswordResetFormProps {
  className?: string;
  defaultEmail?: string;
  onDone: () => void;
  onCancel: () => void;
}

export const PasswordResetForm: React.FC<PasswordResetFormProps> = ({
  className, defaultEmail = "", onDone, onCancel,
}) => {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { en } = useAppLanguage();
  const requestSchema = useMemo(() => z.object({
    email: z.string().email(en ? "Enter a valid email address." : "أدخل بريدًا إلكترونيًا صحيحًا."),
  }), [en]);

  const form = useForm({
    defaultValues: { email: defaultEmail },
    schema: requestSchema,
  });

  const sendLink = async (email: string) => {
    setError(null);
    setIsLoading(true);
    try {
      await postRequestPasswordReset({ email });
      setSentTo(email.trim());
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : (en ? "Could not send a reset link" : "تعذر إرسال رابط الاستعادة."));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => sendLink(data.email))}
        className={`${styles.form} ${className || ""}`}>
        <p className={styles.intro}>
          {sentTo
            ? (en
              ? `If an account exists for ${sentTo}, a secure password reset link has been sent. Open the email and follow its link to create a new password.`
              : `إذا كان الحساب المرتبط بالبريد ${sentTo} موجودًا، فسيصلك رابط آمن لإعادة تعيين كلمة المرور. افتح الرسالة واتبع الرابط لإنشاء كلمة مرور جديدة.`)
            : (en ? "Enter your account email and we will send you a secure password reset link." : "أدخل بريد حسابك وسنرسل إليك رابطًا آمنًا لإعادة تعيين كلمة المرور.")}
        </p>
        {error && <div className={styles.errorMessage}>{error}</div>}
        {!sentTo && (
          <FormItem name="email">
            <FormLabel>{en ? "Email" : "البريد الإلكتروني"}</FormLabel>
            <FormControl>
              <Input type="email" autoComplete="email" placeholder="your@email.com"
                disabled={isLoading} value={form.values.email}
                onChange={(e) => form.setValues((prev) => ({ ...prev, email: e.target.value }))} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
        {!sentTo ? (
          <Button type="submit" disabled={isLoading} className={styles.submitButton}>
            {isLoading ? (en ? "Sending..." : "جارٍ الإرسال…") : (en ? "Send reset link" : "إرسال رابط الاستعادة")}
          </Button>
        ) : (
          <Button type="button" disabled={isLoading} onClick={() => sendLink(sentTo)}>
            {en ? "Send link again" : "إعادة إرسال الرابط"}
          </Button>
        )}
        <button type="button" className={styles.linkButton} onClick={onCancel}>
          {en ? "Back to log in" : "العودة إلى تسجيل الدخول"}
        </button>
      </form>
    </Form>
  );
};
