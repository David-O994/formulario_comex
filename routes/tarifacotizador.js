import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import multer from 'multer';
import XLSX from 'xlsx';
import TarifaCotizador from '../models/TarifaCotizador.js';
import HistorialPlantilla from '../models/HistorialPlantilla.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

const COLUMNAS_ESPERADAS = [
    'Puerto Origen',
    'Puerto Destino',
    "Tarifa 20' Min (US$)",
    "Tarifa 20' Max (US$)",
    "Tarifa 40' Min (US$)",
    "Tarifa 40' Max (US$)",
    'Transito Min (dias)',
    'Transito Max (dias)'
];

const COLUMNAS_NUMERICAS = new Set([
    "Tarifa 20' Min (US$)",
    "Tarifa 20' Max (US$)",
    "Tarifa 40' Min (US$)",
    "Tarifa 40' Max (US$)",
    'Transito Min (dias)',
    'Transito Max (dias)'
]);

const normalizarClave = (origen, destino) =>
    `${String(origen || '').trim().toLowerCase()}__${String(destino || '').trim().toLowerCase()}`;

const parsearNumeroEstricto = (valor) => {
    if (typeof valor === 'number') {
        return Number.isFinite(valor) ? valor : NaN;
    }
    if (typeof valor === 'string') {
        const limpio = valor.trim();
        if (!limpio) return NaN;
        const normalizado = limpio.replace(',', '.');
        if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(normalizado)) {
            return NaN;
        }
        const num = Number(normalizado);
        return Number.isFinite(num) ? num : NaN;
    }
    return NaN;
};

const encontrarFilaEncabezados = (rows = []) => {
    for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
        const fila = rows[rIdx] || [];
        const headersTrim = fila.map((h) => String(h ?? '').trim());
        const coincidenTodas = COLUMNAS_ESPERADAS.every((col) => headersTrim.includes(col));
        if (coincidenTodas) {
            return { headerRowIndex: rIdx, headersTrim };
        }
    }
    return null;
};

const validarMatrizExcel = (rows) => {
    const errores = [];

    if (!Array.isArray(rows) || rows.length === 0) {
        return ['El archivo está vacío.'];
    }
    
    const encontrado = encontrarFilaEncabezados(rows);
    if (!encontrado) {
        return [
            `El archivo no cumple con el formato requerido. Debe tener las siguientes columnas: ${COLUMNAS_ESPERADAS.join(', ')}.`
        ];
    }

    const { headerRowIndex, headersTrim } = encontrado;
    const indicePorColumna = new Map();

    for (const col of COLUMNAS_ESPERADAS) {
        indicePorColumna.set(col, headersTrim.indexOf(col));
    }

    const registros = [];
    let filasConDatos = 0;

    for (let rIdx = headerRowIndex + 1; rIdx < rows.length; rIdx += 1) {
        const fila = rows[rIdx] || [];
        const numeroFilaExcel = rIdx + 1;

        const tieneAlgoEnColumnasRequeridas = COLUMNAS_ESPERADAS.some((col) => {
            const cIdx = indicePorColumna.get(col);
            const celda = fila[cIdx];
            return celda !== null && celda !== undefined && String(celda).trim() !== '';
        });
        
        if (!tieneAlgoEnColumnasRequeridas) {
            continue;
        }

        filasConDatos += 1;
        const objetoFila = {};

        for (const nombreCol of COLUMNAS_ESPERADAS) {
            const cIdx = indicePorColumna.get(nombreCol);
            const celda = fila[cIdx];

            // Condición 1: celda vacía en cualquiera de las 8 columnas requeridas
            if (celda === null || celda === undefined || String(celda).trim() === '') {
                errores.push(`Fila ${numeroFilaExcel}, columna "${nombreCol}": valor vacío.`);
                continue;
            }

            // Condición 2: valores numéricos en tarifas y tránsito
            if (COLUMNAS_NUMERICAS.has(nombreCol)) {
                const num = parsearNumeroEstricto(celda);
                if (Number.isNaN(num)) {
                    errores.push(
                        `Fila ${numeroFilaExcel}, columna "${nombreCol}": "${celda}" no es un número válido.`
                    );
                    continue;
                }
                objetoFila[nombreCol] = num;
            } else {
                objetoFila[nombreCol] = String(celda).trim();
            }
        }
        
        registros.push(objetoFila);
    }
    
    if (filasConDatos === 0) {
        errores.push('El archivo no contiene filas con datos para importar.');
    }
    return { errores, registros };
};

