"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";
import Blin9Logo from "@/components/Blin9Logo";

export default function LoginPage() {
  const { t } = useGlobalLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setError("");
    setLoading(true);

    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
      const result = await Promise.race([
        signIn("credentials", {
          email: email.trim().toLowerCase(),
          password,
          redirect: false,
          callbackUrl: "/welcome",
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error("LOGIN_TIMEOUT")), 15000);
        }),
      ]);

      if (timeoutId) clearTimeout(timeoutId);

      if (!result || result.error || !result.ok) {
        setError("Email atau password salah. Silakan periksa kembali.");
        setLoading(false);
        return;
      }

      window.location.assign("/welcome");
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);

      setError(
        err instanceof Error && err.message === "LOGIN_TIMEOUT"
          ? "Proses masuk terlalu lama. Periksa koneksi internet lalu coba lagi."
          : "BLIN9 tidak dapat dihubungi. Silakan coba kembali."
      );
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-orb auth-orb-one" />
      <div className="auth-orb auth-orb-two" />

      <div className="auth-shell">
        <Link href="/" className="auth-brand" aria-label="BLIN9 home">
          <Blin9Logo />
        </Link>

        <section className="auth-card">
          <div className="auth-kicker">
            <span /> YOUR SOCIAL SPACE
          </div>

          <h1>{t("welcomeBack")}</h1>
          <p className="auth-intro">
            {t("welcomeBack") === "Welcome back." ? "Sign in to share moments, discover creators, and connect with people." : "Masuk untuk berbagi cerita, menemukan kreator, dan terhubung dengan orang lain."}
          </p>

          <form onSubmit={handleLogin} className="auth-form">
            <label htmlFor="login-email">{t("email")}</label>
            <input
              id="login-email"
              name="email"
              required
              type="email"
              autoComplete="username"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              disabled={loading}
            />

            <label htmlFor="login-password">{t("password")}</label>
            <input
              id="login-password"
              name="password"
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={t("enterPassword")}
              disabled={loading}
            />

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="auth-submit" disabled={loading}>
              {loading ? t("signingIn") : t("signIn")}
              <span aria-hidden="true">↗</span>
            </button>
          </form>

          <p className="auth-switch">
            {t("newTo")} <Link href="/register">{t("createAccount")}</Link>
          </p>
        </section>

        <div className="auth-foot">
          <span>SECURE ACCESS</span>
          <span>CONNECT BEYOND BOUNDARIES</span>
        </div>
      </div>
    </main>
  );
}
