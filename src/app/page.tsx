import { auth, signOut } from "@/lib/auth";
import { GlobalLanguageText } from "@/components/GlobalLanguageProvider";

const modules = [
  { name: "BLIN9 Feed", category: "DISCOVER", description: "Discover people, communities, stories, and opportunities from around the world.", icon: "◈", color: "blue", number: "01", href: "/feed" },
  { name: "BLIN9 Circle", category: "COMMUNITY & INBOX", description: "Join communities and continue personal, group, and business conversations through Circle Inbox.", icon: "◎", color: "pink", number: "02", href: "/circle" },
  { name: "BLIN9 Connect", category: "SOCIAL NETWORK", description: "Discover people and companies, follow them, and build meaningful relationships.", icon: "⌘", color: "purple", number: "03", href: "/connect" },
  { name: "BLIN9 Hub", category: "COLLABORATE & MEET", description: "Work together in shared spaces, manage projects, and meet with up to 10 participants.", icon: "▦", color: "orange", number: "04", href: "/hub" },
  { name: "BLIN9 Market", category: "OPPORTUNITY", description: "Connect with buyers and suppliers and discover products, samples, and RFQs.", icon: "◇", color: "cyan", number: "05", href: "/market" },
  { name: "Circle Inbox", category: "QUICK ACCESS", description: "Open your unified conversations, including personal, community, and business chats.", icon: "◌", color: "green", number: "06", href: "/chat" },
  { name: "Hub Meet", category: "QUICK ACCESS", description: "Start or join a secure browser-based meeting for up to 10 participants.", icon: "◉", color: "blue", number: "07", href: "/meet" },
  { name: "BLIN9 Ads", category: "FEED & MARKET PROMOTION", description: "Promote products, services, and business opportunities across the ecosystem.", icon: "✧", color: "pink", number: "08", href: "/ads" },
  { name: "BLIN9 Logistics", category: "BUSINESS OPERATIONS", description: "Connect with logistics services and shipment solutions.", icon: "⇢", color: "cyan", number: "09", href: "/logistics" },
  { name: "BLIN9 Finance", category: "BUSINESS OPERATIONS", description: "Manage billing, payments, transactions, and financial records.", icon: "▤", color: "purple", number: "10", href: "/finance" },
];

