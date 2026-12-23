import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Delivery, EventRecord } from "../api/types";
import { StatusBadge } from "../components/StatusBadge";

export function EventsPage() {
  const queryClient = useQueryClient();
  const [type, setType] = useState("demo.ping");
  const [payload, setPayload] = useState('{"hello":"relay"}');
  const [error, setError] = useState("");

  const events = useQuery({
    queryKey: ["events"],
    queryFn: () => api<{ events: EventRecord[] }>("/api/events"),
    refetchInterval: 3000
  });

  const send = useMutation({
    mutationFn: () =>
      api<{ event: EventRecord; deliveries: Delivery[] }>("/api/events/test", {
        method: "POST",
        body: JSON.stringify({ type, payload: JSON.parse(payload) })
      }),
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["events"] });
      await queryClient.invalidateQueries({ queryKey: ["deliveries"] });
    },
    onError: (err: Error) => setError(err.message)
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      JSON.parse(payload);
      send.mutate();
    } catch {
      setError("Payload must be valid JSON");
    }
  }

  return (
    <section className="grid">
      <div>
        <h2 className="page-title">Events</h2>
        <p className="muted">Publish from the desk or from `POST /api/events` with your API key.</p>
      </div>
      <form className="card form" onSubmit={onSubmit}>
        {error ? <div className="error">{error}</div> : null}
        <label>
          Type
          <input value={type} onChange={(e) => setType(e.target.value)} required />
        </label>
        <label>
          Payload
          <textarea rows={5} value={payload} onChange={(e) => setPayload(e.target.value)} />
        </label>
        <button className="btn copper" type="submit" disabled={send.isPending}>
          Send event
        </button>
      </form>
      <div className="card">
        {events.data?.events.length === 0 ? (
          <div className="empty">No events yet. Send one to create deliveries.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Type</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {events.data?.events.map((event) => (
                <tr key={event.id}>
                  <td>
                    <Link className="mono" to={`/events/${event.id}`}>
                      {event.id}
                    </Link>
                  </td>
                  <td>{event.type}</td>
                  <td>{new Date(event.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

export function EventDetailPage({ id }: { id: string }) {
  const detail = useQuery({
    queryKey: ["event", id],
    queryFn: () => api<{ event: EventRecord; deliveries: Delivery[] }>(`/api/events/${id}`),
    refetchInterval: (query) => {
      const statuses = query.state.data?.deliveries.map((delivery) => delivery.status) ?? [];
      return statuses.some((status) => ["pending", "delivering", "retrying"].includes(status)) ? 2000 : false;
    }
  });

  if (detail.isLoading) return <p>Loading event…</p>;
  if (detail.error) return <div className="error">{(detail.error as Error).message}</div>;

  return (
    <section className="grid">
      <div>
        <h2 className="page-title">{detail.data?.event.type}</h2>
        <p className="mono">{detail.data?.event.id}</p>
      </div>
      <pre className="card">{JSON.stringify(detail.data?.event.payload, null, 2)}</pre>
      <div className="card">
        <h3>Deliveries</h3>
        {detail.data?.deliveries.length === 0 ? (
          <p>No matching enabled endpoints received this event.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Delivery</th>
                <th>Status</th>
                <th>Attempts</th>
              </tr>
            </thead>
            <tbody>
              {detail.data?.deliveries.map((delivery) => (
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
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
