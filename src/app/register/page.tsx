
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleRegister(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError("Please enter your full name.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < 8 || password.length > 128) {
      setError("Password must contain 8 to 128 characters.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Registration failed.");
        setLoading(false);
        return;
      }

      window.location.assign("/login?registered=true");
    } catch {
      setError("Connection failed. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main style={pageStyle}>
      <div style={{ width: "100%", maxWidth: "440px" }}>
        <Link href="/" style={brandStyle}>
          BLINK<span style={{ color: "#4f8cff" }}>.</span>
        </Link>

        <div style={cardStyle}>
          <h1 style={{ fontSize: "29px", margin: "0 0 10px" }}>
            Create your account
          </h1>

          <p style={{ color: "#9aacc2", marginBottom: "27px" }}>
            Join the global business ecosystem.
          </p>

          <form onSubmit={handleRegister}>
            <label style={labelStyle}>Full name</label>
            <input
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your full name"
              style={inputStyle}
              disabled={loading}
            />

            <label style={labelStyle}>Email address</label>
            <input
              required
              type="email"
              maxLength={254}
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
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              style={inputStyle}
              disabled={loading}
            />

            <label style={labelStyle}>Confirm password</label>
            <input
              required
              type="password"
              maxLength={128}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Enter your password again"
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
                marginTop: "20px",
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
              {loading ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <p style={footerTextStyle}>
            Already have an account?{" "}
            <Link href="/login" style={linkStyle}>
              Sign in
            </Link>
          </p>
        </div>

        <p style={bottomTextStyle}>
          BLINK — Connect Beyond Boundaries.
        </p>
      </div>
    </main>
  );
}

const pageStyle = {
  minHeight: "100vh",
  background: "#07111f",
  color: "#ffffff",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "30px 18px",
  fontFamily: "Arial, sans-serif",
};

const brandStyle = {
  color: "#ffffff",
  textDecoration: "none",
  fontSize: "27px",
  fontWeight: 800,
  letterSpacing: "-1px",
};

const cardStyle = {
  marginTop: "35px",
  padding: "32px 26px",
  background: "#101e30",
  border: "1px solid #263950",
  borderRadius: "18px",
};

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

const footerTextStyle = {
  textAlign: "center" as const,
  color: "#9aacc2",
  fontSize: "14px",
  marginTop: "25px",
};

const linkStyle = {
  color: "#65a0ff",
  textDecoration: "none",
  fontWeight: 700,
};

const bottomTextStyle = {
  textAlign: "center" as const,
  color: "#71849b",
  fontSize: "12px",
  marginTop: "22px",
};