const obtenerCamposModificados = (anterior, actual) => {
    const cambios = [];

    if (Number(anterior.tarifas?.['20']?.min ?? 0) !== Number(actual.tarifas?.['20']?.min ?? 0)) {
        cambios.push("Tarifa 20' Min");
    }
    if (Number(anterior.tarifas?.['20']?.max ?? 0) !== Number(actual.tarifas?.['20']?.max ?? 0)) {
        cambios.push("Tarifa 20' Max");
    }
    if (Number(anterior.tarifas?.['40']?.min ?? 0) !== Number(actual.tarifas?.['40']?.min ?? 0)) {
        cambios.push("Tarifa 40' Min");
    }
    if (Number(anterior.tarifas?.['40']?.max ?? 0) !== Number(actual.tarifas?.['40']?.max ?? 0)) {
        cambios.push("Tarifa 40' Max");
    }
    if (Number(anterior.transito?.minDias ?? 0) !== Number(actual.transito?.minDias ?? 0)) {
        cambios.push('Tránsito Días Min');
    }
    if (Number(anterior.transito?.maxDias ?? 0) !== Number(actual.transito?.maxDias ?? 0)) {
        cambios.push('Tránsito Días Max');
    }

    return cambios;
};

const serializarRegistrosParaComparar = (registros = []) => {
    return [...registros]
        .map((reg) => ({
            clave: normalizarClave(reg.origen, reg.destino),
            t20Min: Number(reg.tarifas?.['20']?.min ?? 0),
            t20Max: Number(reg.tarifas?.['20']?.max ?? 0),
            t40Min: Number(reg.tarifas?.['40']?.min ?? 0),
            t40Max: Number(reg.tarifas?.['40']?.max ?? 0),
            minDias: Number(reg.transito?.minDias ?? 0),
            maxDias: Number(reg.transito?.maxDias ?? 0),
        }))
        .sort((a, b) => a.clave.localeCompare(b.clave));
    };

const sonListasIdenticas = (listaA = [], listaB = []) => {
    const normA = serializarRegistrosParaComparar(listaA);
    const normB = serializarRegistrosParaComparar(listaB);
    if (normA.length !== normB.length) return false;
    
    for (let i = 0; i < normA.length; i += 1) {
        const a = normA[i];
        const b = normB[i];
        if (
            a.clave !== b.clave ||
            a.t20Min !== b.t20Min ||
            a.t20Max !== b.t20Max ||
            a.t40Min !== b.t40Min ||
            a.t40Max !== b.t40Max ||
            a.minDias !== b.minDias ||
            a.maxDias !== b.maxDias
        ) {
            return false;
        }
    }
    return true;
};

// POST: Validar estrictamente el Excel, bloquear si coincide con copias previas; si es válido e inédito, sincronizar y guardar copia

