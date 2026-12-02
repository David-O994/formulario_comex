import express from 'express';
import mongoose from 'mongoose';
import Quotation from '../models/Quotation.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = express.Router();

const TIPOS_OPERACION_VALIDOS = ['Importacion', 'Exportacion'];
const LIMITE_TONELADAS = 250000;
const LIMITE_POR_PAGINA_DEFECTO = 50;

// Autorizar exclusivamente al administrador.
function adminMiddleware(req, res, next) {
    if (req.user?.role !== 'admin') {
        return res.status(403).json({
            error: 'No tienes permisos para consultar todas las cotizaciones'
        });
    }

    next();
}

// Función auxiliar para obtener el valor actual del dólar desde mindicador.cl
async function obtenerValorDolar() {
    try {
        const respuesta = await fetch('https://mindicador.cl/api/dolar');

        if (!respuesta.ok) {
            throw new Error('No se pudo conectar con mindicador.cl');
        }

        const data = await respuesta.json();

        // mindicador.cl retorna un arreglo 'serie' donde el primer elemento [0] es el valor más reciente.
        if (data && data.serie && data.serie.length > 0) {
            return Number(data.serie[0].valor);
        }

        return null;
    } catch (error) {
        console.error('Error al obtener la tasa del dólar:', error);
        return null;
    }
}

// Obtener siguiente número correlativo de cotización de forma atómica
async function obtenerSiguienteReferencia() {
    const countersCollection = mongoose.connection.collection('counters');
    const resultado = await countersCollection.findOneAndUpdate(
        { _id: 'cotizacion_referencia' },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: 'after' }
    );

    const doc = resultado?.value ?? resultado;
    return Number(doc?.seq || 1);
}

// Construir filtro de búsqueda por referencia y rango de fechas
function construirFiltroCotizaciones(queryParams, baseFiltro = {}) {
    const filtro = { ...baseFiltro };
    const { referencia, fechaDesde, fechaHasta } = queryParams;

    if (referencia !== undefined && String(referencia).trim() !== '') {
        const numRef = Number(String(referencia).trim());
        if (Number.isInteger(numRef) && numRef > 0) {
            filtro.numeroReferencia = numRef;
        } else {
            // Si ingresan una referencia inválida/inexistente, forzamos resultado vacío
            filtro.numeroReferencia = -1;
        }
    }

    const rangoFecha = {};
    if (fechaDesde && String(fechaDesde).trim() !== '') {
        const desde = new Date(`${String(fechaDesde).trim()}T00:00:00.000`);
        if (!Number.isNaN(desde.getTime())) {
            rangoFecha.$gte = desde;
        }
    }

    if (fechaHasta && String(fechaHasta).trim() !== '') {
        const hasta = new Date(`${String(fechaHasta).trim()}T23:59:59.999`);
        if (!Number.isNaN(hasta.getTime())) {
            rangoFecha.$lte = hasta;
        }
    }

    if (Object.keys(rangoFecha).length > 0) {
        filtro.createdAt = rangoFecha;
    }

    return filtro;
}

async function consultarCotizacionesPaginadas(req, baseFiltro = {}, conUsuario = false) {
    const pageRaw = Number.parseInt(req.query.page, 10);
    const limitRaw = Number.parseInt(req.query.limit, 10);

    const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;
    const limit =
        Number.isInteger(limitRaw) && limitRaw > 0 && limitRaw <= 200
            ? limitRaw
            : LIMITE_POR_PAGINA_DEFECTO;

    const filtro = construirFiltroCotizaciones(req.query, baseFiltro);
    const skip = (page - 1) * limit;

    let consulta = Quotation.find(filtro)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit);

    if (conUsuario) {
        consulta = consulta.populate('userId', 'username');
    }

    const [items, total] = await Promise.all([
        consulta.lean(),
        Quotation.countDocuments(filtro)
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
        items,
        pagination: {
            page,
            limit,
            total,
            totalPages
        }
    };
}

