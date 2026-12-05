"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";

export default function RegisterPage() {
  const { t } = useGlobalLanguage();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (cleanName.length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setError("Your password must contain 8 to 128 characters.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName, email: cleanEmail, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "We could not create your account.");
        setLoading(false);
        return;
      }
      const signInResult = await signIn("credentials", {
        email: cleanEmail,
        password,
        redirect: false,
        callbackUrl: "/feed",
      });

      if (signInResult?.ok && !signInResult.error) {
        window.location.assign("/feed");
        return;
      }

      setError("Your account was created, but automatic sign-in did not complete. Please sign in with your new account.");
      setLoading(false);
    } catch {
      setError("We could not connect to BLIN9. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-orb auth-orb-one" />
      <div className="auth-orb auth-orb-two" />
      <div className="auth-shell">
        <Link href="/" className="auth-brand" aria-label="BLIN9 home">
          <span className="auth-brand-mark">◇</span>
          <span>BLIN9<span className="auth-brand-dot">.</span></span>
        </Link>

        <section className="auth-card auth-card-register">
          <div className="auth-kicker"><span /> START YOUR JOURNEY</div>
          <h1>{t("createYourAccount")}</h1>
          <p className="auth-intro">{t("createYourAccount") === "Create your account." ? "Join a connected ecosystem for business, people, ideas, and opportunities." : "Bergabunglah dengan ekosistem bisnis, manusia, ide, dan peluang."}</p>

          <form onSubmit={handleRegister} className="auth-form">
            <label htmlFor="register-name">{t("fullName")}</label>
            <input
              id="register-name"
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your full name"
              disabled={loading}
            />

            <label htmlFor="register-email">{t("email")}</label>
            <input
              id="register-email"
              required
              type="email"
              maxLength={254}
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              disabled={loading}
            />

            <label htmlFor="register-password">{t("password")}</label>
            <input
              id="register-password"
              required
              type="password"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
              disabled={loading}
            />

            <label htmlFor="register-confirm">{t("confirmPassword")}</label>
            <input
              id="register-confirm"
              required
              type="password"
              maxLength={128}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Enter your password again"
              disabled={loading}
            />

            {error && <p className="auth-error" role="alert">{error}</p>}

            <button type="submit" className="auth-submit" disabled={loading}>
              {loading ? t("creatingAccount") : t("createAccount")}
              <span aria-hidden="true">↗</span>
            </button>
          </form>

          <p className="auth-switch">
            {t("alreadyHave")} <Link href="/login">{t("signIn")}</Link>
          </p>
        </section>

        <div className="auth-foot">
          <span>ONE CONNECTED ECOSYSTEM</span>
          <span>CONNECT BEYOND BOUNDARIES</span>
        </div>
      </div>
    </main>
  );
}