router.post('/upload', authMiddleware, upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'No se ha subido ningún archivo.' });
        }

        const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
        const sheetName = workbook.SheetNames.includes('Tarifas Referencia')
            ? 'Tarifas Referencia'
            : workbook.SheetNames[0];

        const worksheet = workbook.Sheets[sheetName];
        const matriz = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: null });

        const resultadoValidacion = validarMatrizExcel(matriz);
        if (Array.isArray(resultadoValidacion)) {
            return res.status(400).json({
                message: resultadoValidacion.join(' '),
                errors: resultadoValidacion
            });
        }

        const { errores, registros } = resultadoValidacion;
        if (errores.length > 0) {
            const previewErrores = errores.slice(0, 8).join(' | ');
            const extraCount = errores.length > 8 ? ` (+${errores.length - 8} errores más)` : '';

            return res.status(400).json({
                message: `${previewErrores}${extraCount}`,
                errors: errores
            });
        }

        const registrosFormatted = registros.map((row) => ({
            origen: row['Puerto Origen'],
            destino: row['Puerto Destino'],
            tarifas: {
                "20": {
                    min: row["Tarifa 20' Min (US$)"],
                    max: row["Tarifa 20' Max (US$)"]
                },
                "40": {
                    min: row["Tarifa 40' Min (US$)"],
                    max: row["Tarifa 40' Max (US$)"]
                }
            },
            transito: {
                minDias: row['Transito Min (dias)'],
                maxDias: row['Transito Max (dias)']
            }
        }));

        // 1. Deduplicar dentro del mismo archivo Excel manteniendo el orden de aparición
        const vistosEnArchivo = new Set();
        const registrosUnicos = [];
        const duplicadosEnArchivo = [];

        for (const item of registrosFormatted) {
            const clave = normalizarClave(item.origen, item.destino);

            if (vistosEnArchivo.has(clave)) {
                duplicadosEnArchivo.push(`${item.origen} → ${item.destino}`);
            } else {
                vistosEnArchivo.add(clave);
                registrosUnicos.push({
                    ...item,
                    orden: registrosUnicos.length + 1
                });
            }
        }

        const duplicadosUnicosArchivo = [...new Set(duplicadosEnArchivo)];

        // 2. Obtener todas las copias guardadas en historialplantilla (más reciente primero)
        const todasLasCopias = await HistorialPlantilla.find().sort({ version: -1 }).lean();
        const ultimaCopia = todasLasCopias[0] || null;

        if (ultimaCopia && sonListasIdenticas(ultimaCopia.registros, registrosUnicos)) {
            return res.status(409).json({
                message: `El archivo es idéntico a la plantilla #${ultimaCopia.version} (plantilla actual).`,
                isDuplicate: true,
                coincideConVersion: ultimaCopia.version,
                duplicates: duplicadosUnicosArchivo
            });
        }

        const copiaCoincidenteAnterior = todasLasCopias
            .slice(1)
            .find((copia) => sonListasIdenticas(copia.registros, registrosUnicos));

        if (copiaCoincidenteAnterior) {
            return res.status(409).json({
                message: `El archivo es idéntico a la plantilla #${copiaCoincidenteAnterior.version} del historial. Se recomienda cargar esa en su lugar.`,
                isDuplicate: true,
                coincideConVersion: copiaCoincidenteAnterior.version,
                duplicates: duplicadosUnicosArchivo
            });
        }

        // 3. Calcular cambios respecto a la última copia (para el resumen)
        const registrosAnteriores = ultimaCopia?.registros || [];

        const mapaAnteriores = new Map(
            registrosAnteriores.map((reg) => [
                normalizarClave(reg.origen, reg.destino),
                reg
            ])
        );

        const clavesActuales = new Set(
            registrosUnicos.map((reg) => normalizarClave(reg.origen, reg.destino))
        );

        const nuevosList = [];
        const modificadosList = [];

        for (const actual of registrosUnicos) {
            const clave = normalizarClave(actual.origen, actual.destino);
            const anterior = mapaAnteriores.get(clave);

            if (!anterior) {
                nuevosList.push(`${actual.origen} → ${actual.destino}`);
            } else {
                const camposCambiados = obtenerCamposModificados(anterior, actual);

                if (camposCambiados.length > 0) {
                    modificadosList.push(
                        `${actual.origen} → ${actual.destino} [${camposCambiados.join(', ')}]`
                    );
                }
            }
        }

        const eliminadosList = registrosAnteriores
            .filter((ant) => !clavesActuales.has(normalizarClave(ant.origen, ant.destino)))
            .map((ant) => `${ant.origen} → ${ant.destino}`);

        // 4. Sincronizar colección vigente tarifascotizador
        const existentesEnBD = await TarifaCotizador.find().select('_id origen destino');

        const idsAEliminar = existentesEnBD
            .filter((doc) => !clavesActuales.has(normalizarClave(doc.origen, doc.destino)))
            .map((doc) => doc._id);

        const operaciones = registrosUnicos.map((reg) => ({
            updateOne: {
                filter: {
                    origen: reg.origen,
                    destino: reg.destino
                },
                update: {
                    $set: {
                        orden: reg.orden,
                        origen: reg.origen,
                        destino: reg.destino,
                        tarifas: reg.tarifas,
                        transito: reg.transito
                    }
                },
                upsert: true
            }
        }));

        if (operaciones.length > 0) {
            await TarifaCotizador.bulkWrite(operaciones);
        }

        if (idsAEliminar.length > 0) {
            await TarifaCotizador.deleteMany({ _id: { $in: idsAEliminar } });
        }

        // 5. Guardar nueva copia en historialplantilla
        const siguienteVersion = (ultimaCopia?.version ?? 0) + 1;

        const resumen = {
            total: registrosUnicos.length,
            nuevos: nuevosList.length,
            modificados: modificadosList.length,
            eliminados: eliminadosList.length
        };

        const nuevaCopia = await HistorialPlantilla.create({
            version: siguienteVersion,
            nombreArchivo: req.file.originalname || `plantilla_v${siguienteVersion}.xlsx`,
            resumen,
            registros: registrosUnicos
        });

        const mensajeExito = `Plantilla #${siguienteVersion} guardada`;

        return res.status(201).json({
            message: mensajeExito,
            version: siguienteVersion,
            resumen,
            nuevos: nuevosList,
            modificados: modificadosList,
            eliminados: eliminadosList,
            hasDuplicates: duplicadosUnicosArchivo.length > 0,
            duplicates: duplicadosUnicosArchivo,
            copia: nuevaCopia
        });
    } catch (error) {
        console.error('Error al procesar el Excel:', error);
        res.status(500).json({ message: 'Error interno al procesar el archivo' });
    }
});

