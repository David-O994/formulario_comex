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
    };
    return mapaRoles[rol] || rol.charAt(0).toUpperCase() + rol.slice(1);
}

function ListaUsuarios({ user }) {
    const [usuarios, setUsuarios] = useState([]);
    const [loadingUsers, setLoadingUsers] = useState(false);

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
        </section>
    );
}

export default ListaUsuarios;