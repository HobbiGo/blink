import { auth, signOut } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { GlobalLanguageText, GlobalLanguageSwitcher } from "@/components/GlobalLanguageProvider";
import { db } from "@/lib/db";
import { isDeveloperConsoleUser } from "@/lib/system-check-access";

export const runtime = "nodejs";

const primaryDestinations = [
  { title: "BLIN9 Feed", eyebrow: "DISCOVER & CONNECT", description: "Discover people, communities, stories, and opportunities from around the world.", icon: "◈", href: "/feed", number: "01", accent: "blue" },
  { title: "BLIN9 Circle", eyebrow: "COMMUNITY & CONVERSATION", description: "Join communities, build relationships, and continue conversations in Circle Inbox.", icon: "◎", href: "/circle", number: "02", accent: "violet" },
  { title: "BLIN9 Connect", eyebrow: "PEOPLE & BUSINESS NETWORK", description: "Discover people and companies, follow them, and manage connection requests.", icon: "⌘", href: "/connect", number: "03", accent: "cyan" },
  { title: "BLIN9 Hub", eyebrow: "COLLABORATION & MEET", description: "Work together in shared spaces, manage projects, and start meetings.", icon: "▦", href: "/hub", number: "04", accent: "amber" },
  { title: "BLIN9 Market", eyebrow: "BUSINESS OPPORTUNITIES", description: "Discover products and suppliers and manage trade opportunities.", icon: "◇", href: "/market", number: "05", accent: "cyan" },
];

