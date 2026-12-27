/**
 * Navigation chrome: the three-tab bar (UX-01), the top bar with Back (UX-03) and the docked
 * primary action (UX-02).
 */
import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router";
import { Icon } from "./Icon";

export function TabBar() {
  const tabs = [
    { to: "/", label: "Today", icon: "today" as const, end: true },
    { to: "/courses", label: "Courses", icon: "courses" as const, end: false },
    { to: "/profile", label: "Profile", icon: "profile" as const, end: false },
  ];
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} className="tabbar__item">
          <Icon name={t.icon} />
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}

/**
 * Back goes to the previous screen when there is one in this tab, otherwise to `fallback`,
 * so a deep link never leaves the student stranded.
 */
export function TopBar({
  title,
  fallback,
  close = false,
}: {
  title?: string;
  fallback: string;
  close?: boolean;
}) {
  const navigate = useNavigate();
  const goBack = () => {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate(fallback);
  };
  return (
    <div className="topbar">
      <button
        type="button"
        className="icon-button"
        onClick={goBack}
        aria-label={close ? "Close" : "Back"}
      >
        <Icon name={close ? "close" : "back"} />
      </button>
      {title && <span className="topbar__title">{title}</span>}
    </div>
  );
}

export function Dock({ children, flow = false }: { children: ReactNode; flow?: boolean }) {
  return (
    <div className={`dock ${flow ? "dock--flow" : ""}`}>
      <div className="dock__inner">{children}</div>
    </div>
  );
}
