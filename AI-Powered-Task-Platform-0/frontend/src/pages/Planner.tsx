import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import axios from "axios";

const API = "http://127.0.0.1:8000";

const PLAN_KEY   = "planner_plan_v3";
const FRAMES_KEY = "planner_frames_v1";

interface Task {
  id: string; title: string; priority: number;
  due_date: string; completed: boolean; description: string;
  start_time?: string; end_time?: string;
}

interface Frame {
  id: string; label: string; color: string; bg: string; bd: string;
}

const DEFAULT_FRAMES: Frame[] = [
  { id: "todo",  label: "À faire",  color: "var(--amber)", bg: "var(--amber-bg)", bd: "var(--amber-bd)" },
  { id: "doing", label: "En cours", color: "#185FA5",      bg: "#E6F1FB",         bd: "#B5D4F4"         },
  { id: "done",  label: "Terminé",  color: "var(--green)", bg: "var(--green-bg)", bd: "var(--green-bd)" },
];

const FRAME_COLORS = [
  { color: "var(--green)", bg: "var(--green-bg)", bd: "var(--green-bd)" },
  { color: "var(--amber)", bg: "var(--amber-bg)", bd: "var(--amber-bd)" },
  { color: "var(--red)",   bg: "var(--red-bg)",   bd: "var(--red-bd)"   },
  { color: "#7F77DD",      bg: "#EEEDFE",          bd: "#CECBF6"         },
  { color: "#185FA5",      bg: "#E6F1FB",          bd: "#B5D4F4"         },
  { color: "var(--t2)",    bg: "var(--surface-2)", bd: "var(--border-md)"},
];

const DAY_NAMES = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

const PRI = {
  1: { label: "Faible",  color: "var(--green)", bg: "var(--green-bg)" },
  2: { label: "Moyenne", color: "var(--amber)", bg: "var(--amber-bg)" },
  3: { label: "Urgente", color: "var(--red)",   bg: "var(--red-bg)"   },
} as const;

// Plan storage: key = `${taskId}_${isoDate}` → frameId
type PlanState = Record<string, string>;

function getWeekDates(): Date[] {
  const today  = new Date();
  const day    = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((day === 0 ? 7 : day) - 1));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

function toISO(d: Date): string {
  return d.toISOString().split("T")[0];
}

/** Convertit "HH:MM" en minutes depuis minuit */
function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** Heure actuelle en minutes depuis minuit */
function nowMinutes(): number {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
}

/** Détermine le bloc logique d'une tâche selon son heure et l'heure actuelle */
function resolveFrameByTime(task: Task, frameIds: string[], isToday: boolean): string {
  // Si la tâche est terminée → done (si le frame existe)
  if (task.completed) {
    return frameIds.includes("done") ? "done" : frameIds[frameIds.length - 1];
  }

  if (isToday && task.start_time && task.end_time) {
    const start  = timeToMinutes(task.start_time);
    const end    = timeToMinutes(task.end_time);
    const now    = nowMinutes();

    if (now > end) {
      // Heure de fin dépassée → Terminé
      return frameIds.includes("done") ? "done" : frameIds[frameIds.length - 1];
    }
    if (now >= start && now <= end) {
      // En ce moment → En cours
      return frameIds.includes("doing") ? "doing" : frameIds[Math.min(1, frameIds.length - 1)];
    }
    // Pas encore commencé → À faire
    return frameIds.includes("todo") ? "todo" : frameIds[0];
  }

  if (isToday && task.start_time && !task.end_time) {
    const start = timeToMinutes(task.start_time);
    const now   = nowMinutes();
    if (now >= start) {
      return frameIds.includes("doing") ? "doing" : frameIds[Math.min(1, frameIds.length - 1)];
    }
    return frameIds.includes("todo") ? "todo" : frameIds[0];
  }

  // Jour futur ou pas d'heure → À faire
  return frameIds.includes("todo") ? "todo" : frameIds[0];
}

// ── Persistence helpers ────────────────────────────────────────────────────

