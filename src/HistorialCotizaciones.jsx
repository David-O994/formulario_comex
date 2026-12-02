import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "./utils/apiFetch";

const LIMIT_POR_PAGINA = 50;

const formatearMilesPunto = (valor) => {
  if (valor === undefined || valor === null || valor === "") return "—";
  const num = Number(valor);
  if (!Number.isFinite(num)) return "—";
  return `$${num.toLocaleString("es-CL")}`;
};

const formatearDescripcion = (texto = "") => {
  const limpio = String(texto ?? "");
  if (!limpio) return "—";
  if (limpio.length >= 50) {
    return `${limpio.slice(0, 50)}...`;
  }
  return limpio;
};

const cargarImagen = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });

function HistorialCotizaciones({ user, forcedView }) {
  const [dataList, setDataList] = useState([]);
  const [loadingData, setLoadingData] = useState(false);
  const [exportandoId, setExportandoId] = useState(null);

  // Inputs del formulario de filtros
  const [referenciaInput, setReferenciaInput] = useState("");
  const [fechaDesdeInput, setFechaDesdeInput] = useState("");
  const [fechaHastaInput, setFechaHastaInput] = useState("");

  // Filtros y paginación activos
  const [filtrosActivos, setFiltrosActivos] = useState({
    referencia: "",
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

  const esAdmin = user?.role === "admin";
  const esHistorialGlobalAdmin = esAdmin && forcedView === "historial";

  const exportarCotizacionPDF = async (cotizacion) => {
    if (!cotizacion) return;

    const cotizacionId = cotizacion._id ?? "sin-id";
    setExportandoId(cotizacionId);

    try {
      const { jsPDF } = await import("jspdf");

      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const marginX = 14;
      const maxTextWidth = pageWidth - marginX * 2 - 8;

      const ahora = new Date();
      const fechaInforme = ahora.toLocaleString("es-CL", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });

      const incluirUsuario = esHistorialGlobalAdmin;
      const nombreUsuario =
        cotizacion.userId?.username ||
        (!incluirUsuario ? user?.username : null) ||
        "usuario";

      const esImportacion = cotizacion.tipoOperacion === "Importacion";
      const baseCarga =
        (Number(cotizacion.valorCarga) > 0 ? Number(cotizacion.valorCarga) : 0) +
        (Number(cotizacion.costosVarios) > 0 ? Number(cotizacion.costosVarios) : 0);
      const aplicaTributos = esImportacion && baseCarga > 0;

      const textoArancel = aplicaTributos
        ? cotizacion.tasaArancel === 0
          ? "0%"
          : "6%"
        : "No aplica";

      const textoIva = aplicaTributos ? "19%" : "No aplica";

      const textoTarifa = cotizacion.tarifas
        ? `${formatearMilesPunto(cotizacion.tarifas.min)} - ${formatearMilesPunto(cotizacion.tarifas.max)}`
        : cotizacion.cost !== undefined && cotizacion.cost !== null
          ? formatearMilesPunto(cotizacion.cost)
          : "—";

      const textoTransito = cotizacion.transito
        ? `${cotizacion.transito.minDias} - ${cotizacion.transito.maxDias} días`
        : cotizacion.days !== undefined
          ? `${cotizacion.days} días`
          : "—";

      const textoTasaDolar =
        cotizacion.tasaDolar !== undefined && cotizacion.tasaDolar !== null
          ? formatearMilesPunto(cotizacion.tasaDolar)
          : "—";

      const textoPrecioFinal =
        cotizacion.precioCLP?.min !== undefined && cotizacion.precioCLP?.max !== undefined
          ? `${formatearMilesPunto(Math.round(cotizacion.precioCLP.min))} - ${formatearMilesPunto(Math.round(cotizacion.precioCLP.max))} CLP`
          : cotizacion.precio?.min !== undefined && cotizacion.precio?.max !== undefined
            ? `${formatearMilesPunto(Math.round(cotizacion.precio.min))} - ${formatearMilesPunto(Math.round(cotizacion.precio.max))} USD`
            : "—";

      const secciones = [
        {
          titulo: "Creación",
          items: [
            {
              label: "ID",
              value: cotizacion.numeroReferencia ?? "-",
            },
            {
              label: "Fecha de creación",
              value: cotizacion.createdAt
                ? new Date(cotizacion.createdAt).toLocaleString("es-CL")
                : "—",
            },
            {
              label: "Creada por",
              value: nombreUsuario,
            },
          ],
        },
        {
          titulo: "Ruta",
          items: [
            {
              label: "Tipo",
              value: cotizacion.tipoOperacion ?? "—",
            },
            {
              label: "Origen",
              value: cotizacion.origen ?? "—",
            },
            {
              label: "Destino",
              value: cotizacion.destino ?? "—",
            },
            {
              label: "Tarifa",
              value: textoTarifa,
            },
            {
              label: "Días en tránsito",
              value: textoTransito,
            },
          ],
        },
        {
          titulo: "Parámetros",
          items: [
            {
              label: "Peso",
              value: cotizacion.weight !== undefined ? `${cotizacion.weight} toneladas` : "—",
            },
            {
              label: "N° de contenedores",
              value: cotizacion.contenedores !== undefined ? String(cotizacion.contenedores) : "—",
            },
            {
              label: "Valor de la carga",
              value: formatearMilesPunto(cotizacion.valorCarga),
            },
            {
              label: "Costos varios",
              value: formatearMilesPunto(cotizacion.costosVarios),
            },
            {
              label: "Descripción",
              value: cotizacion.description ?? "—",
            },
            {
              label: "Arancel",
              value: textoArancel,
            },
            {
              label: "IVA",
              value: textoIva,
            },
            {
              label: "Tasa del dólar",
              value: textoTasaDolar,
            },
            {
              label: "Precio final",
              value: textoPrecioFinal,
            },
          ],
        },
      ];

      let cursorY = 14;

      try {
        const logo = await cargarImagen("/cintac_logo.png");
        const anchoLogo = 34;
        const altoLogo =
          logo.naturalWidth && logo.naturalHeight
            ? (logo.naturalHeight / logo.naturalWidth) * anchoLogo
            : 10;

        pdf.addImage(logo, "PNG", marginX, cursorY, anchoLogo, altoLogo);
        cursorY += altoLogo + 6;
      } catch (imgError) {
        console.warn("No se pudo cargar el logo para el PDF:", imgError);
      }

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(16);
      pdf.setTextColor(0, 0, 0);
      pdf.text("Informe de cotización", marginX, cursorY);

      cursorY += 6;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.text(`Generado: ${fechaInforme}`, marginX, cursorY);

      cursorY += 9;

      secciones.forEach((seccion, idxSeccion) => {
        if (cursorY + 12 > pageHeight - 16) {
          pdf.addPage();
          cursorY = 16;
        }

        if (idxSeccion > 0) {
          cursorY += 3;
        }

        // Mismo estilo de título que "Informe de cotización"
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(16);
        pdf.setTextColor(0, 0, 0);
        pdf.text(seccion.titulo, marginX, cursorY);

        cursorY += 7;
        pdf.setFontSize(10);

        seccion.items.forEach((item, index) => {
          const prefijo = `${index + 1}. ${item.label}: `;
          const textoCompleto = `${prefijo}${item.value}`;
          const lineas = pdf.splitTextToSize(textoCompleto, maxTextWidth);
          const alturaBloque = lineas.length * 5.2 + 2.2;

          if (cursorY + alturaBloque > pageHeight - 16) {
            pdf.addPage();
            cursorY = 16;
          }

          pdf.setFont("helvetica", "bold");
          pdf.text(prefijo, marginX, cursorY);

          const anchoPrefijo = pdf.getTextWidth(prefijo);
          const restoValor = String(item.value);

          if (marginX + anchoPrefijo + pdf.getTextWidth(restoValor) <= pageWidth - marginX) {
            pdf.setFont("helvetica", "normal");
            pdf.text(restoValor, marginX + anchoPrefijo, cursorY);
            cursorY += 6.2;
          } else {
            pdf.setFont("helvetica", "normal");
            const lineasValor = pdf.splitTextToSize(restoValor, maxTextWidth);
            lineasValor.forEach((linea, idxLinea) => {
              if (cursorY > pageHeight - 16) {
                pdf.addPage();
                cursorY = 16;
              }
              pdf.text(linea, idxLinea === 0 ? marginX + anchoPrefijo : marginX + 4, cursorY);
              cursorY += 5.4;
            });
            cursorY += 1.2;
          }
        });
      });

      const totalPaginas = pdf.internal.getNumberOfPages();
      for (let p = 1; p <= totalPaginas; p += 1) {
        pdf.setPage(p);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.text(
          `Página ${p} de ${totalPaginas}`,
          pageWidth - marginX,
          pageHeight - 8,
          { align: "right" }
        );
      }

      const pad2 = (n) => String(n).padStart(2, "0");
      const dia = pad2(ahora.getDate());
      const mes = pad2(ahora.getMonth() + 1);
      const anio = ahora.getFullYear();
      const horaMinSeg = `${pad2(ahora.getHours())}${pad2(ahora.getMinutes())}${pad2(ahora.getSeconds())}`;
      const usuarioSanitizado = String(nombreUsuario).trim().replace(/[^a-zA-Z0-9_-]/g, "_");
      const refSuffix = cotizacion.numeroReferencia ? `-ref-${cotizacion.numeroReferencia}` : "";

      pdf.save(`informe-cotizacion${refSuffix}-${usuarioSanitizado}-${dia}-${mes}-${anio}-${horaMinSeg}.pdf`);
    } catch (error) {
      console.error("Error al generar el informe PDF:", error);
      alert("No se pudo generar el informe PDF. Inténtalo nuevamente.");
    } finally {
      setExportandoId(null);
    }
  };

  // Reiniciar filtros y página cuando cambia el modo de vista
  useEffect(() => {
    setReferenciaInput("");
    setFechaDesdeInput("");
    setFechaHastaInput("");
    setFiltrosActivos({ referencia: "", fechaDesde: "", fechaHasta: "" });
    setPaginaActual(1);
  }, [forcedView]);

  const cargarDatos = useCallback(async (signal) => {
    const esVistaAdminHistorial = user?.role === "admin" && forcedView === "historial";
    const esVistaMisCotizaciones =
      (user?.role === "usuario" || user?.role === "admin") && forcedView === "mis-cotizaciones";

    if (!user || (!esVistaAdminHistorial && !esVistaMisCotizaciones)) {
      return;
    }

    setLoadingData(true);

    try {
      const baseEndpoint = esVistaAdminHistorial
        ? "http://localhost:3000/api/quotations/admin/all"
        : "http://localhost:3000/api/quotations/mis-cotizaciones";

      const params = new URLSearchParams();
      params.set("page", String(paginaActual));
      params.set("limit", String(LIMIT_POR_PAGINA));

      if (filtrosActivos.referencia.trim()) {
        params.set("referencia", filtrosActivos.referencia.trim());
      }
      if (filtrosActivos.fechaDesde) {
        params.set("fechaDesde", filtrosActivos.fechaDesde);
      }
      if (filtrosActivos.fechaHasta) {
        params.set("fechaHasta", filtrosActivos.fechaHasta);
      }

      const res = await apiFetch(`${baseEndpoint}?${params.toString()}`);

      if (res.status === 401 || signal?.aborted) {
        return;
      }

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "No se pudieron cargar los datos.");
      }

      if (!signal?.aborted) {
        const lista = Array.isArray(data) ? data : Array.isArray(data.items) ? data.items : [];
        setDataList(lista);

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
        setLoadingData(false);
      }
    }
  }, [user, forcedView, paginaActual, filtrosActivos]);

  useEffect(() => {
    const controller = new AbortController();
    cargarDatos(controller.signal);

    return () => {
      controller.abort();
    };
  }, [cargarDatos]);

  const handleBuscar = (e) => {
    e.preventDefault();
    setPaginaActual(1);
    setFiltrosActivos({
      referencia: referenciaInput.trim(),
      fechaDesde: fechaDesdeInput,
      fechaHasta: fechaHastaInput,
    });
  };

  const handleLimpiarFiltros = () => {
    setReferenciaInput("");
    setFechaDesdeInput("");
    setFechaHastaInput("");
    setPaginaActual(1);
    setFiltrosActivos({
      referencia: "",
      fechaDesde: "",
      fechaHasta: "",
    });
  };

  const hayFiltrosActivos =
    Boolean(filtrosActivos.referencia) ||
    Boolean(filtrosActivos.fechaDesde) ||
    Boolean(filtrosActivos.fechaHasta);

  return (
    <section className="form-container" style={{ width: "100%", maxWidth: "1150px", padding: 0, overflow: "hidden" }}>
      <div className="form-card-header" style={{ margin: 0, borderRadius: 0 }}>
        <h2>{esHistorialGlobalAdmin ? "Historial de cotizaciones" : "Mi historial de cotizaciones"}</h2>
        <p className="step-description">Revisa el registro detallado de las cotizaciones realizadas en el sistema.</p>
      </div>

      <div style={{ padding: "30px" }}>
        {/* BARRA DE BÚSQUEDA POR REFERENCIA Y FECHA */}
        <h3 style={{ fontSize: '1.2rem', marginBottom: '1rem', color: '#fa8a0e' }}>Filtros de búsqueda</h3>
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
            <label htmlFor="filtro-referencia" style={{ fontSize: "0.85rem", fontWeight: "600", marginBottom: "0.35rem", textAlign: "left" }}>
              N° Referencia
            </label>
            <input
              id="filtro-referencia"
              type="number"
              min="1"
              step="1"
              placeholder="Ej: 102"
              value={referenciaInput}
              onChange={(e) => setReferenciaInput(e.target.value)}
            />

            <div style={{ display: "flex", justifyContent: "flex-start", gap: "0.5rem", marginTop: "0.6rem" }}>
              <button
                type="submit"
                className="button-primary-blue"
                disabled={loadingData}
                style={{ padding: "0.5rem 0.9rem", fontSize: "0.88rem", width: "50%" }}
              >
                Buscar
              </button>

              <button
                type="button"
                onClick={handleLimpiarFiltros}
                disabled={loadingData}
                style={{
                  padding: "0.5rem 0.9rem",
                  fontSize: "0.88rem",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: "#ffffff",
                  color: "#000000",
                  cursor: "pointer",
                  fontWeight: "600",
                  width: "50%"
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

        {loadingData && <p style={{ textAlign: "center", padding: "1rem" }}>Cargando cotizaciones...</p>}

        {!loadingData && dataList.length === 0 && (
          <p style={{ textAlign: "center", padding: "1rem", color: "#000000" }}>
            {hayFiltrosActivos
              ? "No se encontraron cotizaciones con los filtros seleccionados."
              : "No hay cotizaciones para mostrar."}
          </p>
        )}

        {!loadingData && dataList.length > 0 && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", fontSize: "0.85rem", color: "#000000", flexWrap: "wrap", gap: "0.5rem" }}>
              <span>
                Mostrando <strong>{dataList.length}</strong> de <strong>{pagination.total}</strong> cotizaciones ({LIMIT_POR_PAGINA} por página)
              </span>
              <span>
                Página <strong>{pagination.page}</strong> de <strong>{pagination.totalPages}</strong>
              </span>
            </div>

            <div className="table-container" style={{ overflowX: "auto", marginBottom: "1.25rem" }}>
              <table className="custom-table" border="1" cellPadding="8" cellSpacing="0" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Origen</th>
                    <th>Destino</th>
                    <th>Tránsito</th>
                    <th>Peso</th>
                    <th>Contenedores</th>
                    <th>Tarifa (USD)</th>
                    <th>Valor Carga</th>
                    <th>Costos varios</th>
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
                        <td><strong>{q.numeroReferencia ? `${q.numeroReferencia}` : "—"}</strong></td>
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
                            ? `${formatearMilesPunto(q.tarifas.min)} - ${formatearMilesPunto(q.tarifas.max)}`
                            : q.cost !== undefined && q.cost !== null
                              ? formatearMilesPunto(q.cost)
                              : "—"}
                        </td>
                        <td>{formatearMilesPunto(q.valorCarga)}</td>
                        <td>{formatearMilesPunto(q.costosVarios)}</td>
                        <td title={q.description || ""}>{formatearDescripcion(q.description)}</td>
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

            {/* CONTROLES DE PAGINACIÓN (50 POR PÁGINA) */}
            {pagination.totalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "1rem", marginTop: "1rem" }}>
                <button
                  type="button"
                  onClick={() => setPaginaActual((prev) => Math.max(prev - 1, 1))}
                  disabled={pagination.page <= 1 || loadingData}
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
                  disabled={pagination.page >= pagination.totalPages || loadingData}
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

export default HistorialCotizaciones;