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

const formatearNumeroPunto = (valor) => {
  if (valor === undefined || valor === null || valor === "") return "—";
  const num = Number(valor);
  if (!Number.isFinite(num)) return "—";
  return num.toLocaleString("es-CL");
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
      const contentWidth = pageWidth - marginX * 2;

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
        (typeof cotizacion.userId === "object" && cotizacion.userId?.username) ||
        (!incluirUsuario ? user?.username : null) ||
        (typeof cotizacion.userId === "string" || typeof cotizacion.userId === "number"
          ? String(cotizacion.userId)
          : "usuario");

      const numeroReferenciaTexto =
        cotizacion.numeroReferencia !== undefined && cotizacion.numeroReferencia !== null
          ? String(cotizacion.numeroReferencia)
          : "—";

      const fechaCreacionTexto = cotizacion.createdAt
        ? new Date(cotizacion.createdAt).toLocaleString("es-CL")
        : "—";

      const tipoOperacionTexto = cotizacion.tipoOperacion ?? "—";
      const origenTexto = cotizacion.origen ?? "—";
      const destinoTexto = cotizacion.destino ?? "—";
      const pesoTexto =
        cotizacion.weight !== undefined && cotizacion.weight !== null
          ? formatearNumeroPunto(cotizacion.weight)
          : "—";
      const contenedoresTexto =
        cotizacion.contenedores !== undefined && cotizacion.contenedores !== null
          ? formatearNumeroPunto(cotizacion.contenedores)
          : "—";
      const transitoTexto = cotizacion.transito
        ? `${cotizacion.transito.minDias ?? "—"} - ${cotizacion.transito.maxDias ?? "—"}`
        : "—";

      const tarifaTexto = cotizacion.tarifas
        ? `${formatearMilesPunto(cotizacion.tarifas.min)} - ${formatearMilesPunto(cotizacion.tarifas.max)}`
        : "—";

      const tieneValorCarga =
        cotizacion.valorCarga !== undefined &&
        cotizacion.valorCarga !== null &&
        cotizacion.valorCarga !== "" &&
        Number.isFinite(Number(cotizacion.valorCarga));

      const tieneCostosVarios =
        cotizacion.costosVarios !== undefined &&
        cotizacion.costosVarios !== null &&
        cotizacion.costosVarios !== "" &&
        Number.isFinite(Number(cotizacion.costosVarios));

      const valorCargaNum = tieneValorCarga ? Number(cotizacion.valorCarga) : 0;
      const costosVariosNum = tieneCostosVarios ? Number(cotizacion.costosVarios) : 0;
      const sinCargaNiCostosExtra = !tieneValorCarga && !tieneCostosVarios;

      const valorCargaTexto = formatearMilesPunto(cotizacion.valorCarga);
      const costosVariosTexto = formatearMilesPunto(cotizacion.costosVarios);
      const tasaDolarTexto =
        cotizacion.tasaDolar !== undefined && cotizacion.tasaDolar !== null
          ? formatearNumeroPunto(cotizacion.tasaDolar)
          : "—";

      const esImportacion = cotizacion.tipoOperacion === "Importacion";
      const esExportacion = cotizacion.tipoOperacion === "Exportacion";

      const tieneTasaArancel =
        cotizacion.tasaArancel !== undefined &&
        cotizacion.tasaArancel !== null &&
        cotizacion.tasaArancel !== "" &&
        Number.isFinite(Number(cotizacion.tasaArancel));

      const arancelTexto = esImportacion
        ? tieneTasaArancel
          ? Number(cotizacion.tasaArancel) === 0
            ? "0%"
            : "6%"
          : "—"
        : "—";

      const ivaTexto = esImportacion
        ? tieneValorCarga || tieneCostosVarios
          ? "19%"
          : "—"
        : "—";

            const obtenerPrecioFinalTexto = () => {
        const extraExportacion = valorCargaNum + costosVariosNum;

        if (esImportacion && sinCargaNiCostosExtra) {
          if (
            cotizacion.tarifas?.min !== undefined &&
            cotizacion.tarifas?.max !== undefined &&
            cotizacion.tarifas?.min !== null &&
            cotizacion.tarifas?.max !== null &&
            Number.isFinite(Number(cotizacion.tarifas.min)) &&
            Number.isFinite(Number(cotizacion.tarifas.max))
          ) {
            const minTarifa = Number(cotizacion.tarifas.min);
            const maxTarifa = Number(cotizacion.tarifas.max);
            return minTarifa === maxTarifa
              ? formatearMilesPunto(minTarifa)
              : `${formatearMilesPunto(minTarifa)} - ${formatearMilesPunto(maxTarifa)}`;
          }

          if (
            cotizacion.cost !== undefined &&
            cotizacion.cost !== null &&
            cotizacion.cost !== "" &&
            Number.isFinite(Number(cotizacion.cost))
          ) {
            return formatearMilesPunto(Number(cotizacion.cost));
          }

          return "—";
        }

        if (esExportacion) {
          let minBase = null;
          let maxBase = null;

          if (
            cotizacion.tarifas?.min !== undefined &&
            cotizacion.tarifas?.max !== undefined &&
            cotizacion.tarifas?.min !== null &&
            cotizacion.tarifas?.max !== null &&
            Number.isFinite(Number(cotizacion.tarifas.min)) &&
            Number.isFinite(Number(cotizacion.tarifas.max))
          ) {
            minBase = Number(cotizacion.tarifas.min);
            maxBase = Number(cotizacion.tarifas.max);
          } else if (
            cotizacion.cost !== undefined &&
            cotizacion.cost !== null &&
            cotizacion.cost !== "" &&
            Number.isFinite(Number(cotizacion.cost))
          ) {
            minBase = Number(cotizacion.cost);
            maxBase = Number(cotizacion.cost);
          }

          if (minBase !== null && maxBase !== null) {
            const totalMin = minBase + extraExportacion;
            const totalMax = maxBase + extraExportacion;
            const tasaNum =
              cotizacion.tasaDolar !== undefined &&
              cotizacion.tasaDolar !== null &&
              Number.isFinite(Number(cotizacion.tasaDolar)) &&
              Number(cotizacion.tasaDolar) > 0
                ? Number(cotizacion.tasaDolar)
                : null;

            if (tasaNum) {
              const minCLP = Math.round(totalMin * tasaNum);
              const maxCLP = Math.round(totalMax * tasaNum);
              return minCLP === maxCLP
                ? formatearMilesPunto(minCLP)
                : `${formatearMilesPunto(minCLP)} - ${formatearMilesPunto(maxCLP)}`;
            }

            const minRedondeado = Math.round(totalMin);
            const maxRedondeado = Math.round(totalMax);
            return minRedondeado === maxRedondeado
              ? formatearMilesPunto(minRedondeado)
              : `${formatearMilesPunto(minRedondeado)} - ${formatearMilesPunto(maxRedondeado)}`;
          }
        }

        if (
          cotizacion.precioCLP?.min !== undefined &&
          cotizacion.precioCLP?.max !== undefined &&
          cotizacion.precioCLP?.min !== null &&
          cotizacion.precioCLP?.max !== null
        ) {
          const minCLP = Math.round(Number(cotizacion.precioCLP.min));
          const maxCLP = Math.round(Number(cotizacion.precioCLP.max));
          return minCLP === maxCLP
            ? formatearMilesPunto(minCLP)
            : `${formatearMilesPunto(minCLP)} - ${formatearMilesPunto(maxCLP)}`;
        }

        if (
          cotizacion.precio?.min !== undefined &&
          cotizacion.precio?.max !== undefined &&
          cotizacion.precio?.min !== null &&
          cotizacion.precio?.max !== null
        ) {
          const minUSD = Math.round(Number(cotizacion.precio.min));
          const maxUSD = Math.round(Number(cotizacion.precio.max));
          return minUSD === maxUSD
            ? formatearMilesPunto(minUSD)
            : `${formatearMilesPunto(minUSD)} - ${formatearMilesPunto(maxUSD)}`;
        }

        return "—";
      };

      const precioCLPTexto = obtenerPrecioFinalTexto();
      const tituloPrecioFinal =
        esImportacion && !sinCargaNiCostosExtra
          ? "PRECIO FINAL (CLP)"
          : "PRECIO FINAL";


      const ensureSpace = (neededHeight, currentY) => {
        if (currentY + neededHeight > pageHeight - 16) {
          pdf.addPage();
          return 16;
        }
        return currentY;
      };

      const drawSectionTitle = (title, currentY) => {
        const y = ensureSpace(12, currentY);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(13);
        pdf.setTextColor(0, 0, 0);
        pdf.text(title, marginX, y);
        return y + 6;
      };

      const drawSimpleTable = (headers, rowValues, currentY) => {
        const colWidth = contentWidth / headers.length;
        const pad = 2;
        const innerWidth = Math.max(4, colWidth - pad * 2);

        pdf.setFontSize(8.5);
        const headerLines = headers.map((h) => pdf.splitTextToSize(String(h), innerWidth));
        const maxHeaderLines = Math.max(1, ...headerLines.map((l) => l.length));
        const headerHeight = maxHeaderLines * 4.2 + 3.5;

        const bodyLines = rowValues.map((v) => pdf.splitTextToSize(String(v), innerWidth));
        const maxBodyLines = Math.max(1, ...bodyLines.map((l) => l.length));
        const bodyHeight = maxBodyLines * 4.4 + 4;

        let y = ensureSpace(headerHeight + bodyHeight + 4, currentY);

        // Encabezado de tabla (#004A92, letra #FFFFFF, centrado)
        pdf.setFillColor(0, 74, 146);
        pdf.setDrawColor(203, 213, 225);
        pdf.rect(marginX, y, contentWidth, headerHeight, "FD");

        headers.forEach((_, idx) => {
          const cellX = marginX + idx * colWidth;
          const centerX = cellX + colWidth / 2;
          if (idx > 0) {
            pdf.line(cellX, y, cellX, y + headerHeight);
          }
          pdf.setFont("helvetica", "bold");
          pdf.setTextColor(255, 255, 255);
          headerLines[idx].forEach((line, lineIdx) => {
            pdf.text(line, centerX, y + 3.5 + lineIdx * 4.2, { align: "center" });
          });
        });

        y += headerHeight;

        // Fila de datos (#E2E8F0, alineado a la izquierda)
        pdf.setFillColor(226, 232, 240);
        pdf.rect(marginX, y, contentWidth, bodyHeight, "FD");

        rowValues.forEach((_, idx) => {
          const cellX = marginX + idx * colWidth;
          if (idx > 0) {
            pdf.line(cellX, y, cellX, y + bodyHeight);
          }
          pdf.setFont("helvetica", "normal");
          pdf.setTextColor(0, 0, 0);
          bodyLines[idx].forEach((line, lineIdx) => {
            pdf.text(line, cellX + pad, y + 3.8 + lineIdx * 4.4, { align: "left" });
          });
        });

        return y + bodyHeight + 7;
      };

      let cursorY = 14;

      // Logo Cintac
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

      // Encabezado principal estilo <h1>
      cursorY = ensureSpace(16, cursorY);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(20);
      pdf.setTextColor(0, 0, 0);
      pdf.text("INFORME DE COTIZACION", marginX, cursorY);

      cursorY += 6;
      pdf.setFontSize(9.5);
      pdf.setTextColor(0, 0, 0);
      const etiquetaGenerado = "Generado: ";
      pdf.setFont("helvetica", "bold");
      pdf.text(etiquetaGenerado, marginX, cursorY);
      pdf.setFont("helvetica", "normal");
      pdf.text(fechaInforme, marginX + pdf.getTextWidth(etiquetaGenerado), cursorY);

      cursorY += 9;

      // Metadatos superiores (2 filas x 2 columnas)
      const colLeftX = marginX;
      const colRightX = marginX + contentWidth / 2;
      const halfWidth = contentWidth / 2 - 4;

      const drawMetaPair = (leftLabel, leftVal, rightLabel, rightVal, currentY) => {
        pdf.setFontSize(8.5);
        const leftValLines = pdf.splitTextToSize(String(leftVal), halfWidth);
        const rightValLines = pdf.splitTextToSize(String(rightVal), halfWidth);
        const blockHeight = 5 + Math.max(leftValLines.length, rightValLines.length) * 4.6 + 4;

        const y = ensureSpace(blockHeight, currentY);

        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(0, 0, 0);
        pdf.text(leftLabel, colLeftX, y);
        pdf.text(rightLabel, colRightX, y);

        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(0, 0, 0);
        pdf.setFontSize(10);
        leftValLines.forEach((line, i) => {
          pdf.text(line, colLeftX, y + 5 + i * 4.6);
        });
        rightValLines.forEach((line, i) => {
          pdf.text(line, colRightX, y + 5 + i * 4.6);
        });

        return y + blockHeight;
      };

      cursorY = drawMetaPair(
        "ID DE COTIZACIÓN",
        numeroReferenciaTexto,
        "FECHA DE CREACIÓN",
        fechaCreacionTexto,
        cursorY
      );

      cursorY = drawMetaPair(
        "CREADO POR",
        nombreUsuario,
        "TIPO DE OPERACIÓN",
        tipoOperacionTexto,
        cursorY
      );

      cursorY += 2;

      // 1. Información de transporte
      cursorY = drawSectionTitle("1. Información de transporte", cursorY);
      cursorY = drawSimpleTable(
        ["Origen", "Destino", "Peso (t)", "Contenedores", "Tránsito Estimado"],
        [origenTexto, destinoTexto, pesoTexto, contenedoresTexto, `${transitoTexto} días`],
        cursorY
      );

      // 2. Tarifas y costos
      cursorY = drawSectionTitle("2. Tarifas y costos", cursorY);
      cursorY = drawSimpleTable(
        ["Tarifa (USD)", "Valor de carga (USD)", "Costos extra (USD)", "Arancel", "IVA", "Tasa dólar"],
        [tarifaTexto, valorCargaTexto, costosVariosTexto, arancelTexto, ivaTexto, tasaDolarTexto],
        cursorY
      );

      // 3. Resumen económico
      cursorY = drawSectionTitle("3. Resumen económico", cursorY);

      const precioLines = pdf.splitTextToSize(String(precioCLPTexto), contentWidth - 10);
      const boxHeight = 18 + precioLines.length * 6;
      cursorY = ensureSpace(boxHeight + 4, cursorY);

      pdf.setFillColor(253, 240, 226); // #FDF0E2
      pdf.setDrawColor(232, 206, 178);
      pdf.rect(marginX, cursorY, contentWidth, boxHeight, "FD");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.setTextColor(0, 0, 0);
      pdf.text(tituloPrecioFinal, marginX + 5, cursorY + 6);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(13);
      pdf.setTextColor(22, 163, 74); // #16A34A
      let precioY = cursorY + 12.5;
      precioLines.forEach((line) => {
        pdf.text(line, marginX + 5, precioY);
        precioY += 6;
      });

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9.5);
      pdf.setTextColor(0, 0, 0);
      pdf.text("Valor referencial", marginX + 5, cursorY + boxHeight - 3.5);

      // Avanzar cursorY debajo del recuadro de Resumen económico
      cursorY += boxHeight + 7;

      // 4. Descripción y observaciones
      cursorY = drawSectionTitle("4. Descripción y observaciones", cursorY);

      const descripcionTexto =
        cotizacion.description !== undefined &&
        cotizacion.description !== null &&
        String(cotizacion.description).trim() !== ""
          ? String(cotizacion.description)
          : "—";

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(0, 0, 0);

      const descripcionLines = pdf.splitTextToSize(descripcionTexto, contentWidth);
      const lineHeightDesc = 5;

      descripcionLines.forEach((line) => {
        cursorY = ensureSpace(lineHeightDesc + 2, cursorY);
        pdf.text(line, marginX, cursorY);
        cursorY += lineHeightDesc;
      });

      const totalPaginas = pdf.internal.getNumberOfPages();
      for (let p = 1; p <= totalPaginas; p += 1) {
        pdf.setPage(p);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.setTextColor(0, 0, 0);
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
        <p style={{ fontSize: '0.92rem', marginTop: 0, marginBottom: '1rem', color: '#000000', textAlign: 'left' }}>
          Consulta el historial de cotizaciones y genera un registro detallado.
        </p>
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
                    <th>Fecha</th>
                    <th>Origen</th>
                    <th>Destino</th>
                    <th>Tránsito</th>
                    <th>Peso (t)</th>
                    <th>Contenedores</th>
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
                        <td>
                          {q.createdAt
                            ? new Date(q.createdAt).toLocaleDateString("es-CL")
                            : "—"}
                        </td>
                        <td>{q.origen}</td>
                        <td>{q.destino}</td>
                        <td>
                          {q.transito
                            ? `${q.transito.minDias} - ${q.transito.maxDias} días`
                            : q.days !== undefined
                              ? `${q.days} días`
                              : "—"}
                        </td>
                        <td>{formatearNumeroPunto(q.weight)}</td>
                        <td>{formatearNumeroPunto(q.contenedores) ?? "—"}</td>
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