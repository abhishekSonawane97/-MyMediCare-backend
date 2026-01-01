import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  phoneNumber: { type: String, required: true, unique: true },
  notes: String
}, { timestamps: true });

customerSchema.index({ name: 'text', phoneNumber: 'text', notes: 'text' });

export default mongoose.model('Customer', customerSchema);