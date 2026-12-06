"use client";

import { useState } from "react";

type Check = {
  id: string;
  label: string;
  status: "ready" | "warning" | "failed";
  detail: string;
};
type ModuleResult = {
  id: string;
  name: string;
  status: "ready" | "warning" | "failed";
  checks: Check[];
};
type Report = {
  checkedAt: string;
  summary: { ready: number; warning: number; failed: number; total: number };
  modules: ModuleResult[];
  platform: Check[];
};

const statusLabel = { ready: "READY", warning: "WARNING", failed: "FAILED" };
const statusColor = {
  ready: "#35d6a0",
  warning: "#f5b942",
  failed: "#ff6b78",
};

export default function SystemCheckDashboard() {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function runCheck() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/system-check", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Pemeriksaan gagal dijalankan.");
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat menjalankan pemeriksaan.");
    } finally {
      setLoading(false);
    }
  }

  const total = report?.summary.total ?? 10;
  const completed = report ? report.summary.ready + report.summary.warning + report.summary.failed : 0;

  return (
    <main style={{ minHeight: "100vh", background: "#07111f", color: "#edf4ff", padding: "clamp(20px,4vw,48px)", fontFamily: "Arial,sans-serif" }}>
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <a href="/dashboard" style={{ color: "#8da8c8", textDecoration: "none", fontSize: 13 }}>← Back to Workspace</a>
        <div style={{ marginTop: 30, display: "flex", justifyContent: "space-between", gap: 20, alignItems: "end", flexWrap: "wrap" }}>
          <div>
            <div style={{ color: "#54a8ff", letterSpacing: 3, fontSize: 11, fontWeight: 700 }}>BLIN9 DEVELOPER OPERATIONS</div>
            <h1 style={{ fontSize: "clamp(32px,5vw,52px)", margin: "12px 0 8px", letterSpacing: -1.5 }}>Developer Console<span style={{ color: "#54a8ff" }}>.</span></h1>
            <p style={{ color: "#9aadc4", maxWidth: 620, lineHeight: 1.7, margin: 0 }}>Satu pemeriksaan untuk 10 modul BLIN9, koneksi database, penyimpanan, dan kesiapan layanan eksternal. Pemeriksaan ini hanya membaca status—tidak membuat transaksi atau mengubah data.</p>
          </div>
          <button onClick={runCheck} disabled={loading} style={{ border: 0, borderRadius: 12, padding: "14px 22px", background: loading ? "#29405b" : "#347ff0", color: "white", fontWeight: 700, cursor: loading ? "wait" : "pointer", minWidth: 170 }}>
            {loading ? "Checking all modules…" : "▶ Run Full Check"}
          </button>
        </div>

        {error && <div role="alert" style={{ marginTop: 24, padding: 16, borderRadius: 12, background: "#4b1d2b", color: "#ffdce1" }}>{error}</div>}

        {report ? <>
          <div style={{ marginTop: 30, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
            {([
              ["READY", report.summary.ready, "#35d6a0"],
              ["WARNING", report.summary.warning, "#f5b942"],
              ["FAILED", report.summary.failed, "#ff6b78"],
              ["TOTAL MODULES", report.summary.total, "#8fb7e8"],
            ] as const).map(([label, value, color]) => <div key={label} style={{ background: "#101f32", border: "1px solid #20334a", borderRadius: 14, padding: 18 }}>
              <div style={{ color: "#91a8c2", fontSize: 10, letterSpacing: 1.5 }}>{label}</div>
              <div style={{ color, fontSize: 34, fontWeight: 800, marginTop: 8 }}>{value}</div>
            </div>)}
          </div>

          <div style={{ marginTop: 28, padding: 18, background: "#101f32", border: "1px solid #20334a", borderRadius: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <strong>Platform services</strong><span style={{ color: "#91a8c2", fontSize: 12 }}>Checked {new Date(report.checkedAt).toLocaleString()}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 10, marginTop: 14 }}>
              {report.platform.map(item => <div key={item.id} style={{ padding: 12, background: "#0a1727", borderRadius: 10 }}>
                <div style={{ color: statusColor[item.status], fontSize: 11, fontWeight: 800 }}>{statusLabel[item.status]} · {item.label}</div>
                <div style={{ color: "#a9bad0", fontSize: 12, marginTop: 6, lineHeight: 1.5 }}>{item.detail}</div>
              </div>)}
            </div>
          </div>

          <div style={{ marginTop: 22, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 12 }}>
            {report.modules.map(module => <section key={module.id} style={{ background: "#101f32", border: "1px solid #20334a", borderRadius: 14, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                <h2 style={{ margin: 0, fontSize: 17 }}>{module.name}</h2>
                <span style={{ color: statusColor[module.status], fontSize: 10, fontWeight: 800, letterSpacing: 1 }}>{statusLabel[module.status]}</span>
              </div>
              <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
                {module.checks.map(check => <div key={check.id} style={{ borderTop: "1px solid #20334a", paddingTop: 10 }}>
                  <div style={{ color: statusColor[check.status], fontSize: 11, fontWeight: 700 }}>{statusLabel[check.status]} · {check.label}</div>
                  <div style={{ color: "#9aadc4", fontSize: 12, lineHeight: 1.5, marginTop: 4 }}>{check.detail}</div>
                </div>)}
              </div>
            </section>)}
          </div>
        </> : <div style={{ marginTop: 30, border: "1px dashed #35506e", borderRadius: 16, padding: "36px 22px", textAlign: "center", color: "#9aadc4" }}>
          <div style={{ fontSize: 30, marginBottom: 10 }}>◎</div>
          <strong style={{ color: "#e8f1ff" }}>Ready to inspect BLIN9</strong>
          <p style={{ margin: "8px 0 0", fontSize: 13 }}>Tekan Run Full Check untuk memeriksa semua modul sekaligus.</p>
        </div>}
        <p style={{ color: "#657d98", fontSize: 11, lineHeight: 1.6, marginTop: 24 }}>Status READY berarti pemeriksaan dasar lulus, bukan jaminan seluruh alur pengguna telah diuji. Integrasi provider eksternal memerlukan kredensial dan akun resmi sebelum dapat dinyatakan aktif.</p>
      </div>
    </main>
  );
}
