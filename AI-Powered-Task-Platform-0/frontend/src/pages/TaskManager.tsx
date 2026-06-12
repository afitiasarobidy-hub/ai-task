import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import axios from "axios";

const API = "http://127.0.0.1:8000";

interface Task {
  id: string; title: string; description: string;
  due_date: string; start_time?: string; end_time?: string;
  priority: number; completed: boolean; remind_at?: string;
  overdue?: boolean;
}

interface AISuggestion {
  priority: number;
  suggestion: string;
}

const PRI = {
  1: { label: "Faible",  bg: "var(--green-bg)", color: "var(--green)", border: "var(--green-bd)" },
  2: { label: "Moyenne", bg: "var(--amber-bg)", color: "var(--amber)", border: "var(--amber-bd)" },
  3: { label: "Urgente", bg: "var(--red-bg)",   color: "var(--red)",   border: "var(--red-bd)"   },
} as const;

const empty = { title: "", description: "", due_date: "", start_time: "", end_time: "", priority: 2, remind_at: "" };

const inp: React.CSSProperties = {
  width: "100%", padding: "8px 11px", borderRadius: "var(--r-md)",
  border: "1px solid var(--border-md)", background: "var(--surface-2)", color: "var(--t1)",
};

const TEMPLATES: Record<string, Partial<typeof empty>> = {
  "travail":   { title: "Travail - ",  description: "",                       priority: 2, start_time: "09:00", end_time: "17:00" },
  "réunion":   { title: "Réunion - ",  description: "Point de suivi",         priority: 2, start_time: "10:00", end_time: "11:00" },
  "shopping":  { title: "Shopping - ", description: "Liste de courses",        priority: 1, start_time: "",      end_time: ""      },
  "sport":     { title: "Sport - ",    description: "Séance d'entraînement",   priority: 2, start_time: "18:00", end_time: "19:30" },
  "lecture":   { title: "Lecture - ",  description: "",                        priority: 1, start_time: "",      end_time: ""      },
  "ménage":    { title: "Ménage - ",   description: "Nettoyage",              priority: 1, start_time: "",      end_time: ""      },
  "appel":     { title: "Appel - ",    description: "",                        priority: 2, start_time: "",      end_time: ""      },
  "email":     { title: "Email - ",    description: "Répondre aux emails",     priority: 2, start_time: "",      end_time: ""      },
  "rapport":   { title: "Rapport - ",  description: "Rédaction du rapport",    priority: 2, start_time: "",      end_time: ""      },
  "code":      { title: "Code - ",     description: "Développement",           priority: 2, start_time: "09:00", end_time: "12:00" },
  "bug":       { title: "Bug - ",      description: "Correction de bug",       priority: 3, start_time: "",      end_time: ""      },
};

