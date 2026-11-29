import { useState, useEffect } from "react";
import { Link } from "react-router-dom";

const cargarImagen = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });

function HistorialCotizaciones({ user, token, onLogout, forcedView }) {
  const [dataList, setDataList] = useState([]);
  const [loadingData, setLoadingData] = useState(false);
  const [exportandoId, setExportandoId] = useState(null);

  const esAdmin = user?.role === "admin";
  const esHistorialGlobalAdmin = esAdmin && forcedView === "historial";

  const exportarCotizacionPDF = async (cotizacion) => {
    if (!cotizacion) return;

    const cotizacionId = cotizacion._id ?? "sin-id";
    setExportandoId(cotizacionId);

    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);

      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const fechaInforme = new Date().toLocaleString("es-CL");
      const incluirUsuario = esHistorialGlobalAdmin;

      const nombreUsuario =
        cotizacion.userId?.username ||
        (!incluirUsuario ? user?.username : null) ||
        "usuario";

      const columnas = [
        "Fecha",
        "Usuario",
        "Origen",
        "Destino",
        "Tránsito",
        "Peso (t)",
        "Contenedores",
        "Tarifa est. (USD)",
        "Valor carga",
        "Precio estimado",
        "Descripción",
      ];

      const tarifa = cotizacion.tarifas
        ? `$${cotizacion.tarifas.min?.toLocaleString("es-CL")} - $${cotizacion.tarifas.max?.toLocaleString("es-CL")}`
        : cotizacion.cost
          ? `$${cotizacion.cost.toLocaleString("es-CL")}`
          : "—";

      const precio =
        cotizacion.precioCLP?.min !== undefined && cotizacion.precioCLP?.max !== undefined
          ? `$${Math.round(cotizacion.precioCLP.min).toLocaleString("es-CL")} - $${Math.round(cotizacion.precioCLP.max).toLocaleString("es-CL")} CLP`
          : cotizacion.precio?.min !== undefined && cotizacion.precio?.max !== undefined
            ? `$${Math.round(cotizacion.precio.min).toLocaleString("en-US")} - $${Math.round(cotizacion.precio.max).toLocaleString("en-US")} USD`
            : "—";

      const filas = [
        [
          cotizacion.createdAt
            ? new Date(cotizacion.createdAt).toLocaleDateString("es-CL")
            : "—",
          nombreUsuario,
          cotizacion.origen ?? "—",
          cotizacion.destino ?? "—",
          cotizacion.transito
            ? `${cotizacion.transito.minDias} - ${cotizacion.transito.maxDias} días`
            : cotizacion.days !== undefined
              ? `${cotizacion.days} días`
              : "—",
          cotizacion.weight !== undefined ? `${cotizacion.weight} t` : "—",
          cotizacion.contenedores ?? "—",
          tarifa,
          cotizacion.valorCarga
            ? `$${cotizacion.valorCarga.toLocaleString("es-CL")}`
            : "—",
          precio,
          cotizacion.description ?? "—",
        ],
      ];

      let cursorY = 14;

      try {
        const logo = await cargarImagen("/cintac_logo.png");
        const anchoLogo = 34;
        const altoLogo =
          logo.naturalWidth && logo.naturalHeight
            ? (logo.naturalHeight / logo.naturalWidth) * anchoLogo
            : 10;

        pdf.addImage(logo, "PNG", 14, cursorY, anchoLogo, altoLogo);
        cursorY += altoLogo + 6;
      } catch (imgError) {
        console.warn("No se pudo cargar el logo para el PDF:", imgError);
      }

      pdf.setFontSize(16);
      pdf.text("Informe de cotización", 14, cursorY);

      cursorY += 6;
      pdf.setFontSize(9);
      pdf.text(`Generado: ${fechaInforme}`, 14, cursorY);

      autoTable(pdf, {
        head: [columnas],
        body: filas,
        startY: cursorY + 5,
        theme: "grid",
        styles: {
          fontSize: 7,
          cellPadding: 2,
          overflow: "linebreak",
        },
        headStyles: {
          fillColor: [0, 74, 146],
          textColor: [255, 255, 255],
        },
        bodyStyles: {
          textColor: [0, 0, 0],
        },
        columnStyles: { [columnas.length - 1]: { cellWidth: 48 } },
        didDrawPage: ({ pageNumber }) => {
          pdf.setFontSize(8);
          pdf.text(
            `Página ${pageNumber}`,
            pdf.internal.pageSize.getWidth() - 14,
            pdf.internal.pageSize.getHeight() - 7,
            { align: "right" }
          );
        },
      });

      const ahora = new Date();
      const pad2 = (n) => String(n).padStart(2, "0");
      const dia = pad2(ahora.getDate());
      const mes = pad2(ahora.getMonth() + 1);
      const anio = ahora.getFullYear();
      const horaMinSeg = `${pad2(ahora.getHours())}${pad2(ahora.getMinutes())}${pad2(ahora.getSeconds())}`;
      const usuarioSanitizado = String(nombreUsuario).trim().replace(/[^a-zA-Z0-9_-]/g, "_");

      pdf.save(`informe-cotizacion-${usuarioSanitizado}-${dia}-${mes}-${anio}-${horaMinSeg}.pdf`);
    } catch (error) {
      console.error("Error al generar el informe PDF:", error);
      alert("No se pudo generar el informe PDF. Inténtalo nuevamente.");
    } finally {
      setExportandoId(null);
    }
  };

  useEffect(() => {
    const esVistaAdminHistorial = user?.role === "admin" && forcedView === "historial";
    const esVistaMisCotizaciones =
      (user?.role === "usuario" || user?.role === "admin") && forcedView === "mis-cotizaciones";

    if (!user || !token || (!esVistaAdminHistorial && !esVistaMisCotizaciones)) {
      return;
    }

    let cancelado = false;

    const cargarDatos = async () => {
      setLoadingData(true);

      try {
        const endpoint = esVistaAdminHistorial
          ? "http://localhost:3000/api/quotations/admin/all"
          : "http://localhost:3000/api/quotations/mis-cotizaciones";

        const res = await fetch(endpoint, {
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
          setDataList(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        if (!cancelado) {
          console.error("Error cargando datos:", error);
          alert(error.message || "No se pudieron cargar los datos.");
        }
      } finally {
        if (!cancelado) {
          setLoadingData(false);
        }
      }
    };

    cargarDatos();

    return () => {
      cancelado = true;
    };
  }, [user, token, forcedView, onLogout]);

  return (
    <section className="form-container" style={{ width: "100%", maxWidth: "1100px", padding: 0, overflow: "hidden" }}>
      <div className="form-card-header" style={{ margin: 0, borderRadius: 0 }}>
        <h2>{esHistorialGlobalAdmin ? "Historial de cotizaciones" : "Mi historial de cotizaciones"}</h2>
        <p className="step-description">Revisa el registro detallado de las cotizaciones realizadas en el sistema.</p>
      </div>

      <div style={{ padding: "30px" }}>
        {loadingData && <p style={{ textAlign: "center", padding: "1rem" }}>Cargando cotizaciones...</p>}

        {!loadingData && dataList.length === 0 && (
          <p style={{ textAlign: "center", padding: "1rem" }}>No hay cotizaciones para mostrar.</p>
        )}

        {!loadingData && dataList.length > 0 && (
          <div className="table-container" style={{ overflowX: "auto", marginBottom: "1.5rem" }}>
            <table className="custom-table" border="1" cellPadding="8" cellSpacing="0" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr>
                  <th>Origen</th>
                  <th>Destino</th>
                  <th>Tránsito</th>
                  <th>Peso</th>
                  <th>Contenedores</th>
                  <th>Tarifa (USD)</th>
                  <th>Valor Carga</th>
                  <th>Descripción</th>
                  <th>Precio (CLP)</th>
                  <th>Fecha</th>
                  {esHistorialGlobalAdmin && <th>Usuario</th>}
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {dataList.map((q) => {
                  const cotizacionId = q._id ?? "sin-id";
                  const estaExportandoFila = exportandoId === cotizacionId;

                  return (
                    <tr key={cotizacionId}>
                      <td>{q.origen}</td>
                      <td>{q.destino}</td>
                      <td>
                        {q.transito
                          ? `${q.transito.minDias} - ${q.transito.maxDias} días`
                          : q.days !== undefined
                            ? `${q.days} días`
                            : "—"}
                      </td>
                      <td>{q.weight} t</td>
                      <td>{q.contenedores ?? "—"}</td>
                      <td>
                        {q.tarifas
                          ? `$${q.tarifas.min?.toLocaleString()} - $${q.tarifas.max?.toLocaleString()}`
                          : q.cost
                            ? `$${q.cost.toLocaleString()}`
                            : "—"}
                      </td>
                      <td>{q.valorCarga ? `$${q.valorCarga.toLocaleString()}` : "—"}</td>
                      <td>{q.description}</td>
                      <td>
                        {q.precioCLP && q.precioCLP.min !== undefined && q.precioCLP.max !== undefined
                          ? q.precioCLP.min === q.precioCLP.max
                            ? `$${Math.round(q.precioCLP.min).toLocaleString("es-CL")}`
                            : `$${Math.round(q.precioCLP.min).toLocaleString("es-CL")} - $${Math.round(q.precioCLP.max).toLocaleString("es-CL")}`
                          : "—"}
                      </td>
                      <td>
                        {q.createdAt
                          ? new Date(q.createdAt).toLocaleDateString("es-CL")
                          : "—"}
                      </td>
                      {esHistorialGlobalAdmin && <td>{q.userId?.username ?? "—"}</td>}
                      <td>
                        <button
                          type="button"
                          className="button-export-pdf"
                          onClick={() => exportarCotizacionPDF(q)}
                          disabled={estaExportandoFila}
                          style={{ whiteSpace: "nowrap", padding: "6px 12px", fontSize: "0.8rem" }}
                        >
                          {estaExportandoFila ? "Generando PDF..." : "Exportar a PDF"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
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

export default HistorialCotizaciones;