function loadPlan(): PlanState {
  try { return JSON.parse(localStorage.getItem(PLAN_KEY) || "{}"); } catch { return {}; }
}

function savePlan(p: PlanState) {
  localStorage.setItem(PLAN_KEY, JSON.stringify(p));
}

function loadFrames(): Frame[] {
  try {
    const stored = JSON.parse(localStorage.getItem(FRAMES_KEY) || "null");
    return Array.isArray(stored) && stored.length > 0 ? stored : DEFAULT_FRAMES;
  } catch { return DEFAULT_FRAMES; }
}

function saveFrames(frames: Frame[]) {
  localStorage.setItem(FRAMES_KEY, JSON.stringify(frames));
}

export default function Planner() {
  const [tasks,       setTasks]       = useState<Task[]>([]);
  const [activeDay,   setActiveDay]   = useState<number>(() => {
    const d = new Date().getDay();
    return d === 0 ? 6 : d - 1;
  });
  const [frames,      setFrames]      = useState<Frame[]>(() => loadFrames());
  const [plan,        setPlan]        = useState<PlanState>(() => loadPlan());
  const [dragId,      setDragId]      = useState<string | null>(null);
  const [dragOver,    setDragOver]    = useState<string | null>(null);
  const [suggesting,  setSuggesting]  = useState(false);
  const [showAdd,     setShowAdd]     = useState(false);
  const [newLabel,    setNewLabel]    = useState("");
  const [newColorIdx, setNewColorIdx] = useState(0);

  const weekDates = getWeekDates();
  const dayISO    = toISO(weekDates[activeDay]);
  const isToday   = dayISO === toISO(new Date());

  // Charger les tâches depuis le backend
  useEffect(() => {
    axios.get<Task[]>(`${API}/tasks/`)
      .then(r => setTasks(r.data))
      .catch(err => console.error(err));
  }, []);

  // Persister les frames à chaque changement
  useEffect(() => { saveFrames(frames); }, [frames]);

  // Persister le plan à chaque changement
  useEffect(() => { savePlan(plan); }, [plan]);

  // ── Auto-complétion : tâches dont l'heure est dépassée aujourd'hui ──
  useEffect(() => {
    if (!isToday || tasks.length === 0) return;
    const checkInterval = setInterval(() => {
      const now = nowMinutes();
      tasks.forEach(task => {
        if (task.completed || !task.end_time) return;
        const taskDate = task.due_date?.split("T")[0];
        if (taskDate !== dayISO) return;
        const end = timeToMinutes(task.end_time);
        if (now > end) {
          const key = `${task.id}_${dayISO}`;
          setPlan(prev => {
            if (prev[key] === "done") return prev;
            const next = { ...prev, [key]: "done" };
            savePlan(next);
            return next;
          });
          // Mettre à jour le backend
          axios.put(`${API}/tasks/${task.id}`, { ...task, completed: true }).catch(() => {});
          setTasks(p => p.map(t => t.id === task.id ? { ...t, completed: true } : t));
        }
      });
    }, 60000);
    return () => clearInterval(checkInterval);
  }, [tasks, isToday, dayISO]);

  // ── Helpers plan ──────────────────────────────────────────────────────────

  const getSlot = useCallback((taskId: string): string | null => {
    return plan[`${taskId}_${dayISO}`] || null;
  }, [plan, dayISO]);

  const setSlot = useCallback((taskId: string, frameId: string | null) => {
    setPlan(prev => {
      const key  = `${taskId}_${dayISO}`;
      const next = { ...prev };
      if (frameId === null) delete next[key];
      else next[key] = frameId;
      return next;
    });
  }, [dayISO]);

  // ── Données dérivées ──────────────────────────────────────────────────────

  const todayTasks  = tasks.filter(t => t.due_date?.split("T")[0] === dayISO);
  const noDateTasks = tasks.filter(t => !t.due_date && !t.completed);
  const allCandidates = [...todayTasks, ...noDateTasks];

  const frameIds = frames.map(f => f.id);

  // Tâches dans chaque frame pour le jour actif
  const frameTasksMap: Record<string, Task[]> = {};
  frameIds.forEach(fid => { frameTasksMap[fid] = []; });

  allCandidates.forEach(task => {
    const slot = getSlot(task.id);
    if (slot && frameIds.includes(slot)) {
      frameTasksMap[slot].push(task);
    }
  });

  const assignedIds = new Set(
    allCandidates.filter(t => {
      const slot = getSlot(t.id);
      return slot && frameIds.includes(slot);
    }).map(t => t.id)
  );

  const unplanned = allCandidates.filter(t => !assignedIds.has(t.id));

  // ── Drag & Drop ───────────────────────────────────────────────────────────

  function onDragStart(taskId: string) { setDragId(taskId); }

  function onDragOver(e: React.DragEvent, targetId: string) {
    e.preventDefault();
    setDragOver(targetId);
  }

  function onDrop(e: React.DragEvent, targetId: string) {
    e.preventDefault();
    if (!dragId) return;
    if (targetId === "unplanned") {
      setSlot(dragId, null);
    } else {
      setSlot(dragId, targetId);
      // Si drop dans "done", marquer terminée côté backend
      if (targetId === "done") {
        const task = tasks.find(t => t.id === dragId);
        if (task && !task.completed) {
          axios.put(`${API}/tasks/${task.id}`, { ...task, completed: true }).catch(() => {});
          setTasks(p => p.map(t => t.id === dragId ? { ...t, completed: true } : t));
        }
      }
    }
    setDragId(null);
    setDragOver(null);
  }

  function removeFromFrame(taskId: string) {
    setSlot(taskId, null);
  }

  // ── Répartition automatique par heure ────────────────────────────────────

  async function autoSuggest() {
    if (!unplanned.length) return;
    setSuggesting(true);
    await new Promise(r => setTimeout(r, 400));

    const updatedTasks: Task[] = [...tasks];

    unplanned.forEach(task => {
      const slot = resolveFrameByTime(task, frameIds, isToday);
      setSlot(task.id, slot);

      // Si la tâche est automatiquement mise dans "done" et n'est pas encore completed
      if (slot === "done" && !task.completed) {
        axios.put(`${API}/tasks/${task.id}`, { ...task, completed: true }).catch(() => {});
        const idx = updatedTasks.findIndex(t => t.id === task.id);
        if (idx !== -1) updatedTasks[idx] = { ...updatedTasks[idx], completed: true };
      }
    });

    setTasks(updatedTasks);
    setSuggesting(false);
  }

  // ── Gestion des frames ────────────────────────────────────────────────────

  function addFrame() {
    if (!newLabel.trim()) return;
    const c = FRAME_COLORS[newColorIdx];
    setFrames(p => [...p, { id: `custom_${Date.now()}`, label: newLabel.trim(), ...c }]);
    setNewLabel("");
    setShowAdd(false);
  }

  function removeFrame(fid: string) {
    setFrames(p => p.filter(f => f.id !== fid));
    // Retirer toutes les assignations liées à ce frame
    setPlan(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => { if (next[k] === fid) delete next[k]; });
      return next;
    });
  }

  // ── Toggle terminée ───────────────────────────────────────────────────────

  async function toggleDone(task: Task) {
    try {
      const { data } = await axios.put<Task>(`${API}/tasks/${task.id}`, { ...task, completed: !task.completed });
      setTasks(p => p.map(t => t.id === task.id ? data : t));
      // Si on marque terminée → déplacer dans "done"
      if (!task.completed && frameIds.includes("done")) {
        setSlot(task.id, "done");
      }
      // Si on rouvre → retirer du frame "done" seulement
      if (task.completed && getSlot(task.id) === "done") {
        setSlot(task.id, frameIds.includes("todo") ? "todo" : frameIds[0]);
      }
    } catch (err) { console.error(err); }
  }

  // ── Stats ─────────────────────────────────────────────────────────────────

  const urgent    = todayTasks.filter(t => t.priority === 3 && !t.completed).length;
  const completed = todayTasks.filter(t => t.completed).length;

  // ── Styles ────────────────────────────────────────────────────────────────

  const frameCardStyle = (frame: Frame, isOver: boolean): React.CSSProperties => ({
    background:   "var(--surface)",
    borderTop:    `3px solid ${frame.color}`,
    borderRight:  `1px solid ${isOver ? frame.color : "var(--border)"}`,
    borderBottom: `1px solid ${isOver ? frame.color : "var(--border)"}`,
    borderLeft:   `1px solid ${isOver ? frame.color : "var(--border)"}`,
    borderRadius: "var(--r-lg)",
    overflow:     "hidden",
    transition:   "border-color 0.12s",
  });

  const unplannedCardStyle = (isOver: boolean): React.CSSProperties => ({
    background:   "var(--surface)",
    borderTop:    "3px solid var(--t3)",
    borderRight:  `1px solid ${isOver ? "var(--border-md)" : "var(--border)"}`,
    borderBottom: `1px solid ${isOver ? "var(--border-md)" : "var(--border)"}`,
    borderLeft:   `1px solid ${isOver ? "var(--border-md)" : "var(--border)"}`,
    borderRadius: "var(--r-lg)",
    overflow:     "hidden",
  });

  return (
    <div style={{ padding: "2rem", maxWidth: 1400, margin: "0 auto" }}>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.25rem", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 500, letterSpacing: "-0.02em", marginBottom: 3 }}>Planificateur</h1>
          <p style={{ fontSize: 13, color: "var(--t3)" }}>
            {todayTasks.length} tâche{todayTasks.length !== 1 ? "s" : ""} ce jour
            {urgent > 0    && <span style={{ color: "var(--red)",   marginLeft: 6 }}>· {urgent} urgente{urgent !== 1 ? "s" : ""}</span>}
            {completed > 0 && <span style={{ color: "var(--green)", marginLeft: 6 }}>· {completed} terminée{completed !== 1 ? "s" : ""}</span>}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn-secondary" onClick={() => setShowAdd(s => !s)}>
            + Nouveau bloc
          </button>
          <button className="btn-primary" onClick={autoSuggest} disabled={suggesting || !unplanned.length}>
            {suggesting ? "Planification…" : "Répartir automatiquement"}
          </button>
        </div>
      </div>

      {/* Ajouter bloc */}
      <AnimatePresence>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{ overflow: "hidden", marginBottom: 12 }}
          >
            <div style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--r-lg)",
              padding: "1rem 1.25rem",
              display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end",
            }}>
              <div style={{ flex: 1, minWidth: 160 }}>
                <label style={{ fontSize: 11, color: "var(--t3)", display: "block", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Nom du bloc
                </label>
                <input
                  value={newLabel}
                  onChange={e => setNewLabel(e.target.value)}
                  placeholder="Ex: Design, Sport, Cours…"
                  onKeyDown={e => e.key === "Enter" && addFrame()}
                  style={{
                    width: "100%", padding: "7px 10px",
                    borderRadius: "var(--r-md)",
                    border: "1px solid var(--border-md)",
                    background: "var(--surface-2)", color: "var(--t1)",
                  }}
                />
              </div>
              <div>
                <label style={{ fontSize: 11, color: "var(--t3)", display: "block", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Couleur
                </label>
                <div style={{ display: "flex", gap: 5 }}>
                  {FRAME_COLORS.map((c, i) => (
                    <button key={i} onClick={() => setNewColorIdx(i)} style={{
                      width: 22, height: 22, borderRadius: "50%",
                      border: newColorIdx === i ? "2px solid var(--t1)" : "2px solid transparent",
                      background: c.color.startsWith("var")
                        ? (i === 0 ? "#3B6D11" : i === 1 ? "#854F0B" : i === 2 ? "#A32D2D" : "#5F5E5A")
                        : c.color,
                      cursor: "pointer",
                    }} />
                  ))}
                </div>
              </div>
              <button className="btn-primary" onClick={addFrame} disabled={!newLabel.trim()}>
                Créer
              </button>
              <button onClick={() => setShowAdd(false)} style={{
                padding: "7px 12px", borderRadius: "var(--r-md)", fontSize: 13, cursor: "pointer",
                background: "transparent", color: "var(--t2)", border: "1px solid var(--border)",
              }}>
                Annuler
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sélecteur de jours */}
      <div style={{ display: "flex", gap: 4, marginBottom: "1.25rem", flexWrap: "wrap" }}>
        {DAY_NAMES.map((day, i) => {
          const date     = weekDates[i];
          const iso      = toISO(date);
          const isTodayBtn = iso === toISO(new Date());
          const count    = tasks.filter(t => t.due_date?.split("T")[0] === iso).length;
          const isActive = activeDay === i;
          return (
            <button key={day} onClick={() => setActiveDay(i)} style={{
              padding: "6px 12px", borderRadius: "var(--r-sm)", fontSize: 12, cursor: "pointer",
              border: `1px solid ${isActive ? "var(--border-md)" : "var(--border)"}`,
              background: isActive ? "var(--surface)" : "transparent",
              color: isActive ? "var(--t1)" : "var(--t2)",
              fontWeight: isActive ? 500 : 400,
              position: "relative",
              outline: isTodayBtn ? "2px solid var(--amber-bd)" : "none",
              outlineOffset: 1,
            }}>
              <span>{day}</span>
              <span style={{ display: "block", fontSize: 10, color: "var(--t3)" }}>
                {date.getDate()}/{date.getMonth() + 1}
              </span>
              {count > 0 && (
                <span style={{
                  position: "absolute", top: -4, right: -4,
                  width: 14, height: 14, borderRadius: "50%",
                  background: "var(--amber)", color: "white",
                  fontSize: 9, display: "flex", alignItems: "center", justifyContent: "center",
                  fontWeight: 500,
                }}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Message vide */}
      {allCandidates.length === 0 && (
        <div style={{ textAlign: "center", padding: "2rem 0", color: "var(--t3)", fontSize: 13 }}>
          Aucune tâche pour le {DAY_NAMES[activeDay]} {weekDates[activeDay].getDate()}/{weekDates[activeDay].getMonth() + 1}.
          <br />
          <span style={{ fontSize: 12 }}>Créez une tâche avec cette date dans l'onglet Tâches.</span>
        </div>
      )}

      {/* Grille */}
      {allCandidates.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: 10, alignItems: "start" }}>

          {frames.map(frame => {
            const list   = frameTasksMap[frame.id] || [];
            const isOver = dragOver === frame.id;
            return (
              <div key={frame.id}
                onDragOver={e => onDragOver(e, frame.id)}
                onDrop={e => onDrop(e, frame.id)}
                onDragLeave={() => setDragOver(null)}
                style={frameCardStyle(frame, isOver)}
              >
                <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 13, fontWeight: 500, color: "var(--t1)" }}>{frame.label}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 11, color: "var(--t3)" }}>{list.length}</span>
                    <button onClick={() => removeFrame(frame.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--t3)", fontSize: 14, lineHeight: 1, padding: 0 }}>×</button>
                  </div>
                </div>

                <div style={{ padding: "10px 14px", minHeight: 90 }}>
                  {list.length === 0 && (
                    <div style={{
                      textAlign: "center", padding: "14px 0", fontSize: 12,
                      color: isOver ? frame.color : "var(--t3)",
                      border: `1px dashed ${isOver ? frame.color : "var(--border-md)"}`,
                      borderRadius: "var(--r-sm)",
                      background: isOver ? frame.bg : "transparent",
                      transition: "all 0.12s",
                    }}>
                      {isOver ? "Déposer ici" : "Glisser une tâche ici"}
                    </div>
                  )}
                  <AnimatePresence initial={false}>
                    {list.map(task => {
                      const p = PRI[task.priority as keyof typeof PRI] ?? PRI[1];
                      return (
                        <motion.div key={task.id}
                          initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
                          draggable onDragStart={() => onDragStart(task.id)}
                          style={{
                            background: task.completed ? "var(--surface-2)" : p.bg,
                            borderRadius: "var(--r-sm)", padding: "7px 10px", marginBottom: 5,
                            display: "flex", justifyContent: "space-between", alignItems: "center",
                            gap: 6, cursor: "grab",
                            opacity: task.completed ? 0.6 : 1,
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{
                              fontSize: 12,
                              color: task.completed ? "var(--t3)" : p.color,
                              fontWeight: 500,
                              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                              textDecoration: task.completed ? "line-through" : "none",
                            }}>
                              {task.title}
                            </div>
                            {task.start_time && task.end_time && (
                              <div style={{ fontSize: 10, color: "var(--t3)" }}>{task.start_time}–{task.end_time}</div>
                            )}
                          </div>
                          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                            <button onClick={() => toggleDone(task)} title={task.completed ? "Rouvrir" : "Marquer terminée"}
                              style={{
                                width: 18, height: 18, borderRadius: "50%",
                                border: `1px solid ${task.completed ? "var(--green-bd)" : "var(--border-md)"}`,
                                background: task.completed ? "var(--green-bg)" : "transparent",
                                cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                                fontSize: 10, color: task.completed ? "var(--green)" : "var(--t3)",
                                flexShrink: 0,
                              }}>
                              {task.completed ? "✓" : ""}
                            </button>
                            <button onClick={() => removeFromFrame(task.id)}
                              style={{ background: "none", border: "none", cursor: "pointer", color: "var(--t3)", fontSize: 14, opacity: 0.5, flexShrink: 0, lineHeight: 1 }}>
                              ×
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </div>
            );
          })}

          {/* Colonne À planifier */}
          <div
            onDragOver={e => onDragOver(e, "unplanned")}
            onDrop={e => onDrop(e, "unplanned")}
            onDragLeave={() => setDragOver(null)}
            style={unplannedCardStyle(dragOver === "unplanned")}
          >
            <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, fontWeight: 500, color: "var(--t1)" }}>À planifier</span>
              <span style={{ fontSize: 11, color: "var(--t3)" }}>{unplanned.length}</span>
            </div>
            <div style={{ padding: "10px 14px", minHeight: 90 }}>
              {unplanned.length === 0 && (
                <p style={{ fontSize: 12, color: "var(--t3)", textAlign: "center", padding: "16px 0" }}>Tout est planifié</p>
              )}
              <AnimatePresence initial={false}>
                {unplanned.map(task => {
                  const p = PRI[task.priority as keyof typeof PRI] ?? PRI[1];
                  return (
                    <motion.div key={task.id}
                      initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
                      draggable onDragStart={() => onDragStart(task.id)}
                      style={{
                        background: "var(--surface-2)", borderRadius: "var(--r-sm)",
                        padding: "7px 10px", marginBottom: 5,
                        display: "flex", justifyContent: "space-between", alignItems: "center",
                        gap: 6, cursor: "grab", border: "1px solid var(--border)",
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 12, color: "var(--t1)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {task.title}
                        </div>
                        {task.start_time && task.end_time && (
                          <div style={{ fontSize: 10, color: "var(--t3)" }}>{task.start_time}–{task.end_time}</div>
                        )}
                        {!task.due_date && <div style={{ fontSize: 10, color: "var(--t3)" }}>Sans date</div>}
                      </div>
                      <span style={{ fontSize: 10, padding: "1px 7px", borderRadius: 20, background: p.bg, color: p.color, whiteSpace: "nowrap", fontWeight: 500 }}>
                        {p.label}
                      </span>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>

        </div>
      )}

      <p style={{ fontSize: 11, color: "var(--t3)", marginTop: "1.5rem", textAlign: "center" }}>
        Glissez depuis "À planifier" vers un bloc · Déplacez entre blocs · Cercle pour marquer terminée
      </p>
    </div>
  );
}