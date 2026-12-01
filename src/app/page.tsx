
const modules = [
  {
    number: "01",
    name: "BLINK Feed",
    description: "Discover global business news, insights, and opportunities.",
    icon: "◈",
    color: "blue",
  },
  {
    number: "02",
    name: "BLINK Market",
    description: "Connect buyers and suppliers. Explore products and RFQs.",
    icon: "◇",
    color: "cyan",
  },
  {
    number: "03",
    name: "BLINK Connect",
    description: "Build meaningful professional and business relationships.",
    icon: "⌘",
    color: "purple",
  },
  {
    number: "04",
    name: "BLINK Circle",
    description: "Join communities and grow together with your industry.",
    icon: "◎",
    color: "pink",
  },
  {
    number: "05",
    name: "BLINK Hub",
    description: "Collaborate, exchange knowledge, and develop ideas.",
    icon: "▦",
    color: "orange",
  },
  {
    number: "06",
    name: "BLINK Chat",
    description: "Communicate with people and businesses worldwide.",
    icon: "◌",
    color: "green",
  },
  {
    number: "07",
    name: "BLINK Meet",
    description: "Meet face-to-face with up to 10 participants.",
    icon: "◉",
    color: "blue",
  },
  {
    number: "08",
    name: "BLINK Logistics",
    description: "Connect your business with logistics services.",
    icon: "⇢",
    color: "cyan",
  },
  {
    number: "09",
    name: "BLINK Finance",
    description: "Manage billing, payments, and transaction records.",
    icon: "▤",
    color: "purple",
  },
];

export default function Home() {
  return (
    <main>
      <header className="site-header">
        <a href="/" className="brand">
          <span className="brand-symbol">B</span>
          <span>BLINK<span className="brand-dot">.</span></span>
        </a>

        <nav className="main-nav">
          <a href="#home">Home</a>
          <a href="#ecosystem">Ecosystem</a>
          <a href="#about">About</a>
        </nav>

        <div className="header-actions">
          <a href="#ecosystem" className="sign-in">Explore</a>
          <a href="mailto:hello@blink.global" className="header-button">
            Get Started <span>↗</span>
          </a>
        </div>
      </header>

      <section className="hero" id="home">
        <div className="hero-glow" />
        <div className="hero-content">
          <div className="eyebrow">
            <span className="status-dot" />
            THE GLOBAL BUSINESS ECOSYSTEM
          </div>

          <h1>
            The world of business.
            <br />
            <span>Connected.</span>
          </h1>

          <p className="hero-description">
            One ecosystem. Endless possibilities.
            Connect businesses, people, ideas, and opportunities
            across the world with BLINK.
          </p>

          <div className="hero-buttons">
            <a href="#ecosystem" className="primary-button">
              Explore BLINK <span>↗</span>
            </a>
            <a href="#about" className="secondary-button">
              Discover our vision <span>→</span>
            </a>
          </div>

          <div className="hero-caption">
            <span className="caption-line" />
            CONNECT BEYOND BOUNDARIES
          </div>
        </div>

        <div className="hero-visual">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="orbit orbit-three" />

          <div className="visual-core">
            <div className="core-inner">
              <span className="core-b">B</span>
              <span className="core-name">BLINK</span>
              <span className="core-caption">GLOBAL CONNECTION</span>
            </div>
          </div>

          <div className="orbit-node node-one">✦</div>
          <div className="orbit-node node-two">◈</div>
          <div className="orbit-node node-three">◎</div>
          <div className="orbit-node node-four">⌘</div>
        </div>
      </section>

      <section className="trust-strip">
        <div>
          <strong>ONE</strong>
          <span>CONNECTED ECOSYSTEM</span>
        </div>
        <div>
          <strong>GLOBAL</strong>
          <span>BUSINESS NETWORK</span>
        </div>
        <div>
          <strong>INTEGRATED</strong>
          <span>DIGITAL EXPERIENCE</span>
        </div>
      </section>

      <section className="ecosystem-section" id="ecosystem">
        <div className="section-heading">
          <div>
            <div className="section-label">THE BLINK ECOSYSTEM</div>
            <h2>Everything works.<br /><span>Better together.</span></h2>
          </div>
          <p>
            A connected suite of tools designed to help
            businesses discover, communicate, collaborate,
            and grow.
          </p>
        </div>

        <div className="module-grid">
          {modules.map((module) => (
            <article
              className={`module-card ${module.color}`}
              key={module.number}
            >
              <div className="module-top">
                <span className="module-icon">{module.icon}</span>
                <span className="module-number">{module.number}</span>
              </div>
              <h3>{module.name}</h3>
              <p>{module.description}</p>
              <div className="module-arrow">↗</div>
            </article>
          ))}
        </div>
      </section>

      <section className="vision-section" id="about">
        <div className="vision-label">A NEW WAY TO CONNECT</div>
        <h2>
          Not just another platform.
          <br />
          <span>A world of connections.</span>
        </h2>
        <p>
          BLINK brings business communication, discovery,
          collaboration, and opportunities into one
          connected global environment.
        </p>
        <a href="#home" className="primary-button">
          Back to top ↑
        </a>
      </section>

      <footer className="site-footer">
        <a href="/" className="brand">
          <span className="brand-symbol">B</span>
          <span>BLINK<span className="brand-dot">.</span></span>
        </a>
        <span>© 2026 BLINK. Building a connected business world.</span>
        <span>CONNECT BEYOND BOUNDARIES.</span>
      </footer>
    </main>
  );
}