export default async function Home() {
  const session = await auth();
  const isLoggedIn = Boolean(session?.user);
  const userName = session?.user?.name || session?.user?.email || "My Account";

  return (
    <main>
      <header className="site-header">
        <a href="#home" className="brand" aria-label="BLINK Home">
          <span className="brand-symbol">◇</span>
          <span>BLINK<span className="brand-dot">.</span></span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#home"><GlobalLanguageText k="home" fallback="Home" /></a><a href="#ecosystem"><GlobalLanguageText k="ecosystem" fallback="Ecosystem" /></a><a href="#translation"><GlobalLanguageText k="globalNetwork" fallback="Global Network" /></a><a href="#about"><GlobalLanguageText k="about" fallback="About" /></a>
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
            <><a href="/login" className="sign-in"><GlobalLanguageText k="signIn" fallback="Sign In" /></a><a href="/register" className="header-button"><GlobalLanguageText k="createAccount" fallback="Create Account" /> <span>↗</span></a></>
          )}
        </div>
        <details className="mobile-menu">
          <summary aria-label="Open navigation menu">
            <span className="menu-lines"><i /><i /><i /></span>
          </summary>
          <nav className="mobile-menu-panel" aria-label="Mobile navigation">
            <div className="mobile-menu-heading">
              <span>EXPLORE BLINK</span><span className="mobile-menu-live"><i /> GLOBAL ECOSYSTEM</span>
            </div>
            <a href="#home"><span>01</span> Home <b>↗</b></a>
            <a href="#ecosystem"><span>02</span> Ecosystem <b>↗</b></a>
            <a href="#translation"><span>03</span> Global Network <b>↗</b></a>
            <a href="#about"><span>04</span> About BLINK <b>↗</b></a>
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
          <div className="eyebrow"><span className="status-dot" /> GLOBAL SOCIAL & BUSINESS ECOSYSTEM</div>
          <div className="hero-overline">A better way to connect with people worldwide</div>
          <h1>Connect people.<br /><span>Unlock opportunities.</span></h1>
          <p className="hero-description">A global social and business ecosystem where people, communities, professionals, and companies discover one another, build relationships, collaborate, and grow beyond boundaries with BLIN9.</p>
          <div className="hero-buttons">
            {isLoggedIn ? <a href="/feed" className="primary-button">Enter BLINK <span>↗</span></a> : <><a href="/register" className="primary-button">Get Started <span>↗</span></a><a href="#ecosystem" className="secondary-button">Explore Ecosystem <span>↓</span></a></>}
          </div>
          <div className="hero-caption"><span className="caption-line" /> CONNECT BEYOND BOUNDARIES</div>
          <div className="hero-proof"><span className="hero-proof-mark">✦</span><span><strong>One destination.</strong> Ten connected experiences.</span></div>
        </div>
        <div className="hero-visual" aria-label="A glowing digital globe representing the BLINK global business network">
          <div className="visual-grid" />
          <div className="hero-visual-halo" />
          <div className="globe-orbit globe-orbit-a" />
          <div className="globe-orbit globe-orbit-b" />
          <div className="globe-orbit globe-orbit-c" />
          <div className="globe-shell">
            <div className="globe-map" />
            <div className="globe-latitudes" />
            <div className="globe-longitudes" />
            <div className="globe-shine" />
          </div>
          <div className="globe-brand">
            <span className="globe-brand-mark">◇</span>
            <strong>BLINK</strong>
            <small>GLOBAL BUSINESS NETWORK</small>
          </div>
          <div className="globe-node globe-node-one"><span>✦</span></div>
          <div className="globe-node globe-node-two"><span>◈</span></div>
          <div className="globe-node globe-node-three"><span>◎</span></div>
          <div className="globe-node globe-node-four"><span>⌘</span></div>
          <div className="globe-label globe-label-top"><i /> CONNECTED WORLD</div>
          <div className="globe-label globe-label-bottom">DISCOVER <span>•</span> CONNECT <span>•</span> GROW</div>
          <div className="visual-footnote">ONE ECOSYSTEM. GLOBAL POSSIBILITIES.</div>
        </div>
        <a className="hero-scroll-cue" href="#ecosystem" aria-label="Scroll to explore the ecosystem"><span /> SCROLL TO EXPLORE</a>
      </section>

      <section className="trust-strip" aria-label="BLINK ecosystem highlights">
        <div><strong>ONE</strong><span>CONNECTED ECOSYSTEM</span></div><div><strong>GLOBAL</strong><span>BUSINESS NETWORK</span></div><div><strong>INTEGRATED</strong><span>DIGITAL EXPERIENCE</span></div>
      </section>

      <section className="ecosystem-section" id="ecosystem">
        <div className="section-heading">
          <div><div className="section-label">THE BLINK ECOSYSTEM</div><h2>Everything works.<br /><span>Better together.</span></h2></div>
          <p>A connected ecosystem designed to help people and communities build relationships first, then collaborate, discover opportunities, and grow businesses together.</p>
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
        <div className="translation-visual"><div className="translation-orbit"><span>EN</span><span>ID</span><span>中文</span><span>ES</span><span>FR</span><span>AR</span></div><div className="translation-center"><span>文</span><strong>BLINK</strong><small>GLOBAL LANGUAGE</small></div></div>
        <div className="translation-content"><div className="section-label">WITHOUT LANGUAGE BARRIERS</div><h2>Speak globally.<br /><span>Connect naturally.</span></h2><p>A centralized translation experience designed to help people and businesses communicate across languages throughout the BLINK ecosystem.</p><div className="translation-tags"><span>Messages</span><span>Business Content</span><span>Documents</span></div></div>
      </section>

      <section className="vision-section" id="about">
        <div className="vision-label">A NEW WAY TO CONNECT</div><h2>Not just another platform.<br /><span>A world of connections.</span></h2><p>BLIN9 brings people, communities, professional networks, collaboration, and business opportunities into one connected global environment.</p><a href="#home" className="primary-button">Back to top ↑</a>
      </section>
      <footer className="site-footer">
        <a href="#home" className="brand"><span className="brand-symbol">◇</span><span>BLINK<span className="brand-dot">.</span></span></a>
        <span>© 2026 BLINK. Building a connected business world.</span><span>CONNECT BEYOND BOUNDARIES.</span>
      </footer>
    </main>
  );
}