// POST: Reemplazar la plantilla actual (tarifascotizador) con una versión específica de historialplantilla
router.post('/cargar/:version', authMiddleware, async (req, res) => {
    try {
        const versionNum = Number(req.params.version);

        if (!Number.isInteger(versionNum) || versionNum <= 0) {
            return res.status(400).json({ message: 'Versión de copia no válida.' });
        }

        const copiaElegida = await HistorialPlantilla.findOne({ version: versionNum }).lean();

        if (!copiaElegida) {
            return res.status(404).json({
                message: `No se encontró la plantilla #${versionNum} en el historial.`
            });
        }

        const registrosRestaurar = (copiaElegida.registros || []).map((reg, index) => ({
            orden: reg.orden ?? index + 1,
            origen: reg.origen,
            destino: reg.destino,
            tarifas: {
                "20": {
                    min: Number(reg.tarifas?.['20']?.min ?? 0),
                    max: Number(reg.tarifas?.['20']?.max ?? 0)
                },
                "40": {
                    min: Number(reg.tarifas?.['40']?.min ?? 0),
                    max: Number(reg.tarifas?.['40']?.max ?? 0)
                }
            },
            transito: {
                minDias: Number(reg.transito?.minDias ?? 0),
                maxDias: Number(reg.transito?.maxDias ?? 0)
            }
        }));

        await TarifaCotizador.deleteMany({});

        if (registrosRestaurar.length > 0) {
            await TarifaCotizador.insertMany(registrosRestaurar);
        }

        return res.status(200).json({
            message: `Plantilla actual reemplazada con la plantilla #${copiaElegida.version}.`,
            version: copiaElegida.version,
            count: registrosRestaurar.length
        });
    } catch (error) {
        console.error('Error al cargar copia desde el historial:', error);
        res.status(500).json({ message: 'Error interno al cargar la versión seleccionada' });
    }
});

// GET: Obtener todos los registros de la tabla vigente tarifascotizador
router.get('/', async (req, res) => {
    try {
        const tarifas = await TarifaCotizador.find().sort({ orden: 1, _id: 1 });
        res.json(tarifas);
    } catch (error) {
        res.status(500).json({ message: 'Error al obtener las tarifas' });
    }
});

// GET: Obtener historial de copias subidas (historialplantilla)
router.get('/historial', async (req, res) => {
    try {
        const copias = await HistorialPlantilla.find().sort({ version: -1 });
        res.json(copias);
    } catch (error) {
        res.status(500).json({ message: 'Error al obtener el historial de plantillas' });
    }
});

export default router;