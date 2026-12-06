import { auth, signOut } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { GlobalLanguageText, GlobalLanguageSwitcher } from "@/components/GlobalLanguageProvider";
import { db } from "@/lib/db";
import { isDeveloperConsoleUser } from "@/lib/system-check-access";

export const runtime = "nodejs";

const destinations = [
  { title: "BLINK Business Feed", eyebrow: "DISCOVER & CONNECT", description: "Explore business updates, share insights, and join conversations.", icon: "◈", href: "/feed", number: "01", accent: "blue", status: "available" },
  { title: "BLINK Market", eyebrow: "GLOBAL TRADE", description: "Discover products, publish listings, and exchange RFQs with suppliers.", icon: "◇", href: "/market", number: "02", accent: "cyan", status: "available" },
  { title: "BLINK Connect", eyebrow: "NETWORK", description: "Discover professionals and manage your connection requests.", icon: "⌘", href: "/connect", number: "03", accent: "cyan", status: "available" },
  { title: "BLINK Circle", eyebrow: "COMMUNITIES", description: "Join public and private communities and share knowledge.", icon: "◎", href: "/circle", number: "04", accent: "violet", status: "available" },
  { title: "BLINK Hub", eyebrow: "COLLABORATION", description: "Create shared workspaces, projects, member invitations, and team tasks.", icon: "▦", href: "/hub", number: "05", accent: "amber", status: "available" },
  { title: "BLINK Chat", eyebrow: "MESSAGING", description: "Direct, group, and company conversations with message reactions and safety controls.", icon: "✉", href: "/chat", number: "06", accent: "blue", status: "available" },
  { title: "BLINK Meet", eyebrow: "VIDEO CONFERENCING", description: "Host or join real-time video meetings with up to 10 participants.", icon: "◉", href: "/meet", number: "07", accent: "blue", status: "available" },
  { title: "BLINK Ads", eyebrow: "GROWTH & PROMOTION", description: "Create scheduled ad drafts and product promotions with fixed durations.", icon: "✦", href: "/ads", number: "08", accent: "violet", status: "available" },
  { title: "BLINK Logistics", eyebrow: "SHIPPING & TRACKING", description: "Record shipment references, manual tracking events, and delivery confirmation.", icon: "⇢", href: "/logistics", number: "09", accent: "cyan", status: "available" },
  { title: "BLINK Finance", eyebrow: "INVOICES & LEDGER", description: "Create and issue purchase-order invoices, review outstanding balances, and view verified ledger records.", icon: "◫", href: "/finance", number: "10", accent: "amber", status: "available" },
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
              <span>◈</span> <GlobalLanguageText k="feed" fallback="BLINK Business Feed" />
            </Link>
            <Link href="/market" className="workspace-nav-link"><span>◇</span> <GlobalLanguageText k="market" fallback="Market" /></Link>
            <Link href="/circle" className="workspace-nav-link"><span>◎</span> <GlobalLanguageText k="circle" fallback="Circle" /></Link>
            <Link href="/hub" className="workspace-nav-link"><span>▦</span> <GlobalLanguageText k="hub" fallback="Hub" /></Link>
            <Link href="/meet" className="workspace-nav-link"><span>◉</span> <GlobalLanguageText k="meet" fallback="Meet" /></Link>
            <Link href="/chat" className="workspace-nav-link"><span>✉</span> <GlobalLanguageText k="chat" fallback="Chat" /></Link>
            <Link href="/ads" className="workspace-nav-link"><span>✦</span> <GlobalLanguageText k="ads" fallback="Ads" /></Link>
            <Link href="/logistics" className="workspace-nav-link"><span>⇢</span> <GlobalLanguageText k="logistics" fallback="Logistics" /></Link>
            <Link href="/finance" className="workspace-nav-link"><span>◫</span> <GlobalLanguageText k="finance" fallback="Finance" /></Link>
            <Link href="/search" className="workspace-nav-link"><span>⌕</span> Search</Link>
            <Link href="/connect" className="workspace-nav-link">
              <span>⌘</span> <GlobalLanguageText k="connect" fallback="BLINK Connect" />
            </Link>
            <Link href="/assistant" className="workspace-nav-link">
              <span>✦</span> BLINK AI Assistant
            </Link>
            <Link href="/translate" className="workspace-nav-link">
              <span>文</span> Translate
            </Link>
            <Link href="/account" className="workspace-nav-link">
              <span>◎</span> Personal Account
            </Link>
            <Link href="/settings" className="workspace-nav-link">
              <span>⚙</span> <GlobalLanguageText k="accountSettings" fallback="Settings" />
            </Link>
            <Link href="/companies" className="workspace-nav-link">
              <span>▦</span> Company Accounts
            </Link>
            <Link href="/invitations" className="workspace-nav-link">
              <span>✉</span> Invitations
            </Link>
            <Link href="/notifications" className="workspace-nav-link">
              <span>◉</span> Notifications
            </Link>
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
              <Link href="/invitations" className="workspace-top-link">Invitations</Link>
              <Link href="/notifications" className="workspace-top-link">Notifications</Link>
              <Link href="/assistant" className="workspace-top-link">BLINK AI</Link>
              <Link href="/translate" className="workspace-top-link">Translate</Link>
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
            <section className="workspace-welcome">
              <div className="workspace-welcome-glow" />
              <div className="workspace-welcome-content">
                <span className="workspace-pill"><i /> <GlobalLanguageText k="personalWorkspace" fallback="PERSONAL WORKSPACE" /></span>
                <p className="workspace-greeting"><GlobalLanguageText k="welcomeUpper" fallback="WELCOME BACK" /></p>
                <h1>{userName}<span>.</span></h1>
                <p className="workspace-welcome-copy">
                  <GlobalLanguageText k="welcomeCopy" fallback="Your connections, company identity, and business conversations — all in one connected ecosystem." />
                </p>
                <div className="workspace-welcome-actions">
                  <Link href="/feed" className="workspace-primary-action"><GlobalLanguageText k="exploreFeed" fallback="Explore Business Feed" /> <span>↗</span></Link>
                  <Link href="/assistant" className="workspace-secondary-action"><GlobalLanguageText k="askBlin9AI" fallback="Ask BLINK AI" /></Link>
                </div>
              </div>
              <div className="workspace-welcome-art" aria-hidden="true">
                <div className="workspace-art-ring ring-a" />
                <div className="workspace-art-ring ring-b" />
                <div className="workspace-art-core">B<span>.</span></div>
                <span className="workspace-art-node node-a">◈</span>
                <span className="workspace-art-node node-b">◎</span>
                <span className="workspace-art-node node-c">▦</span>
              </div>
              <div className="workspace-welcome-foot"><span><GlobalLanguageText k="oneAccount" fallback="ONE ACCOUNT" /></span><b>•</b><span><GlobalLanguageText k="connectedOpportunities" fallback="CONNECTED OPPORTUNITIES" /></span></div>
            </section>

            <section className="workspace-section">
              <div className="workspace-section-heading">
                <div>
                  <p><GlobalLanguageText k="yourAccess" fallback="YOUR BLINK ACCESS" /></p>
                  <h2><GlobalLanguageText k="workspaceShortcuts" fallback="Workspace shortcuts" /></h2>
                </div>
                <span><GlobalLanguageText k="modulesAccessible" fallback="10 MODULE WORKSPACES · ALL ACCESSIBLE" /></span>
              </div>

              <div className="workspace-destination-grid">
                {destinations.map((item) => {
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

          <nav className="workspace-mobile-nav" aria-label="Mobile navigation">
            <Link href="/dashboard" aria-current="page"><span>⌂</span><GlobalLanguageText k="home" fallback="Home" /></Link>
            <Link href="/feed"><span>◈</span><GlobalLanguageText k="feed" fallback="Feed" /></Link>
            <Link href="/market"><span>◇</span><GlobalLanguageText k="market" fallback="Market" /></Link>
            <Link href="/chat"><span>✉</span><GlobalLanguageText k="chat" fallback="Chat" /></Link>
            <Link href="/account"><span>◎</span><GlobalLanguageText k="account" fallback="Account" /></Link>
          </nav>
        </section>
      </div>
    </main>
  );
}
