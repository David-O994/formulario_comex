import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";

const RUT_FORMATO_REGEX = /^\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]$/;

function calcularDigitoVerificador(cuerpoNumerico) {
  let suma = 0;
  let multiplicador = 2;

  for (let i = cuerpoNumerico.length - 1; i >= 0; i -= 1) {
    suma += Number(cuerpoNumerico[i]) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }

  const resto = 11 - (suma % 11);
  if (resto === 11) return "0";
  if (resto === 10) return "K";
  return String(resto);
}

function validarRutChileno(rutTexto) {
  const limpio = rutTexto.trim().toUpperCase();
  if (!RUT_FORMATO_REGEX.test(limpio)) {
    return { formatoValido: false, dvValido: false, rutNormalizado: limpio };
  }

  const [cuerpoConPuntos, dvIngresado] = limpio.split("-");
  const cuerpoLimpio = cuerpoConPuntos.replace(/\./g, "");
  const dvCalculado = calcularDigitoVerificador(cuerpoLimpio);

  return {
    formatoValido: true,
    dvValido: dvCalculado === dvIngresado,
    rutNormalizado: `${cuerpoLimpio}-${dvIngresado}`,
  };
}

function Login({ onLoginSuccess }) {
  const [rut, setRut] = useState("");
  const [password, setPassword] = useState("");
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const navigate = useNavigate();

  const estadoRut = validarRutChileno(rut);
  const rutIngresado = rut.trim() !== "";
  const rutValido = rutIngresado && estadoRut.formatoValido && estadoRut.dvValido;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!rutIngresado) {
      setError("El RUT es obligatorio.");
      return;
    }

    if (!estadoRut.formatoValido) {
      setError("Formato de RUT inválido (ej: 12.345.678-5 o 12345678-5).");
      return;
    }

    if (!estadoRut.dvValido) {
      setError("El dígito verificador del RUT no es válido según Módulo 11.");
      return;
    }

    if (!password) {
      setError("La contraseña es obligatoria.");
      return;
    }

    setCargando(true);
    try {
      const res = await fetch("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          rut: estadoRut.rutNormalizado,
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "No se pudo iniciar sesión.");
        return;
      }

      if (!data.user) {
        setError("El servidor no devolvió los datos esperados.");
        return;
      }

      // Guardamos el usuario en estado global (la cookie HttpOnly la gestiona el navegador)
      onLoginSuccess(data.user);

      // Redirigimos al inicio mediante URL
      navigate("/");
    } catch (err) {
      console.error("Error al iniciar sesión:", err);
      setError("No se pudo conectar con el servidor.");
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="dashboard-page" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* HEADER UNIFICADO (Solo muestra CINTAC e Inicio) */}
      <header className="dashboard-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
        <nav style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <a
            href="https://www.cintac.cl/"
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: "flex", alignItems: "center", textDecoration: "none" }}
          >
            <img
              src="/cintac_logo.png"
              alt="Logo CINTAC"
              style={{ height: "28px", width: "auto", objectFit: "contain" }}
            />
          </a>
          <span>|</span>
          <Link to="/" style={{ textDecoration: "none", color: "#fa8a0e", fontWeight: "600" }}>
            Inicio
          </Link>
        </nav>
      </header>

      {/* CONTENIDO PRINCIPAL DEL FORMULARIO */}
      <main
        className="dashboard-main-wrapper"
        style={{
          flex: 1,
          padding: "2rem",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center"
        }}
      >
        <section className="form-container" style={{ width: "100%", maxWidth: "600px" }}>
          <form onSubmit={handleSubmit}>
            {/* ENCABEZADO CON FONDO NARANJA */}
            <div className="form-card-header">
              <h2>Iniciar Sesión</h2>
              <p className="step-description">Accede a tu cuenta con tu RUT para continuar en el sistema.</p>
            </div>

            <div className="field" style={{ marginBottom: "1.5rem" }}>
              <label htmlFor="rut" style={{ textAlign: "left" }}>RUT con dígito verificador <span>(*)</span></label>
              <input
                id="rut"
                type="text"
                maxLength={13}
                placeholder="Ej: 12.345.678-5"
                value={rut}
                onChange={(e) => {
                  setRut(e.target.value);
                  setError("");
                }}
                required
              />
              {rutIngresado && !estadoRut.formatoValido && (
                <p style={{ color: "#dc2626", fontSize: "0.85rem", fontWeight: "bold", marginTop: "0.4rem", marginBottom: 0, textAlign: "center" }}>
                  Formato de RUT inválido. Usa el formato 12.345.678-5 o 12345678-5.
                </p>
              )}
              {rutIngresado && estadoRut.formatoValido && !estadoRut.dvValido && (
                <p style={{ color: "#dc2626", fontSize: "0.85rem", fontWeight: "bold", marginTop: "0.4rem", marginBottom: 0, textAlign: "center" }}>
                  El dígito verificador no corresponde al RUT ingresado.
                </p>
              )}
            </div>

            <div className="field" style={{ marginBottom: "1.5rem" }}>
              <label htmlFor="password" style={{ textAlign: "left" }}>Contraseña <span>(*)</span></label>
              <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                <input
                  id="password"
                  type={mostrarPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                  autoComplete="current-password"
                  style={{ width: "100%", paddingRight: "2.5rem", boxSizing: "border-box" }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setMostrarPassword((prev) => !prev)}
                  aria-label={mostrarPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  style={{
                    position: "absolute",
                    right: "0.65rem",
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#475569",
                    padding: 0,
                  }}
                >
                  {mostrarPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" style={{ color: "#dc2626", fontSize: "0.9rem", fontWeight: "bold", marginBottom: "1rem", textAlign: "center" }}>
                {error}
              </p>
            )}

            {/* CONTENEDOR DE ACCIONES */}
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "1.5rem" }}>
              <button
                type="submit"
                disabled={!rutValido || !password || cargando}
                className="button-primary-blue"
              >
                {cargando ? "Ingresando..." : "Ingresar"}
              </button>

              <Link
                to="/"
                className="button-back"
                style={{ textDecoration: "none", textAlign: "center", width: "100%", boxSizing: "border-box", display: "block" }}
              >
                Volver
              </Link>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}

export default Login;