const businessTools = [
  { title: "Ads", description: "Campaigns and promotions connected to Feed and Market.", href: "/ads", icon: "✦" },
  { title: "Logistics", description: "Shipment references, tracking, and delivery records.", href: "/logistics", icon: "⇢" },
  { title: "Finance", description: "Invoices, balances, payments, and verified ledger records.", href: "/finance", icon: "◫" },
];

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const userName = session.user.name || "BLINK Member";
  const userEmail = session.user.email || "";
  const initial = userName.trim().charAt(0).toUpperCase() || "B";
  const canAccessDeveloperConsole = isDeveloperConsoleUser(userEmail);

  let sidebarCampaigns: Array<{
    id: string; headline: string; body: string; destination_url: string | null;
    company_name: string; creative_url: string; creative_type: "image" | "video";
  }> = [];
  try {
    await db.query(
      `UPDATE blink_market_campaigns
       SET status='completed',updated_at=NOW()
       WHERE status IN ('scheduled','active') AND ends_at<=NOW()`,
    );
    await db.query(
      `UPDATE blink_market_campaigns
       SET status='active',updated_at=NOW()
       WHERE status='scheduled' AND starts_at<=NOW() AND ends_at>NOW()
         AND review_status='approved' AND billing_status='paid'`,
    );
    const ads = await db.query(
      `SELECT c.id,c.headline,c.body,c.destination_url,co.company_name,
              ma.public_url AS creative_url,ma.media_type AS creative_type
       FROM blink_market_campaigns c
       JOIN companies co ON co.id=c.company_id
       JOIN media_assets ma ON ma.id=c.creative_media_id
       WHERE c.placement='sidebar' AND c.status='active'
         AND c.review_status='approved' AND c.billing_status='paid'
         AND c.starts_at<=NOW() AND c.ends_at>NOW() AND co.status='active'
       ORDER BY c.starts_at DESC LIMIT 2`,
    );
    sidebarCampaigns = ads.rows;
  } catch (error) {
    console.error("Dashboard sponsored sidebar:", error);
  }

  return (
    <main className="workspace-page">
      <div className="workspace-layout">
        <aside className="workspace-sidebar">
          <Link href="/" className="workspace-brand">
            <span className="workspace-brand-mark">◇</span>
            <span>BLINK<span>.</span></span>
          </Link>
          <p className="workspace-brand-caption">CONNECT BEYOND BOUNDARIES</p>

          <div className="workspace-nav-label">YOUR WORKSPACE</div>
          <nav className="workspace-nav" aria-label="Workspace navigation">
            <Link href="/dashboard" className="workspace-nav-link active">
              <span>⌂</span> <GlobalLanguageText k="dashboard" fallback="Overview" />
            </Link>
            {canAccessDeveloperConsole && (
              <Link href="/system-check" className="workspace-nav-link">
                <span>⚙</span> Developer Console
              </Link>
            )}
            <Link href="/feed" className="workspace-nav-link">
              <span>◈</span> <GlobalLanguageText k="feed" fallback="Feed" />
            </Link>
            <Link href="/circle" className="workspace-nav-link"><span>◎</span> <GlobalLanguageText k="circle" fallback="Circle" /></Link>
            <Link href="/connect" className="workspace-nav-link"><span>⌘</span> <GlobalLanguageText k="connect" fallback="Connect" /></Link>
            <Link href="/hub" className="workspace-nav-link"><span>▦</span> <GlobalLanguageText k="hub" fallback="Hub" /></Link>
            <Link href="/market" className="workspace-nav-link"><span>◇</span> <GlobalLanguageText k="market" fallback="Market" /></Link>
            <div className="workspace-nav-label workspace-nav-group-label">BUSINESS TOOLS</div>
            <Link href="/ads" className="workspace-nav-link"><span>✦</span> <GlobalLanguageText k="ads" fallback="Ads & Promotions" /></Link>
            <Link href="/logistics" className="workspace-nav-link"><span>⇢</span> <GlobalLanguageText k="logistics" fallback="Logistics" /></Link>
            <Link href="/finance" className="workspace-nav-link"><span>◫</span> <GlobalLanguageText k="finance" fallback="Finance" /></Link>

            <div className="workspace-nav-label workspace-nav-group-label">DISCOVER & TOOLS</div>
            <Link href="/search" className="workspace-nav-link"><span>⌕</span> Search</Link>
            <Link href="/assistant" className="workspace-nav-link"><span>✦</span> BLIN9 AI Assistant</Link>
            <Link href="/translate" className="workspace-nav-link"><span>文</span> Translate</Link>

            <div className="workspace-nav-label workspace-nav-group-label">ACCOUNT</div>
            <Link href="/account" className="workspace-nav-link"><span>◎</span> Personal Account</Link>
            <Link href="/companies" className="workspace-nav-link"><span>▦</span> Company Accounts</Link>
            <Link href="/invitations" className="workspace-nav-link"><span>✉</span> Invitations</Link>
            <Link href="/notifications" className="workspace-nav-link"><span>◉</span> Notifications</Link>
            <Link href="/settings" className="workspace-nav-link"><span>⚙</span> <GlobalLanguageText k="accountSettings" fallback="Settings" /></Link>
          </nav>

          {sidebarCampaigns.length > 0 && (
            <section aria-label="Sponsored campaigns" className="mx-3 mb-4 space-y-3 rounded-xl border border-cyan-400/20 bg-cyan-950/20 p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-300">Sponsored</p>
              {sidebarCampaigns.map((campaign) => (
                <article key={campaign.id} className="space-y-2">
                  <p className="text-xs font-semibold text-white">{campaign.company_name}</p>
                  {campaign.creative_type === "video" ? (
                    <video src={campaign.creative_url} controls playsInline preload="metadata" className="max-h-28 w-full rounded-lg bg-black object-contain" />
                  ) : (
                    <img src={campaign.creative_url} alt={campaign.headline} loading="lazy" className="max-h-28 w-full rounded-lg object-contain" />
                  )}
                  <p className="text-xs font-semibold text-slate-100">{campaign.headline}</p>
                  {campaign.body && <p className="text-[11px] text-slate-400">{campaign.body}</p>}
                  <a href={campaign.destination_url || "/ads"} target={campaign.destination_url ? "_blank" : undefined} rel={campaign.destination_url ? "noopener noreferrer" : undefined} className="text-[11px] font-semibold text-cyan-300">Learn more ↗</a>
                </article>
              ))}
            </section>
          )}
          <div className="workspace-sidebar-bottom">
            <div className="workspace-user">
              <div className="workspace-avatar">{initial}</div>
              <div className="workspace-user-copy">
                <strong>{userName}</strong>
                <span>{userEmail || "BLINK Member"}</span>
              </div>
            </div>
            <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}>
              <button className="workspace-signout" type="submit">↗ <span>Sign out</span></button>
            </form>
          </div>
        </aside>

        <section className="workspace-main">
          <header className="workspace-topbar">
            <div>
              <p className="workspace-topbar-kicker">GLOBAL BUSINESS ECOSYSTEM</p>
              <p className="workspace-topbar-title"><GlobalLanguageText k="yourWorkspace" fallback="Your workspace" /></p>
            </div>
            <div className="workspace-topbar-actions">
              <Link href="/search" className="workspace-top-link">⌕ Search</Link>
              <Link href="/chat" className="workspace-top-link workspace-top-communication"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.8A2.8 2.8 0 0 1 6.8 3h10.4A2.8 2.8 0 0 1 20 5.8v8.4a2.8 2.8 0 0 1-2.8 2.8H9l-5 3v-5.2a2.8 2.8 0 0 1 0-1.2V5.8Z"/><path d="m7 7 5 4 5-4"/></svg><span>Chat</span></Link>
              <Link href="/meet" className="workspace-top-link workspace-top-communication meet"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6" width="12.5" height="12" rx="2.2"/><path d="m15.5 10 5.5-3v10l-5.5-3"/></svg><span>Meet</span></Link>
              <Link href="/notifications" className="workspace-top-link">◉ Notifications</Link>
              <Link href="/account" className="workspace-top-profile">
                <span>{initial}</span><span className="workspace-profile-name">{userName}</span>
              </Link>
              <GlobalLanguageSwitcher placement="inline" />
              <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }}>
                <button className="workspace-top-signout" type="submit">
                  ↗ Sign out / Keluar
                </button>
              </form>
            </div>
          </header>

          <div className="workspace-content">
            <section className="workspace-welcome blin9-dashboard-hero">
              <div className="workspace-welcome-glow" />
              <div className="workspace-welcome-content">
                <span className="workspace-pill"><i /> BLIN9 · GLOBAL SOCIAL ECOSYSTEM</span>
                <p className="workspace-greeting">YOUR WORLD. YOUR CONNECTIONS.</p>
                <h1>Welcome, {userName}<span>.</span></h1>
                <p className="workspace-welcome-copy">Discover what is happening across your network, meet people, and turn meaningful connections into opportunities.</p>
                <div className="workspace-welcome-actions">
                  <Link href="/feed" className="workspace-primary-action">Enter live Feed <span>↗</span></Link>
                  <Link href="/connect" className="workspace-secondary-action">Explore people</Link>
                </div>
              </div>
              <div className="blin9-communication-cards">
                <Link href="/chat" className="blin9-communication-card chat">
                  <span className="blin9-communication-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.8A2.8 2.8 0 0 1 6.8 3h10.4A2.8 2.8 0 0 1 20 5.8v8.4a2.8 2.8 0 0 1-2.8 2.8H9l-5 3v-5.2a2.8 2.8 0 0 1 0-1.2V5.8Z"/><path d="m7 7 5 4 5-4"/></svg></span>
                  <span className="blin9-communication-label">YOUR INBOX</span>
                  <strong>Chat</strong>
                  <small>Personal · Business · Circle · Hub</small>
                  <b>Open conversations ↗</b>
                </Link>
                <Link href="/meet" className="blin9-communication-card meet">
                  <span className="blin9-communication-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6" width="12.5" height="12" rx="2.2"/><path d="m15.5 10 5.5-3v10l-5.5-3"/><path d="M7.5 3.5h3"/></svg></span>
                  <span className="blin9-communication-label">CONNECT LIVE</span>
                  <strong>Meet</strong>
                  <small>Video meetings up to 10 participants</small>
                  <b>Start or join a meeting ↗</b>
                </Link>
              </div>
              <div className="workspace-welcome-foot"><span>ONE ACCOUNT</span><b>•</b><span>CONNECTED OPPORTUNITIES</span></div>
            </section>

            <section className="workspace-section">
              <div className="workspace-section-heading">
                <div>
                  <p><GlobalLanguageText k="yourAccess" fallback="YOUR BLINK ACCESS" /></p>
                  <h2><GlobalLanguageText k="workspaceShortcuts" fallback="Workspace shortcuts" /></h2>
                </div>
                <span>5 CORE SPACES · CHAT & MEET ALWAYS WITHIN REACH</span>
              </div>

              <div className="workspace-destination-grid">
                {primaryDestinations.map((item) => {
                  const card = (
                    <>
                      <div className="workspace-destination-top">
                        <span className="workspace-destination-icon">{item.icon}</span>
                        <span className="workspace-destination-number">{item.number}</span>
                      </div>
                      <p className="workspace-destination-eyebrow">{item.eyebrow}</p>
                      <h3>{item.title}</h3>
                      <p className="workspace-destination-description">{item.description}</p>
                      <span className="workspace-destination-open">
                        {item.href ? <><GlobalLanguageText k="openModule" fallback="Open module" /> <b>↗</b></> : <>In development <b>◌</b></>}
                      </span>
                    </>
                  );
                  return item.href ? (
                    <Link key={item.number} href={item.href} className={`workspace-destination ${item.accent}`}>
                      {card}
                    </Link>
                  ) : (
                    <div key={item.number} className={`workspace-destination ${item.accent} opacity-60`} aria-disabled="true">
                      {card}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="workspace-section">
              <div className="workspace-section-heading">
                <div>
                  <p>CONNECTED BUSINESS SERVICES</p>
                  <h2>Business tools</h2>
                </div>
                <span>AVAILABLE WHEN YOU NEED THEM</span>
              </div>
              <div className="workspace-destination-grid">
                {businessTools.map((item) => (
                  <Link key={item.href} href={item.href} className="workspace-destination cyan">
                    <div className="workspace-destination-top">
                      <span className="workspace-destination-icon">{item.icon}</span>
                    </div>
                    <p className="workspace-destination-eyebrow">BUSINESS SERVICE</p>
                    <h3>{item.title}</h3>
                    <p className="workspace-destination-description">{item.description}</p>
                    <span className="workspace-destination-open">Open service <b>↗</b></span>
                  </Link>
                ))}
              </div>
            </section>

            <section className="workspace-account-strip">
              <div>
                <span className="workspace-account-status"><i /> <GlobalLanguageText k="sessionActive" fallback="SESSION ACTIVE" /></span>
                <h2><GlobalLanguageText k="signedInAs" fallback="Signed in as" /> {userName}</h2>
                <p>{userEmail || <GlobalLanguageText k="accountReady" fallback="Your BLINK account is ready." />}</p>
              </div>
              <Link href="/account"><GlobalLanguageText k="accountSettings" fallback="Account settings" /> <span>↗</span></Link>
            </section>

            <footer className="workspace-footer">
              <Link href="/" className="workspace-footer-brand">BLINK<span>.</span></Link>
              <span><GlobalLanguageText k="connectBeyond" fallback="CONNECT BEYOND BOUNDARIES" /></span>
              <span>© {new Date().getFullYear()} BLINK</span>
            </footer>
          </div>

          <nav className="workspace-mobile-nav" aria-label="Main navigation">
            <Link href="/feed"><span>◈</span><GlobalLanguageText k="feed" fallback="Feed" /></Link>
            <Link href="/circle"><span>◎</span><GlobalLanguageText k="circle" fallback="Circle" /></Link>
            <Link href="/connect"><span>⌘</span><GlobalLanguageText k="connect" fallback="Connect" /></Link>
            <Link href="/hub"><span>▦</span><GlobalLanguageText k="hub" fallback="Hub" /></Link>
            <Link href="/market"><span>◇</span><GlobalLanguageText k="market" fallback="Market" /></Link>
          </nav>
        </section>
      </div>
    </main>
  );
}
