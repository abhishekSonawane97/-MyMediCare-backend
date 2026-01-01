import mongoose from 'mongoose';

const inventorySchema = new mongoose.Schema({
  medicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine', required: true },
  batchNumber: { type: String, required: true },
  expiryDate: { type: Date, required: true },
  section: String,
  boxName: String,
  quantity: { type: Number, default: 0, min: 0 },
  mrp: { type: Number, required: true, default: 0 },
  purchasePrice: { type: Number, required: true, default: 0 }
}, { timestamps: true });

export default mongoose.model('Inventory', inventorySchema);