import mongoose from 'mongoose';

const tarifaCotizadorSchema = new mongoose.Schema(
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
  {
    timestamps: true,
    collection: 'tarifascotizador'
  }
);

tarifaCotizadorSchema.index({ origen: 1, destino: 1 }, { unique: true });

export default mongoose.model('TarifaCotizador', tarifaCotizadorSchema);