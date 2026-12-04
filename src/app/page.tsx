import { auth, signOut } from "@/lib/auth";
import Link from "next/link";

const modules = [
  {
    name: "BLINK Feed",
    category: "DISCOVER",
    description:
      "Discover global business news, insights, updates, and opportunities.",
    icon: "◈",
    color: "blue",
    number: "01",
    href: "/feed",
  },
  {
    name: "BLINK Market",
    category: "TRADE",
    description:
      "Connect buyers and suppliers. Discover products, samples, and RFQs.",
    icon: "◇",
    color: "cyan",
    number: "02",
    href: "/modules/market",
  },
  {
    name: "BLINK Connect",
    category: "NETWORK",
    description:
      "Build meaningful professional and business relationships worldwide.",
    icon: "⌘",
    color: "purple",
    number: "03",
    href: "/modules/connect",
  },
  {
    name: "BLINK Circle",
    category: "COMMUNITY",
    description: "Join communities, share knowledge, and grow together.",
    icon: "◎",
    color: "pink",
    number: "04",
    href: "/modules/circle",
  },
  {
    name: "BLINK Hub",
    category: "COLLABORATE",
    description: "Collaborate, exchange knowledge, and develop new ideas.",
    icon: "▦",
    color: "orange",
    number: "05",
    href: "/modules/hub",
  },
  {
    name: "BLINK Chat",
    category: "COMMUNICATE",
    description:
      "Connect and communicate with people and businesses worldwide.",
    icon: "◌",
    color: "green",
    number: "06",
    href: "/modules/chat",
  },
  {
    name: "BLINK Meet",
    category: "MEET",
    description:
      "Experience real-time video meetings with up to 10 participants.",
    icon: "◉",
    color: "blue",
    number: "07",
    href: "/modules/meet",
  },
  {
    name: "BLINK Ads",
    category: "GROW",
    description:
      "Promote products, services, and business opportunities globally.",
    icon: "✧",
    color: "pink",
    number: "08",
    href: "/modules/ads",
  },
  {
    name: "BLINK Logistics",
    category: "DELIVER",
    description: "Connect with logistics services and shipment solutions.",
    icon: "⇢",
    color: "cyan",
    number: "09",
    href: "/modules/logistics",
  },
  {
    name: "BLINK Finance",
    category: "FINANCE",
    description:
      "Manage billing, payments, transactions, and financial records.",
    icon: "▤",
    color: "purple",
    number: "10",
    href: "/modules/finance",
  },
];

