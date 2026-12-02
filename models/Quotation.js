import mongoose from 'mongoose';

const quotationSchema = new mongoose.Schema({
    numeroReferencia: {
        type: Number,
        unique: true,
        sparse: true,
        index: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    tipoOperacion: {
        type: String,
        enum: ['Importacion', 'Exportacion'],
        required: true,
        default: 'Importacion'
    },
    origen: {
        type: String,
        required: true
    },
    destino: {
        type: String,
        required: true
    },
    tarifas: {
        min: { type: Number, required: true },
        max: { type: Number, required: true }
    },
    transito: {
        minDias: { type: Number, required: true },
        maxDias: { type: Number, required: true }
    },
    weight: {
        type: Number,
        required: true,
        min: 0.00001,
        max: 250000
    },
    contenedores: {
        type: Number,
        required: true,
        min: 1,
        default: 1
    },
    valorCarga: {
        type: Number,
        required: false
    },
    costosVarios: {
        type: Number,
        required: false
    },
    precio: {
        min: { type: Number, required: false },
        max: { type: Number, required: false }
    },
    precioCLP: {
        min: { type: Number, required: false },
        max: { type: Number, required: false }
    },
    tasaArancel: {
        type: Number,
        required: false
    },
    tasaDolar: {
        type: Number,
        required: false
    },
    description: {
        type: String,
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now,
        index: true
    }
});

export default mongoose.model(
    'Quotation',
    quotationSchema,
    'quotations'
);