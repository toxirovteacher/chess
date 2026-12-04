// Minimal Supabase Realtime client (broadcast only) over one shared websocket.
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR1ZmZ5c2themJrYmV6c2doZ3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUwNDI3OTAsImV4cCI6MjExMDYxODc5MH0.9isuFp5EjdoSHvYEqNien2qrj9GObMSUBDuRK12gJOo";
const URL_WS = `wss://tuffyskazbkbezsghgtk.supabase.co/realtime/v1/websocket?apikey=${ANON}&vsn=1.0.0`;

let ws = null, ref = 0, beat = 0, retry = 0;
const topics = new Map(); // topic -> Set(handler)

const send = (msg) => ws?.readyState === 1 && ws.send(JSON.stringify(msg));

function join(topic) {
  const r = String(++ref);
  send({
    topic: `realtime:${topic}`, event: "phx_join", ref: r, join_ref: r,
    payload: { config: { broadcast: { self: false, ack: false }, presence: { key: "" }, private: false }, access_token: ANON },
  });
}

function connect() {
  if (ws && ws.readyState <= 1) return;
  try { ws = new WebSocket(URL_WS); } catch { return; }
  ws.onopen = () => {
    retry = 0;
    topics.forEach((_, t) => join(t));
    clearInterval(beat);
    beat = setInterval(() => send({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(++ref) }), 25000);
  };
  ws.onmessage = (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    if (m.event !== "broadcast") return;
    const t = String(m.topic || "").replace(/^realtime:/, "");
    topics.get(t)?.forEach((fn) => fn(m.payload?.event, m.payload?.payload));
  };
  ws.onclose = () => {
    clearInterval(beat);
    if (!topics.size) return;
    setTimeout(connect, Math.min(10000, 500 * 2 ** retry++));
  };
}

/** Listen to a topic like "game:<id>"; returns a function that stops listening. */
export function listen(topic, handler) {
  if (!topics.has(topic)) {
    topics.set(topic, new Set());
    if (ws?.readyState === 1) join(topic);
  }
  topics.get(topic).add(handler);
  connect();
  return () => {
    const set = topics.get(topic);
    set?.delete(handler);
    if (set && !set.size) {
      topics.delete(topic);
      send({ topic: `realtime:${topic}`, event: "phx_leave", payload: {}, ref: String(++ref) });
    }
  };
}
