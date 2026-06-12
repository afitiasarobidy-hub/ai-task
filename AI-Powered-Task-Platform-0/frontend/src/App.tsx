import { BrowserRouter, Routes, Route, NavLink, Navigate } from "react-router-dom";
import { useState, useEffect } from "react";
import TaskManager from "./pages/TaskManager";
import Home from "./pages/Home";
import Planner from "./pages/Planner";
import Login from "./pages/Login";

const NAV = [
  { to: "/",        label: "Accueil",       icon: "ti-home"     },
  { to: "/tasks",   label: "Tâches",        icon: "ti-check"    },
  { to: "/planner", label: "Planificateur", icon: "ti-calendar" },
];

export default function App() {
  const [auth,        setAuth]        = useState(() => localStorage.getItem("tf_auth") === "true");
  const [dark,        setDark]        = useState(() => localStorage.getItem("tf_dark") === "true");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile,    setIsMobile]    = useState(window.innerWidth < 768);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    localStorage.setItem("tf_dark", String(dark));
  }, [dark]);

  useEffect(() => {
    const handle = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (!mobile) setSidebarOpen(false);
    };
    window.addEventListener("resize", handle);
    return () => window.removeEventListener("resize", handle);
  }, []);

  function logout() {
    localStorage.removeItem("tf_auth");
    setAuth(false);
  }

  if (!auth) {
    return (
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<Login onLogin={() => setAuth(true)} />} />
        </Routes>
      </BrowserRouter>
    );
  }

  const SIDEBAR_W = 220;

  return (
    <BrowserRouter>
      <div style={{ display: "flex", minHeight: "100vh", background: "var(--bg)" }}>

        {/* Overlay mobile */}
        {isMobile && sidebarOpen && (
          <div onClick={() => setSidebarOpen(false)} style={{
            position: "fixed", inset: 0,
            background: "rgba(0,0,0,0.4)",
            zIndex: 98,
          }} />
        )}

        {/* Sidebar */}
        <aside style={{
          width: SIDEBAR_W,
          background: "var(--surface)",
          borderRight: "1px solid var(--border)",
          display: "flex",
          flexDirection: "column",
          position: "fixed",
          top: 0, left: 0, bottom: 0,
          zIndex: 99,
          transform: isMobile && !sidebarOpen ? `translateX(-${SIDEBAR_W}px)` : "translateX(0)",
          transition: "transform 0.25s ease",
        }}>
          {/* Logo */}
          <div style={{
            height: 50, padding: "0 1.25rem",
            borderBottom: "1px solid var(--border)",
            display: "flex", alignItems: "center",
            justifyContent: "space-between",
          }}>
            <span style={{ fontSize: 16, fontWeight: 600, color: "var(--t1)", letterSpacing: "-0.02em" }}>
              Taskflow
            </span>
            {isMobile && (
              <button onClick={() => setSidebarOpen(false)} style={{
                background: "none", border: "none", cursor: "pointer",
                color: "var(--t2)", fontSize: 20, lineHeight: 1,
              }}>×</button>
            )}
          </div>

          {/* Nav */}
          <nav style={{ flex: 1, padding: "0.75rem" }}>
            {NAV.map(({ to, label, icon }) => (
              <NavLink key={to} to={to} end
                onClick={() => isMobile && setSidebarOpen(false)}
                style={({ isActive }) => ({
                  display: "flex", alignItems: "center", gap: 10,
                  fontSize: 13, padding: "9px 12px",
                  borderRadius: "var(--r-md)",
                  textDecoration: "none",
                  color: isActive ? "var(--t1)" : "var(--t2)",
                  background: isActive ? "var(--bg)" : "transparent",
                  fontWeight: isActive ? 500 : 400,
                  marginBottom: 2, transition: "all 0.1s",
                })}>
                <i className={`ti ${icon}`} style={{ fontSize: 16 }} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Email */}
          <div style={{ padding: "0.75rem 1.25rem", borderTop: "1px solid var(--border)" }}>
            <p style={{ fontSize: 11, color: "var(--t3)", textTransform: "uppercase", letterSpacing: "0.05em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              admin@taskflow.com
            </p>
          </div>
        </aside>

        {/* Zone principale */}
        <div style={{
          marginLeft: isMobile ? 0 : SIDEBAR_W,
          flex: 1, display: "flex", flexDirection: "column", minWidth: 0,
          transition: "margin-left 0.25s ease",
        }}>

          {/* Topbar */}
          <header style={{
            height: 50,
            background: "var(--surface)",
            borderBottom: "1px solid var(--border)",
            display: "flex", alignItems: "center",
            justifyContent: "space-between",
            padding: "0 1.25rem",
            gap: 10,
            position: "sticky", top: 0, zIndex: 50,
          }}>
            {/* Burger mobile */}
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {isMobile && (
                <button onClick={() => setSidebarOpen(s => !s)} style={{
                  background: "none", border: "none", cursor: "pointer",
                  color: "var(--t1)", fontSize: 20, lineHeight: 1,
                  display: "flex", alignItems: "center",
                }}>
                  ☰
                </button>
              )}
              {isMobile && (
                <span style={{ fontSize: 15, fontWeight: 600, color: "var(--t1)" }}>Taskflow</span>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {/* Toggle dark/light */}
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {!isMobile && (
                  <span style={{ fontSize: 11, color: "var(--t3)" }}>{dark ? "" : ""}</span>
                )}
                <button onClick={() => setDark(d => !d)}
                  aria-label={dark ? "Mode clair" : "Mode sombre"}
                  style={{
                    width: 42, height: 24, borderRadius: 12,
                    background: dark ? "var(--green)" : "var(--border-md)",
                    border: "1px solid var(--border-md)",
                    cursor: "pointer", position: "relative",
                    transition: "background 0.2s", flexShrink: 0,
                  }}>
                  <span style={{
                    position: "absolute", top: 3,
                    left: dark ? 20 : 3,
                    width: 16, height: 16, borderRadius: "50%",
                    background: "var(--surface)",
                    transition: "left 0.2s",
                    display: "flex", alignItems: "center",
                    justifyContent: "center", fontSize: 9,
                    boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
                  }}>
                    {dark ? "🌙" : "☀️"}
                  </span>
                </button>
              </div>

              <button onClick={logout} className="btn-secondary"
                style={{ fontSize: 12, padding: "5px 12px" }}>
                {isMobile ? "←" : "Déconnexion"}
              </button>
            </div>
          </header>

          <main style={{ flex: 1 }}>
            <Routes>
              <Route path="/"        element={<Home />}        />
              <Route path="/tasks"   element={<TaskManager />} />
              <Route path="/planner" element={<Planner />}     />
              <Route path="*"        element={<Navigate to="/" />} />
            </Routes>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
}