import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  CircleX,
  Inbox,
  Layers,
  Loader,
  Radio,
  Send
} from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Delivery, Stats } from "../api/types";
import { StatusBadge } from "../components/StatusBadge";
import { iconSize, iconStroke } from "../components/Icon";
import { LoadingLine } from "../components/LoadingLine";
import { usePageTitle } from "../hooks/usePageTitle";
import { formatWhen, shortId } from "../lib/format";

export function OverviewPage() {
  usePageTitle("Deliveries");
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
    <section className="stack">
      <div className="page-head">
        <div>
          <h2 className="page-title">Deliveries</h2>
          <p className="lede">
            Track every delivery, inspect failures, and replay dead deliveries when endpoints recover. Monitor webhook
            activity and delivery health in real time. The desk polls while work is in flight.
          </p>
        </div>
        <div className="row">
          <Link className="btn secondary" to="/endpoints">
            <Radio size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
            Register an endpoint
          </Link>
          <Link className="btn" to="/events">
            <Send size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
            Publish an event
          </Link>
        </div>
      </div>
      {stats.error ? <div className="error">{(stats.error as Error).message}</div> : null}
      <div className="stat-grid">
        <div className="stat">
          <div className="stat-head">
            <Layers size={15} strokeWidth={iconStroke} aria-hidden />
            <span>Deliveries</span>
          </div>
          <b>{stats.data?.deliveries ?? "-"}</b>
        </div>
        <div className="stat ok">
          <div className="stat-head">
            <CheckCircle2 size={15} strokeWidth={iconStroke} aria-hidden />
            <span>Succeeded</span>
          </div>
          <b>{stats.data?.succeeded ?? "-"}</b>
        </div>
        <div className="stat live">
          <div className="stat-head">
            <Loader size={15} strokeWidth={iconStroke} aria-hidden />
            <span>In flight</span>
          </div>
          <b>{stats.data?.inFlight ?? "-"}</b>
        </div>
        <div className="stat bad">
          <div className="stat-head">
            <CircleX size={15} strokeWidth={iconStroke} aria-hidden />
            <span>Dead</span>
          </div>
          <b>{stats.data?.dead ?? "-"}</b>
        </div>
      </div>
      <div className="block">
        <div className="spread">
          <h3>Recent tape</h3>
        </div>
        {deliveries.isPending && !deliveries.data ? <LoadingLine label="Loading deliveries…" /> : null}
        {deliveries.error ? <div className="error">{(deliveries.error as Error).message}</div> : null}
        {deliveries.data && deliveries.data.deliveries.length === 0 ? (
          <div className="empty">
            <Inbox className="empty-icon" strokeWidth={iconStroke} aria-hidden />
            <p>No deliveries yet. Register an endpoint, then publish an event.</p>
            <div className="row">
              <Link className="btn" to="/endpoints">
                <Radio size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
                Register an endpoint
              </Link>
              <Link className="btn secondary" to="/events">
                <Send size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
                Publish an event
              </Link>
            </div>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Delivery</th>
                <th>Status</th>
                <th>Attempts</th>
                <th>Last error</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {deliveries.data?.deliveries.map((delivery) => (
                <tr key={delivery.deliveryId}>
                  <td>
                    <Link className="mono" to={`/deliveries/${delivery.deliveryId}`} title={delivery.deliveryId}>
                      {shortId(delivery.deliveryId)}
                    </Link>
                  </td>
                  <td>
                    <StatusBadge status={delivery.status} />
                  </td>
                  <td>
                    {delivery.attemptCount}/{delivery.maxAttempts}
                  </td>
                  <td>{delivery.lastError ?? "-"}</td>
                  <td>{formatWhen(delivery.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}