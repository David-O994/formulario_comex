import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useNavigate,
} from "react-router-dom";

import {
  useState,
  useEffect,
  useCallback,
} from "react";

import MainApp from "./MainApp";
import Login from "./Login";
import Register from "./Register";
import CrearCotizacion from "./CrearCotizacion";
import Cotizador from "./Cotizador";

import {
  apiFetch,
  configurarManejoSesion,
  resetearAlertaSesion,
  marcarSesionInactiva,
} from "./utils/apiFetch";

function AppContenido() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const navigate = useNavigate();

  const estaAutenticado = Boolean(user);

  // Cerrar sesión centralizadamente.
  const handleLogout = useCallback(async () => {
    marcarSesionInactiva();
    setUser(null);

    try {
      await fetch("http://localhost:3000/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
    }

    navigate("/login", { replace: true });
  }, [navigate]);

  // Login exitoso.
  const handleLoginSuccess = useCallback((loggedUser) => {
    setUser(loggedUser);
    resetearAlertaSesion();
    navigate("/", { replace: true });
  }, [navigate]);

  // Manejo centralizado de sesiones expiradas.
  useEffect(() => {
    configurarManejoSesion(() => {
      marcarSesionInactiva();
      setUser(null);

      alert(
        "Tu sesión ha expirado. Inicia sesión nuevamente."
      );

      navigate("/login", { replace: true });
    });

    return () => {
      configurarManejoSesion(null);
    };
  }, [navigate]);

  // Verificar sesión al iniciar o recargar la aplicación.
  useEffect(() => {
    let activo = true;

    const verificarSesion = async () => {
      try {
        const res = await apiFetch(
          "http://localhost:3000/api/auth/me"
        );

        if (!res.ok) {
          if (activo) {
            marcarSesionInactiva();
            setUser(null);
          }

          return;
        }

        const data = await res.json();

        if (activo && data?.user) {
          setUser(data.user);
          resetearAlertaSesion();
        } else if (activo) {
          marcarSesionInactiva();
          setUser(null);
        }

      } catch (error) {
        console.error("Error verificando sesión:", error);

        if (activo) {
          marcarSesionInactiva();
          setUser(null);
        }

      } finally {
        if (activo) {
          setCheckingSession(false);
        }
      }
    };

    verificarSesion();

    return () => {
      activo = false;
    };
  }, []);

  if (checkingSession) {
    return (
      <div style={{
        padding: "2rem",
        textAlign: "center"
      }}>
        Verificando sesión...
      </div>
    );
  }

  return (
    <Routes>
      {/* Dashboard */}
      <Route
        path="/"
        element={
          <MainApp
            user={user}
            onLogout={handleLogout}
          />
        }
      />

      {/* Login */}
      <Route
        path="/login"
        element={
          !estaAutenticado ? (
            <Login
              onLoginSuccess={handleLoginSuccess}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      {/* Cotizador Excel: solo administrador */}
      <Route
        path="/cotizador"
        element={
          user?.role === "admin" ? (
            <Cotizador
              user={user}
              onLogout={handleLogout}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      {/* Crear usuario: solo administrador */}
      <Route
        path="/admin/crear-usuario"
        element={
          user?.role === "admin" ? (
            <Register
              user={user}
              onLogout={handleLogout}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      {/* Historial global: solo administrador */}
      <Route
        path="/admin/historial"
        element={
          user?.role === "admin" ? (
            <MainApp
              user={user}
              onLogout={handleLogout}
              forcedView="historial"
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      {/* Mis cotizaciones */}
      <Route
        path="/mis-cotizaciones"
        element={
          user?.role === "usuario" ||
          user?.role === "admin" ? (
            <MainApp
              user={user}
              onLogout={handleLogout}
              forcedView="mis-cotizaciones"
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      {/* Crear cotización */}
      <Route
        path="/cotizaciones/crear"
        element={
          user?.role === "usuario" ||
          user?.role === "admin" ? (
            <CrearCotizacion
              user={user}
              onLogout={handleLogout}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      {/* Lista de usuarios */}
      <Route
        path="/admin/lista-usuarios"
        element={
          user?.role === "admin" ? (
            <MainApp
              user={user}
              onLogout={handleLogout}
              forcedView="lista-usuarios"
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      {/* Redirección por defecto */}
      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />
    </Routes>
  );
}

function App() {
  return (
    <Router>
      <AppContenido />
    </Router>
  );
}

export default App;
