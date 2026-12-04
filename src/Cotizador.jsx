import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from './utils/apiFetch';

export default function Cotizador({ user, onLogout }) {
    const [file, setFile] = useState(null);
    const [tarifas, setTarifas] = useState([]);
    const [historialCopias, setHistorialCopias] = useState([]);
    const [copiaModal, setCopiaModal] = useState(null);
    const [copiaConfirmar, setCopiaConfirmar] = useState(null);
    const [cargandoVersion, setCargandoVersion] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [isSuccessMessage, setIsSuccessMessage] = useState(false);
    const [resumenSubida, setResumenSubida] = useState(null);
    const fileInputRef = useRef(null);

    const fetchTarifas = async () => {
        try {
            const response = await apiFetch('/api/tarifa-cotizador');
            if (response.status === 401) return;
            if (response.ok) {
                const data = await response.json();
                setTarifas(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error('Error al obtener datos:', err);
        }
    };

    const fetchHistorial = async () => {
        try {
            const response = await apiFetch('/api/tarifa-cotizador/historial');
            if (response.status === 401) return;
            if (response.ok) {
                const data = await response.json();
                setHistorialCopias(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error('Error al obtener historial de plantillas:', err);
        }
    };

    const formatearTarifa = (valor) => {
        const num = Number(valor ?? 0);
        if (!Number.isFinite(num)) return '$0';
        return `$${num.toLocaleString('es-CL')}`;
    };

    useEffect(() => {
        fetchTarifas();
        fetchHistorial();
    }, []);

    useEffect(() => {
        if (!copiaModal && !copiaConfirmar) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && !cargandoVersion) {
                setCopiaModal(null);
                setCopiaConfirmar(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [copiaModal, copiaConfirmar, cargandoVersion]);

    const handleUpload = async (e) => {
        e.preventDefault();
        if (!file) {
            setIsSuccessMessage(false);
            setResumenSubida(null);
            setMessage('Selecciona un archivo Excel primero.');
            return;
        }

        const formData = new FormData();
        formData.append('file', file);
        setLoading(true);
        setMessage('');
        setIsSuccessMessage(false);
        setResumenSubida(null);

        try {
            const response = await apiFetch('/api/tarifa-cotizador/upload', {
                method: 'POST',
                body: formData,
            });

            if (response.status === 401) {
                return;
            }

            const resData = await response.json();

            if (response.ok) {
                setIsSuccessMessage(true);
                setMessage(resData.message || `Copia #${resData.version} guardada correctamente.`);
                setResumenSubida({
                    version: resData.version,
                    nuevos: Array.isArray(resData.nuevos) ? resData.nuevos : [],
                    modificados: Array.isArray(resData.modificados) ? resData.modificados : [],
                    eliminados: Array.isArray(resData.eliminados) ? resData.eliminados : [],
                    duplicados: Array.isArray(resData.duplicates) ? resData.duplicates : [],
                });
                setFile(null);
                if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                }

                await Promise.all([fetchTarifas(), fetchHistorial()]);
            } else {
                const textoError = resData.message || 'Error al procesar el archivo.';
                setIsSuccessMessage(false);
                setResumenSubida(null);
                setMessage(`Error: ${textoError}`);
            }
        } catch (err) {
            setIsSuccessMessage(false);
            setResumenSubida(null);
            setMessage('Ocurrió un error al subir el archivo.');
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmarCargaCopia = async () => {
        if (!copiaConfirmar) return;
        setCargandoVersion(true);
        setMessage('');
        setResumenSubida(null);

        try {
            const response = await apiFetch(`/api/tarifa-cotizador/cargar/${copiaConfirmar.version}`, {
                method: 'POST',
            });

            if (response.status === 401) {
                return;
            }

            const resData = await response.json();

            if (response.ok) {
                setIsSuccessMessage(true);
                setMessage(
                    resData.message ||
                    `Plantilla actual reemplazada con la plantilla #${copiaConfirmar.version}.`
                );
                setCopiaConfirmar(null);
                await fetchTarifas();
            } else {
                setIsSuccessMessage(false);
                setMessage(`Error: ${resData.message || 'No se pudo cargar la versión seleccionada.'}`);
                setCopiaConfirmar(null);
            }
        } catch (err) {
            setIsSuccessMessage(false);
            setMessage('Ocurrió un error al reemplazar la plantilla actual.');
            setCopiaConfirmar(null);
        } finally {
            setCargandoVersion(false);
        }
    };

    const renderListaRutas = (rutas = []) => {
        if (!Array.isArray(rutas) || rutas.length === 0) {
            return <span> Ninguno</span>;
        }

        return (
            <ol style={{ margin: '0.25rem 0 0 0', paddingLeft: '1.25rem', textAlign: 'left' }}>
                {rutas.map((ruta, idx) => (
                    <li key={`${ruta}-${idx}`} style={{ textAlign: 'left' }}>{ruta}</li>
                ))}
            </ol>
        );
    };

    const renderFilasTarifas = (registros = [], esModal = false) => {
        if (!Array.isArray(registros) || registros.length === 0) {
            return (
                <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '1rem' }}>
                        {esModal ? 'Esta copia no contiene registros.' : 'No hay registros en esta tabla.'}
                    </td>
                </tr>
            );
        }

        return registros.map((item, idx) => (
            <tr key={item._id ?? `${item.origen ?? 'sin-origen'}-${item.destino ?? 'sin-destino'}-${idx}`}>
                <td>{item.origen ?? '—'}</td>
                <td>{item.destino ?? '—'}</td>
                <td>{formatearTarifa(item.tarifas?.['20']?.min)}</td>
                <td>{formatearTarifa(item.tarifas?.['20']?.max)}</td>
                <td>{formatearTarifa(item.tarifas?.['40']?.min)}</td>
                <td>{formatearTarifa(item.tarifas?.['40']?.max)}</td>
                <td>{item.transito?.minDias ?? 0}</td>
                <td>{item.transito?.maxDias ?? 0}</td>
            </tr>
        ));
    };

    const primerRegistro = tarifas.length > 0 ? tarifas[0] : null;
    const estaAutenticado = Boolean(user);
    const registrosModal = Array.isArray(copiaModal?.registros) ? copiaModal.registros : [];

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
                <section className="form-container" style={{ width: "100%", maxWidth: "1050px" }}>
                    {/* ENCABEZADO CON FONDO NARANJA */}
                    <div className="form-card-header">
                        <h2>Módulo Cotizador</h2>
                        <p className="step-description">Sube la plantilla Excel para utilizar el formulario de cotizaciones.</p>
                    </div>

                    <div style={{ marginBottom: '2rem', border: '1px solid #e2e8f0', padding: '1.5rem', borderRadius: '8px', background: '#f8f9fa' }}>
                        <h3 style={{ marginTop: 0, fontSize: '1.1rem', color: '#fa8a0e' }}>Subir Excel</h3>
                        <form onSubmit={handleUpload} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".xlsx, .xls"
                                onChange={(e) => setFile(e.target.files[0])}
                                disabled={loading}
                                style={{ background: '#fff' }}
                            />
                            <button className="button-primary-blue" type="submit" disabled={loading}>
                                {loading ? 'Subiendo...' : 'Cargar Archivo'}
                            </button>
                        </form>

                        {message && (
                            <p style={{ marginTop: '1rem', marginBottom: 0, fontWeight: 'bold', color: isSuccessMessage ? '#2b8a3e' : '#dc2626' }}>
                                {message}
                            </p>
                        )}

                        {isSuccessMessage && resumenSubida && (
                            <div
                                style={{
                                    marginTop: '0.75rem',
                                    padding: '0.85rem 1rem',
                                    borderRadius: '6px',
                                    background: '#ffffff',
                                    border: '1px solid #cbd5e1',
                                    fontSize: '0.88rem',
                                    color: '#1e293b',
                                    lineHeight: 1.5,
                                    textAlign: 'left'
                                }}
                            >

                                <div style={{ marginTop: '0.5rem' }}>
                                    <strong>Nuevos ({resumenSubida.nuevos.length}):</strong>
                                    {renderListaRutas(resumenSubida.nuevos)}
                                </div>

                                <div style={{ marginTop: '0.5rem' }}>
                                    <strong>Modificados ({resumenSubida.modificados.length}):</strong>
                                    {renderListaRutas(resumenSubida.modificados)}
                                </div>

                                <div style={{ marginTop: '0.5rem' }}>
                                    <strong>Eliminados ({resumenSubida.eliminados.length}):</strong>
                                    {renderListaRutas(resumenSubida.eliminados)}
                                </div>

                                {resumenSubida.duplicados.length > 0 && (
                                    <div style={{ color: '#b45309', marginTop: '0.5rem' }}>
                                        <strong>Duplicados omitidos en Excel ({resumenSubida.duplicados.length}):</strong>
                                        {renderListaRutas(resumenSubida.duplicados)}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <h3 style={{ fontSize: '1.2rem', marginBottom: '1rem', color: '#fa8a0e' }}>Plantilla Actual</h3>

                    <div style={{ overflowX: 'auto', marginBottom: '1.5rem' }}>
                        <table className="custom-table" border="1" cellPadding="8" cellSpacing="0" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                            <thead>
                                <tr>
                                    <th>Origen</th>
                                    <th>Destino</th>
                                    <th>Tarifa 20' Min</th>
                                    <th>Tarifa 20' Max</th>
                                    <th>Tarifa 40' Min</th>
                                    <th>Tarifa 40' Max</th>
                                    <th>Tránsito Días Min</th>
                                    <th>Tránsito Días Max</th>
                                </tr>
                            </thead>
                            <tbody>
                                {renderFilasTarifas(tarifas, false)}
                            </tbody>
                        </table>
                    </div>

                    {primerRegistro && (
                        <div style={{ marginBottom: '1.5rem', fontSize: '0.9rem', borderTop: '1px solid #eee', paddingTop: '0.5rem' }}>
                            <div><strong>Fecha de creación:</strong> {primerRegistro.createdAt ? new Date(primerRegistro.createdAt).toLocaleString() : '—'}</div>
                        </div>
                    )}

                    {/* HISTORIAL DE COPIAS GUARDADAS EN historialplantilla */}
                    <div style={{ marginTop: '2rem', borderTop: '2px solid #e2e8f0', paddingTop: '1.5rem' }}>
                        <h3 style={{ fontSize: '1.2rem', marginBottom: '0.75rem', color: '#fa8a0e' }}>
                            Historial de Plantillas
                        </h3>

                        {historialCopias.length > 0 ? (
                            <div style={{ overflowX: 'auto' }}>
                                <table className="custom-table" border="1" cellPadding="8" cellSpacing="0" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                                    <thead>
                                        <tr>
                                            <th>#</th>
                                            <th>Nombre del archivo</th>
                                            <th>Fecha de creación</th>
                                            <th>Resumen</th>
                                            <th>Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {historialCopias.map((copia) => (
                                            <tr key={copia._id ?? copia.version}>
                                                <td><strong>{copia.version}</strong></td>
                                                <td>{copia.nombreArchivo}</td>
                                                <td>{copia.createdAt ? new Date(copia.createdAt).toLocaleString() : '—'}</td>
                                                <td>
                                                    <strong>Registros:</strong> {copia.resumen?.total ?? copia.registros?.length ?? 0} |{' '}
                                                    <strong>Nuevos:</strong> {copia.resumen?.nuevos ?? 0} |{' '}
                                                    <strong>Modificados:</strong> {copia.resumen?.modificados ?? 0} |{' '}
                                                    <strong>Eliminados:</strong> {copia.resumen?.eliminados ?? 0}
                                                </td>
                                                <td>
                                                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                                        <button
                                                            class="button-logout"
                                                            type="button"
                                                            onClick={() => setCopiaModal(copia)}
                                                            style={{ cursor: 'pointer', padding: '0.3rem 0.65rem' }}
                                                        >
                                                            Ver
                                                        </button>
                                                        <button
                                                            class="button-logout"
                                                            type="button"
                                                            onClick={() => setCopiaConfirmar(copia)}
                                                            style={{ cursor: 'pointer', padding: '0.3rem 0.65rem' }}
                                                        >
                                                            Cargar
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p style={{ color: '#000000' }}>Aún no hay copias registradas en el historial.</p>
                        )}
                    </div>

                    {/* Botón de "Volver" al final */}
                    <div style={{ marginTop: '2rem' }}>
                        <Link
                            to="/"
                            className="button-back"
                            style={{ textDecoration: "none", textAlign: "center", width: "100%", boxSizing: "border-box", display: "block" }}
                        >
                            Volver al dashboard
                        </Link>
                    </div>
                </section>
            </main>

            {/* MODAL PARA VER UNA COPIA DEL HISTORIAL CON ESTRUCTURA IDÉNTICA A LA PLANTILLA ACTUAL */}
            {copiaModal && (
                <div
                    onClick={() => setCopiaModal(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.6)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '1.5rem',
                        zIndex: 1000
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            backgroundColor: '#ffffff',
                            borderRadius: '10px',
                            width: '100%',
                            maxWidth: '1050px',
                            maxHeight: '85vh',
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)'
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '1rem 1.25rem',
                                borderBottom: '1px solid #e2e8f0',
                                backgroundColor: '#f8fafc'
                            }}
                        >
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#16213e' }}>
                                    Plantilla #{copiaModal.version}
                                </h3>
                                <div style={{ fontSize: '0.82rem', color: '#000000', marginTop: '0.2rem' }}>
                                    {copiaModal.createdAt ? new Date(copiaModal.createdAt).toLocaleString() : '—'} | Total registros: {registrosModal.length}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setCopiaModal(null)}
                                aria-label="Cerrar modal"
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    fontSize: '1.4rem',
                                    lineHeight: 1,
                                    cursor: 'pointer',
                                    color: '#475569',
                                    padding: '0.2rem 0.5rem'
                                }}
                            >
                                ×
                            </button>
                        </div>

                        <div style={{ padding: '1.25rem', overflowY: 'auto', overflowX: 'auto' }}>
                            <table className="custom-table" border="1" cellPadding="8" cellSpacing="0" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                                <thead>
                                    <tr>
                                        <th>Origen</th>
                                        <th>Destino</th>
                                        <th>Tarifa 20' Min</th>
                                        <th>Tarifa 20' Max</th>
                                        <th>Tarifa 40' Min</th>
                                        <th>Tarifa 40' Max</th>
                                        <th>Tránsito Días Min</th>
                                        <th>Tránsito Días Max</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {renderFilasTarifas(registrosModal, true)}
                                </tbody>
                            </table>
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'flex-end',
                                padding: '0.85rem 1.25rem',
                                borderTop: '1px solid #e2e8f0',
                                backgroundColor: '#f8fafc'
                            }}
                        >
                            <button
                                type="button"
                                className="button-primary-blue"
                                onClick={() => setCopiaModal(null)}
                            >
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL DE CONFIRMACIÓN PARA REEMPLAZAR PLANTILLA ACTUAL */}
            {copiaConfirmar && (
                <div
                    onClick={() => !cargandoVersion && setCopiaConfirmar(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.6)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '1.5rem',
                        zIndex: 1100
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            backgroundColor: '#ffffff',
                            borderRadius: '10px',
                            width: '100%',
                            maxWidth: '460px',
                            padding: '1.5rem',
                            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)'
                        }}
                    >
                        <h3 style={{ marginTop: 0, marginBottom: '0.6rem', fontSize: '1.15rem', color: '#16213e' }}>
                            ¿Reemplazar la plantilla actual con esta versión?
                        </h3>
                        <p style={{ margin: '0 0 1.25rem 0', fontSize: '0.92rem', color: '#475569' }}>
                            Se cargará la plantilla #{copiaConfirmar.version} en la tabla actual.
                        </p>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button
                                type="button"
                                onClick={() => setCopiaConfirmar(null)}
                                disabled={cargandoVersion}
                                style={{
                                    cursor: cargandoVersion ? 'not-allowed' : 'pointer',
                                    padding: '0.45rem 1rem',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#f8fafc',
                                    color: '#1e293b',
                                    fontWeight: '600'
                                }}
                            >
                                No
                            </button>
                            <button
                                type="button"
                                className="button-primary-blue"
                                onClick={handleConfirmarCargaCopia}
                                disabled={cargandoVersion}
                            >
                                {cargandoVersion ? 'Cargando...' : 'Sí'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}