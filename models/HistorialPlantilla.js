// models/HistorialPlantilla.js
import mongoose from 'mongoose';

const registroPlantillaSchema = new mongoose.Schema(
  {
    orden: { type: Number, default: 0 },
    origen: { type: String, required: true, trim: true },
    destino: { type: String, required: true, trim: true },
    tarifas: {
      "20": {
        min: { type: Number, required: true },
        max: { type: Number, required: true }
      },
      "40": {
        min: { type: Number, required: true },
        max: { type: Number, required: true }
      }
    },
    transito: {
      minDias: { type: Number, required: true },
      maxDias: { type: Number, required: true }
    }
  },
  { _id: false }
);

const historialPlantillaSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true, unique: true },
    nombreArchivo: { type: String, required: true, trim: true },
    resumen: {
      total: { type: Number, default: 0 },
      nuevos: { type: Number, default: 0 },
      modificados: { type: Number, default: 0 },
      eliminados: { type: Number, default: 0 }
    },
    registros: { type: [registroPlantillaSchema], default: [] }
  },
  {
    timestamps: true,
    collection: 'historialplantilla'
  }
);

export default mongoose.model('HistorialPlantilla', historialPlantillaSchema);