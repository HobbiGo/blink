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

export default async function Home() {
  const session = await auth();
  const isLoggedIn = Boolean(session?.user);
  const userName =
    session?.user?.name || session?.user?.email || "My Account";

  return (
    <main className="blink-ref-page">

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
