import mongoose from 'mongoose';

const notificationLogSchema = new mongoose.Schema({
  customerMedicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'CustomerMedicine' },
  sentTo: { type: String, enum: ['CUSTOMER', 'STAFF'], required: true },
  phoneNumber: { type: String, required: true },
  message: { type: String, required: true },
  status: { type: String, enum: ['SUCCESS', 'FAILED'], default: 'SUCCESS' },
  sentAt: { type: Date, default: Date.now }
});

export default mongoose.model('NotificationLog', notificationLogSchema);