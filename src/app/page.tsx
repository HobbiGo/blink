import { auth, signOut } from "@/lib/auth";

const modules = [
  { name: "BLIN9 Business Feed", category: "DISCOVER", description: "Discover global business news, insights, updates, and opportunities.", icon: "◈", color: "blue", number: "01", href: "/feed" },
  { name: "BLIN9 Market", category: "TRADE", description: "Connect buyers and suppliers. Discover products, samples, and RFQs.", icon: "◇", color: "cyan", number: "02", href: "/market" },
  { name: "BLIN9 Connect", category: "NETWORK", description: "Build meaningful professional and business relationships worldwide.", icon: "⌘", color: "purple", number: "03", href: "/connect" },
  { name: "BLIN9 Circle", category: "COMMUNITY", description: "Join communities, share knowledge, and grow together.", icon: "◎", color: "pink", number: "04", href: "/circle" },
  { name: "BLIN9 Hub", category: "COLLABORATE", description: "Collaborate, exchange knowledge, and develop new ideas.", icon: "▦", color: "orange", number: "05", href: "/hub" },
  { name: "BLIN9 Chat", category: "COMMUNICATE", description: "Connect and communicate with people and businesses worldwide.", icon: "◌", color: "green", number: "06", href: "/chat" },
  { name: "BLIN9 Meet", category: "MEET", description: "Host and join secure browser-based video meetings for up to 10 participants.", icon: "◉", color: "blue", number: "07", href: "/meet" },
  { name: "BLIN9 Ads", category: "GROW", description: "Promote products, services, and business opportunities globally.", icon: "✧", color: "pink", number: "08", href: "/ads" },
  { name: "BLIN9 Logistics", category: "DELIVER", description: "Connect with logistics services and shipment solutions.", icon: "⇢", color: "cyan", number: "09", href: "/logistics" },
  { name: "BLIN9 Finance", category: "FINANCE", description: "Manage billing, payments, transactions, and financial records.", icon: "▤", color: "purple", number: "10", href: "/finance" },
];

