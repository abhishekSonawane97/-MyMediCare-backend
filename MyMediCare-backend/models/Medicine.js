import mongoose from 'mongoose';

const medicineSchema = new mongoose.Schema({
  name: { type: String, required: true },
  brand: { type: String, required: true },
  salts: [String],
  category: String,
  imageUrl: String,
  searchViewCount: { type: Number, default: 0 },
  searchClickCount: { type: Number, default: 0 }
}, { timestamps: true });

// Compound index to prevent duplicates and speed up search
medicineSchema.index({ name: 1, brand: 1 }, { unique: true });

export default mongoose.model('Medicine', medicineSchema);