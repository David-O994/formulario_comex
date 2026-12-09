import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "./utils/apiFetch";

const LIMIT_POR_PAGINA = 50;

function renderCreadoPor(creadoPor) {
    if (!creadoPor) {
        return "-";
    }

    if (typeof creadoPor === "object") {
        return creadoPor.username || creadoPor._id || "-";
    }

    return String(creadoPor);
}

function formatearRol(rol) {
    if (!rol) return "-";
    const mapaRoles = {
        admin: "Admin",
        usuario: "Usuario",
        deshabilitado: "Deshabilitado",
    };
    return mapaRoles[rol] || rol.charAt(0).toUpperCase() + rol.slice(1);
}

function ListaUsuarios({ user }) {
    const [usuarios, setUsuarios] = useState([]);
    const [loadingUsers, setLoadingUsers] = useState(false);

    // Estado del modal de privilegios
    const [usuarioEditando, setUsuarioEditando] = useState(null);
    const [rolSeleccionado, setRolSeleccionado] = useState("usuario");
    const [guardandoRol, setGuardandoRol] = useState(false);

    // Inputs del formulario de filtros
    const [rutInput, setRutInput] = useState("");
    const [fechaDesdeInput, setFechaDesdeInput] = useState("");
    const [fechaHastaInput, setFechaHastaInput] = useState("");

    // Filtros y paginación activos
    const [filtrosActivos, setFiltrosActivos] = useState({
        rut: "",
        fechaDesde: "",
        fechaHasta: "",
    });
    const [paginaActual, setPaginaActual] = useState(1);
    const [pagination, setPagination] = useState({
        page: 1,
        limit: LIMIT_POR_PAGINA,
        total: 0,
        totalPages: 1,
    });

    const cargarUsuarios = useCallback(async (signal) => {
        if (!user || user.role !== "admin") {
            return;
        }

        setLoadingUsers(true);

        try {
            const params = new URLSearchParams();
            params.set("page", String(paginaActual));
            params.set("limit", String(LIMIT_POR_PAGINA));

            if (filtrosActivos.rut.trim()) {
                params.set("rut", filtrosActivos.rut.trim());
            }
            if (filtrosActivos.fechaDesde) {
                params.set("fechaDesde", filtrosActivos.fechaDesde);
            }
            if (filtrosActivos.fechaHasta) {
                params.set("fechaHasta", filtrosActivos.fechaHasta);
            }

            const res = await apiFetch(`http://localhost:3000/api/auth/admin/usuarios?${params.toString()}`);

            if (res.status === 401 || signal?.aborted) {
                return;
            }

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || "No se pudieron cargar los datos.");
            }

            if (!signal?.aborted) {
                const lista = Array.isArray(data) ? data : Array.isArray(data.items) ? data.items : [];
                setUsuarios(lista);

                if (data.pagination) {
                    setPagination(data.pagination);
                } else {
                    setPagination({
                        page: paginaActual,
                        limit: LIMIT_POR_PAGINA,
                        total: lista.length,
                        totalPages: 1,
                    });
                }
            }
        } catch (error) {
            if (!signal?.aborted) {
                console.error("Error cargando datos:", error);
                alert(error.message || "No se pudieron cargar los datos.");
            }
        } finally {
            if (!signal?.aborted) {
                setLoadingUsers(false);
            }
        }
    }, [user, paginaActual, filtrosActivos]);

    useEffect(() => {
        const controller = new AbortController();
        cargarUsuarios(controller.signal);

        return () => {
            controller.abort();
        };
    }, [cargarUsuarios]);

    const handleBuscar = (e) => {
        e.preventDefault();
        setPaginaActual(1);
        setFiltrosActivos({
            rut: rutInput.trim(),
            fechaDesde: fechaDesdeInput,
            fechaHasta: fechaHastaInput,
        });
    };

    const handleLimpiarFiltros = () => {
        setRutInput("");
        setFechaDesdeInput("");
        setFechaHastaInput("");
        setPaginaActual(1);
        setFiltrosActivos({
            rut: "",
            fechaDesde: "",
            fechaHasta: "",
        });
    };

    const abrirModalPrivilegios = (usuarioItem) => {
        setUsuarioEditando(usuarioItem);
        setRolSeleccionado(
            ["admin", "usuario", "deshabilitado"].includes(usuarioItem?.role)
                ? usuarioItem.role
                : "usuario"
        );
    };

    const cerrarModalPrivilegios = () => {
        if (guardandoRol) return;
        setUsuarioEditando(null);
    };

    const handleGuardarPrivilegios = async (e) => {
        e.preventDefault();
        if (!usuarioEditando?._id || guardandoRol) return;

        setGuardandoRol(true);

        try {
            const res = await apiFetch(
                `http://localhost:3000/api/auth/admin/usuarios/${usuarioEditando._id}/role`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ role: rolSeleccionado }),
                }
            );

            if (res.status === 401) {
                return;
            }

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || "No se pudieron actualizar los privilegios.");
            }

            setUsuarios((prev) =>
                prev.map((u) =>
                    u._id === usuarioEditando._id
                        ? { ...u, role: data.user?.role ?? rolSeleccionado }
                        : u
                )
            );
            setUsuarioEditando(null);
        } catch (error) {
            console.error("Error guardando privilegios:", error);
            alert(error.message || "No se pudieron actualizar los privilegios.");
        } finally {
            setGuardandoRol(false);
        }
    };

    const hayFiltrosActivos =
        Boolean(filtrosActivos.rut) ||
        Boolean(filtrosActivos.fechaDesde) ||
        Boolean(filtrosActivos.fechaHasta);

    return (
        <section className="form-container" style={{ width: "100%", maxWidth: "950px", padding: 0, overflow: "hidden" }}>
            <div className="form-card-header" style={{ margin: 0, borderRadius: 0 }}>
                <h2>Listado de usuarios</h2>
                <p className="step-description">Visualiza y administra los usuarios registrados en el sistema.</p>
            </div>

            <div style={{ padding: "30px" }}>
                {/* BARRA DE BÚSQUEDA POR RUT Y FECHA */}
                <h3 style={{ fontSize: "1.2rem", marginBottom: "1rem", color: "#fa8a0e" }}>Filtros de búsqueda</h3>
                <form
                    onSubmit={handleBuscar}
                    style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "1rem",
                        alignItems: "flex-start",
                        marginBottom: "1.5rem",
                        padding: "1rem",
                        backgroundColor: "#f8fafc",
                        border: "1px solid #e2e8f0",
                        borderRadius: "8px",
                    }}
                >
                    <div style={{ display: "flex", flexDirection: "column", minWidth: "170px", flex: "1 1 170px" }}>
                        <label htmlFor="filtro-rut" style={{ fontSize: "0.85rem", fontWeight: "600", marginBottom: "0.35rem", textAlign: "left" }}>
                            RUT
                        </label>
                        <input
                            id="filtro-rut"
                            type="text"
                            placeholder="Ej: 12.345.678-9"
                            value={rutInput}
                            onChange={(e) => setRutInput(e.target.value)}
                        />

                        <div style={{ display: "flex", justifyContent: "flex-start", gap: "0.5rem", marginTop: "0.6rem" }}>
                            <button
                                type="submit"
                                className="button-primary-blue"
                                disabled={loadingUsers}
                                style={{ padding: "0.5rem 0.9rem", fontSize: "0.88rem", width: "50%" }}
                            >
                                Buscar
                            </button>

                            <button
                                type="button"
                                onClick={handleLimpiarFiltros}
                                disabled={loadingUsers}
                                style={{
                                    padding: "0.5rem 0.9rem",
                                    fontSize: "0.88rem",
                                    borderRadius: "6px",
                                    border: "1px solid #cbd5e1",
                                    backgroundColor: "#ffffff",
                                    color: "#000000",
                                    cursor: "pointer",
                                    fontWeight: "600",
                                    width: "50%",
                                }}
                            >
                                Limpiar
                            </button>
                        </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", minWidth: "170px", flex: "1 1 170px" }}>
                        <label htmlFor="filtro-fecha-desde" style={{ fontSize: "0.85rem", fontWeight: "600", marginBottom: "0.35rem", textAlign: "left" }}>
                            Desde
                        </label>
                        <input
                            id="filtro-fecha-desde"
                            type="date"
                            value={fechaDesdeInput}
                            onChange={(e) => setFechaDesdeInput(e.target.value)}
                        />
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", minWidth: "170px", flex: "1 1 170px" }}>
                        <label htmlFor="filtro-fecha-hasta" style={{ fontSize: "0.85rem", fontWeight: "600", marginBottom: "0.35rem", textAlign: "left" }}>
                            Hasta
                        </label>
                        <input
                            id="filtro-fecha-hasta"
                            type="date"
                            value={fechaHastaInput}
                            onChange={(e) => setFechaHastaInput(e.target.value)}
                        />
                    </div>
                </form>

                {loadingUsers && <p style={{ textAlign: "center", padding: "1rem" }}>Cargando usuarios...</p>}

                {!loadingUsers && usuarios.length === 0 && (
                    <p style={{ textAlign: "center", padding: "1rem", color: "#000000" }}>
                        {hayFiltrosActivos
                            ? "No se encontraron usuarios con los filtros seleccionados."
                            : "No hay usuarios para mostrar."}
                    </p>
                )}

                {!loadingUsers && usuarios.length > 0 && (
                    <>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", fontSize: "0.85rem", color: "#000000", flexWrap: "wrap", gap: "0.5rem" }}>
                            <span>
                                Mostrando <strong>{usuarios.length}</strong> de <strong>{pagination.total}</strong> usuarios ({LIMIT_POR_PAGINA} por página)
                            </span>
                            <span>
                                Página <strong>{pagination.page}</strong> de <strong>{pagination.totalPages}</strong>
                            </span>
                        </div>

                        <div className="table-container" style={{ overflowX: "auto", marginBottom: "1.25rem" }}>
                            <table className="custom-table" border="1" cellPadding="8" cellSpacing="0" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
                                <thead>
                                    <tr>
                                        <th>RUT</th>
                                        <th>Nombre</th>
                                        <th>Rol</th>
                                        <th>Creado por</th>
                                        <th>Fecha de creación</th>
                                        <th>Privilegios</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {usuarios.map((u) => (
                                        <tr key={u._id}>
                                            <td>{u.rut || "-"}</td>
                                            <td>{u.username}</td>
                                            <td style={{ textAlign: "left" }}>{formatearRol(u.role)}</td>
                                            <td>{renderCreadoPor(u.creadoPor)}</td>
                                            <td>{u.createdAt ? new Date(u.createdAt).toLocaleString() : "-"}</td>
                                            <td>
                                                <button
                                                    type="button"
                                                    onClick={() => abrirModalPrivilegios(u)}
                                                    style={{
                                                        padding: "0.35rem 0.75rem",
                                                        fontSize: "0.82rem",
                                                        borderRadius: "6px",
                                                        border: "1px solid #cbd5e1",
                                                        backgroundColor: "#ffffff",
                                                        color: "#000000",
                                                        cursor: "pointer",
                                                        fontWeight: "600",
                                                    }}
                                                >
                                                    Modificar
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* CONTROLES DE PAGINACIÓN (50 POR PÁGINA) */}
                        {pagination.totalPages > 1 && (
                            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "1rem", marginTop: "1rem" }}>
                                <button
                                    type="button"
                                    onClick={() => setPaginaActual((prev) => Math.max(prev - 1, 1))}
                                    disabled={pagination.page <= 1 || loadingUsers}
                                    style={{
                                        padding: "0.45rem 0.9rem",
                                        borderRadius: "6px",
                                        border: "1px solid #cbd5e1",
                                        backgroundColor: pagination.page <= 1 ? "#f1f5f9" : "#ffffff",
                                        color: "#1e293b",
                                        cursor: pagination.page <= 1 ? "not-allowed" : "pointer",
                                        fontWeight: "600",
                                        fontSize: "0.85rem",
                                    }}
                                >
                                    Anterior
                                </button>

                                <span style={{ fontSize: "0.9rem", color: "#334155" }}>
                                    Página <strong>{pagination.page}</strong> de <strong>{pagination.totalPages}</strong>
                                </span>

                                <button
                                    type="button"
                                    onClick={() => setPaginaActual((prev) => Math.min(prev + 1, pagination.totalPages))}
                                    disabled={pagination.page >= pagination.totalPages || loadingUsers}
                                    style={{
                                        padding: "0.45rem 0.9rem",
                                        borderRadius: "6px",
                                        border: "1px solid #cbd5e1",
                                        backgroundColor: pagination.page >= pagination.totalPages ? "#f1f5f9" : "#ffffff",
                                        color: "#1e293b",
                                        cursor: pagination.page >= pagination.totalPages ? "not-allowed" : "pointer",
                                        fontWeight: "600",
                                        fontSize: "0.85rem",
                                    }}
                                >
                                    Siguiente
                                </button>
                            </div>
                        )}
                    </>
                )}

                <div style={{ marginTop: "2rem" }}>
                    <Link
                        to="/"
                        className="button-back"
                        style={{ textDecoration: "none", textAlign: "center", width: "100%", boxSizing: "border-box", display: "block" }}
                    >
                        Volver al dashboard
                    </Link>
                </div>
            </div>

            {usuarioEditando && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="modal-privilegios-titulo"
                    style={{
                        position: "fixed",
                        inset: 0,
                        backgroundColor: "rgba(15, 23, 42, 0.55)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        zIndex: 999,
                        padding: "1rem",
                    }}
                >
                    <div
                        style={{
                            backgroundColor: "#ffffff",
                            borderRadius: "10px",
                            padding: "1.5rem",
                            width: "100%",
                            maxWidth: "400px",
                            boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
                            border: "1px solid #e2e8f0",
                        }}
                    >
                        <h3 id="modal-privilegios-titulo" style={{ marginTop: 0, marginBottom: "0.5rem", fontSize: "1.1rem", color: "#0f172a" }}>
                            Modificar privilegios
                        </h3>
                        <p style={{ marginTop: 0, marginBottom: "1rem", fontSize: "0.9rem", color: "#334155" }}>
                            Usuario: <strong>{usuarioEditando.username}</strong> ({usuarioEditando.rut || "-"})
                        </p>

                        <form onSubmit={handleGuardarPrivilegios}>
                            <label
                                htmlFor="select-rol-usuario"
                                style={{ display: "block", fontSize: "0.85rem", fontWeight: "600", marginBottom: "0.4rem", color: "#0f172a" }}
                            >
                                Rol
                            </label>
                            <select
                                id="select-rol-usuario"
                                value={rolSeleccionado}
                                onChange={(e) => setRolSeleccionado(e.target.value)}
                                disabled={guardandoRol}
                                style={{
                                    width: "100%",
                                    padding: "0.55rem 0.65rem",
                                    borderRadius: "6px",
                                    border: "1px solid #cbd5e1",
                                    fontSize: "0.9rem",
                                    marginBottom: "1.25rem",
                                    backgroundColor: "#ffffff",
                                    color: "#000000",
                                }}
                            >
                                <option value="admin">Administrador</option>
                                <option value="usuario">Usuario</option>
                                <option value="deshabilitado">Deshabilitado</option>
                            </select>

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button
                                    type="button"
                                    onClick={cerrarModalPrivilegios}
                                    disabled={guardandoRol}
                                    style={{
                                        padding: "0.5rem 0.9rem",
                                        borderRadius: "6px",
                                        border: "1px solid #cbd5e1",
                                        backgroundColor: "#ffffff",
                                        color: "#000000",
                                        cursor: guardandoRol ? "not-allowed" : "pointer",
                                        fontWeight: "600",
                                        fontSize: "0.88rem",
                                    }}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="button-primary-blue"
                                    disabled={guardandoRol}
                                    style={{
                                        padding: "0.5rem 1rem",
                                        fontSize: "0.88rem",
                                        fontWeight: "600",
                                    }}
                                >
                                    {guardandoRol ? "Guardando..." : "Guardar"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </section>
    );
}

export default ListaUsuarios;
