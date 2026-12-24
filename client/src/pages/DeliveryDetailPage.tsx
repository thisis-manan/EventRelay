import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileJson, RotateCcw } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { Attempt, Delivery } from "../api/types";
import { StatusBadge } from "../components/StatusBadge";
import { iconSize, iconStroke } from "../components/Icon";
import { LoadingLine } from "../components/LoadingLine";
import { usePageTitle } from "../hooks/usePageTitle";
import { formatWhenCompact } from "../lib/format";

export function DeliveryDetailPage({ id }: { id: string }) {
  usePageTitle("Delivery");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ["delivery", id],
    queryFn: () => api<{ delivery: Delivery; attempts: Attempt[] }>(`/api/deliveries/${id}`),
    refetchInterval: (query) => {
      const status = query.state.data?.delivery.status;
      return status && ["pending", "delivering", "retrying"].includes(status) ? 2000 : false;
    }
  });

  const replay = useMutation({
    mutationFn: () =>
      api<{ delivery: Delivery }>(`/api/deliveries/${id}/replay`, {
        method: "POST"
      }),
    onSuccess: async (result) => {
      const nextId = result.delivery.deliveryId;
      queryClient.setQueryData(["delivery", nextId], {
        delivery: result.delivery,
        attempts: []
      });
      await queryClient.invalidateQueries({ queryKey: ["deliveries"] });
      await queryClient.invalidateQueries({ queryKey: ["stats"] });
      navigate(`/deliveries/${nextId}`);
    }
  });

  if (detail.isPending && !detail.data) {
    return (
      <section className="stack">
        <Link className="back-link" to="/">
          <ArrowLeft size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
          Back to deliveries
        </Link>
        <LoadingLine label="Loading delivery…" />
      </section>
    );
  }
  if (detail.error) {
    return (
      <section className="stack">
        <div className="error">{(detail.error as Error).message}</div>
        <Link className="back-link" to="/">
          <ArrowLeft size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
          Back to deliveries
        </Link>
      </section>
    );
  }

  const delivery = detail.data!.delivery;

  return (
    <section className="stack">
      <div className="delivery-header">
        <Link className="back-link" to="/">
          <ArrowLeft size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
          Back to deliveries
        </Link>
        <h2 className="page-title mono">{delivery.deliveryId}</h2>
        <div className="row delivery-head-meta">
          <StatusBadge status={delivery.status} />
          <Link to={`/events/${delivery.eventId}`}>
            <FileJson size={iconSize.compact} strokeWidth={iconStroke} aria-hidden />
            Open event
          </Link>
        </div>
        <p className="page-intro">
          One signed HTTPS POST to your endpoint. Below is what the worker saw on each try: status, timing, and a short
          response snippet.
        </p>
      </div>
      <div className="block stack">
        <dl className="facts">
          <div>
            <dt>Attempts</dt>
            <dd>
              {delivery.attemptCount}/{delivery.maxAttempts}
            </dd>
          </div>
          <div>
            <dt>Last status</dt>
            <dd>{delivery.lastStatusCode ?? "-"}</dd>
          </div>
          <div>
            <dt>Last latency</dt>
            <dd>{delivery.lastLatencyMs ?? "-"} ms</dd>
          </div>
          <div>
            <dt>Last error</dt>
            <dd>{delivery.lastError ?? "-"}</dd>
          </div>
        </dl>
        {delivery.replayOfDeliveryId ? (
          <p className="muted">
            Replay of{" "}
            <Link className="mono" to={`/deliveries/${delivery.replayOfDeliveryId}`}>
              {delivery.replayOfDeliveryId}
            </Link>
          </p>
        ) : null}
        {delivery.status === "dead" ? (
          <p className="page-intro flush">
            Replay starts a new delivery. This dead one stays in the log for audit.
          </p>
        ) : null}
        {delivery.status === "dead" ? (
          <button className="btn signal" type="button" onClick={() => replay.mutate()} disabled={replay.isPending}>
            <RotateCcw size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
            Replay delivery
          </button>
        ) : null}
        {replay.error ? <div className="error">{(replay.error as Error).message}</div> : null}
      </div>
      <div className="block">
        <h3>Attempts</h3>
        {detail.data?.attempts.length === 0 ? (
          <p className="muted">Waiting for the worker. This delivery should appear in the queue shortly.</p>
        ) : (
          <ol className="attempt-list">
            {detail.data?.attempts.map((attempt) => (
              <li key={attempt.attemptNumber} className={attempt.error ? "attempt-fail" : "attempt-ok"}>
                <p className="attempt-meta">
                  <strong>Attempt {attempt.attemptNumber}</strong>
                  <span className="sep" aria-hidden>
                    ·
                  </span>
                  <span>HTTP {attempt.statusCode ?? "-"}</span>
                  <span className="sep" aria-hidden>
                    ·
                  </span>
                  <span>{attempt.latencyMs != null ? `${attempt.latencyMs} ms` : "-"}</span>
                  <span className="sep" aria-hidden>
                    ·
                  </span>
                  <span className="muted">{formatWhenCompact(attempt.createdAt)}</span>
                </p>
                <div className="mono attempt-body">
                  {attempt.responseBodySnippet || attempt.error || "accepted"}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}