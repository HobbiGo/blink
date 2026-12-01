
"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
        callbackUrl: "/",
      });

      if (result?.error) {
        setError("Incorrect email or password.");
        setLoading(false);
        return;
      }

      window.location.assign(result?.url || "/");
    } catch {
      setError("Unable to connect. Please try again.");
      setLoading(false);
    }
  }

  async function handleGitHubSignIn() {
    setError("");
    setGithubLoading(true);

    try {
      await signIn("github", {
        callbackUrl: "/",
      });
    } catch {
      setError("GitHub sign-in failed. Please try again.");
      setGithubLoading(false);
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

          <button
            type="button"
            onClick={handleGitHubSignIn}
            disabled={githubLoading || loading}
            style={{
              width: "100%",
              padding: "13px",
              borderRadius: "9px",
              border: "1px solid #40536b",
              background: "#17283d",
              color: "#ffffff",
              fontSize: "14px",
              fontWeight: 600,
              cursor:
                githubLoading || loading ? "wait" : "pointer",
              opacity: githubLoading || loading ? 0.7 : 1,
            }}
          >
            {githubLoading
              ? "Connecting to GitHub..."
              : "Continue with GitHub"}
          </button>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              margin: "24px 0",
              color: "#71849b",
              fontSize: "12px",
            }}
          >
            <div
              style={{
                flex: 1,
                height: "1px",
                background: "#304258",
              }}
            />
            OR SIGN IN WITH EMAIL
            <div
              style={{
                flex: 1,
                height: "1px",
                background: "#304258",
              }}
            />
          </div>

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
              disabled={loading || githubLoading}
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
                cursor:
                  loading || githubLoading ? "wait" : "pointer",
                opacity: loading || githubLoading ? 0.7 : 1,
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
