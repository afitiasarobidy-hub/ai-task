import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import logo from "../assets/logo.jpg";

interface Props { onLogin: () => void; }

const QUOTES = [
  "Organise ton temps, libère ton esprit.",
  "Chaque tâche accomplie est un pas vers tes objectifs.",
  "La productivité, c'est faire les bonnes choses au bon moment.",
  "Une journée bien planifiée est une journée bien vécue.",
];

function EyeIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

export default function Login({ onLogin }: Props) {
  const [email,      setEmail]      = useState("");
  const [password,   setPassword]   = useState("");
  const [showPwd,    setShowPwd]    = useState(false);
  const [error,      setError]      = useState("");
  const [loading,    setLoading]    = useState(false);
  const [quote,      setQuote]      = useState(0);
  const [visible,    setVisible]    = useState(false);
  const [isMobile,   setIsMobile]   = useState(window.innerWidth < 640);

  const navigate = useNavigate();

  const dark =
    document.documentElement.getAttribute("data-theme") === "dark";

  useEffect(() => {
    const saved = localStorage.getItem("tf_dark") === "true";

    document.documentElement.setAttribute(
      "data-theme",
      saved ? "dark" : "light"
    );

    setTimeout(() => setVisible(true), 80);

    const qi = setInterval(
      () => setQuote(q => (q + 1) % QUOTES.length),
      4000
    );

    const ri = () => setIsMobile(window.innerWidth < 640);

    window.addEventListener("resize", ri);

    return () => {
      clearInterval(qi);
      window.removeEventListener("resize", ri);
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    setError("");

    if (!email.trim() || !password.trim()) {
      setError("Veuillez remplir tous les champs.");
      return;
    }

    setLoading(true);

    await new Promise(r => setTimeout(r, 700));

    if (
      email === "admin@taskflow.com" &&
      password === "taskflow2025"
    ) {
      localStorage.setItem("tf_auth", "true");
      onLogin();
      navigate("/");
    } else {
      setError("Email ou mot de passe incorrect.");
    }

    setLoading(false);
  }

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      background: "var(--bg)",
      overflow: "hidden"
    }}>

      {!isMobile && (
        <div style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          overflow: "hidden",
        }}>

          {/* Fond avec le logo en cover */}
          <div style={{
            position: "absolute",
            inset: 0,
            backgroundImage: `url(${logo})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
            opacity: visible ? 1 : 0,
            transform: visible ? "scale(1)" : "scale(1.05)",
            transition: "all .6s ease",
          }} />

          {/* Vignette aux bords */}
          <div style={{
            position: "absolute",
            inset: 0,
            background: "radial-gradient(ellipse at center, transparent 50%, rgba(11,18,32,0.4) 100%)",
            pointerEvents: "none",
          }} />

          {/* Gradient en bas pour la citation */}
          <div style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: 200,
            background: "linear-gradient(to top, rgba(11,18,32,0.7) 0%, transparent 100%)",
            pointerEvents: "none",
          }} />

          {/* Effets de gradient décoratifs */}
          <div style={{
            position: "absolute",
            top: "5%",
            left: "10%",
            width: 300,
            height: 300,
            borderRadius: "50%",
            background:
              "radial-gradient(circle, rgba(245,158,11,0.12) 0%, transparent 70%)",
            animation: "pulse 7s ease-in-out infinite",
            pointerEvents: "none",
          }} />

          <div style={{
            position: "absolute",
            bottom: "20%",
            right: "10%",
            width: 250,
            height: 250,
            borderRadius: "50%",
            background:
              "radial-gradient(circle, rgba(59,130,246,0.1) 0%, transparent 70%)",
            animation: "pulse 9s ease-in-out infinite reverse",
            pointerEvents: "none",
          }} />

          <svg style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            opacity: 0.03,
            pointerEvents: "none",
          }}>
            <defs>
              <pattern
                id="dots"
                x="0"
                y="0"
                width="28"
                height="28"
                patternUnits="userSpaceOnUse"
              >
                <circle
                  cx="2"
                  cy="2"
                  r="1.2"
                  fill="#FFFFFF"
                />
              </pattern>
            </defs>

            <rect
              width="100%"
              height="100%"
              fill="url(#dots)"
            />
          </svg>

          {/* Citation en bas à gauche */}
          <div style={{
            position: "absolute",
            bottom: "2.5rem",
            left: "2.5rem",
            zIndex: 3,
            maxWidth: 380,
            opacity: visible ? 1 : 0,
            transform: visible
              ? "translateY(0)"
              : "translateY(20px)",
            transition: "opacity 0.6s ease 0.3s, transform 0.6s ease 0.3s",
          }}>
            <div
              key={quote}
              style={{
                fontSize: 15,
                color: "#FFFFFF",
                lineHeight: 1.7,
                textShadow: "0 2px 16px rgba(0,0,0,0.8), 0 1px 4px rgba(0,0,0,0.5)",
                animation: "fadeIn 0.5s ease",
                fontWeight: 500,
              }}
            >
              "{QUOTES[quote]}"
            </div>
          </div>

        </div>
      )}

      <div style={{
        width: isMobile ? "100%" : 420,
        background: "var(--surface)",
        borderLeft: isMobile
          ? "none"
          : "1px solid var(--border)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "2rem",
        opacity: visible ? 1 : 0,
        transform: visible
          ? "translateX(0)"
          : "translateX(20px)",
        transition:
          "opacity 0.5s ease 0.1s, transform 0.5s ease 0.1s",
      }}>

        <div style={{ width: "100%", maxWidth: 360 }}>

          {isMobile && (
            <div style={{
              textAlign: "center",
              marginBottom: "2rem"
            }}>

              <img
                src={logo}
                alt="logo"
                style={{
                  width: 90,
                  marginBottom: 12
                }}
              />

            </div>
          )}

          <div style={{ marginBottom: "1.75rem" }}>

            <h1 style={{
              fontSize: 22,
              fontWeight: 600,
              color: "var(--t1)",
              marginBottom: 6,
              letterSpacing: "-0.02em"
            }}>
              Connexion
            </h1>

            <p style={{
              fontSize: 13,
              color: "var(--t3)"
            }}>
              Accédez à votre espace de travail
            </p>

          </div>

          <form onSubmit={handleSubmit} noValidate>

            {/* Email */}
            <div style={{ marginBottom: 14 }}>

              <label style={{
                fontSize: 11,
                color: "var(--t3)",
                display: "block",
                marginBottom: 6,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                fontWeight: 500,
              }}>
                Email
              </label>

              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="admin@taskflow.com"
                autoFocus
              />

            </div>

            {/* Mot de passe avec icône œil */}
            <div style={{ marginBottom: 22 }}>

              <label style={{
                fontSize: 11,
                color: "var(--t3)",
                display: "block",
                marginBottom: 6,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                fontWeight: 500,
              }}>
                Mot de passe
              </label>

              <div style={{ position: "relative" }}>
                <input
                  type={showPwd ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{ paddingRight: 42 }}
                />

                <button
                  type="button"
                  onClick={() => setShowPwd(s => !s)}
                  style={{
                    position: "absolute",
                    right: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "var(--t3)",
                    padding: 4,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: "var(--r-sm)",
                    transition: "color 0.15s, background 0.15s",
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.color = "var(--t1)";
                    e.currentTarget.style.background = "var(--surface-2)";
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.color = "var(--t3)";
                    e.currentTarget.style.background = "none";
                  }}
                  tabIndex={-1}
                >
                  {showPwd ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                </button>
              </div>

            </div>

            {error && (
              <div style={{
                background: "var(--red-bg)",
                border: "1px solid var(--red-bd)",
                borderRadius: "var(--r-md)",
                padding: "10px 14px",
                fontSize: 13,
                color: "var(--red)",
                marginBottom: 16,
                fontWeight: 500,
              }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary"
              style={{ width: "100%" }}
            >
              {loading ? "Connexion…" : "Se connecter"}
            </button>

          </form>

        </div>
      </div>

    </div>
  );
}