// Crear cotización: requiere autenticación.
router.post('/', authMiddleware, async (req, res) => {
    try {
        const {
            tipoOperacion,
            origen,
            destino,
            weight,
            valorCarga,
            costosVarios,
            description,
            contenedores,
            tarifas,
            transito,
            tasaArancel,
            precio
        } = req.body;

        const operacionNormalizada = tipoOperacion || 'Importacion';
        const pesoToneladas = Number(weight);

        if (
            !TIPOS_OPERACION_VALIDOS.includes(operacionNormalizada) ||
            typeof origen !== 'string' ||
            !origen.trim() ||
            typeof destino !== 'string' ||
            !destino.trim() ||
            typeof description !== 'string' ||
            !description.trim() ||
            description.length > 200 ||
            weight === undefined ||
            weight === null ||
            !Number.isFinite(pesoToneladas) ||
            pesoToneladas <= 0 ||
            pesoToneladas > LIMITE_TONELADAS ||
            !contenedores ||
            !tarifas ||
            typeof tarifas.min !== 'number' ||
            typeof tarifas.max !== 'number' ||
            !transito ||
            typeof transito.minDias !== 'number' ||
            typeof transito.maxDias !== 'number'
        ) {
            return res.status(400).json({
                error: 'Los datos de la cotización no son válidos'
            });
        }

        const tieneValorCarga =
            valorCarga !== undefined &&
            valorCarga !== '' &&
            valorCarga !== null &&
            Number.isFinite(Number(valorCarga)) &&
            Number(valorCarga) >= 0;

        const tieneCostosVarios =
            costosVarios !== undefined &&
            costosVarios !== '' &&
            costosVarios !== null &&
            Number.isFinite(Number(costosVarios)) &&
            Number(costosVarios) >= 0;

        const tieneTasaArancel =
            tasaArancel !== undefined &&
            tasaArancel !== '' &&
            tasaArancel !== null &&
            Number.isFinite(Number(tasaArancel));

        const tienePrecioUsd =
            precio &&
            typeof precio.min === 'number' &&
            typeof precio.max === 'number' &&
            Number.isFinite(precio.min) &&
            Number.isFinite(precio.max);

        const tasaDolar = await obtenerValorDolar();
        const numeroReferencia = await obtenerSiguienteReferencia();

        let precioCLPFinal = undefined;

        if (tienePrecioUsd && tasaDolar) {
            precioCLPFinal = {
                min: Number(precio.min) * tasaDolar,
                max: Number(precio.max) * tasaDolar
            };
        }

        const quotation = new Quotation({
            numeroReferencia,
            userId: req.user.userId,
            tipoOperacion: operacionNormalizada,
            origen: origen.trim(),
            destino: destino.trim(),
            weight: pesoToneladas,
            valorCarga: tieneValorCarga ? Number(valorCarga) : undefined,
            costosVarios: tieneCostosVarios ? Number(costosVarios) : undefined,
            tasaArancel: tieneTasaArancel ? Number(tasaArancel) : undefined,
            precio: tienePrecioUsd
                ? {
                    min: Number(precio.min),
                    max: Number(precio.max)
                }
                : undefined,
            precioCLP: precioCLPFinal,
            tasaDolar: tasaDolar || undefined,
            description: description.trim(),
            contenedores: Number(contenedores),
            tarifas: {
                min: Number(tarifas.min),
                max: Number(tarifas.max)
            },
            transito: {
                minDias: Number(transito.minDias),
                maxDias: Number(transito.maxDias)
            }
        });

        await quotation.save();

        return res.status(201).json({
            message: `Cotización #${numeroReferencia} creada correctamente`,
            quotation
        });
    } catch (error) {
        console.error('Error al crear cotización:', error);

        return res.status(500).json({
            error: 'Error al crear cotización'
        });
    }
});

// Historial global: solo administrador.
router.get(
    '/admin/all',
    authMiddleware,
    adminMiddleware,
    async (req, res) => {
        try {
            const resultado = await consultarCotizacionesPaginadas(req, {}, true);
            return res.json(resultado);
        } catch (error) {
            console.error('Error al obtener el historial global:', error);

            return res.status(500).json({
                error: 'Error al obtener el historial de cotizaciones'
            });
        }
    }
);

// Listar únicamente las cotizaciones del usuario autenticado.
router.get('/mis-cotizaciones', authMiddleware, async (req, res) => {
    try {
        const resultado = await consultarCotizacionesPaginadas(
            req,
            { userId: req.user.userId },
            false
        );
        return res.json(resultado);
    } catch (error) {
        console.error('Error al obtener cotizaciones del usuario:', error);

        return res.status(500).json({
            error: 'Error al obtener el historial'
        });
    }
});

router.get('/', authMiddleware, async (req, res) => {
    try {
        const resultado = await consultarCotizacionesPaginadas(
            req,
            { userId: req.user.userId },
            false
        );
        return res.json(resultado);
    } catch (error) {
        console.error('Error al obtener cotizaciones:', error);

        return res.status(500).json({
            error: 'Error al obtener cotizaciones'
        });
    }
});

export default router;