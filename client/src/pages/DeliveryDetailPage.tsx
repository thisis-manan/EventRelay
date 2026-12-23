import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { Attempt, Delivery } from "../api/types";
import { StatusBadge } from "../components/StatusBadge";

export function DeliveryDetailPage({ id }: { id: string }) {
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
      await queryClient.invalidateQueries({ queryKey: ["deliveries"] });
      navigate(`/deliveries/${result.delivery.deliveryId}`);
    }
  });

  if (detail.isLoading) return <p>Loading delivery…</p>;
  if (detail.error) return <div className="error">{(detail.error as Error).message}</div>;

  const delivery = detail.data!.delivery;

  return (
    <section className="grid">
      <div>
        <h2 className="page-title">Delivery</h2>
        <p className="mono">{delivery.deliveryId}</p>
        <div className="row">
          <StatusBadge status={delivery.status} />
          <Link to={`/events/${delivery.eventId}`}>Open event</Link>
        </div>
      </div>
      <div className="card">
        <p>Attempts: {delivery.attemptCount}/{delivery.maxAttempts}</p>
        <p>Last status: {delivery.lastStatusCode ?? "—"}</p>
        <p>Last latency: {delivery.lastLatencyMs ?? "—"} ms</p>
        <p>Last error: {delivery.lastError ?? "—"}</p>
        {delivery.replayOfDeliveryId ? (
          <p>
            Replay of{" "}
            <Link className="mono" to={`/deliveries/${delivery.replayOfDeliveryId}`}>
              {delivery.replayOfDeliveryId}
            </Link>
          </p>
        ) : null}
        {delivery.status === "dead" ? (
          <button className="btn copper" type="button" onClick={() => replay.mutate()} disabled={replay.isPending}>
            Replay delivery
          </button>
        ) : null}
        {replay.error ? <div className="error">{(replay.error as Error).message}</div> : null}
      </div>
      <div className="card">
        <h3>Attempt track</h3>
        {detail.data?.attempts.length === 0 ? (
          <p>No attempts yet. The worker will pick this up shortly.</p>
        ) : (
          <div className="hops">
            {detail.data?.attempts.map((attempt) => (
              <div
                key={attempt.attemptNumber}
                className={`hop ${attempt.error ? "bad" : "ok"}`}
              >
                <strong>Hop {attempt.attemptNumber}</strong>
                <div>{attempt.statusCode ?? "no response"}</div>
                <div className="muted">{attempt.latencyMs} ms</div>
                <div>{attempt.error ?? "accepted"}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
