import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Delivery, Stats } from "../api/types";
import { StatusBadge } from "../components/StatusBadge";

export function OverviewPage() {
  const stats = useQuery({
    queryKey: ["stats"],
    queryFn: () => api<Stats>("/api/stats"),
    refetchInterval: 3000
  });
  const deliveries = useQuery({
    queryKey: ["deliveries"],
    queryFn: () => api<{ deliveries: Delivery[] }>("/api/deliveries"),
    refetchInterval: 3000
  });

  return (
    <section>
      <h2 className="page-title">Overview</h2>
      <p className="muted">Live counts from the delivery desk. Numbers refresh while work is in flight.</p>
      {stats.error ? <div className="error">{(stats.error as Error).message}</div> : null}
      <div className="grid stats">
        <div className="card stat">
          Deliveries
          <strong>{stats.data?.deliveries ?? "—"}</strong>
        </div>
        <div className="card stat">
          Succeeded
          <strong>{stats.data?.succeeded ?? "—"}</strong>
        </div>
        <div className="card stat">
          In flight
          <strong>{stats.data?.inFlight ?? "—"}</strong>
        </div>
        <div className="card stat">
          Dead
          <strong>{stats.data?.dead ?? "—"}</strong>
        </div>
      </div>
      <div className="card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h3>Recent deliveries</h3>
          <Link to="/events">Send a test event</Link>
        </div>
        {deliveries.isLoading ? <p>Loading deliveries…</p> : null}
        {deliveries.data?.deliveries.length === 0 ? (
          <div className="empty">
            <p>No deliveries yet. Create an endpoint, then publish an event.</p>
            <Link to="/endpoints">Create an endpoint</Link>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Delivery</th>
                <th>Status</th>
                <th>Attempts</th>
                <th>Last error</th>
              </tr>
            </thead>
            <tbody>
              {deliveries.data?.deliveries.map((delivery) => (
                <tr key={delivery.deliveryId}>
                  <td>
                    <Link className="mono" to={`/deliveries/${delivery.deliveryId}`}>
                      {delivery.deliveryId}
                    </Link>
                  </td>
                  <td>
                    <StatusBadge status={delivery.status} />
                  </td>
                  <td>
                    {delivery.attemptCount}/{delivery.maxAttempts}
                  </td>
                  <td>{delivery.lastError ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
