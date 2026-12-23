import { Link } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";

export function NotFoundPage() {
  usePageTitle("Not found");

  return (
    <section className="stack">
      <h2 className="page-title">Page not found</h2>
      <p className="lede">That route is not part of the desk. Head back to deliveries or log in again.</p>
      <div className="row">
        <Link className="btn" to="/">
          Open deliveries
        </Link>
        <Link className="btn secondary" to="/login">
          Log in
        </Link>
      </div>
    </section>
  );
}