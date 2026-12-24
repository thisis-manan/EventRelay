import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Inbox, Send } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Delivery, EventRecord } from "../api/types";
import { StatusBadge } from "../components/StatusBadge";
import { iconSize, iconStroke } from "../components/Icon";
import { LoadingLine } from "../components/LoadingLine";
import { usePageTitle } from "../hooks/usePageTitle";
import { formatWhen, shortId } from "../lib/format";

export function EventsPage() {
  usePageTitle("Events");
  const queryClient = useQueryClient();
  const [type, setType] = useState("demo.ping");
  const [payload, setPayload] = useState('{\n  "hello": "relay"\n}');
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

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
    onSuccess: async (result) => {
      setError("");
      const n = result.deliveries.length;
      setNotice(
        n === 0
          ? "Event stored. No enabled endpoints matched this type."
          : `Event published. ${n} ${n === 1 ? "delivery" : "deliveries"} queued.`
      );
      await queryClient.invalidateQueries({ queryKey: ["events"] });
      await queryClient.invalidateQueries({ queryKey: ["deliveries"] });
    },
    onError: (err: Error) => setError(err.message)
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      JSON.parse(payload);
      setNotice("");
      send.mutate();
    } catch {
      setError("Payload must be valid JSON");
    }
  }

  return (
    <section className="stack">
      <div>
        <h2 className="page-title">Events</h2>
        <p className="lede">
          Publish events to your registered endpoints. Send test events from the dashboard or integrate your application
          with <code className="mono">POST /api/events</code> and your ingest key. EventRelay routes each event to matching,
          enabled endpoints and tracks every resulting delivery.
        </p>
      </div>
      <div className="desk">
        <div className="block">
          <h3>Published events</h3>
          {events.isPending && !events.data ? <LoadingLine label="Loading events…" /> : null}
          {events.error ? <div className="error">{(events.error as Error).message}</div> : null}
          {events.data && events.data.events.length === 0 ? (
            <div className="empty">
              <Inbox className="empty-icon" strokeWidth={iconStroke} aria-hidden />
              <p>No events yet. Send one to create deliveries.</p>
            </div>
          ) : null}
          {events.data && events.data.events.length > 0 ? (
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
                      <Link className="mono" to={`/events/${event.id}`} title={event.id}>
                        {shortId(event.id)}
                      </Link>
                    </td>
                    <td>{event.type}</td>
                    <td>{formatWhen(event.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
        <form className="block form" onSubmit={onSubmit}>
          <h3>Send event</h3>
          {notice ? <div className="notice">{notice}</div> : null}
          {error ? <div className="error">{error}</div> : null}
          <label>
            Type
            <input value={type} onChange={(e) => setType(e.target.value)} required />
          </label>
          <label>
            Payload
            <textarea rows={8} value={payload} onChange={(e) => setPayload(e.target.value)} />
          </label>
          <button className="btn signal" type="submit" disabled={send.isPending}>
            <Send size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
            Send event
          </button>
        </form>
      </div>
    </section>
  );
}

export function EventDetailPage({ id }: { id: string }) {
  usePageTitle("Event");
  const detail = useQuery({
    queryKey: ["event", id],
    queryFn: () => api<{ event: EventRecord; deliveries: Delivery[] }>(`/api/events/${id}`),
    refetchInterval: (query) => {
      const statuses = query.state.data?.deliveries.map((delivery) => delivery.status) ?? [];
      return statuses.some((status) => ["pending", "delivering", "retrying"].includes(status)) ? 2000 : false;
    }
  });

  if (detail.isPending && !detail.data) {
    return (
      <section className="stack">
        <Link className="back-link" to="/events">
          <ArrowLeft size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
          Back to events
        </Link>
        <LoadingLine label="Loading event…" />
      </section>
    );
  }
  if (detail.error) {
    return (
      <section className="stack">
        <div className="error">{(detail.error as Error).message}</div>
        <Link className="back-link" to="/events">
          <ArrowLeft size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
          Back to events
        </Link>
      </section>
    );
  }

  return (
    <section className="stack">
      <div className="delivery-header">
        <Link className="back-link" to="/events">
          <ArrowLeft size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
          Back to events
        </Link>
        <h2 className="page-title">{detail.data?.event.type}</h2>
        <p className="mono event-id">{detail.data?.event.id}</p>
        <p className="page-intro">
          Fan-out for this event: one delivery row per endpoint that matched when it was published.
        </p>
      </div>
      <pre className="block">{JSON.stringify(detail.data?.event.payload, null, 2)}</pre>
      <div className="block">
        <h3>Deliveries</h3>
        {detail.data?.deliveries.length === 0 ? (
          <p className="muted">No enabled endpoints matched this type, so nothing was queued.</p>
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
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
