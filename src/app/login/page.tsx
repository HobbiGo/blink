
"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    setError("");
    setLoading(true);

    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
      const loginRequest = signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
        callbackUrl: "/dashboard",
      });

      const timeoutRequest = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(new Error("LOGIN_TIMEOUT"));
        }, 15000);
      });

      const result = await Promise.race([
        loginRequest,
        timeoutRequest,
      ]);

      if (timeoutId) clearTimeout(timeoutId);

      if (!result || result.error || !result.ok) {
        setError("Incorrect email or password. Please try again.");
        setLoading(false);
        return;
      }

      window.location.assign(result.url || "/dashboard");
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);

      if (err instanceof Error && err.message === "LOGIN_TIMEOUT") {
        setError(
          "Login is taking too long. Please check your connection and try again."
        );
      } else {
        setError("Unable to connect to the server. Please try again.");
      }

      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#07111f",
        color: "#ffffff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "30px 18px",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <div style={{ width: "100%", maxWidth: "440px" }}>
        <Link
          href="/"
          style={{
            color: "#ffffff",
            textDecoration: "none",
            fontSize: "27px",
            fontWeight: 800,
            letterSpacing: "-1px",
          }}
        >
          BLINK<span style={{ color: "#4f8cff" }}>.</span>
        </Link>

        <div
          style={{
            marginTop: "35px",
            padding: "32px 26px",
            background: "#101e30",
            border: "1px solid #263950",
            borderRadius: "18px",
          }}
        >
          <h1 style={{ fontSize: "29px", margin: "0 0 10px" }}>
            Welcome back
          </h1>

          <p style={{ color: "#9aacc2", marginBottom: "27px" }}>
            Sign in to your BLINK account.
          </p>

          <form onSubmit={handleLogin}>
            <label style={labelStyle}>Email address</label>

            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              style={inputStyle}
              disabled={loading}
            />

            <label style={labelStyle}>Password</label>

            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              style={inputStyle}
              disabled={loading}
            />

            {error && (
              <p
                role="alert"
                style={{
                  color: "#ff8585",
                  fontSize: "13px",
                  lineHeight: 1.5,
                  marginTop: "16px",
                }}
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: "100%",
                marginTop: "22px",
                padding: "14px",
                border: "none",
                borderRadius: "9px",
                background: loading ? "#49658b" : "#4f8cff",
                color: "#ffffff",
                fontSize: "15px",
                fontWeight: 700,
                cursor: loading ? "wait" : "pointer",
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p
            style={{
              textAlign: "center",
              color: "#9aacc2",
              fontSize: "14px",
              marginTop: "25px",
            }}
          >
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              style={{
                color: "#65a0ff",
                textDecoration: "none",
                fontWeight: 700,
              }}
            >
              Create account
            </Link>
          </p>
        </div>

        <p
          style={{
            textAlign: "center",
            color: "#71849b",
            fontSize: "12px",
            marginTop: "22px",
          }}
        >
          BLINK — Connect Beyond Boundaries.
        </p>
      </div>
    </main>
  );
}

const labelStyle = {
  display: "block",
  fontSize: "13px",
  fontWeight: 600,
  marginBottom: "8px",
  marginTop: "17px",
  color: "#dce7f5",
};

const inputStyle = {
  width: "100%",
  boxSizing: "border-box" as const,
  padding: "13px",
  borderRadius: "8px",
  border: "1px solid #354b65",
  background: "#091727",
  color: "#ffffff",
  fontSize: "14px",
  outline: "none",
};
