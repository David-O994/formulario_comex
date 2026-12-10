import { Link } from "react-router-dom";
import {
  LogIn,
  UserPlus,
  FilePlus2,
  FileSpreadsheet,
  Users,
  ClipboardList,
  History,
} from "lucide-react";
import HistorialCotizaciones from "./HistorialCotizaciones";
import ListaUsuarios from "./ListaUsuarios";
import "./MainApp.css";

function MainApp({ user, token, onLogout, forcedView }) {
  const esAdmin = user?.role === "admin";
  const esUsuario = Boolean(user && user.role === "usuario");
  const estaAutenticado = Boolean(user);
  const esVistaListaUsuarios = forcedView === "lista-usuarios" && esAdmin;
  const esVistaHistorial =
    (forcedView === "historial" && esAdmin) ||
    (forcedView === "mis-cotizaciones" && (esUsuario || esAdmin));

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        {/* Navegación y opciones del menú */}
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
          <Link to="/" style={{ textDecoration: "none" }}>
            Inicio
          </Link>

          {/* Opciones para USUARIO ESTÁNDAR */}
          {estaAutenticado && user?.role !== "admin" && (
            <>
              <span>|</span>
              <Link to="/cotizaciones/crear" style={{ textDecoration: "none" }}>
                Cotizar
              </Link>
              <span>|</span>
              <Link to="/mis-cotizaciones" style={{ textDecoration: "none" }}>
                Historial cotizaciones
              </Link>
            </>
          )}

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

        {/* Acciones de sesión de usuario */}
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

      <div className="dashboard-main-wrapper">
        <main
          className="dashboard-content"
          style={
            esVistaListaUsuarios || esVistaHistorial
              ? { background: "transparent", boxShadow: "none", border: "none", padding: 0, display: "flex", justifyContent: "center" }
              : {}
          }
        >
          {/* VISTA DE LISTADO DE USUARIOS (Solo Admin) */}
          {esVistaListaUsuarios ? (
            <ListaUsuarios
              user={user}
              onLogout={onLogout}
            />
          ) : esVistaHistorial ? (
            /* VISTA DE HISTORIAL (Admin o Usuario según corresponda) */
            <HistorialCotizaciones
              user={user}
              onLogout={onLogout}
              forcedView={forcedView}
            />
          ) : (
            /* VISTA NORMAL DE LAS TARJETAS DEL DASHBOARD (INICIO) */
            <>
              <section className="dashboard-intro">
                <p className="dashboard-eyebrow">PANEL PRINCIPAL</p>

                <h1>
                  {estaAutenticado
                    ? `Bienvenido, ${user.username}`
                    : "Bienvenido"}
                </h1>

                <p style={{ color: "#000000" }}>
                  {esAdmin
                    ? "Administra los usuarios y consulta las cotizaciones."
                    : esUsuario
                      ? "Gestiona tus envíos y crea nuevas cotizaciones."
                      : "Inicia sesión para acceder a las opciones disponibles."}
                </p>
              </section>

              <section
                className="dashboard-cards"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  maxWidth: "1050px",
                  margin: "0 auto",
                  gap: "1.5rem",
                }}
              >
                {!estaAutenticado && (
                  <Link to="/login" className="dashboard-card" style={{ textDecoration: "none" }}>
                    <span className="dashboard-card-icon">
                      <LogIn size={24} aria-hidden="true" />
                    </span>
                    <h2>Iniciar sesión</h2>
                    <p style={{ color: "#000000" }}>Accede a tu cuenta para continuar.</p>
                    <span className="dashboard-card-link">
                      Ingresar →
                    </span>
                  </Link>
                )}

                {esAdmin && (
                  <>
                    {/* FILA 1: Crear usuario | Crear cotización | Módulo Cotizador */}
                    <Link to="/admin/crear-usuario" className="dashboard-card" style={{ textDecoration: "none" }}>
                      <span className="dashboard-card-icon">
                        <UserPlus size={24} aria-hidden="true" />
                      </span>
                      <h2>Crear usuario</h2>
                      <p style={{ color: "#000000" }}>Registra una nueva cuenta de usuario.</p>
                      <span className="dashboard-card-link">
                        Crear usuario →
                      </span>
                    </Link>

                    <Link to="/cotizaciones/crear" className="dashboard-card" style={{ textDecoration: "none" }}>
                      <span className="dashboard-card-icon">
                        <FilePlus2 size={24} aria-hidden="true" />
                      </span>
                      <h2>Crear cotización</h2>
                      <p style={{ color: "#000000" }}>Completa los datos de tu próxima cotización.</p>
                      <span className="dashboard-card-link">
                        Crear cotización →
                      </span>
                    </Link>

                    <Link to="/cotizador" className="dashboard-card" style={{ textDecoration: "none" }}>
                      <span className="dashboard-card-icon">
                        <FileSpreadsheet size={24} aria-hidden="true" />
                      </span>
                      <h2>Plantilla Excel</h2>
                      <p style={{ color: "#000000" }}>Maneja los parámetros del cotizador.</p>
                      <span className="dashboard-card-link">
                        Ir al cotizador →
                      </span>
                    </Link>

                    {/* FILA 2: Listado de usuarios | Mis cotizaciones | Historial de cotizaciones */}
                    <Link to="/admin/lista-usuarios" className="dashboard-card" style={{ textDecoration: "none" }}>
                      <span className="dashboard-card-icon">
                        <Users size={24} aria-hidden="true" />
                      </span>
                      <h2>Listado de usuarios</h2>
                      <p style={{ color: "#000000" }}>Consulta los usuarios registrados en el sistema.</p>
                      <span className="dashboard-card-link">
                        Ver usuarios →
                      </span>
                    </Link>

                    <Link to="/mis-cotizaciones" className="dashboard-card" style={{ textDecoration: "none" }}>
                      <span className="dashboard-card-icon">
                        <ClipboardList size={24} aria-hidden="true" />
                      </span>
                      <h2>Mis cotizaciones</h2>
                      <p style={{ color: "#000000" }}>Revisa el historial de tus cotizaciones.</p>
                      <span className="dashboard-card-link">
                        Ver mi historial →
                      </span>
                    </Link>

                    <Link to="/admin/historial" className="dashboard-card" style={{ textDecoration: "none" }}>
                      <span className="dashboard-card-icon">
                        <History size={24} aria-hidden="true" />
                      </span>
                      <h2>Historial de cotizaciones</h2>
                      <p style={{ color: "#000000" }}>Consulta las cotizaciones disponibles.</p>
                      <span className="dashboard-card-link">
                        Ver historial →
                      </span>
                    </Link>
                  </>
                )}

                {esUsuario && (
                  <>
                    <Link to="/cotizaciones/crear" className="dashboard-card" style={{ textDecoration: "none" }}>
                      <span className="dashboard-card-icon">
                        <FilePlus2 size={24} aria-hidden="true" />
                      </span>
                      <h2>Crear cotización</h2>
                      <p style={{ color: "#000000" }}>Completa los datos de tu próximo envío.</p>
                      <span className="dashboard-card-link">
                        Crear cotización →
                      </span>
                    </Link>

                    <Link to="/mis-cotizaciones" className="dashboard-card" style={{ textDecoration: "none" }}>
                      <span className="dashboard-card-icon">
                        <ClipboardList size={24} aria-hidden="true" />
                      </span>
                      <h2>Mis cotizaciones</h2>
                      <p style={{ color: "#000000" }}>Revisa el historial de tus envíos realizados.</p>
                      <span className="dashboard-card-link">
                        Ver mi historial →
                      </span>
                    </Link>
                  </>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </main>
  );
}

export default MainApp;
