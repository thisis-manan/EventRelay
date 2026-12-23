import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { setToken } from "../api/client";

export function Layout() {
  const navigate = useNavigate();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <h1 className="brand">
          Event<span>Relay</span>
        </h1>
        <p>Dispatch desk for outbound webhooks.</p>
        <nav className="nav">
          <NavLink to="/" end>
            Overview
          </NavLink>
          <NavLink to="/endpoints">Endpoints</NavLink>
          <NavLink to="/events">Events</NavLink>
          <NavLink to="/settings">Settings</NavLink>
          <button
            type="button"
            onClick={() => {
              setToken(null);
              navigate("/login");
            }}
          >
            Log out
          </button>
        </nav>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