const blinkPageCss = `
  .blink-ref-page {
    min-height: 100vh;
    background:
      radial-gradient(circle at 74% 24%, rgba(36, 152, 255, 0.34), transparent 36%),
      radial-gradient(circle at 18% 12%, rgba(25, 92, 212, 0.22), transparent 42%),
      linear-gradient(180deg, #040b18 0%, #061329 52%, #030812 100%);
    color: #f4f8ff;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    overflow-x: hidden;
  }
  .blink-ref-page a { color: inherit; text-decoration: none; }
  .blink-ref-header {
    position: sticky;
    top: 0;
    z-index: 50;
    height: 68px;
    padding: 0 clamp(16px, 4vw, 48px);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    background: rgba(4, 10, 22, 0.88);
    backdrop-filter: blur(16px);
    border-bottom: 1px solid rgba(90, 165, 255, 0.16);
  }
  .blink-ref-brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-weight: 800;
    letter-spacing: 0.06em;
  }
  .blink-ref-logo-mark {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #38bdf8, #1d4ed8);
    color: #ffffff;
    font-style: italic;
    font-size: 16px;
    box-shadow: 0 0 16px rgba(56, 189, 248, 0.45);
  }
  .blink-ref-logo-text { font-size: 17px; color: #ffffff; }
  .blink-ref-nav {
    display: flex;
    align-items: center;
    gap: 22px;
    font-size: 12px;
    color: #b7c8e2;
  }
  .blink-ref-nav-active {
    padding: 6px 12px;
    border-radius: 8px;
    background: rgba(37, 99, 235, 0.28);
    border: 1px solid rgba(96, 165, 250, 0.35);
    color: #ffffff;
  }
  .blink-ref-actions { display: flex; align-items: center; gap: 10px; }
  .blink-ref-user {
    max-width: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
    color: #93c5fd;
  }
  .blink-ref-login { font-size: 12px; color: #cbd5e1; padding: 6px 10px; }
  .blink-ref-cta {
    padding: 7px 15px;
    border-radius: 999px;
    background: linear-gradient(90deg, #2563eb, #0284c7);
    border: 1px solid rgba(125, 211, 252, 0.4);
    color: #ffffff;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 0 18px rgba(37, 99, 235, 0.45);
  }
  .blink-ref-hero {
    max-width: 1220px;
    margin: 0 auto;
    padding: 28px clamp(16px, 4vw, 36px) 48px;
  }
  .blink-ref-hero-inner {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
    align-items: center;
    gap: 24px;
  }
  .blink-ref-badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 12px;
    border-radius: 999px;
    background: rgba(15, 34, 68, 0.85);
    border: 1px solid rgba(96, 165, 250, 0.25);
    font-size: 11px;
    color: #cbd5e1;
  }
  .blink-ref-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #22c55e;
    box-shadow: 0 0 8px #22c55e;
  }
  .blink-ref-title {
    margin: 14px 0 0;
    font-size: clamp(34px, 4.4vw, 56px);
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.025em;
    color: #ffffff;
  }
  .blink-ref-title span { color: #60a5fa; }
  .blink-ref-subtitle {
    margin: 12px 0 0;
    max-width: 470px;
    font-size: 13px;
    line-height: 1.6;
    color: #b8c7de;
  }
  .blink-ref-buttons {
    margin-top: 18px;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .blink-ref-btn-primary {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 9px 18px;
    border-radius: 999px;
    background: linear-gradient(90deg, #2563eb, #0ea5e9);
    border: 1px solid rgba(125, 211, 252, 0.45);
    color: #ffffff;
    font-size: 12px;
    font-weight: 600;
    box-shadow: 0 0 22px rgba(14, 165, 233, 0.4);
  }
  .blink-ref-btn-secondary {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 9px 16px;
    border-radius: 999px;
    background: rgba(11, 25, 52, 0.78);
    border: 1px solid rgba(148, 163, 184, 0.3);
    color: #e2e8f0;
    font-size: 12px;
  }
  .blink-ref-play {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 255, 255, 0.14);
    font-size: 8px;
  }
  .blink-ref-stats {
    margin-top: 24px;
    padding-top: 14px;
    border-top: 1px solid rgba(125, 175, 255, 0.18);
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .blink-ref-stat { display: flex; align-items: center; gap: 10px; }
  .blink-ref-stat-icon { font-size: 18px; }
  .blink-ref-stat strong { display: block; font-size: 16px; color: #ffffff; }
  .blink-ref-stat span { display: block; font-size: 11px; color: #94a3b8; }
  .blink-ref-right {
    min-height: 290px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .blink-ref-globe {
    width: min(330px, 76vw);
    aspect-ratio: 1 / 1;
    border-radius: 50%;
    background:
      radial-gradient(circle at 38% 34%, rgba(125, 211, 252, 0.45), transparent 28%),
      repeating-linear-gradient(0deg, transparent 0 22px, rgba(125, 211, 252, 0.14) 22px 23px),
      repeating-linear-gradient(90deg, transparent 0 22px, rgba(56, 189, 248, 0.14) 22px 23px),
      radial-gradient(circle at 50% 50%, #1d8cf8 0%, #0b2c63 58%, #041024 82%);
    border: 1px solid rgba(125, 211, 252, 0.45);
    box-shadow: 0 0 60px rgba(37, 99, 235, 0.45), inset -24px -18px 48px rgba(2, 6, 23, 0.75);
  }
  .blink-ref-ecosystem { margin-top: 24px; }
  .blink-ref-eco-head { text-align: center; margin-bottom: 18px; }
  .blink-ref-eco-eyebrow {
    font-size: 11px;
    letter-spacing: 0.14em;
    color: #38bdf8;
    font-weight: 600;
  }
  .blink-ref-eco-head h2 {
    margin: 4px 0 0;
    font-size: clamp(20px, 2.4vw, 28px);
    font-weight: 700;
    color: #ffffff;
  }
  .blink-ref-eco-head p {
    margin: 4px auto 0;
    max-width: 560px;
    font-size: 12px;
    color: #9fb2ce;
  }
  .blink-ref-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 10px;
  }
  .blink-ref-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px;
    border-radius: 12px;
    background: linear-gradient(145deg, rgba(13, 33, 70, 0.88), rgba(6, 16, 36, 0.95));
    border: 1px solid rgba(96, 165, 250, 0.24);
    transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
  }
  .blink-ref-card:hover {
    transform: translateY(-2px);
    border-color: rgba(56, 189, 248, 0.65);
    box-shadow: 0 0 20px rgba(37, 99, 235, 0.28);
  }
  .blink-ref-card-icon {
    width: 34px;
    height: 34px;
    flex-shrink: 0;
    border-radius: 9px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: rgba(37, 99, 235, 0.22);
    border: 1px solid rgba(125, 211, 252, 0.28);
    color: #7dd3fc;
    font-size: 16px;
  }
  .blink-ref-card-body { min-width: 0; flex: 1; }
  .blink-ref-card-body strong {
    display: block;
    font-size: 12px;
    font-weight: 700;
    color: #ffffff;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .blink-ref-card-body small {
    display: block;
    margin-top: 2px;
    font-size: 10px;
    line-height: 1.3;
    color: #9fb2ce;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .blink-ref-card-arrow { font-size: 12px; color: #7dd3fc; flex-shrink: 0; }
  .blink-ref-extra {
    max-width: 1220px;
    margin: 24px auto 48px;
    padding: 0 clamp(16px, 4vw, 36px);
    display: grid;
    gap: 20px;
  }
  .blink-ref-extra-box,
  .blink-ref-vision {
    padding: 24px;
    border-radius: 16px;
    background: rgba(8, 20, 44, 0.85);
    border: 1px solid rgba(96, 165, 250, 0.2);
  }
  .blink-ref-extra-box {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .blink-ref-kicker {
    font-size: 10px;
    letter-spacing: 0.14em;
    color: #38bdf8;
    font-weight: 700;
  }
  .blink-ref-extra h3,
  .blink-ref-vision h3 { margin: 6px 0 0; font-size: 20px; color: #ffffff; }
  .blink-ref-extra p,
  .blink-ref-vision p { margin: 6px 0 0; max-width: 560px; font-size: 13px; color: #9fb2ce; }
  .blink-ref-langs { display: flex; flex-wrap: wrap; gap: 8px; }
  .blink-ref-langs span {
    padding: 6px 11px;
    border-radius: 8px;
    background: rgba(30, 64, 124, 0.45);
    border: 1px solid rgba(125, 211, 252, 0.25);
    font-size: 11px;
    font-weight: 700;
    color: #bae6fd;
  }
  .blink-ref-vision { text-align: center; }
  .blink-ref-vision p { margin: 6px auto 14px; }
  .blink-ref-footer {
    padding: 18px clamp(16px, 4vw, 48px);
    border-top: 1px solid rgba(96, 165, 250, 0.16);
    background: rgba(3, 8, 18, 0.9);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 11px;
    color: #94a3b8;
  }
  @media (max-width: 900px) {
    .blink-ref-nav { display: none; }
    .blink-ref-hero-inner { grid-template-columns: 1fr; }
    .blink-ref-right { min-height: 210px; }
    .blink-ref-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
  @media (max-width: 540px) {
    .blink-ref-stats { gap: 8px; }
    .blink-ref-stat strong { font-size: 13px; }
    .blink-ref-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .blink-ref-card {
      flex-direction: column;
      text-align: center;
      padding: 10px 6px;
      gap: 6px;
    }
    .blink-ref-card-body small,
    .blink-ref-card-arrow { display: none; }
    .blink-ref-card-body strong { font-size: 10px; }
  }
`;

