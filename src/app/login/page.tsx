"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";

export default function LoginPage() {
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
          callbackUrl: "/feed",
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

      window.location.assign("/feed");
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
          <span className="auth-brand-mark">◇</span>
          <span>
            BLIN9<span className="auth-brand-dot">.</span>
          </span>
        </Link>

        <section className="auth-card">
          <div className="auth-kicker">
            <span /> YOUR GLOBAL BUSINESS NETWORK
          </div>

          <h1>Welcome back.</h1>
          <p className="auth-intro">
            Sign in to continue building connections across the BLIN9 ecosystem.
          </p>

          <form onSubmit={handleLogin} className="auth-form">
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              required
              type="email"
              autoComplete="email"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              disabled={loading}
            />

            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              disabled={loading}
            />

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="auth-submit" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
              <span aria-hidden="true">↗</span>
            </button>
          </form>

          <p className="auth-switch">
            New to BLIN9? <Link href="/register">Create an account</Link>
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
