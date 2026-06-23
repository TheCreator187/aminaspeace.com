import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { PureCapitalLogo } from "./PureCapitalLogo";
import { useAuth } from "../lib/auth";
import { UserGreeting } from "./UserGreeting";
import { useSessionTracker } from "../lib/useSessionTracker";
import { MessageUnreadProvider, useMessageUnread } from "../lib/MessageUnreadContext";
import { hasCompletedOnboarding } from "../lib/onboarding";
import { OnboardingWizard } from "./OnboardingWizard";
import { WeatherWidget } from "./WeatherWidget";

import type { ReactElement } from "react";

type NavIcon = () => ReactElement;

type NavItem = {
  to: string;
  label: string;
  hint: string;
  Icon: NavIcon;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

function IconDashboard() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </svg>
  );
}
function IconSearch() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}
function IconPipeline() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M4 6h16M4 12h10M4 18h14" />
    </svg>
  );
}
function IconCalculator() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 7h8M8 11h3M13 11h3M8 15h8" />
    </svg>
  );
}
function IconApplications() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
    </svg>
  );
}
function IconLink() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
    </svg>
  );
}


function IconMessages() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
    </svg>
  );
}

function IconProfile() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.5-3.5 5-6 8-6s6.5 2.5 8 6" />
    </svg>
  );
}


function IconCrmVoip() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
      <path d="M15.05 5.05a6.5 6.5 0 0 1 0 5.9" />
      <path d="M17.54 2.46a10 10 0 0 1 0 11.08" />
    </svg>
  );
}

function IconAdmin() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 15v2M12 7v2M17 11H7M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
    </svg>
  );
}
function IconTraining() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c0 2 3 3 6 3s6-1 6-3v-5" />
    </svg>
  );
}

function IconCalendar() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}


function IconPsf() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <path d="M14 2v6h6M8 13h8M8 17h5M16 17h0" />
    </svg>
  );
}

function IconCompliance() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 3l8 4v6c0 5-3.5 8-8 8s-8-3-8-8V7l8-4z" />
    </svg>
  );
}

const TRAINING_NAV: NavItem = {
  to: "/training",
  label: "Onboarding and Training",
  hint: "Onboarding & guides",
  Icon: IconTraining,
};

const PROFILE_NAV: NavItem = {
  to: "/profile",
  label: "My profile",
  hint: "",
  Icon: IconProfile,
};

function primaryNavFor(isAdmin: boolean): NavItem[] {
  const items: NavItem[] = [
    { to: "/", label: "Dashboard", hint: isAdmin ? "Admin command center" : "Overview & shortcuts", Icon: IconDashboard },
    PROFILE_NAV,
    { to: "/messages", label: "Messages", hint: "Direct messages & group conferences", Icon: IconMessages },
    { to: "/calendar", label: "Team calendar", hint: "Shared meetings & deadlines", Icon: IconCalendar },
    { to: "/crm", label: "Pipeline", hint: "Manage your book", Icon: IconPipeline },
  ];
  if (!isAdmin) items.push(TRAINING_NAV);
  return items;
}

const TOOLS_GROUP: NavGroup = {
  label: "Resources",
  items: [
    { to: "/finder", label: "Find leads", hint: "Search businesses", Icon: IconSearch },
    { to: "/phone", label: "CRM VOIP", hint: "Call prospects & team from the pipeline", Icon: IconCrmVoip },
    { to: "/calculator", label: "Loan calculator", hint: "Payment & MCA estimates", Icon: IconCalculator },
    { to: "/psf-generator", label: "PSF generator", hint: "Agreement & client email drafts", Icon: IconPsf },
    { to: "/prequalify-link", label: "My app link", hint: "Your prequalify URL", Icon: IconLink },
    { to: "/compliance", label: "Privacy & opt-out", hint: "Policies & requests", Icon: IconCompliance },
  ],
};

const APPLICATIONS_GROUP: NavGroup = {
  label: "Submissions",
  items: [
    { to: "/applications", label: "Website Leads", hint: "Direct site submissions", Icon: IconApplications },
    { to: "/pre-applications", label: "Pre-Applications", hint: "Prequalification inbox", Icon: IconApplications },
  ],
};


function IconOpenAch() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20M6 15h4" />
    </svg>
  );
}

const ADMIN_NAV: NavItem[] = [
  { to: "/admin/openach", label: "OpenACH", hint: "ACH payment processing (admin)", Icon: IconOpenAch },
  { to: "/admin", label: "Admin", hint: "Users & workspace access", Icon: IconAdmin },
];

function NavItemLink({ item, badge, onNavigate }: { item: NavItem; badge?: number; onNavigate?: () => void }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === "/"}
      title={item.hint}
      onClick={onNavigate}
      className={({ isActive }) => `admin-nav-link ${isActive ? "admin-nav-link-active" : ""}`}
    >
      <span className="admin-nav-icon">
        <item.Icon />
      </span>
      <span className="admin-nav-text">{item.label}</span>
      {badge != null && badge > 0 && (
        <span className="admin-nav-badge" aria-label={`${badge} unread messages`}>
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </NavLink>
  );
}


function NavGroupSection({ group, nested = false, onNavigate }: { group: NavGroup; nested?: boolean; onNavigate?: () => void }) {
  return (
    <div className={`admin-nav-group ${nested ? "admin-nav-group-nested" : ""}`}>
      <p className="admin-nav-group-label">{group.label}</p>
      <div className="admin-nav-group-items">
        {group.items.map((item) => (
          <NavItemLink key={item.to} item={item} onNavigate={onNavigate} />
        ))}
      </div>
    </div>
  );
}

