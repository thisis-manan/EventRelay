import { useQueryClient } from "@tanstack/react-query";
import { Activity, LogOut, Radio, Send, Settings } from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { setPendingApiKey, setToken } from "../api/client";
import { iconSize, iconStroke } from "./Icon";

export function Layout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="rail">
        <h1 className="brand">
          <Link to="/">
            Event<span>Relay</span>
          </Link>
        </h1>
        <nav className="nav">
          <NavLink to="/" end>
            <Activity className="nav-icon" size={iconSize.nav} strokeWidth={iconStroke} aria-hidden />
            Overview
          </NavLink>
          <NavLink to="/endpoints">
            <Radio className="nav-icon" size={iconSize.nav} strokeWidth={iconStroke} aria-hidden />
            Endpoints
          </NavLink>
          <NavLink to="/events">
            <Send className="nav-icon" size={iconSize.nav} strokeWidth={iconStroke} aria-hidden />
            Events
          </NavLink>
          <NavLink to="/settings">
            <Settings className="nav-icon" size={iconSize.nav} strokeWidth={iconStroke} aria-hidden />
            Settings
          </NavLink>
          <button
            className="nav-logout"
            type="button"
            onClick={() => {
              setToken(null);
              setPendingApiKey(null);
              queryClient.clear();
              navigate("/login");
            }}
          >
            <LogOut className="nav-icon" size={iconSize.nav} strokeWidth={iconStroke} aria-hidden />
            Log out
          </button>
        </nav>
      </header>
      <main className="main" id="main">
        <Outlet />
      </main>
    </div>
  );
}