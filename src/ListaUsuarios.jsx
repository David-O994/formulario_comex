import { useState, useEffect } from "react";
import { Link } from "react-router-dom";

function ListaUsuarios({ user, token, onLogout }) {
  const [usuarios, setUsuarios] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  useEffect(() => {
    if (!user || !token || user.role !== "admin") {
      return;
    }

    let cancelado = false;

    const cargarUsuarios = async () => {
      setLoadingUsers(true);

      try {
        const res = await fetch("http://localhost:3000/api/auth/admin/usuarios", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await res.json();

        if (res.status === 401) {
          onLogout();
          alert("Tu sesión ha expirado. Inicia sesión nuevamente.");
          window.location.href = "/login";
          return;
        }

        if (!res.ok) {
          throw new Error(data.error || "No se pudieron cargar los datos.");
        }

        if (!cancelado) {
          setUsuarios(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        if (!cancelado) {
          console.error("Error cargando datos:", error);
          alert(error.message || "No se pudieron cargar los datos.");
        }
      } finally {
        if (!cancelado) {
          setLoadingUsers(false);
        }
      }
    };

    cargarUsuarios();

    return () => {
      cancelado = true;
    };
  }, [user, token, onLogout]);

  return (
    <section className="form-container" style={{ width: "100%", maxWidth: "850px", padding: 0, overflow: "hidden" }}>
      <div className="form-card-header" style={{ margin: 0, borderRadius: 0 }}>
        <h2>Listado de usuarios</h2>
        <p className="step-description">Visualiza y administra los usuarios registrados en el sistema.</p>
      </div>

      <div style={{ padding: "30px" }}>
        {loadingUsers && <p style={{ textAlign: "center", padding: "1rem" }}>Cargando usuarios...</p>}

        {!loadingUsers && usuarios.length === 0 && (
          <p style={{ textAlign: "center", padding: "1rem" }}>No hay usuarios para mostrar.</p>
        )}

        {!loadingUsers && usuarios.length > 0 && (
          <div className="table-container" style={{ overflowX: "auto", marginBottom: "1.5rem" }}>
            <table className="custom-table" border="1" cellPadding="8" cellSpacing="0" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nombre</th>
                  <th>Rol</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u._id}>
                    <td><code>{u._id}</code></td>
                    <td>{u.username}</td>
                    <td>{u.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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