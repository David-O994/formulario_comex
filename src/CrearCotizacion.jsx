import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import "./App.css";
import { apiFetch } from "./utils/apiFetch";

const LIMITE_TONELADAS = 250000;
const PUERTOS_CHILE = ["San Antonio", "Valparaíso"];
const DESTINO_CALLAO = "Callao (Perú)";

const formularioInicial = {
  tipoOperacion: "Importacion", // "Importacion" o "Exportacion"
  origin: "",
  destination: "",
  weight: "",
  unidadPeso: "kg", // "kg" o "t"
  valorCarga: "",   // Opcional
  costosVarios: "", // Opcional
  tasaArancel: "0", // "6" o "0"
  description: "",
};

function normalizarTexto(texto = "") {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function esPuertoExportacion(nombre = "") {
  const norm = normalizarTexto(nombre);
  return PUERTOS_CHILE.some((p) => normalizarTexto(p) === norm);
}

function esCallao(nombre = "") {
  return normalizarTexto(nombre) === normalizarTexto(DESTINO_CALLAO);
}

function formatMiles(numero) {
  const limpio = Number.isFinite(Number(numero)) ? Math.round(Number(numero)) : 0;
  return limpio.toLocaleString("es-CL");
}

function formatUSD(numero) {
  return `$${formatMiles(numero)} USD`;
}

function CrearCotizacion({ user, onLogout }) {
  const [paso, setPaso] = useState(1);
  const [formulario, setFormulario] = useState(formularioInicial);
  const [errores, setErrores] = useState({});
  const [enviando, setEnviando] = useState(false);

  const [tarifasDB, setTarifasDB] = useState([]);
  const [cargandoTarifas, setCargandoTarifas] = useState(true);

  useEffect(() => {
    const fetchTarifasDB = async () => {
      try {
        const respuesta = await fetch("http://localhost:3000/api/tarifa-cotizador");
        if (respuesta.ok) {
          const data = await respuesta.json();
          setTarifasDB(data);
        }
      } catch (error) {
        console.error("Error al obtener las tarifas desde la BD:", error);
      } finally {
        setCargandoTarifas(false);
      }
    };

    fetchTarifasDB();
  }, []);

  const todosLosOrigenes = Array.from(
    new Set(tarifasDB.map((t) => t.origen))
  ).filter(Boolean);

  const origenesDisponibles = todosLosOrigenes.filter((origen) => {
    if (formulario.tipoOperacion === "Exportacion") {
      return esPuertoExportacion(origen);
    }
    return !esPuertoExportacion(origen);
  });

  const destinosDisponibles = Array.from(
    new Set(
      tarifasDB
        .filter((t) => t.origen === formulario.origin)
        .map((t) => t.destino)
    )
  )
    .filter(Boolean)
    .filter((destino) => {
      if (formulario.tipoOperacion === "Exportacion") {
        return esCallao(destino);
      }
      return !esCallao(destino);
    });

  const rutaSeleccionada = tarifasDB.find(
    (t) => t.origen === formulario.origin && t.destino === formulario.destination
  );

  const obtenerPesoEnKg = () => {
    const valor = parseFloat(formulario.weight);
    if (isNaN(valor) || valor <= 0) return 0;
    return formulario.unidadPeso === "t" ? valor * 1000 : valor;
  };

  const obtenerPesoEnToneladas = () => obtenerPesoEnKg() / 1000;

  const calcularContenedores = () => {
    const kg = obtenerPesoEnKg();
    if (kg <= 0) return [{ tipo: "20'", cantidad: 1 }];

    const cap20 = 23000;
    const cap40 = 25000;

    if (kg <= cap20) {
      return [{ tipo: "20'", cantidad: 1 }];
    }

    if (kg > cap20 && kg <= cap20 * 2) {
      if (kg > cap40) {
        return [{ tipo: "20'", cantidad: 2 }];
      }
    }

    if (kg <= cap40) {
      return [{ tipo: "40'", cantidad: 1 }];
    }

    let pesoRestante = kg;
    let cont40 = 0;
    let cont20 = 0;

    cont40 = Math.floor(pesoRestante / cap40);
    pesoRestante %= cap40;

    if (pesoRestante > 0) {
      if (pesoRestante <= cap20) {
        cont20 += 1;
      } else {
        cont40 += 1;
      }
    }

    if (cont40 === 1 && cont20 === 0 && kg <= cap20 * 2) {
      return [{ tipo: "20'", cantidad: 2 }];
    }

    const resultado = [];
    if (cont40 > 0) resultado.push({ tipo: "40'", cantidad: cont40 });
    if (cont20 > 0) resultado.push({ tipo: "20'", cantidad: cont20 });
    return resultado;
  };

  const contenedoresSugeridos = calcularContenedores();
  const totalContenedores = contenedoresSugeridos.reduce((acc, c) => acc + c.cantidad, 0);

  const fleteBaseEstimado = (() => {
    if (!rutaSeleccionada || !rutaSeleccionada.tarifas) return { min: 0, max: 0 };
    let min = 0;
    let max = 0;
    const tarifa20Min = Number(rutaSeleccionada.tarifas["20"]?.min || 0);
    const tarifa20Max = Number(rutaSeleccionada.tarifas["20"]?.max || 0);
    const tarifa40Min = Number(rutaSeleccionada.tarifas["40"]?.min || 0);
    const tarifa40Max = Number(rutaSeleccionada.tarifas["40"]?.max || 0);

    contenedoresSugeridos.forEach((c) => {
      if (c.tipo === "20'") {
        min += tarifa20Min * c.cantidad;
        max += tarifa20Max * c.cantidad;
      } else if (c.tipo === "40'") {
        min += tarifa40Min * c.cantidad;
        max += tarifa40Max * c.cantidad;
      }
    });
    return { min, max };
  })();

  const calcularPrecioTotal = () => {
    if (!rutaSeleccionada || !rutaSeleccionada.tarifas) return { min: 0, max: 0 };

    const valorCargaNum = parseFloat(formulario.valorCarga);
    const tieneValorCarga = !isNaN(valorCargaNum) && valorCargaNum > 0 ? valorCargaNum : 0;

    const costosVariosNum = parseFloat(formulario.costosVarios);
    const tieneCostosVarios = !isNaN(costosVariosNum) && costosVariosNum > 0 ? costosVariosNum : 0;

    if (formulario.tipoOperacion === "Exportacion") {
      const adicionalesExport = tieneValorCarga + tieneCostosVarios;
      return {
        min: fleteBaseEstimado.min + adicionalesExport,
        max: fleteBaseEstimado.max + adicionalesExport,
      };
    }

    // Importacion: sumar costos varios al valor de carga
    const valorBaseCarga = tieneValorCarga + tieneCostosVarios;
    if (valorBaseCarga <= 0) {
      return { min: fleteBaseEstimado.min, max: fleteBaseEstimado.max };
    }

    const tasaArancel = formulario.tasaArancel === "0" ? 0 : 0.06;

    const calcularTotalConTributos = (flete) => {
      const cif = flete + valorBaseCarga;
      const arancel = cif * tasaArancel;
      const iva = (cif + arancel) * 0.19;
      return cif + arancel + iva;
    };

    return {
      min: calcularTotalConTributos(fleteBaseEstimado.min),
      max: calcularTotalConTributos(fleteBaseEstimado.max),
    };
  };

  const precioEstimado = calcularPrecioTotal();

  const manejarCambio = (evento) => {
    const { name, value } = evento.target;

    setFormulario((anterior) => {
      const nuevoFormulario = { ...anterior, [name]: value };
      if (name === "tipoOperacion") {
        nuevoFormulario.origin = "";
        nuevoFormulario.destination = "";
      } else if (name === "origin") {
        nuevoFormulario.destination = "";
      }
      return nuevoFormulario;
    });

    if (errores[name]) {
      setErrores((anterior) => ({
        ...anterior,
        [name]: "",
      }));
    }
  };

  const validarPaso = (pasoAValidar = paso) => {
    const nuevosErrores = {};

    if (pasoAValidar === 1) {
      if (!formulario.tipoOperacion) {
        nuevosErrores.tipoOperacion = "Selecciona un tipo de operación.";
      }
      if (!formulario.origin) nuevosErrores.origin = "Selecciona un origen.";
      if (!formulario.destination) nuevosErrores.destination = "Selecciona un destino.";
      if (formulario.origin && formulario.origin === formulario.destination) {
        nuevosErrores.destination = "El origen y el destino deben ser diferentes.";
      }
    }

    if (pasoAValidar === 2) {
      const pesoNum = Number(formulario.weight);
      if (!formulario.weight || !Number.isFinite(pesoNum) || pesoNum <= 0) {
        nuevosErrores.weight = "El peso debe ser mayor que 0.";
      } else {
        const pesoEnToneladas = formulario.unidadPeso === "t" ? pesoNum : pesoNum / 1000;
        if (pesoEnToneladas > LIMITE_TONELADAS) {
          nuevosErrores.weight = `El peso no puede superar las ${formatMiles(LIMITE_TONELADAS)} toneladas.`;
        }
      }

      if (String(formulario.valorCarga).trim() !== "") {
        const valorCargaNum = Number(formulario.valorCarga);
        if (!Number.isFinite(valorCargaNum) || valorCargaNum <= 0) {
          nuevosErrores.valorCarga = "El valor de carga debe ser mayor que 0.";
        }
      }

      if (String(formulario.costosVarios).trim() !== "") {
        const costosVariosNum = Number(formulario.costosVarios);
        if (!Number.isFinite(costosVariosNum) || costosVariosNum <= 0) {
          nuevosErrores.costosVarios = "Los costos varios deben ser mayores que 0.";
        }
      }

      if (!formulario.description.trim()) {
        nuevosErrores.description = "Ingresa una descripción.";
      }
    }

    setErrores(nuevosErrores);
    return Object.keys(nuevosErrores).length === 0;
  };

  const manejarContinuar = (evento) => {
    if (evento) {
      evento.preventDefault();
      evento.stopPropagation();
    }
    if (!validarPaso(paso)) return;
    setErrores({});
    setPaso((actual) => Math.min(actual + 1, 3));
  };

  const manejarVolver = (evento) => {
    if (evento) {
      evento.preventDefault();
      evento.stopPropagation();
    }
    setErrores({});
    setPaso((actual) => Math.max(actual - 1, 1));
  };

  const manejarKeyDownFormulario = (evento) => {
    const tag = evento.target.tagName;
    if (evento.key === "Enter" && paso < 3 && (tag === "INPUT" || tag === "SELECT")) {
      evento.preventDefault();
      manejarContinuar();
    }
  };

  const manejarEnvio = async (evento) => {
    evento.preventDefault();

    if (paso !== 3) {
      return;
    }

    if (!validarPaso(1) || !validarPaso(2)) {
      setPaso(1);
      return;
    }

    if (!user) {
      alert("Tu sesión no está activa. Inicia sesión nuevamente.");
      return;
    }

    if (!rutaSeleccionada) {
      alert("No se encontró una tarifa válida para la ruta seleccionada.");
      return;
    }

    setEnviando(true);

    const pesoToneladas = obtenerPesoEnToneladas();
    const tieneValorCarga = formulario.valorCarga !== "" && !isNaN(Number(formulario.valorCarga));
    const tieneCostosVarios = formulario.costosVarios !== "" && !isNaN(Number(formulario.costosVarios));
    const incluyeMontoAdicional = tieneValorCarga || tieneCostosVarios;

    const datosCotizacion = {
      tipoOperacion: formulario.tipoOperacion,
      origen: formulario.origin.trim(),
      destino: formulario.destination.trim(),
      weight: pesoToneladas,
      valorCarga: tieneValorCarga ? Number(formulario.valorCarga) : undefined,
      costosVarios: tieneCostosVarios ? Number(formulario.costosVarios) : undefined,
      precio: incluyeMontoAdicional
        ? {
            min: precioEstimado.min,
            max: precioEstimado.max,
          }
        : undefined,
      description: formulario.description.trim(),
      contenedores: totalContenedores,
      tarifas: {
        min: fleteBaseEstimado.min,
        max: fleteBaseEstimado.max,
      },
      transito: {
        minDias: rutaSeleccionada.transito?.minDias || 0,
        maxDias: rutaSeleccionada.transito?.maxDias || 0,
      },
      tasaArancel:
        formulario.tipoOperacion === "Importacion" &&
        (tieneValorCarga || tieneCostosVarios)
          ? Number(formulario.tasaArancel)
          : undefined,
    };

    try {
      const respuesta = await apiFetch("http://localhost:3000/api/quotations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(datosCotizacion),
      });

      if (respuesta.status === 401) {
        return;
      }

      const data = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(data.message || data.error || "No se pudo enviar la cotización.");
      }

      alert(data.message || "¡Cotización enviada correctamente!");
      setFormulario(formularioInicial);
      setErrores({});
      setPaso(1);
    } catch (error) {
      console.error("Error al enviar la cotización:", error);
      alert(error.message || "No se pudo conectar con el servidor.");
    } finally {
      setEnviando(false);
    }
  };

  const estaAutenticado = Boolean(user);

  const renderPrecioEstimado = () => (
    <div
      style={{
        marginTop: "1rem",
        marginBottom: "1.5rem",
        padding: "0.75rem",
        backgroundColor: "#e7f5ff",
        borderRadius: "6px",
        border: "1px solid #74c0fc",
        textAlign: "center",
      }}
    >
      <span
        style={{
          display: "block",
          fontSize: "0.85rem",
          color: "#1c7ed6",
          fontWeight: "bold",
          textTransform: "uppercase",
        }}
      >
        Precio Estimado del Envío:
      </span>
      <span style={{ fontSize: "1.2rem", fontWeight: "bold", color: "#212529" }}>
        {formatUSD(precioEstimado.min)} — {formatUSD(precioEstimado.max)}
      </span>
    </div>
  );

  const valorCargaMostrable =
    formulario.valorCarga !== "" && !isNaN(Number(formulario.valorCarga))
      ? formatUSD(Number(formulario.valorCarga))
      : "No especificado";

  const costosVariosMostrable =
    formulario.costosVarios !== "" && !isNaN(Number(formulario.costosVarios))
      ? formatUSD(Number(formulario.costosVarios))
      : "No especificado";

  const contenedoresResumenTexto = contenedoresSugeridos
    .map((c) => `Contenedor ${c.tipo} x ${c.cantidad}`)
    .join(", ");

  const esImportacion = formulario.tipoOperacion === "Importacion";
  const valorCargaNum = parseFloat(formulario.valorCarga);
  const tieneValorCargaPositivo = !isNaN(valorCargaNum) && valorCargaNum > 0 ? valorCargaNum : 0;
  const costosVariosNum = parseFloat(formulario.costosVarios);
  const tieneCostosVariosPositivo = !isNaN(costosVariosNum) && costosVariosNum > 0 ? costosVariosNum : 0;
  const aplicaTributosImportacion =
    esImportacion && tieneValorCargaPositivo + tieneCostosVariosPositivo > 0;

  const textoArancel = aplicaTributosImportacion
    ? formulario.tasaArancel === "0"
      ? "0% (Exento)"
      : "6% (General)"
    : "No aplica";

  const textoIva = aplicaTributosImportacion ? "19%" : "No aplica";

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

      {/* CONTENIDO PRINCIPAL */}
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
          <form onSubmit={manejarEnvio} onKeyDown={manejarKeyDownFormulario}>
            {/* ENCABEZADO CON FONDO NARANJA */}
            <div className="form-card-header">
              <h2>Cotiza tu Envío</h2>
              <p className="step-description">Completa los datos de tu próximo envío.</p>
            </div>

            {/* BARRA DE PROGRESO: Ruta -> Carga -> Resumen */}
            <div className="steps" style={{ marginTop: "1rem" }}>
              {[
                { numero: 1, etiqueta: "Ruta" },
                { numero: 2, etiqueta: "Carga" },
                { numero: 3, etiqueta: "Resumen" },
              ].map(({ numero, etiqueta }) => (
                <div
                  key={numero}
                  className={`step ${numero === paso ? "active" : ""} ${numero < paso ? "completed" : ""}`}
                >
                  <span>{numero}</span>
                  <small>{etiqueta}</small>
                </div>
              ))}
            </div>

            {/* PANTALLA 1: RUTA */}
            {paso === 1 && (
              <div className="form-step">
                <h3 style={{ color: "#fa8a0e", fontSize: "1.2rem", marginBottom: "0.5rem" }}>Información del envío</h3>
                <p className="step-description" style={{ color: "#000000"}}>Indica desde dónde y hacia dónde quieres realizar tu envío.</p>

                {cargandoTarifas ? (
                  <p>Cargando rutas disponibles desde la base de datos...</p>
                ) : (
                  <>
                    <div className="field">
                      <label htmlFor="tipoOperacion" style={{ textAlign: "left" }}>
                        Tipo de operación <span>(*)</span>
                      </label>
                      <select
                        id="tipoOperacion"
                        name="tipoOperacion"
                        value={formulario.tipoOperacion}
                        onChange={manejarCambio}
                        className={errores.tipoOperacion ? "input-error" : ""}
                      >
                        <option value="Importacion">Importación</option>
                        <option value="Exportacion">Exportación</option>
                      </select>
                      {errores.tipoOperacion && <span className="error">{errores.tipoOperacion}</span>}
                    </div>

                    <div className="field">
                      <label htmlFor="origin" style={{ textAlign: "left" }}>
                        Selecciona origen <span>(*)</span>
                      </label>
                      <select
                        id="origin"
                        name="origin"
                        value={formulario.origin}
                        onChange={manejarCambio}
                        className={errores.origin ? "input-error" : ""}
                      >
                        <option value="">Selecciona un origen</option>
                        {origenesDisponibles.map((origen) => (
                          <option key={origen} value={origen}>{origen}</option>
                        ))}
                      </select>
                      {errores.origin && <span className="error">{errores.origin}</span>}
                    </div>

                    <div className="field">
                      <label htmlFor="destination" style={{ textAlign: "left" }}>
                        Selecciona destino <span>(*)</span>
                      </label>
                      <select
                        id="destination"
                        name="destination"
                        value={formulario.destination}
                        onChange={manejarCambio}
                        className={errores.destination ? "input-error" : ""}
                        disabled={!formulario.origin}
                      >
                        <option value="">Selecciona un destino</option>
                        {destinosDisponibles.map((destino) => (
                          <option key={destino} value={destino}>{destino}</option>
                        ))}
                      </select>

                      {rutaSeleccionada && (
                        <p className="transit-days" style={{ marginTop: "0.5rem", fontWeight: "bold", color: "#333" }}>
                          Días en tránsito: {rutaSeleccionada.transito?.minDias} (mínimo) - {rutaSeleccionada.transito?.maxDias} (máximo)
                        </p>
                      )}

                      {errores.destination && <span className="error">{errores.destination}</span>}
                    </div>

                    {renderPrecioEstimado()}
                  </>
                )}
              </div>
            )}

            {/* PANTALLA 2: CARGA */}
            {paso === 2 && (
              <div className="form-step">
                <h3 style={{ color: "#fa8a0e", fontSize: "1.2rem", marginBottom: "0.5rem" }}>Información de la carga</h3>
                <p className="step-description">Llena la información de tu envío.</p>

                <div className="field">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.25rem" }}>
                    <label htmlFor="weight" style={{ color: "#000000", fontWeight: "bold", margin: 0, textAlign: "left" }}>Peso <span style={{ color: "#FF0000", fontWeight: "bold"}}>(*)</span></label>

                    <div style={{ display: "flex", background: "#e9ecef", borderRadius: "4px", padding: "2px" }}>
                      <button
                        type="button"
                        onClick={() => setFormulario({ ...formulario, unidadPeso: "kg" })}
                        style={{
                          padding: "2px 8px",
                          fontSize: "0.8rem",
                          border: "none",
                          background: formulario.unidadPeso === "kg" ? "#fa8a0e" : "transparent",
                          color: formulario.unidadPeso === "kg" ? "#fff" : "#495057",
                          borderRadius: "3px",
                          cursor: "pointer"
                        }}
                      >
                        kg
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormulario({ ...formulario, unidadPeso: "t" })}
                        style={{
                          padding: "2px 8px",
                          fontSize: "0.8rem",
                          border: "none",
                          background: formulario.unidadPeso === "t" ? "#fa8a0e" : "transparent",
                          color: formulario.unidadPeso === "t" ? "#fff" : "#495057",
                          borderRadius: "3px",
                          cursor: "pointer"
                        }}
                      >
                        t
                      </button>
                    </div>
                  </div>

                  <div className="input-with-unit">
                    <input
                      id="weight"
                      type="number"
                      name="weight"
                      min="0.01"
                      max={formulario.unidadPeso === "t" ? LIMITE_TONELADAS : LIMITE_TONELADAS * 1000}
                      step="any"
                      value={formulario.weight}
                      onChange={manejarCambio}
                      className={errores.weight ? "input-error" : ""}
                      placeholder={formulario.unidadPeso === "kg" ? "Ej: 46000" : "Ej: 46"}
                    />
                    <span>{formulario.unidadPeso}</span>
                  </div>

                  <div style={{ marginTop: "0.75rem", padding: "0.5rem", backgroundColor: "#f8f9fa", borderRadius: "4px", border: "1px solid #e9ecef" }}>
                    <small style={{ display: "block", color: "#000000", marginBottom: "0.25rem", fontWeight: "bold" }}>
                      Contenedores sugeridos:
                    </small>
                    {contenedoresSugeridos.map((c, idx) => (
                      <div key={idx} style={{ fontSize: "0.95rem", color: "#212529", fontWeight: "500" }}>
                        Contenedor {c.tipo} x {c.cantidad}
                      </div>
                    ))}
                  </div>

                  {renderPrecioEstimado()}

                  {errores.weight && <span className="error">{errores.weight}</span>}
                </div>

                <div className="field">
                  <label htmlFor="valorCarga" style={{ textAlign: "left" }}>Valor de carga (Opcional)</label>
                  <input
                    id="valorCarga"
                    type="number"
                    name="valorCarga"
                    min="0.01"
                    step="any"
                    value={formulario.valorCarga}
                    onChange={manejarCambio}
                    className={errores.valorCarga ? "input-error" : ""}
                    placeholder="Ej: 50000"
                  />
                  {errores.valorCarga && <span className="error">{errores.valorCarga}</span>}

                  {formulario.tipoOperacion === "Importacion" && (() => {
                    const valorCargaIngresado = Number(formulario.valorCarga);
                    const habilitarArancel =
                      formulario.valorCarga !== "" &&
                      Number.isFinite(valorCargaIngresado) &&
                      valorCargaIngresado > 0;

                    return (
                      <div
                        style={{
                          marginTop: "0.75rem",
                          padding: "0.5rem",
                          backgroundColor: "#f8f9fa",
                          borderRadius: "4px",
                          border: "1px solid #e9ecef",
                          opacity: habilitarArancel ? 1 : 0.65,
                        }}
                      >
                        <label
                          style={{
                            display: "block",
                            fontSize: "0.85rem",
                            color: "#000000",
                            marginBottom: "0.3rem",
                            fontWeight: "bold",
                            textAlign: "left",
                          }}
                        >
                          Tasa de Arancel Aduanero:
                        </label>
                        <div style={{ display: "flex", gap: "1.5rem" }}>
                          <label
                            style={{
                              fontWeight: "normal",
                              cursor: habilitarArancel ? "pointer" : "not-allowed",
                              fontSize: "0.9rem",
                              display: "flex",
                              alignItems: "center",
                              gap: "0.3rem",
                            }}
                          >
                            <input
                              type="radio"
                              name="tasaArancel"
                              value="6"
                              checked={formulario.tasaArancel === "6"}
                              onChange={manejarCambio}
                              disabled={!habilitarArancel}
                            />
                            6% (General)
                          </label>
                          <label
                            style={{
                              fontWeight: "normal",
                              cursor: habilitarArancel ? "pointer" : "not-allowed",
                              fontSize: "0.9rem",
                              display: "flex",
                              alignItems: "center",
                              gap: "0.3rem",
                            }}
                          >
                            <input
                              type="radio"
                              name="tasaArancel"
                              value="0"
                              checked={formulario.tasaArancel === "0"}
                              onChange={manejarCambio}
                              disabled={!habilitarArancel}
                            />
                            0% (Exento)
                          </label>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="field">
                  <label htmlFor="costosVarios" style={{ textAlign: "left" }}>Costos varios (Opcional)</label>
                  <input
                    id="costosVarios"
                    type="number"
                    name="costosVarios"
                    min="0.01"
                    step="any"
                    value={formulario.costosVarios}
                    onChange={manejarCambio}
                    className={errores.costosVarios ? "input-error" : ""}
                    placeholder="Ej: 1500"
                  />
                  {errores.costosVarios && <span className="error">{errores.costosVarios}</span>}
                </div>


                <div className="field">
                  <label htmlFor="description" style={{ textAlign: "left" }}>Descripción <span>(*)</span></label>
                  <textarea
                    id="description"
                    name="description"
                    rows="5"
                    maxLength={200}
                    value={formulario.description}
                    onChange={manejarCambio}
                    className={errores.description ? "input-error" : ""}
                    placeholder="Describe brevemente la carga (máximo 200 caracteres)."
                  />
                  {errores.description && <span className="error">{errores.description}</span>}
                </div>
              </div>
            )}

            {/* PANTALLA 3: RESUMEN */}
            {paso === 3 && (
              <div className="form-step">
                <h3 style={{ color: "#fa8a0e", fontSize: "1.2rem", marginBottom: "0.5rem" }}>Resumen de la cotización</h3>
                <p className="step-description">Revisa los detalles antes de enviar tu cotización.</p>

                <div
                  style={{
                    backgroundColor: "#e2e8f0",
                    border: "1px solid #fa8a0e",
                    borderRadius: "6px",
                    padding: "1rem",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.65rem",
                    textAlign: "left",
                  }}
                >
                  <div>
                    <strong>Tipo de operación:</strong> {formulario.tipoOperacion}
                  </div>
                  <div>
                    <strong>Origen:</strong> {formulario.origin || "-"}
                  </div>
                  <div>
                    <strong>Destino:</strong> {formulario.destination || "-"}
                  </div>
                  <div>
                    <strong>N° de contenedores:</strong> {totalContenedores} ({contenedoresResumenTexto})
                  </div>
                  <div>
                    <strong>Precio estimado del envío:</strong> {formatUSD(precioEstimado.min)} — {formatUSD(precioEstimado.max)}
                  </div>
                  <div>
                    <strong>Valor de carga:</strong> {valorCargaMostrable}
                  </div>
                  <div>
                    <strong>Costos varios:</strong> {costosVariosMostrable}
                  </div>
                  <div>
                    <strong>Arancel:</strong> {textoArancel}
                  </div>
                  <div>
                    <strong>IVA:</strong> {textoIva}
                  </div>
                  <div>
                    <strong>Descripción:</strong> {formulario.description.trim() || "-"}
                  </div>
                </div>
              </div>
            )}

            {/* CONTENEDOR DE ACCIONES / BOTONES */}
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "1.5rem" }}>
              {paso < 3 ? (
                <button
                  type="button"
                  className="button-primary-blue"
                  onClick={manejarContinuar}
                  disabled={cargandoTarifas}
                >
                  Continuar
                </button>
              ) : (
                <button
                  type="submit"
                  className="button-primary-blue"
                  disabled={enviando}
                >
                  {enviando ? "Enviando..." : "Finalizar"}
                </button>
              )}

              {paso > 1 && (
                <button
                  type="button"
                  className="button-primary-blue"
                  onClick={manejarVolver}
                  disabled={enviando}
                  style={{ textDecoration: "none", textAlign: "center", width: "100%", boxSizing: "border-box", display: "block", border: "1px solid #004A92" }}
                >
                  Volver
                </button>
              )}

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

export default CrearCotizacion;