import { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { apiFetch } from "./utils/apiFetch";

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

function Register({ user, onLogout }) {
  const [rut, setRut] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [mostrarConfirmPassword, setMostrarConfirmPassword] = useState(false);
  const [role, setRole] = useState("usuario");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  // Validaciones RUT
  const estadoRut = validarRutChileno(rut);
  const rutIngresado = rut.trim() !== "";
  const rutValido = rutIngresado && estadoRut.formatoValido && estadoRut.dvValido;

  // Validaciones Usuario
  const usernameInvalido = /[^\p{L}\s]/u.test(username);
  const usernameValido = username.trim() !== "" && !usernameInvalido;

  // Validaciones Contraseña
  const tieneLongitud = password.length >= 12;
  const tieneMayuscula = /[A-Z]/.test(password);
  const tieneNumero = /\d/.test(password);
  const tieneEspecial = /[^A-Za-z0-9\s]/.test(password);

  const passwordValida =
    tieneLongitud && tieneMayuscula && tieneNumero && tieneEspecial;

  const passwordsCoinciden =
    confirmPassword !== "" && password === confirmPassword;

  const rolValido = role === "admin" || role === "usuario";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!rutIngresado) {
      setError("El RUT es obligatorio.");
      return;
    }

    if (!estadoRut.formatoValido) {
      setError("El formato del RUT no es válido (ej: 12.345.678-5 o 12345678-5).");
      return;
    }

    if (!estadoRut.dvValido) {
      setError("El dígito verificador del RUT no es válido según Módulo 11.");
      return;
    }

    if (!username.trim()) {
      setError("El nombre de usuario es obligatorio.");
      return;
    }

    if (usernameInvalido) {
      setError("El nombre de usuario no puede contener números ni símbolos.");
      return;
    }

    if (!passwordValida) {
      setError("La contraseña no cumple todos los requisitos.");
      return;
    }

    if (!passwordsCoinciden) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    if (!rolValido) {
      setError("Debes seleccionar un rol válido.");
      return;
    }

    try {
      setEnviando(true);

      const respuesta = await apiFetch("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          rut: estadoRut.rutNormalizado,
          username: username.trim(),
          password,
          role,
        }),
      });

      if (respuesta.status === 401) {
        return;
      }

      const data = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(data.error || "No se pudo crear el usuario");
      }

      alert("Usuario creado correctamente.");
      setRut("");
      setUsername("");
      setPassword("");
      setConfirmPassword("");
      setMostrarPassword(false);
      setMostrarConfirmPassword(false);
      setRole("usuario");
      window.location.href = "/"; // Regresa al dashboard principal tras el éxito
    } catch (err) {
      console.error("Error al registrar:", err);
      setError(err.message || "Error al intentar crear el usuario.");
    } finally {
      setEnviando(false);
    }
  };

  const estaAutenticado = Boolean(user);

  return (
    <div className="dashboard-page" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* HEADER UNIFICADO */}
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

          {/* Opciones exclusivas para ADMINISTRADOR */}
          {estaAutenticado && user?.role === "admin" && (
            <>
              <span>|</span>
              <Link to="/admin/crear-usuario" style={{ textDecoration: "none" }}>
                Crear usuario
              </Link>
              <span>|</span>
              <Link to="/cotizaciones/crear" style={{ textDecoration: "none" }}>
                Cotizar
              </Link>
              <span>|</span>
              <Link to="/admin/lista-usuarios" style={{ textDecoration: "none" }}>
                Lista usuarios
              </Link>
              <span>|</span>
              <Link to="/mis-cotizaciones" style={{ textDecoration: "none" }}>
                Mis cotizaciones
              </Link>
              <span>|</span>
              <Link to="/admin/historial" style={{ textDecoration: "none" }}>
                Historial cotizaciones
              </Link>
              <span>|</span>
              <Link to="/cotizador" style={{ textDecoration: "none" }}>
                Excel
              </Link>
            </>
          )}
        </nav>

        <div className="header-actions" style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          {estaAutenticado && (
            <>
              <span className="user-greeting">
                {user.username}
              </span>

              <button
                type="button"
                className="button-logout"
                onClick={() => {
                  onLogout();
                  window.location.href = "/";
                }}
              >
                Cerrar sesión
              </button>
            </>
          )}
        </div>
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
              <h2>Nuevo Usuario</h2>
              <p className="step-description">Registrar un nuevo usuario en el sistema.</p>
            </div>

            <div className="field" style={{ marginBottom: "1.5rem" }}>
                <label htmlFor="rut" style={{ textAlign: "left" }}>RUT con dígito verificador <span>(*)</span></label>
                <input
                    id="rut"
                    type="text"
                    maxLength={12}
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
              <label htmlFor="username" style={{ textAlign: "left" }}>Usuario <span>(*)</span></label>
              <input
                id="username"
                type="text"
                maxLength={50}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setError("");
                }}
                autoComplete="username"
                required
              />
              {usernameInvalido && (
                <p style={{ color: "#dc2626", fontSize: "0.85rem", fontWeight: "bold", marginTop: "0.4rem", marginBottom: 0, textAlign: "center" }}>
                  El nombre de usuario no puede contener números ni símbolos.
                </p>
              )}
            </div>

            <div className="field" style={{ marginBottom: "1.5rem" }}>
              <label htmlFor="password" style={{ textAlign: "left" }}>Contraseña <span>(*)</span></label>
              <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                <input
                  id="password"
                  type={mostrarPassword ? "text" : "password"}
                  maxLength={50}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                  autoComplete="new-password"
                  aria-describedby="password-requirements"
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

              <ul id="password-requirements" className="password-requirements">
                <li className={`password-requirement-item ${tieneLongitud ? "valid" : ""}`}>
                  {tieneLongitud ? "✓" : "○"} Mínimo 12 caracteres
                </li>
                <li className={`password-requirement-item ${tieneMayuscula ? "valid" : ""}`}>
                  {tieneMayuscula ? "✓" : "○"} Al menos una letra mayúscula
                </li>
                <li className={`password-requirement-item ${tieneNumero ? "valid" : ""}`}>
                  {tieneNumero ? "✓" : "○"} Al menos un número
                </li>
                <li className={`password-requirement-item ${tieneEspecial ? "valid" : ""}`}>
                  {tieneEspecial ? "✓" : "○"} Al menos un carácter especial
                </li>
              </ul>
            </div>

            <div className="field" style={{ marginBottom: "1.5rem" }}>
              <label htmlFor="confirmPassword" style={{ textAlign: "left" }}>Confirmar contraseña <span>(*)</span></label>
              <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                <input
                  id="confirmPassword"
                  type={mostrarConfirmPassword ? "text" : "password"}
                  maxLength={50}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError("");
                  }}
                  autoComplete="new-password"
                  style={{ width: "100%", paddingRight: "2.5rem", boxSizing: "border-box" }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setMostrarConfirmPassword((prev) => !prev)}
                  aria-label={mostrarConfirmPassword ? "Ocultar confirmación de contraseña" : "Mostrar confirmación de contraseña"}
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
                  {mostrarConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {confirmPassword !== "" && !passwordsCoinciden && (
                <p style={{ color: "#dc2626", fontSize: "0.85rem", fontWeight: "bold", marginTop: "0.4rem", marginBottom: 0, textAlign: "center" }}>
                  Las contraseñas no coinciden.
                </p>
              )}
            </div>

            <div className="field" style={{ marginBottom: "1.5rem" }}>
              <label style={{ textAlign: "left" }}>Rol <span>(*)</span></label>
              <div
                style={{
                  marginTop: "0.25rem",
                  padding: "0.5rem",
                  backgroundColor: "#f8f9fa",
                  borderRadius: "4px",
                  border: "1px solid #e9ecef",
                  display: "flex",
                  gap: "1.5rem",
                }}
              >
                <label style={{ fontWeight: "normal", cursor: "pointer", fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "0.3rem", margin: 0 }}>
                  <input
                    type="radio"
                    name="role"
                    value="usuario"
                    checked={role === "usuario"}
                    onChange={(e) => {
                      setRole(e.target.value);
                      setError("");
                    }}
                  />
                  Usuario
                </label>
                <label style={{ fontWeight: "normal", cursor: "pointer", fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "0.3rem", margin: 0 }}>
                  <input
                    type="radio"
                    name="role"
                    value="admin"
                    checked={role === "admin"}
                    onChange={(e) => {
                      setRole(e.target.value);
                      setError("");
                    }}
                  />
                  Administrador
                </label>
              </div>
            </div>

            {error && <p role="alert" style={{ color: "#dc2626", fontSize: "0.9rem", marginBottom: "1rem", textAlign: "center" }}>{error}</p>}

            {/* CONTENEDOR DE ACCIONES */}
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "1.5rem" }}>
              <button
                type="submit"
                disabled={!rutValido || !passwordValida || !passwordsCoinciden || !usernameValido || !rolValido || enviando}
                className="button-primary-blue"
              >
                {enviando ? "Creando..." : "Crear cuenta"}
              </button>

              <Link
                to="/"
                className="button-back"
                style={{ textDecoration: "none", textAlign: "center", width: "100%", boxSizing: "border-box", display: "block" }}
              >
                Volver al dashboard
              </Link>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}

export default Register;