export default async function Home() {
  const session = await auth();
  const isLoggedIn = Boolean(session?.user);
  const userName = session?.user?.name || session?.user?.email || "My Account";

  return (
    <main>
      <header className="site-header">
        <a href="#home" className="brand" aria-label="BLIN9 Home">
          <span className="brand-symbol">◇</span>
          <span>BLIN9<span className="brand-dot">.</span></span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#home">Home</a><a href="#ecosystem">Ecosystem</a><a href="#translation">Global Network</a><a href="#about">About</a>
        </nav>
        <div className="header-actions">
          {isLoggedIn ? (
            <>
              <span className="sign-in header-user" title={userName}>{userName}</span>
              <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>
                <button type="submit" className="header-button">Sign Out <span>↗</span></button>
              </form>
            </>
          ) : (
            <><a href="/login" className="sign-in">Sign In</a><a href="/register" className="header-button">Create Account <span>↗</span></a></>
          )}
        </div>
        <details className="mobile-menu">
          <summary aria-label="Open navigation menu">
            <span className="menu-lines"><i /><i /><i /></span>
          </summary>
          <nav className="mobile-menu-panel" aria-label="Mobile navigation">
            <div className="mobile-menu-heading">
              <span>EXPLORE BLIN9</span><span className="mobile-menu-live"><i /> GLOBAL ECOSYSTEM</span>
            </div>
            <a href="#home"><span>01</span> Home <b>↗</b></a>
            <a href="#ecosystem"><span>02</span> Ecosystem <b>↗</b></a>
            <a href="#translation"><span>03</span> Global Network <b>↗</b></a>
            <a href="#about"><span>04</span> About BLIN9 <b>↗</b></a>
            <div className="mobile-menu-actions">
              {isLoggedIn ? (
                <>
                  <span className="mobile-menu-account">Signed in as {userName}</span>
                  <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>
                    <button type="submit" className="mobile-menu-primary">Sign Out <span>↗</span></button>
                  </form>
                </>
              ) : (
                <><a href="/login" className="mobile-menu-secondary">Sign In</a><a href="/register" className="mobile-menu-primary">Create Account <span>↗</span></a></>
              )}
            </div>
          </nav>
        </details>
      </header>

      <section className="hero" id="home">
        <div className="hero-glow" />
        <div className="hero-content">
          <div className="eyebrow"><span className="status-dot" /> GLOBAL BUSINESS ECOSYSTEM</div>
          <div className="hero-overline">A smarter way to do business worldwide</div>
          <h1>The world of business.<br /><span>Connected.</span></h1>
          <p className="hero-description">One connected ecosystem for businesses, people, ideas, and opportunities. Discover, communicate, collaborate, and grow beyond boundaries with BLIN9.</p>
          <div className="hero-buttons">
            {isLoggedIn ? <a href="/feed" className="primary-button">Enter BLIN9 <span>↗</span></a> : <><a href="/register" className="primary-button">Get Started <span>↗</span></a><a href="#ecosystem" className="secondary-button">Explore Ecosystem <span>↓</span></a></>}
          </div>
          <div className="hero-caption"><span className="caption-line" /> CONNECT BEYOND BOUNDARIES</div>
          <div className="hero-proof"><span className="hero-proof-mark">✦</span><span><strong>One destination.</strong> Ten connected experiences.</span></div>
        </div>
        <div className="hero-visual" aria-label="BLIN9 global connection visual">
          <div className="visual-grid" /><div className="hero-visual-halo" />
          <div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit orbit-three" />
          <div className="visual-core"><div className="core-inner"><span className="core-b">◇</span><span className="core-name">BLIN9</span><span className="core-caption">GLOBAL CONNECTION</span></div></div>
          <div className="orbit-node node-one">✦</div><div className="orbit-node node-two">◈</div><div className="orbit-node node-three">◎</div><div className="orbit-node node-four">⌘</div>
          <div className="orbit-tag orbit-tag-top"><i /> DISCOVER</div>
          <div className="orbit-tag orbit-tag-bottom">CONNECT <span>•</span> COLLABORATE <span>•</span> GROW</div>
          <div className="visual-footnote">A GLOBAL BUSINESS NETWORK</div>
        </div>
        <a className="hero-scroll-cue" href="#ecosystem" aria-label="Scroll to explore the ecosystem"><span /> SCROLL TO EXPLORE</a>
      </section>

      <section className="trust-strip" aria-label="BLIN9 ecosystem highlights">
        <div><strong>ONE</strong><span>CONNECTED ECOSYSTEM</span></div><div><strong>GLOBAL</strong><span>BUSINESS NETWORK</span></div><div><strong>INTEGRATED</strong><span>DIGITAL EXPERIENCE</span></div>
      </section>

      <section className="ecosystem-section" id="ecosystem">
        <div className="section-heading">
          <div><div className="section-label">THE BLIN9 ECOSYSTEM</div><h2>Everything works.<br /><span>Better together.</span></h2></div>
          <p>A connected suite of digital experiences designed to help businesses discover, communicate, collaborate, trade, and grow.</p>
        </div>
        <div className="module-grid">
          {modules.map((module) => (
            <article className={`module-card ${module.color}`} key={module.number}>
              <div className="module-top"><span className="module-icon">{module.icon}</span><span className="module-number">{module.number}</span></div>
              <div className="module-category">{module.category}</div><h3>{module.name}</h3><p>{module.description}</p>
              <a href={module.href} className="module-action">Explore module <span aria-hidden="true">↗</span></a><div className="module-arrow">↗</div>
            </article>
          ))}
        </div>
      </section>

      <section className="translation-section" id="translation">
        <div className="translation-visual"><div className="translation-orbit"><span>EN</span><span>ID</span><span>中文</span><span>ES</span><span>FR</span><span>AR</span></div><div className="translation-center"><span>文</span><strong>BLIN9</strong><small>GLOBAL LANGUAGE</small></div></div>
        <div className="translation-content"><div className="section-label">WITHOUT LANGUAGE BARRIERS</div><h2>Speak globally.<br /><span>Connect naturally.</span></h2><p>A centralized translation experience designed to help people and businesses communicate across languages throughout the BLIN9 ecosystem.</p><div className="translation-tags"><span>Messages</span><span>Business Content</span><span>Documents</span></div></div>
      </section>

      <section className="vision-section" id="about">
        <div className="vision-label">A NEW WAY TO CONNECT</div><h2>Not just another platform.<br /><span>A world of connections.</span></h2><p>BLIN9 brings business communication, discovery, collaboration, and opportunities into one connected global environment.</p><a href="#home" className="primary-button">Back to top ↑</a>
      </section>
      <footer className="site-footer">
        <a href="#home" className="brand"><span className="brand-symbol">◇</span><span>BLIN9<span className="brand-dot">.</span></span></a>
        <span>© 2026 BLIN9. Building a connected business world.</span><span>CONNECT BEYOND BOUNDARIES.</span>
      </footer>
    </main>
  );
}