function flattenNav(isAdmin: boolean): NavItem[] {
  const items = [...primaryNavFor(isAdmin), ...TOOLS_GROUP.items];
  if (isAdmin) {
    items.push(...APPLICATIONS_GROUP.items, ...ADMIN_NAV);
  }
  return items;
}

function MainNav({ isAdmin, onNavigate }: { isAdmin: boolean; onNavigate?: () => void }) {
  const { total } = useMessageUnread();
  return (
    <>
      {primaryNavFor(isAdmin).map((item) => (
        <NavItemLink
          key={item.to}
          item={item}
          badge={item.to === "/messages" ? total : undefined}
          onNavigate={onNavigate}
        />
      ))}
    </>
  );
}

export function Layout() {
  const { user, signOut, isAdmin } = useAuth();
  const loc = useLocation();
  const [showOnboard, setShowOnboard] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  const closeNav = useCallback(() => setNavOpen(false), []);

  useSessionTracker();

  useEffect(() => {
    setNavOpen(false);
  }, [loc.pathname]);

  useEffect(() => {
    document.body.classList.toggle("admin-nav-open", navOpen);
    return () => document.body.classList.remove("admin-nav-open");
  }, [navOpen]);

  useEffect(() => {
    if (user && !isAdmin && !hasCompletedOnboarding(user)) {
      setShowOnboard(true);
    } else {
      setShowOnboard(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    function onHydrated() {
      if (user && !isAdmin && !hasCompletedOnboarding(user)) setShowOnboard(true);
      else setShowOnboard(false);
    }
    window.addEventListener("training-hydrated", onHydrated);
    return () => window.removeEventListener("training-hydrated", onHydrated);
  }, [user, isAdmin]);

  const allNav = flattenNav(isAdmin);
  const current = allNav.find((n) => n.to === loc.pathname) ?? allNav[0];

  return (
    <MessageUnreadProvider>
      <div className={`admin-app${navOpen ? " admin-nav-open" : ""}`}>
        {showOnboard && <OnboardingWizard onDone={() => setShowOnboard(false)} />}
        <button
          type="button"
          className="admin-nav-overlay"
          aria-label="Close menu"
          tabIndex={navOpen ? 0 : -1}
          onClick={closeNav}
        />
        <aside className="admin-sidebar" aria-hidden={!navOpen && undefined}>
          <div className="admin-sidebar-brand">
            <a href="https://purecapital.us" target="_blank" rel="noreferrer" className="admin-sidebar-logo-link" title="purecapital.us">
              <PureCapitalLogo width={168} className="admin-sidebar-logo" />
            </a>
            <p className="admin-sidebar-product">CRM · Team workspace</p>
          </div>
          <nav id="admin-sidebar-nav" className="admin-nav" aria-label="Main menu">
            <MainNav isAdmin={isAdmin} onNavigate={closeNav} />
            <NavGroupSection group={TOOLS_GROUP} onNavigate={closeNav} />
            {isAdmin && (
              <>
                <NavGroupSection group={APPLICATIONS_GROUP} nested onNavigate={closeNav} />
                {ADMIN_NAV.map((item) => (
                  <NavItemLink key={item.to} item={item} onNavigate={closeNav} />
                ))}
              </>
            )}
          </nav>
          <WeatherWidget compact />
          <div className="admin-sidebar-user">
            <div className="admin-sidebar-user-meta">
              <span className="admin-sidebar-user-label">Signed in</span>
              <span className="admin-sidebar-user-name">{user ?? "—"}</span>
            </div>
            <button type="button" onClick={() => void signOut()} className="admin-sidebar-signout">Sign out</button>
          </div>
        </aside>
        <div className="admin-main">
          <header className="admin-header">
            <button
              type="button"
              className="admin-nav-toggle"
              aria-expanded={navOpen}
              aria-controls="admin-sidebar-nav"
              onClick={() => setNavOpen((o) => !o)}
            >
              <span className="admin-nav-toggle-bar" aria-hidden />
              <span className="admin-nav-toggle-bar" aria-hidden />
              <span className="admin-nav-toggle-bar" aria-hidden />
              <span className="sr-only">Menu</span>
            </button>
            <div className="admin-header-titles">
              <PureCapitalLogo width={36} className="admin-header-mark lg:hidden" />
              <div>
                {user && <UserGreeting variant="header" />}
                <nav className="admin-breadcrumb" aria-label="Breadcrumb">
                  Pure Capital <span className="admin-breadcrumb-sep">/</span>{" "}
                  <span className="admin-breadcrumb-current">{current.label}</span>
                </nav>
                {current.hint ? <p className="admin-header-hint">{current.hint}</p> : null}
              </div>
            </div>
            <a href="https://purecapital.us" target="_blank" rel="noreferrer" className="admin-header-cta">purecapital.us ↗</a>
          </header>
          <main className="admin-content"><Outlet /></main>
          <footer className="admin-footer">
            <PureCapitalLogo width={72} className="admin-footer-logo opacity-80" />
            <span>Pure Capital CRM · Amina lead intelligence</span>
          </footer>
        </div>
      </div>
    </MessageUnreadProvider>
  );
}
