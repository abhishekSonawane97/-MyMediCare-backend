import mongoose from 'mongoose';

const customerMedicineSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  medicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine', required: true },
  quantityPerCycle: { type: Number, required: true },
  cycleDays: { type: Number, required: true }, // e.g., 30 days
  lastPurchaseDate: { type: Date, required: true },
  nextRefillDate: { type: Date, required: true }, // Calculated
  reminderDaysBefore: { type: Number, default: 2 },
  active: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model('CustomerMedicine', customerMedicineSchema);