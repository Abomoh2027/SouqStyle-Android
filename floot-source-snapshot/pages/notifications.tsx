import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Bell, CheckCheck, Globe2, RefreshCw } from "lucide-react";
import superjson from "superjson";
import { useAuth } from "../helpers/useAuth";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { Button } from "../components/Button";
import { postMarkNotificationsRead } from "../helpers/notifications-api";
import styles from "./notifications.module.css";

type Notification = { id: string; titleAr: string; titleEn: string; bodyAr: string | null; bodyEn: string | null; readAt: Date | null; createdAt: Date };

export default function NotificationsPage() {
  const { authState } = useAuth();
  const { setLanguage, en } = useAppLanguage();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const unread = items.filter((item) => !item.readAt).length;
  const refresh = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/_api/notifications/my", { credentials: "include" });
      const payload = superjson.parse<{ notifications: Notification[]; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load notifications." : "تعذر تحميل الإشعارات"));
      setItems(payload.notifications || []);
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load notifications." : "تعذر تحميل الإشعارات")); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (authState.type === "authenticated") refresh(); else if (authState.type === "unauthenticated") setLoading(false); }, [authState.type]);
  const markRead = async (id?: string) => {
    setBusy(true); setError("");
    try {
      await postMarkNotificationsRead(id ? { notificationId: id, markAll: false } : { markAll: true });
      setItems((current) => current.map((item) => id ? item.id === id ? { ...item, readAt: new Date() } : item : { ...item, readAt: new Date() }));
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not update notifications." : "تعذر تحديث الإشعارات")); }
    finally { setBusy(false); }
  };
  if (authState.type === "loading") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}>{en ? "Loading…" : "جارٍ التحميل…"}</div></main>;
  if (authState.type === "unauthenticated") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}><Link to="/login">{en ? "Sign in to view your notifications" : "سجّل الدخول لعرض إشعاراتك"}</Link></div></main>;
  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/workspace" className={styles.brand}>S. SOUQ STYLE <small>{en ? "Notifications" : "الإشعارات"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/workspace" className={styles.back}>{en ? <><ArrowLeft size={16}/> Workspace</> : <><ArrowRight size={16}/> مساحة العمل</>}</Link></div></header>
    <section className={styles.intro}><span>ACCOUNT ACTIVITY</span><h1>{en ? "Notification center" : "مركز الإشعارات"}</h1><p>{en ? "Account, order and store updates in one place. Mark notifications as read whenever you are ready." : "كل تحديثات حسابك وطلباتك ومتجرك في مكان واحد، مع إمكانية تمييز الإشعارات كمقروءة."}</p></section>
    {error && <div className={styles.error}>{error}</div>}
    <section className={styles.panel}><div className={styles.toolbar}><div><strong>{items.length} {en ? "notifications" : "إشعار"}</strong><small>{unread} {en ? "unread" : "غير مقروء"}</small></div><div><Button size="sm" variant="outline" onClick={refresh} disabled={loading}><RefreshCw size={14}/>{en ? "Refresh" : "تحديث"}</Button><Button size="sm" onClick={() => markRead()} disabled={busy || unread === 0}><CheckCheck size={14}/>{en ? "Mark all read" : "تحديد الكل كمقروء"}</Button></div></div>
      {loading ? <div className={styles.empty}>{en ? "Loading notifications…" : "جارٍ تحميل الإشعارات…"}</div> : items.length ? items.map((item) => <article className={`${styles.item} ${item.readAt ? styles.read : styles.unread}`} key={item.id}><span className={styles.icon}><Bell size={17}/></span><div className={styles.content}><div><h2>{en ? (item.titleEn || item.titleAr) : item.titleAr}</h2><time>{new Date(item.createdAt).toLocaleString(en ? "en-CA" : "ar-YE")}</time></div><p>{en ? (item.bodyEn || item.bodyAr || "You have a new account update.") : (item.bodyAr || "لديك تحديث جديد في حسابك.")}</p></div>{!item.readAt && <Button size="sm" variant="outline" onClick={() => markRead(item.id)} disabled={busy}>{en ? "Read" : "مقروء"}</Button>}</article>) : <div className={styles.empty}>{en ? "You have no notifications right now." : "لا توجد إشعارات حالياً."}</div>}
    </section><footer className={styles.footer}>SOUQ STYLE · {en ? "Private notifications for your account" : "الإشعارات الخاصة بحسابك فقط"}</footer>
  </main>;
}
