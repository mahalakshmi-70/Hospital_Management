
import React, { createContext, useContext, useEffect, useState } from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate
} from "react-router-dom";
import api from "./api";
import DashboardView from "./Dashboard.jsx";

const AuthContext = createContext(null);

const useAuth = () => useContext(AuthContext);

// ---------------- AUTH PROVIDER ----------------

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("hospital_token");

    if (!token) {
      setLoading(false);
      return;
    }

    api.get("/users/me")
      .then((r) => setUser(r.data.user))
      .catch(() => localStorage.removeItem("hospital_token"))
      .finally(() => setLoading(false));
  }, []);

  const login = (token, nextUser) => {
    localStorage.setItem("hospital_token", token);
    setUser(nextUser);
  };

  const logout = () => {
    localStorage.removeItem("hospital_token");
    setUser(null);
  };

  const updateUser = (nextUser) => setUser(nextUser);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

// ---------------- MAIN LAYOUT ----------------

function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const showBack = location.pathname !== "/";

  return (
    <>
      <header>
        <div className="brand-group">
          {showBack && (
            <button
              className="back-arrow"
              type="button"
              aria-label="Go back"
              title="Go back"
              onClick={() => navigate(window.history.state?.idx > 0 ? -1 : "/")}
            >
              â†
            </button>
          )}
          <Link className="brand" to="/">My Hospital Hub</Link>
        </div>

        <nav>
          {user ? (
            <>
              <span>{user.name} Â· {user.role}</span>
              <button className="small secondary" onClick={logout}>
                Logout
              </button>
            </>
          ) : (
            <Link className="nav-cta" to="/roles">Login / Register</Link>
          )}
        </nav>
      </header>

      <main>{children}</main>

      <footer>My Hospital Hub Â· Secure access demo</footer>
    </>
  );
}

// ---------------- HOME PAGE ----------------

function Home() {
  return (
    <section className="hero">
      <div className="hero-copy">
        <p className="hero-kicker"><span /> CARE THAT CONNECTS</p>
        <h1>Better care starts with <span>one hub.</span></h1>
        <p>
          A secure portal for patients, doctors and receptionists
          to access the right tools for their role.
        </p>
        <div className="hero-actions">
          <Link className="button" to="/roles">Explore your portal <span aria-hidden="true">â†’</span></Link>
          <span className="hero-note">Simple access. Connected care.</span>
        </div>
      </div>

      <div className="hero-art">
        <img
          src="https://cfls.b-cdn.net/stem-cell-clinics/mayo-clinic-arizona/primary.jpg"
          alt="Bright, modern hospital lobby"
        />
        <div className="hero-art-overlay">
          <span className="image-label">MY HOSPITAL HUB</span>
          <h2>Care that feels<br />closer.</h2>
          <p>One connected care team.</p>
        </div>
      </div>
    </section>
  );
}

// ---------------- ROLE SELECTION ----------------

function Roles() {
  return (
    <section className="narrow">
      <p className="eyebrow">WELCOME TO MY HOSPITAL HUB</p>
      <h1>Choose your role</h1>
      <p className="muted">
        Continue to sign in or create an account.
      </p>

      <div className="role-grid">
        {["patient", "doctor", "receptionist"].map((role) => (
          <Link
            key={role}
            className="role-card"
            to={`/auth/${role}`}
          >
            <div className="role-icon">
              {role === "patient" ? "â™¡" :
                role === "doctor" ? "âš•" : "â–£"}
            </div>

            <h2>
              {role[0].toUpperCase() + role.slice(1)}
            </h2>

            <span>Continue â†’</span>
          </Link>
        ))}
      </div>

      <p className="hint">
        Patients, doctors, and receptionists can sign in after creating an account.
      </p>
    </section>
  );
}

// ---------------- AUTHENTICATION PAGE ----------------

function AuthPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const role = window.location.pathname.split("/").pop();

  const [mode, setMode] = useState("login");

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: ""
  });

  // The challenge binds this login attempt to the OTP request on the backend.
  const [challenge, setChallenge] = useState("");

  const [otp, setOtp] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // ---------------- FORM INPUT ----------------

  const update = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  // ---------------- REGISTER / SEND OTP ----------------

  const submit = async (e) => {
    e.preventDefault();

    setBusy(true);
    setError("");
    setMessage("");

    try {
      if (mode === "signup") {
        const r = await api.post("/auth/register", {
          ...form,
          role
        });

        setMessage(r.data.message);
        setMode("login");
      } else {
        const enteredPhone = form.phone.replace(/\D/g, "");
        const phone = enteredPhone.length === 10
          ? `91${enteredPhone}`
          : enteredPhone;

        if (!phone) {
          throw new Error("Please enter a valid phone number.");
        }

        // Ask backend to create the login challenge.
        const r = await api.post("/auth/login", {
          phone,
          role
        });

        if (typeof r.data.requestId !== "string" || !r.data.requestId.trim()) {
          throw new Error(
            "The server did not return an OTP request ID. Please try again."
          );
        }

        // The backend sends the OTP and binds its request ID to the signed challenge.
        setChallenge(r.data.challenge);
        setMessage(r.data.message);
      }
    } catch (err) {
      console.error("Authentication error:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "Request failed. Check that the API is running."
      );
    } finally {
      setBusy(false);
    }
  };

  // ---------------- VERIFY OTP ----------------

  const verify = async (e) => {
    e.preventDefault();

    setBusy(true);
    setError("");
    setMessage("");

    try {
      if (!/^\d{6}$/.test(otp.trim())) {
        throw new Error("Please enter the 6-digit OTP.");
      }

      // The server verifies the OTP against MSG91 using the request ID in the challenge.
      const r = await api.post("/auth/verify-otp", {
        challenge,
        otp: otp.trim()
      });

      // Create hospital application login session.
      login(r.data.token, r.data.user);

      navigate(`/${r.data.user.role}`);

    } catch (err) {
      console.error("OTP verification error:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "OTP verification failed."
      );
    } finally {
      setBusy(false);
    }
  };

  // ---------------- AUTH PAGE UI ----------------

  return (
    <section className="auth-card">
      <Link to="/roles" className="back">
        â† All roles
      </Link>

      <p className="eyebrow">
        {role.toUpperCase()} PORTAL
      </p>

      <h1>
        {challenge
          ? "Verify your phone"
          : mode === "login"
            ? "Welcome back"
            : "Create account"}
      </h1>

      {challenge ? (
        <form onSubmit={verify}>
          <p className="muted">
            Enter the code sent to {form.phone}.
            It will be verified securely by MSG91.
          </p>

          <label>
            One-time password

            <input
              value={otp}
              onChange={(e) =>
                setOtp(
                  e.target.value
                    .replace(/\D/g, "")
                    .slice(0, 6)
                )
              }
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              placeholder="Enter your 6-digit code"
            />
          </label>

          <button disabled={busy}>
            {busy ? "Verifying..." : "Verify and continue"}
          </button>
        </form>
      ) : (
        <form onSubmit={submit}>
          {mode === "signup" && (
            <>
              <label>
                Full name

                <input
                  name="name"
                  value={form.name}
                  onChange={update}
                  required
                  placeholder="Your full name"
                />
              </label>

              <label>
                Email address

                <input
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={update}
                  required
                  placeholder="you@example.com"
                />
              </label>

              <label>
                Password

                <input
                  name="password"
                  type="password"
                  value={form.password}
                  onChange={update}
                  minLength="8"
                  required
                  placeholder="At least 8 characters"
                />
              </label>
            </>
          )}

          <label>
            Phone number

            <input
              name="phone"
              type="tel"
              value={form.phone}
              onChange={update}
              inputMode="tel"
              autoComplete="tel"
              required
              placeholder="10-digit Indian number or country code + number"
            />
          </label>
          <p className="hint">
            Ten-digit Indian mobile numbers are sent with the +91 country code.
          </p>

          <button
            disabled={busy}
          >
            {busy
              ? "Please wait..."
              : mode === "login"
                ? "Send OTP"
                : "Create account"}
          </button>
        </form>
      )}

      {message && (
        <p className="success">{message}</p>
      )}

      {error && (
        <p className="error">{error}</p>
      )}

      {!challenge && (
        <p className="switch">
          {mode === "login"
            ? "New here?"
            : "Already registered?"}

          <button
            type="button"
            className="text-button"
            onClick={() => {
              setMode(
                mode === "login" ? "signup" : "login"
              );

              setMessage("");
              setError("");
            }}
          >
            {mode === "login"
              ? "Create an account"
              : "Sign in"}
          </button>
        </p>
      )}
    </section>
  );
}

// ---------------- PROTECTED ROUTES ----------------

function Protected({ role, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <p className="center">Loading account...</p>;
  }

  if (!user) {
    return <Navigate to="/roles" replace />;
  }

  if (user.role !== role) {
    return <Navigate to={`/${user.role}`} replace />;
  }

  return children;
}

// ---------------- DASHBOARD ----------------

function Dashboard({ role }) {
  const { user, updateUser } = useAuth();
  return <DashboardView role={role} user={user} onUserUpdated={updateUser} />;
}

// ---------------- MAIN APP ----------------

function App() {
  return (
    <AuthProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<Home />} />

          <Route path="/roles" element={<Roles />} />

          <Route
            path="/auth/:role"
            element={<AuthPage />}
          />

          <Route
            path="/patient"
            element={
              <Protected role="patient">
                <Dashboard role="patient" />
              </Protected>
            }
          />

          <Route
            path="/doctor"
            element={
              <Protected role="doctor">
                <Dashboard role="doctor" />
              </Protected>
            }
          />

          <Route
            path="/receptionist"
            element={
              <Protected role="receptionist">
                <Dashboard role="receptionist" />
              </Protected>
            }
          />

          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />
        </Routes>
      </Layout>
    </AuthProvider>
  );
}

export default App;