export default function TaskManager() {
  const [tasks,        setTasks]        = useState<Task[]>([]);
  const [sortKey,      setSortKey]      = useState<"deadline"|"priority">("deadline");
  const [sortDir,      setSortDir]      = useState<"asc"|"desc">("asc");
  const [filterStatus, setFilterStatus] = useState<"all"|"pending"|"completed"|"overdue">("all");
  const [showForm,     setShowForm]     = useState(false);
  const [editId,       setEditId]       = useState<string|null>(null);
  const [form,         setForm]         = useState(empty);
  const [selected,     setSelected]     = useState<string[]>([]);
  const [suggestions,  setSuggestions]  = useState<string[]>([]);
  const [aiResult,     setAiResult]     = useState<AISuggestion|null>(null);
  const [analyzing,    setAnalyzing]    = useState(false);
  const [online,       setOnline]       = useState(false);
  const modalRef       = useRef<HTMLDivElement>(null);
  const wsRef          = useRef<WebSocket|null>(null);
  const connectingRef  = useRef(false);
  const pendingUpdates = useRef<Set<string>>(new Set());

  /* ── Vérification auto des tâches en retard ──
     ✅ overdue: true SANS toucher à completed
     La tâche reste active — l'utilisateur décide de la terminer ou supprimer */
  useEffect(() => {
    const checkOverdue = () => {
      const now = new Date();
      setTasks(prev => {
        let hasChanges = false;
        const updated = prev.map(task => {
          if (task.completed) return task;   // déjà terminée → on ne touche pas
          if (!task.due_date) return task;   // pas de date → pas de retard

          const dateStr  = task.due_date.split("T")[0];
          const deadline = task.end_time
            ? new Date(`${dateStr}T${task.end_time}`)
            : new Date(`${dateStr}T23:59:59`);

          const shouldBeOverdue = now > deadline;

          if (shouldBeOverdue && !task.overdue) {
            hasChanges = true;
            // ✅ Ne PAS mettre completed: true — la tâche reste dans "En cours"
            // avec le badge rouge "En retard"
            return { ...task, overdue: true };
          }
          return task;
        });
        return hasChanges ? updated : prev;
      });
    };

    checkOverdue();
    const interval = setInterval(checkOverdue, 30000);
    return () => clearInterval(interval);
  }, []);

  /* ── WebSocket ── */
  const connectWS = useCallback(() => {
    if (connectingRef.current || wsRef.current?.readyState === WebSocket.OPEN) return;
    connectingRef.current = true;

    try {
      const ws = new WebSocket("ws://127.0.0.1:8000/tasks/ws/tasks");
      wsRef.current = ws;

      ws.onopen = () => { setOnline(true);  connectingRef.current = false; };
      ws.onclose = () => {
        setOnline(false);
        connectingRef.current = false;
        wsRef.current = null;
        setTimeout(connectWS, 3000);
      };
      ws.onerror = () => { connectingRef.current = false; wsRef.current = null; };

      ws.onmessage = (e) => {
        const m = JSON.parse(e.data) as { type: string; task?: Task; task_id?: string };
        if (m.task && pendingUpdates.current.has(m.task.id)) return;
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
    } catch (err) {
      connectingRef.current = false;
      console.error("WS:", err);
    }
  }, []);

  /* ── Chargement initial ──
     ✅ On détecte les retards SANS marquer completed: true */
  useEffect(() => {
    axios.get<Task[]>(`${API}/tasks/`)
      .then(r => {
        const now = new Date();
        const initialized: Task[] = r.data.map(t => {
          if (t.completed) return t;
          if (t.due_date) {
            const dateStr  = t.due_date.split("T")[0];
            const deadline = t.end_time
              ? new Date(`${dateStr}T${t.end_time}`)
              : new Date(`${dateStr}T23:59:59`);
            // ✅ Juste overdue: true, completed reste false
            if (now > deadline) return { ...t, overdue: true };
          }
          return t;
        });
        setTasks(initialized);
      })
      .catch(err => console.error(err));

    const timer = setTimeout(() => connectWS(), 100);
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

  /* ── Rappels ── */
  useEffect(() => {
    if (!("Notification" in window)) return;
    Notification.requestPermission();
    const interval = setInterval(() => {
      const now = new Date();
      tasks.forEach(task => {
        if (!task.remind_at || task.completed) return;
        const remind = new Date(task.remind_at);
        const diff   = remind.getTime() - now.getTime();
        if (diff > 0 && diff < 60000) {
          new Notification(`Rappel : ${task.title}`, {
            body: task.description || "Tâche à traiter",
            icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%23fbbf24'/><text x='16' y='22' text-anchor='middle' font-size='18' fill='%230f0f0f'>✓</text></svg>",
            tag: `task-${task.id}`,
          });
        }
      });
    }, 30000);
    return () => clearInterval(interval);
  }, [tasks]);

  /* ── Filtre ── */
  const filtered = (() => {
    if (filterStatus === "pending")   return tasks.filter(t => !t.completed);
    if (filterStatus === "completed") return tasks.filter(t => t.completed);
    if (filterStatus === "overdue")   return tasks.filter(t => t.overdue && !t.completed);
    return tasks;
  })();

  /* ── Tri ── */
  const sorted = [...filtered].sort((a, b) => {
    if (sortKey === "deadline") {
      const d = new Date(a.due_date || "9999").getTime() - new Date(b.due_date || "9999").getTime();
      return sortDir === "asc" ? d : -d;
    }
    return sortDir === "asc" ? b.priority - a.priority : a.priority - b.priority;
  });

  function toggleSort(key: "deadline"|"priority") {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("asc"); }
  }

  /* ── Formulaire ── */
  function openCreate() {
    setEditId(null);
    setForm(empty);
    setSuggestions([]);
    setAiResult(null);
    setShowForm(true);
    fetchTypeSuggestions();
  }

  function openEdit(t: Task) {
    setEditId(t.id);
    setForm({
      title: t.title, description: t.description || "",
      due_date: t.due_date?.split("T")[0] || "",
      start_time: t.start_time || "", end_time: t.end_time || "",
      priority: t.priority, remind_at: t.remind_at || "",
    });
    setSuggestions([]);
    setAiResult(null);
    setShowForm(true);
  }

  function closeForm() { setShowForm(false); setSuggestions([]); setAiResult(null); }

  function fetchTypeSuggestions() {
    if (tasks.length === 0) {
      setSuggestions(["Travail", "Réunion", "Shopping", "Sport", "Lecture", "Ménage", "Appel", "Email"]);
      return;
    }
    const keywords: Record<string, number> = {};
    const stopWords = ["la","le","les","un","une","des","de","du","et","à","pour","en","avec","sur","dans","ce","cette"];
    tasks.forEach(t => {
      t.title.toLowerCase().split(/\s+/).forEach(w => {
        if (w.length > 3 && !stopWords.includes(w))
          keywords[w] = (keywords[w] || 0) + 1;
      });
    });
    const top = Object.entries(keywords)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k]) => k.charAt(0).toUpperCase() + k.slice(1));
    setSuggestions(top.length > 0 ? top : ["Travail", "Réunion", "Shopping", "Sport", "Lecture"]);
  }

  async function analyzeWithAI(title: string, description: string) {
    setAnalyzing(true);
    try {
      const { data } = await axios.post<AISuggestion>(`${API}/tasks/ai-suggest`, { title, description });
      setAiResult(data);
      if (data.priority >= 1 && data.priority <= 3)
        setForm(p => ({ ...p, priority: data.priority }));
    } catch (err) { console.error("IA error:", err); }
    setAnalyzing(false);
  }

  function applyType(type: string) {
    const today = new Date().toISOString().split("T")[0];
    const tmpl  = TEMPLATES[type.toLowerCase()] || { title: `${type} - `, description: "", priority: 2, start_time: "", end_time: "" };
    setForm({
      title: tmpl.title || `${type} - `,
      description: tmpl.description || "",
      due_date: today,
      start_time: tmpl.start_time || "",
      end_time: tmpl.end_time || "",
      priority: tmpl.priority || 2,
      remind_at: "",
    });
    setSuggestions([]);
    analyzeWithAI(tmpl.title || type, tmpl.description || "");
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    if (name === "due_date" && value) {
      if (value < new Date().toISOString().split("T")[0]) return;
    }
    if (name === "remind_at" && value) {
      if (value < new Date().toISOString().slice(0, 16)) return;
    }
    if (name === "end_time" && value && form.start_time) {
      if (value <= form.start_time) return;
    }
    setForm(p => ({ ...p, [name]: name === "priority" ? Number(value) : value }));
    if (name === "title" && value.length > 3 && !editId) {
      const timer = setTimeout(() => analyzeWithAI(value, form.description), 600);
      return () => clearTimeout(timer);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;

    // ✅ overdue calculé sans toucher completed
    const now      = new Date();
    const dateStr  = form.due_date;
    const deadline = form.end_time
      ? new Date(`${dateStr}T${form.end_time}`)
      : dateStr ? new Date(`${dateStr}T23:59:59`) : null;
    const isOverdue = deadline ? now > deadline : false;

    const payload = { ...form, overdue: isOverdue };

    try {
      if (editId) {
        pendingUpdates.current.add(editId);
        const { data } = await axios.put<Task>(`${API}/tasks/${editId}`, payload);
        setTasks(p => p.map(t => t.id === editId ? { ...data, overdue: isOverdue } : t));
        pendingUpdates.current.delete(editId);
      } else {
        const { data } = await axios.post<Task>(`${API}/tasks/`, payload);
        setTasks(p => [...p, { ...data, overdue: isOverdue }]);
      }
      closeForm();
    } catch (err) {
      console.error(err);
      if (editId) pendingUpdates.current.delete(editId);
    }
  }

  async function handleDeleteSelected() {
    try {
      await Promise.all(selected.map(id => axios.delete(`${API}/tasks/${id}`)));
      setTasks(p => p.filter(t => !selected.includes(t.id)));
      setSelected([]);
    } catch (err) { console.error(err); }
  }

  /* ── Toggle terminée ──
     ✅ Si on marque terminée → overdue: false (elle n'est plus en retard)
     Si on rouvre → on recalcule si elle est en retard */
  async function toggleComplete(task: Task) {
    const newCompleted = !task.completed;

    // Si on marque terminée : overdue disparaît
    // Si on rouvre : on recalcule si elle est encore en retard
    let newOverdue = false;
    if (!newCompleted && task.due_date) {
      const dateStr  = task.due_date.split("T")[0];
      const deadline = task.end_time
        ? new Date(`${dateStr}T${task.end_time}`)
        : new Date(`${dateStr}T23:59:59`);
      newOverdue = new Date() > deadline;
    }

    const updatedTask = { ...task, completed: newCompleted, overdue: newOverdue };
    setTasks(p => p.map(t => t.id === task.id ? updatedTask : t));
    pendingUpdates.current.add(task.id);

    try {
      const { data } = await axios.put<Task>(`${API}/tasks/${task.id}`, updatedTask);
      setTasks(p => p.map(t => t.id === task.id ? { ...data, completed: newCompleted, overdue: newOverdue } : t));
    } catch (err) {
      console.error("Erreur toggle:", err);
      setTasks(p => p.map(t => t.id === task.id ? task : t));
    } finally {
      setTimeout(() => pendingUpdates.current.delete(task.id), 500);
    }
  }

  /* ── Stats ── */
  const done    = tasks.filter(t => t.completed).length;
  const pending = tasks.length - done;
  const urgent  = tasks.filter(t => t.priority === 3 && !t.completed).length;
  const overdue = tasks.filter(t => t.overdue && !t.completed).length;

  return (
    <div style={{ padding: "2rem", maxWidth: 1200, margin: "0 auto" }}>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.5rem", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 500, letterSpacing: "-0.02em", marginBottom: 3 }}>
            Gestion des tâches
          </h1>
          <p style={{ fontSize: 13, color: "var(--t3)" }}>
            {pending} en cours · {done} terminée{done !== 1 ? "s" : ""}
            {urgent  > 0 && <span style={{ color: "var(--red)",   fontWeight: 500 }}> · {urgent} urgente{urgent > 1 ? "s" : ""}</span>}
            {overdue > 0 && <span style={{ color: "var(--red)",   fontWeight: 500 }}> · {overdue} en retard</span>}
          </p>
        </div>
        <span style={{
          fontSize: 11, padding: "3px 10px", borderRadius: 20,
          background: online ? "var(--green-bg)" : "var(--surface)",
          color:      online ? "var(--green)"    : "var(--t3)",
          border:    `1px solid ${online ? "var(--green-bd)" : "var(--border)"}`,
          display: "flex", alignItems: "center", gap: 5,
        }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: online ? "var(--green)" : "var(--t3)", display: "inline-block" }} />
          {online ? "En ligne" : "Hors ligne"}
        </span>
      </div>

      {/* Toolbar */}
      <div style={{ display: "flex", gap: 6, marginBottom: "1.25rem", flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ fontSize: 11, color: "var(--t3)", textTransform: "uppercase", letterSpacing: "0.06em", marginRight: 4 }}>Trier</span>
        {(["deadline","priority"] as const).map(key => (
          <button key={key} onClick={() => toggleSort(key)}
            className={sortKey === key ? "btn-primary" : "btn-secondary"}
            style={{ fontSize: 12, padding: "5px 12px" }}>
            {key === "deadline" ? "Échéance" : "Priorité"}
            {sortKey === key ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
          </button>
        ))}

        <span style={{ fontSize: 11, color: "var(--t3)", textTransform: "uppercase", letterSpacing: "0.06em", marginLeft: 12, marginRight: 4 }}>Filtrer</span>
        {([
          { key: "all"       as const, label: "Toutes"     },
          { key: "pending"   as const, label: "En cours"   },
          { key: "completed" as const, label: "Terminées"  },
          { key: "overdue"   as const, label: "En retard"  },
        ]).map(f => (
          <button key={f.key} onClick={() => setFilterStatus(f.key)}
            className={filterStatus === f.key ? "btn-primary" : "btn-secondary"}
            style={{ fontSize: 12, padding: "5px 12px" }}>
            {f.label}
          </button>
        ))}

        <AnimatePresence>
          {selected.length > 0 && (
            <motion.button className="btn-danger"
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
              onClick={handleDeleteSelected}>
              Supprimer ({selected.length})
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Table header */}
      {sorted.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "30px 1fr 90px 90px 80px 70px", gap: 8, padding: "6px 16px", marginBottom: 2 }}>
          {["", "TÂCHE", "STATUT", "PRIORITÉ", "HORAIRE", "ÉCHÉANCE"].map(h => (
            <span key={h} style={{ fontSize: 10, color: "var(--t3)", textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 500 }}>{h}</span>
          ))}
        </div>
      )}

      {/* Liste */}
      <div style={{ display: "flex", flexDirection: "column" }}>
        {sorted.length === 0 && (
          <div style={{ textAlign: "center", padding: "4rem 0", color: "var(--t3)", fontSize: 14 }}>
            {filterStatus === "completed" ? "Aucune tâche terminée"  :
             filterStatus === "overdue"   ? "Aucune tâche en retard" :
             "Aucune tâche — créez-en une"}
          </div>
        )}
        <AnimatePresence initial={false}>
          {sorted.map((task, i) => {
            const p         = PRI[task.priority as keyof typeof PRI] ?? PRI[2];
            const first     = i === 0;
            const last      = i === sorted.length - 1;
            const isOverdue = !!task.overdue && !task.completed;

            return (
              <motion.div key={task.id}
                initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }} transition={{ delay: i * 0.02, duration: 0.16 }}
                style={{
                  background:   isOverdue ? "var(--red-bg)" : "var(--surface)",
                  border:       "1px solid var(--border)",
                  borderTop:    i > 0 ? "none" : undefined,
                  borderLeft:   `3px solid ${isOverdue ? "var(--red)" : p.color}`,
                  borderRadius: first && last ? "var(--r-lg)" : first ? "var(--r-lg) var(--r-lg) 0 0" : last ? "0 0 var(--r-lg) var(--r-lg)" : 0,
                  display: "grid", gridTemplateColumns: "30px 1fr 90px 90px 80px 70px",
                  gap: 8, padding: "11px 16px", alignItems: "center", cursor: "pointer",
                }}
                onMouseEnter={e => (e.currentTarget.style.background = isOverdue ? "var(--red-bg)" : "var(--surface-2)")}
                onMouseLeave={e => (e.currentTarget.style.background = isOverdue ? "var(--red-bg)" : "var(--surface)")}
              >
                <input type="checkbox"
                  checked={selected.includes(task.id)}
                  onChange={() => setSelected(p => p.includes(task.id) ? p.filter(x => x !== task.id) : [...p, task.id])}
                  onClick={e => e.stopPropagation()}
                  style={{ width: 14, height: 14, cursor: "pointer", accentColor: "var(--green)" }}
                />

                <div onClick={() => openEdit(task)} style={{ minWidth: 0 }}>
                  <div style={{
                    fontSize: 14,
                    color: task.completed ? "var(--t3)" : isOverdue ? "var(--red)" : "var(--t1)",
                    textDecoration: task.completed ? "line-through" : "none",
                    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    fontWeight: isOverdue ? 500 : 400,
                  }}>
                    {task.title}
                  </div>
                  {task.description && (
                    <div style={{ fontSize: 12, color: "var(--t2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {task.description}
                    </div>
                  )}
                  {task.remind_at && !task.completed && (
                    <div style={{ fontSize: 11, color: "var(--amber)", marginTop: 2 }}>
                      Rappel : {new Date(task.remind_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    </div>
                  )}
                </div>

                {/* Statut cliquable */}
                <div>
                  <span
                    onClick={async e => { e.stopPropagation(); await toggleComplete(task); }}
                    title="Cliquer pour changer le statut"
                    style={{
                      fontSize: 11, padding: "2px 8px", borderRadius: 20, cursor: "pointer",
                      background: task.completed ? "var(--green-bg)" : isOverdue ? "var(--red-bg)" : "var(--amber-bg)",
                      color:      task.completed ? "var(--green)"    : isOverdue ? "var(--red)"    : "var(--amber)",
                      fontWeight: 500, userSelect: "none",
                      border: `1px solid ${task.completed ? "var(--green-bd)" : isOverdue ? "var(--red-bd)" : "transparent"}`,
                    }}>
                    {task.completed ? "Terminée" : isOverdue ? "En retard" : "En cours"}
                  </span>
                </div>

                <div onClick={() => openEdit(task)}>
                  <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: p.bg, color: p.color, fontWeight: 500 }}>
                    {p.label}
                  </span>
                </div>

                <div onClick={() => openEdit(task)} style={{ fontSize: 11, color: "var(--t2)" }}>
                  {task.start_time && task.end_time ? `${task.start_time}–${task.end_time}` : task.start_time || "—"}
                </div>

                <div onClick={() => openEdit(task)} style={{ fontSize: 11, color: isOverdue ? "var(--red)" : "var(--t3)", fontWeight: isOverdue ? 500 : 400 }}>
                  {task.due_date ? task.due_date.split("T")[0] : "—"}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* FAB */}
      <motion.button whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.95 }}
        onClick={openCreate} aria-label="Nouvelle tâche"
        style={{
          position: "fixed", bottom: "1.5rem", right: "1.5rem",
          width: 44, height: 44, borderRadius: "50%",
          background: "var(--t1)", color: "var(--inv)",
          border: "2px solid var(--border-md)", fontSize: 24, cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
          boxShadow: "0 2px 12px rgba(0,0,0,0.25)",
        }}>
        +
      </motion.button>

      {/* Modal */}
      <AnimatePresence>
        {showForm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={e => { if (!modalRef.current?.contains(e.target as Node)) closeForm(); }}
            style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.22)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "1rem", backdropFilter: "blur(3px)" }}>
            <motion.div ref={modalRef}
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ type: "spring", damping: 28, stiffness: 340 }}
              style={{ background: "var(--surface)", borderRadius: "var(--r-xl)", border: "1px solid var(--border-md)", padding: "1.5rem", width: "100%", maxWidth: 460, boxShadow: "0 12px 40px rgba(0,0,0,0.1)", maxHeight: "90vh", overflowY: "auto" }}>

              <h2 style={{ fontSize: 15, fontWeight: 500, marginBottom: "1.25rem", letterSpacing: "-0.01em" }}>
                {editId ? "Modifier la tâche" : "Nouvelle tâche"}
              </h2>

              <form onSubmit={handleSubmit} noValidate>

                {/* Titre */}
                <div style={{ marginBottom: 10 }}>
                  <label style={{ fontSize: 11, color: "var(--t3)", display: "block", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>Titre</label>
                  <input name="title" value={form.title} onChange={handleChange} placeholder="Titre de la tâche" required autoFocus style={inp} />
                </div>

                {/* Pills de types */}
                <AnimatePresence>
                  {(analyzing || suggestions.length > 0) && !editId && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                      style={{ marginBottom: 14, overflow: "hidden" }}>
                      <div style={{ fontSize: 11, color: "var(--t3)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                        {analyzing ? "Analyse de vos habitudes…" : "Commencer avec"}
                      </div>
                      {analyzing && (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {[1,2,3,4].map(i => (
                            <div key={i} style={{ width: 80, height: 28, borderRadius: 20, background: "var(--surface-2)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: `${i*0.15}s` }} />
                          ))}
                        </div>
                      )}
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {suggestions.map((s, i) => (
                          <motion.button key={s} type="button"
                            initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.05 }}
                            onClick={() => applyType(s)}
                            style={{ padding: "6px 14px", borderRadius: 20, border: "1px solid var(--border-md)", background: "var(--surface-2)", color: "var(--t2)", fontSize: 12, fontWeight: 500, cursor: "pointer", transition: "all 0.15s" }}
                            onMouseEnter={e => { e.currentTarget.style.background="var(--accent)"; e.currentTarget.style.color="var(--inv)"; e.currentTarget.style.borderColor="var(--accent)"; e.currentTarget.style.transform="translateY(-1px)"; }}
                            onMouseLeave={e => { e.currentTarget.style.background="var(--surface-2)"; e.currentTarget.style.color="var(--t2)"; e.currentTarget.style.borderColor="var(--border-md)"; e.currentTarget.style.transform="translateY(0)"; }}>
                            {s}
                          </motion.button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Résultat IA */}
                <AnimatePresence>
                  {aiResult && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                      style={{ marginBottom: 14, overflow: "hidden" }}>
                      <div style={{ background: "var(--blue-bg)", border: "1px solid var(--blue-bd)", borderRadius: "var(--r-md)", padding: "10px 14px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                          <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 20, background: PRI[aiResult.priority as keyof typeof PRI]?.bg || "var(--amber-bg)", color: PRI[aiResult.priority as keyof typeof PRI]?.color || "var(--amber)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                            {PRI[aiResult.priority as keyof typeof PRI]?.label || "Moyenne"}
                          </span>
                          <span style={{ fontSize: 11, color: "var(--blue)", fontWeight: 500 }}>Priorité suggérée par l'IA</span>
                        </div>
                        <p style={{ fontSize: 12, color: "var(--t2)", lineHeight: 1.6, margin: 0 }}>{aiResult.suggestion}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Description */}
                <div style={{ marginBottom: 10 }}>
                  <label style={{ fontSize: 11, color: "var(--t3)", display: "block", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>Description</label>
                  <textarea name="description" value={form.description} onChange={handleChange} placeholder="Description (optionnelle)" rows={2} style={{ ...inp, resize: "vertical" }} />
                </div>

                {/* Date + Horaires */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 10 }}>
                  <div>
                    <label style={{ fontSize: 11, color: "var(--t3)", display: "block", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>Date</label>
                    <input name="due_date" type="date" value={form.due_date} onChange={handleChange} min={new Date().toISOString().split("T")[0]} style={inp} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: "var(--t3)", display: "block", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>Début</label>
                    <input name="start_time" type="time" value={form.start_time} onChange={handleChange} style={inp} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: "var(--t3)", display: "block", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>Fin</label>
                    <input name="end_time" type="time" value={form.end_time} onChange={handleChange} style={inp} />
                  </div>
                </div>

                {/* Rappel */}
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 11, color: "var(--t3)", display: "block", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>Rappel</label>
                  <input name="remind_at" type="datetime-local" value={form.remind_at} onChange={handleChange} min={new Date().toISOString().slice(0,16)} style={inp} />
                  <p style={{ fontSize: 11, color: "var(--t3)", marginTop: 3 }}>Une notification sera envoyée à cette heure.</p>
                </div>

                {/* Priorité */}
                <div style={{ marginBottom: 16 }}>
                  <label style={{ fontSize: 11, color: "var(--t3)", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" }}>Priorité</label>
                  <div style={{ display: "flex", gap: 6 }}>
                    {([1, 2, 3] as const).map(n => {
                      const pr = PRI[n]; const active = form.priority === n;
                      return (
                        <button key={n} type="button" onClick={() => setForm(p => ({ ...p, priority: n }))} style={{
                          flex: 1, padding: "7px 0", borderRadius: "var(--r-sm)", fontSize: 12, cursor: "pointer",
                          border: `1px solid ${active ? pr.border : "var(--border)"}`,
                          background: active ? pr.bg : "transparent",
                          color: active ? pr.color : "var(--t2)", fontWeight: active ? 500 : 400,
                        }}>
                          {pr.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8 }}>
                  <button type="submit" className="btn-primary" style={{ flex: 1 }}>
                    {editId ? "Enregistrer" : "Créer"}
                  </button>
                  <button type="button" className="btn-secondary" onClick={closeForm}>
                    Annuler
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}