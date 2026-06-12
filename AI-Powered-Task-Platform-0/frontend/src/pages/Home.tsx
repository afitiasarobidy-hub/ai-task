import { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const API = "http://127.0.0.1:8000";

interface Task {
  id: string; title: string; description?: string;
  due_date: string; start_time?: string; end_time?: string;
  priority: number; completed: boolean; remind_at?: string;
  overdue?: boolean;
}

const PRI = {
  1: { label: "Faible",  color: "var(--green)", bg: "var(--green-bg)" },
  2: { label: "Moyenne", color: "var(--amber)", bg: "var(--amber-bg)" },
  3: { label: "Urgente", color: "var(--red)",   bg: "var(--red-bg)"   },
} as const;

export default function Home() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [online, setOnline] = useState(false);
  const navigate = useNavigate();
  const wsRef = useRef<WebSocket | null>(null);
  const connectingRef = useRef(false);

  /* ── Connexion WebSocket pour données temps réel ── */
  const connectWS = useCallback(() => {
    if (connectingRef.current || wsRef.current?.readyState === WebSocket.OPEN) return;
    connectingRef.current = true;

    try {
      const ws = new WebSocket("ws://127.0.0.1:8000/tasks/ws/tasks");
      wsRef.current = ws;

      ws.onopen = () => {
        setOnline(true);
        connectingRef.current = false;
      };

      ws.onclose = () => {
        setOnline(false);
        connectingRef.current = false;
        wsRef.current = null;
        setTimeout(connectWS, 3000);
      };

      ws.onerror = () => {
        connectingRef.current = false;
        wsRef.current = null;
      };

      ws.onmessage = (e) => {
        const m = JSON.parse(e.data) as { type: string; task?: Task; task_id?: string };
        if (m.type === "task_created" && m.task) {
          const created = m.task;
          setTasks(p => [...p, created]);
        } else if (m.type === "task_updated" && m.task) {
          const updated = m.task;
          setTasks(p => p.map(t => t.id === updated.id ? updated : t));
        } else if (m.type === "task_deleted" && m.task_id) {
          const deletedId = m.task_id;
          setTasks(p => p.filter(t => t.id !== deletedId));
        }
      };
    } catch {
      connectingRef.current = false;
    }
  }, []);

  /* ── Chargement initial + détection en retard ── */
  useEffect(() => {
    axios.get<Task[]>(`${API}/tasks/`)
      .then(r => {
        const now = new Date();
        const initialized: Task[] = r.data.map(t => {
          if (t.completed) return t;
          if (t.due_date) {
            const dateStr = t.due_date.split("T")[0];
            const deadline = t.end_time
              ? new Date(`${dateStr}T${t.end_time}`)
              : new Date(`${dateStr}T23:59:59`);
            if (now > deadline) {
              const updated = { ...t, completed: true, overdue: true };
              axios.put(`${API}/tasks/${t.id}`, updated).catch(() => {});
              return updated;
            }
          }
          return t;
        });
        setTasks(initialized);
      })
      .catch(() => setTasks([]));

    const timer = setTimeout(connectWS, 100);
    return () => {
      clearTimeout(timer);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
      connectingRef.current = false;
    };
  }, [connectWS]);

  /* ── Vérification périodique des tâches en retard ── */
  useEffect(() => {
    const checkOverdue = () => {
      const now = new Date();
      setTasks(prev => {
        const updated: Task[] = [];
        let hasChanges = false;

        for (const task of prev) {
          if (task.completed) {
            updated.push(task);
            continue;
          }

          let shouldOverdue = false;
          if (task.due_date) {
            const dateStr = task.due_date.split("T")[0];
            const deadline = task.end_time
              ? new Date(`${dateStr}T${task.end_time}`)
              : new Date(`${dateStr}T23:59:59`);
            if (now > deadline) {
              shouldOverdue = true;
            }
          }

          if (shouldOverdue) {
            const newTask = { ...task, completed: true, overdue: true };
            updated.push(newTask);
            axios.put(`${API}/tasks/${task.id}`, newTask).catch(() => {});
            hasChanges = true;
          } else {
            updated.push(task);
          }
        }

        return hasChanges ? updated : prev;
      });
    };

    checkOverdue();
    const interval = setInterval(checkOverdue, 30000);
    return () => clearInterval(interval);
  }, []);

  /* ── Stats calculées ── */
  const pending = tasks.filter(t => !t.completed);
  const done = tasks.filter(t => t.completed);
  const urgent = tasks.filter(t => t.priority === 3 && !t.completed);
  const overdueCount = tasks.filter(t => t.overdue && !t.completed).length;

  const stats = [
    { label: "Total",     value: tasks.length,   color: "var(--t1)",    bg: "var(--surface)"  },
    { label: "En cours",  value: pending.length, color: "var(--amber)", bg: "var(--amber-bg)" },
    { label: "Terminées", value: done.length,    color: "var(--green)", bg: "var(--green-bg)" },
    { label: "Urgentes",  value: urgent.length,  color: "var(--red)",   bg: "var(--red-bg)"   },
  ];

  const top3 = [...pending].sort((a, b) => b.priority - a.priority).slice(0, 3);

  return (
    <div style={{ padding: "2.5rem 2rem", maxWidth: 1100, margin: "0 auto" }}>

      {/* Header avec statut connexion */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "2rem", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ fontSize: "clamp(22px,4vw,30px)", fontWeight: 300, letterSpacing: "-0.03em", lineHeight: 1.25, marginBottom: 8, color: "var(--t1)" }}>
            Bonjour,<br />
            <span style={{ fontWeight: 500 }}>que faites-vous aujourd'hui ?</span>
          </h1>
          <p style={{ fontSize: 13, color: "var(--t3)", maxWidth: 440 }}>
            Gérez vos tâches, planifiez votre semaine et laissez l'analyse automatique vous aider à prioriser.
            {overdueCount > 0 && (
              <span style={{ color: "var(--red)", fontWeight: 500 }}> · {overdueCount} tâche{overdueCount > 1 ? "s" : ""} en retard</span>
            )}
          </p>
        </div>
        <span style={{
          fontSize: 11, padding: "3px 10px", borderRadius: 20,
          background: online ? "var(--green-bg)" : "var(--surface)",
          color: online ? "var(--green)" : "var(--t3)",
          border: `1px solid ${online ? "var(--green-bd)" : "var(--border)"}`,
          display: "flex", alignItems: "center", gap: 5,
        }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: online ? "var(--green)" : "var(--t3)", display: "inline-block" }} />
          {online ? "En ligne" : "Hors ligne"}
        </span>
      </div>

      {/* ── LES 4 BORDS (Stats) ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 8, marginBottom: "2rem" }}>
        {stats.map(s => (
          <div key={s.label} style={{
            background: s.bg,
            border: "1px solid var(--border-md)",
            borderRadius: "var(--r-lg)", padding: "16px 18px",
            cursor: "pointer",
            transition: "transform 0.15s, box-shadow 0.15s",
          }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = "translateY(-2px)";
            e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.08)";
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = "translateY(0)";
            e.currentTarget.style.boxShadow = "none";
          }}
          onClick={() => navigate("/tasks")}
          >
            <div style={{ fontSize: 28, fontWeight: 500, color: s.color, lineHeight: 1 }}>{s.value}</div>
            <div style={{ fontSize: 11, color: s.color, marginTop: 4, textTransform: "uppercase", letterSpacing: "0.06em", opacity: 0.8 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Top 3 tâches urgentes */}
      {top3.length > 0 && (
        <div style={{ marginBottom: "2rem" }}>
          <p style={{ fontSize: 11, color: "var(--t3)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.07em" }}>
            À traiter en priorité
          </p>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {top3.map((task, i) => {
              const p = PRI[task.priority as keyof typeof PRI] ?? PRI[1];
              const first = i === 0, last = i === top3.length - 1;
              return (
                <div key={task.id} onClick={() => navigate("/tasks")}
                  style={{
                    background: "var(--surface)",
                    border: "1px solid var(--border-md)",
                    borderTop: i > 0 ? "none" : undefined,
                    borderLeft: `3px solid ${p.color}`,
                    borderRadius: first && last ? "var(--r-lg)" : first ? "var(--r-lg) var(--r-lg) 0 0" : last ? "0 0 var(--r-lg) var(--r-lg)" : 0,
                    padding: "12px 16px",
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    cursor: "pointer",
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-2)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "var(--surface)")}>
                  <span style={{ fontSize: 14, color: "var(--t1)" }}>{task.title}</span>
                  <span style={{ fontSize: 11, padding: "2px 9px", borderRadius: 20, background: p.bg, color: p.color, fontWeight: 500, border: `1px solid ${p.color}44` }}>
                    {p.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Boutons navigation */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="btn-primary" onClick={() => navigate("/tasks")}>
          Voir toutes les tâches
        </button>
        <button className="btn-secondary" onClick={() => navigate("/planner")}>
          Ouvrir le planificateur
        </button>
      </div>
    </div>
  );
}