export default async function Home() {
  const session = await auth();
  const isLoggedIn = Boolean(session?.user);
  const userName =
    session?.user?.name || session?.user?.email || "My Account";

  return (
    <main className="blink-ref-page">
      <style>{blinkPageCss}</style>

      {/* HEADER */}
      <header className="blink-ref-header">
        <a href="#home" className="blink-ref-brand" aria-label="BLINK Home">
          <span className="blink-ref-logo-mark">B</span>
          <span className="blink-ref-logo-text">BLINK</span>
        </a>

        <nav className="blink-ref-nav">
          <a href="#home" className="blink-ref-nav-active">
            Home
          </a>
          <a href="#ecosystem">Ecosystem ▾</a>
          <a href="#translation">Network ▾</a>
          <a href="#about">About ▾</a>
        </nav>

        <div className="blink-ref-actions">
          {isLoggedIn ? (
            <>
              <span className="blink-ref-user">{userName}</span>
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/" });
                }}
              >
                <button type="submit" className="blink-ref-cta">
                  Sign Out ↗
                </button>
              </form>
            </>
          ) : (
            <>
              <a href="/login" className="blink-ref-login">
                Sign In
              </a>
              <a href="/register" className="blink-ref-cta">
                Get Started →
              </a>
            </>
          )}
        </div>
      </header>

      {/* HERO + STATS + 10 MODULES */}
      <section className="blink-ref-hero" id="home">
        <div className="blink-ref-hero-inner">
          <div className="blink-ref-left">
            <div className="blink-ref-badge">
              <span className="blink-ref-dot" />
              Global Business Ecosystem
            </div>

            <h1 className="blink-ref-title">
              The world of business.
              <br />
              <span>Connected.</span>
            </h1>

            <p className="blink-ref-subtitle">
              One ecosystem. Endless possibilities. Connect businesses, people,
              ideas, and opportunities across the world with BLINK.
            </p>

            <div className="blink-ref-buttons">
              {isLoggedIn ? (
                <Link href="/feed" className="blink-ref-btn-primary">
                  Join BLINK →
                </Link>
              ) : (
                <a href="/register" className="blink-ref-btn-primary">
                  Join BLINK →
                </a>
              )}

              <a href="#ecosystem" className="blink-ref-btn-secondary">
                <span className="blink-ref-play">▶</span>
                Explore Platform
              </a>
            </div>

            {/* 3 STATS ROW */}
            <div className="blink-ref-stats">
              <div className="blink-ref-stat">
                <span className="blink-ref-stat-icon">🌐</span>
                <div>
                  <strong>1M+</strong>
                  <span>Global Users</span>
                </div>
              </div>

              <div className="blink-ref-stat">
                <span className="blink-ref-stat-icon">🏢</span>
                <div>
                  <strong>100K+</strong>
                  <span>Businesses</span>
                </div>
              </div>

              <div className="blink-ref-stat">
                <span className="blink-ref-stat-icon">📍</span>
                <div>
                  <strong>150+</strong>
                  <span>Countries</span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT GLOBE VISUAL */}
          <div className="blink-ref-right" aria-hidden="true">
            <div className="blink-ref-globe" />
          </div>
        </div>

        {/* 10 MODULES BLOCK */}
        <div className="blink-ref-ecosystem" id="ecosystem">
          <div className="blink-ref-eco-head">
            <div className="blink-ref-eco-eyebrow">— BLINK Ecosystem —</div>
            <h2>10 Powerful Modules. One Complete Ecosystem.</h2>
            <p>
              A connected suite of digital experiences designed to help
              businesses discover, communicate, collaborate, trade, and grow.
            </p>
          </div>

          <div className="blink-ref-grid">
            {modules.map((module) => (
              <Link
                href={module.href}
                className={`blink-ref-card is-${module.color}`}
                key={module.number}
                aria-label={`Open ${module.name}`}
              >
                <span className="blink-ref-card-icon">{module.icon}</span>
                <span className="blink-ref-card-body">
                  <strong>{module.name}</strong>
                  <small>{module.description}</small>
                </span>
                <span className="blink-ref-card-arrow">→</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* GLOBAL TRANSLATION & VISION */}
      <section className="blink-ref-extra" id="translation">
        <div className="blink-ref-extra-box">
          <div>
            <span className="blink-ref-kicker">WITHOUT LANGUAGE BARRIERS</span>
            <h3>Speak globally. Connect naturally.</h3>
            <p>
              A centralized translation experience designed to help people and
              businesses communicate across languages throughout the BLINK
              ecosystem.
            </p>
          </div>
          <div className="blink-ref-langs">
            <span>EN</span>
            <span>ID</span>
            <span>中文</span>
            <span>ES</span>
            <span>FR</span>
            <span>AR</span>
          </div>
        </div>

        <div className="blink-ref-vision" id="about">
          <span className="blink-ref-kicker">A NEW WAY TO CONNECT</span>
          <h3>Not just another platform. A world of connections.</h3>
          <p>
            BLINK brings business communication, discovery, collaboration, and
            opportunities into one connected global environment.
          </p>
          <a href="#home" className="blink-ref-btn-secondary">
            Back to top ↑
          </a>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="blink-ref-footer">
        <span className="blink-ref-brand">
          <span className="blink-ref-logo-mark">B</span>
          <span className="blink-ref-logo-text">BLINK</span>
        </span>
        <span>© 2026 BLINK. Building a connected business world.</span>
        <span>CONNECT BEYOND BOUNDARIES.</span>
      </footer>
    </main>
  );
}
