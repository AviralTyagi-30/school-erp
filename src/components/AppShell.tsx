import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { initials, isAdminRole, roleLabel } from "../lib/format";
import { useSchool } from "../lib/school";
import { useToast } from "../lib/toast";
import type { UserRole } from "../lib/types";
import { Icon, type IconName } from "./Icon";
import { SchoolLogo } from "./SchoolLogo";

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  roles: UserRole[];
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Dashboard", icon: "dashboard", roles: ["student", "teacher", "principal", "admin"], end: true },
  { to: "/students", label: "Students", icon: "students", roles: ["principal", "admin"] },
  { to: "/teachers", label: "Teachers", icon: "teacher", roles: ["principal", "admin"] },
  { to: "/academics", label: "Academics", icon: "academics", roles: ["principal", "admin"] },
  { to: "/exams", label: "Exams", icon: "exam", roles: ["principal", "admin"] },
  { to: "/attendance", label: "Attendance", icon: "attendance", roles: ["teacher", "principal", "admin"] },
  { to: "/marks", label: "Marks", icon: "marks", roles: ["teacher", "principal", "admin"] },
  { to: "/results", label: "My results", icon: "results", roles: ["student"] },
  { to: "/activity", label: "Activity", icon: "activity", roles: ["principal", "admin"] },
  { to: "/settings", label: "School settings", icon: "settings", roles: ["principal", "admin"] },
  { to: "/account", label: "My account", icon: "account", roles: ["student", "teacher", "principal", "admin"] },
];

function itemsFor(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

function primaryItemsFor(role: UserRole): NavItem[] {
  if (isAdminRole(role)) {
    return NAV_ITEMS.filter((item) =>
      ["/", "/students", "/attendance", "/marks"].includes(item.to),
    );
  }
  if (role === "teacher") {
    return NAV_ITEMS.filter((item) => ["/", "/attendance", "/marks"].includes(item.to));
  }
  return NAV_ITEMS.filter((item) => ["/", "/results", "/account"].includes(item.to));
}

export function AppShell() {
  const { profile, signOut } = useAuth();
  const { schoolName } = useSchool();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  if (!profile) return null;

  const items = itemsFor(profile.role);
  const primary = primaryItemsFor(profile.role);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not sign out.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <aside className="sidebar">
        <div className="sidebar-brand">
          <SchoolLogo className="sidebar-logo" />
          <div>
            <p className="sidebar-product">School ERP</p>
            <strong>{schoolName}</strong>
          </div>
        </div>

        <div className="sidebar-role">
          <span className="role-dot" aria-hidden="true" />
          {roleLabel(profile.role)} workspace
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {items
            .filter((item) => item.to !== "/account")
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              >
                <Icon name={item.icon} size={19} />
                <span>{item.label}</span>
              </NavLink>
            ))}
        </nav>

        <div className="sidebar-footer">
          <NavLink to="/account" className={({ isActive }) => `user-card${isActive ? " active" : ""}`}>
            <span className="avatar">{initials(profile.full_name)}</span>
            <span className="user-card-text">
              <strong>{profile.full_name}</strong>
              <small>{profile.school_id}</small>
            </span>
            <Icon name="arrowRight" size={16} />
          </NavLink>
          <button
            type="button"
            className="sidebar-signout"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
          >
            <Icon name="logout" size={17} />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="mobile-topbar">
          <div className="mobile-brand">
            <SchoolLogo className="mobile-logo" />
            <div>
              <span className="mobile-product">School ERP</span>
              <strong>{schoolName}</strong>
            </div>
          </div>
          <NavLink to="/account" className="avatar avatar-small" aria-label="My account">
            {initials(profile.full_name)}
          </NavLink>
        </header>

        <main className="page-content" id="main-content">
          <Outlet />
        </main>
      </div>

      <nav className="mobile-bottom-nav" aria-label="Quick navigation">
        {primary.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `bottom-nav-link${isActive ? " active" : ""}`}
          >
            <Icon name={item.icon} size={21} />
            <span>{item.label === "My results" ? "Results" : item.label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          className={`bottom-nav-link${menuOpen ? " active" : ""}`}
          onClick={() => setMenuOpen(true)}
          aria-haspopup="dialog"
        >
          <Icon name="menu" size={21} />
          <span>Menu</span>
        </button>
      </nav>

      {menuOpen ? (
        <div
          className="drawer-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setMenuOpen(false);
          }}
        >
          <aside className="mobile-drawer" role="dialog" aria-modal="true" aria-label="All menu items">
            <div className="drawer-header">
              <div>
                <p className="eyebrow">Menu</p>
                <h2>{profile.full_name}</h2>
                <p className="drawer-role">
                  {roleLabel(profile.role)} · {profile.school_id}
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <nav className="drawer-nav" aria-label="All navigation">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `drawer-link${isActive ? " active" : ""}`}
                >
                  <Icon name={item.icon} size={20} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
            <button
              type="button"
              className="btn btn-secondary drawer-signout"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
            >
              <Icon name="logout" size={18} />
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
