import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

// Models
import User from './models/User.js';
import Medicine from './models/Medicine.js';
import Inventory from './models/Inventory.js';
import Customer from './models/Customer.js';
import CustomerMedicine from './models/CustomerMedicine.js';
import NotificationLog from './models/NotificationLog.js';

const app = express();
const PORT = process.env.PORT || 5678;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_key_123';
const STAFF_PHONE_NUMBER = '+918983340017';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://abhisheksonaw:MaRR1EfrsBlAfTeR@cluster0.6x6svzl.mongodb.net/medfinder?appName=Cluster0';

// Middleware
app.use(cors({
  origin: '*', 
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// --- Database Connection ---
mongoose.connect(MONGODB_URI)
  .then(() => console.log('✅ MongoDB Connected to Atlas Successfully'))
  .catch(err => {
    console.error('❌ MongoDB Connection Error:', err.message);
  });

// Seed Admin
const seedAdmin = async () => {
  try {
    const count = await User.countDocuments();
    if (count === 0) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await User.create({ username: 'admin', password: hashedPassword, role: 'ADMIN' });
      console.log('Admin account created: admin / admin123');
    }
  } catch (error) {
    console.error('Error seeding admin:', error.message);
  }
};
mongoose.connection.once('open', seedAdmin);

// --- Auth Middleware ---
const auth = (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Access denied' });

  try {
    const verified = jwt.verify(token, JWT_SECRET);
    req.user = verified;
    next();
  } catch (err) {
    res.status(400).json({ error: 'Invalid token' });
  }
};

// --- Helpers ---
const calculateNextRefill = (lastDate, cycleDays) => {
  const d = new Date(lastDate);
  d.setDate(d.getDate() + parseInt(cycleDays));
  return d;
};

// --- SMS Service (Simulated) ---
const sendSMS = async (to, message, customerMedicineId, recipientType) => {
  console.log(`\n📱 [SMS SIMULATION] To: ${to}`);
  console.log(`📝 Message: ${message}`);
  
  // In a real app, you would await Twilio/SNS API call here.
  // For now, we simulate success.
  
  await NotificationLog.create({
    customerMedicineId,
    sentTo: recipientType,
    phoneNumber: to,
    message,
    status: 'SUCCESS',
    sentAt: new Date()
  });
};

// --- Scheduler (Simple Interval based) ---
// Checks every hour if it's 9:00 AM (server time) to run reminders
const runDailyReminders = async () => {
  console.log('⏰ Checking for reminders...');
  
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Find active medicines
    const activeSubs = await CustomerMedicine.find({ active: true })
      .populate('customerId')
      .populate('medicineId');

    for (const sub of activeSubs) {
      const nextRefill = new Date(sub.nextRefillDate);
      nextRefill.setHours(0,0,0,0);

      const reminderDate = new Date(nextRefill);
      reminderDate.setDate(reminderDate.getDate() - sub.reminderDaysBefore);

      // Check if today is the reminder day
      if (today.getTime() === reminderDate.getTime()) {
        
        // 1. Check if we already sent a reminder today for this ID to avoid dupes
        const alreadySent = await NotificationLog.findOne({
          customerMedicineId: sub._id,
          sentTo: 'CUSTOMER',
          sentAt: { $gte: today }
        });

        if (!alreadySent) {
          // 2. Check Inventory Stock
          const inventoryItems = await Inventory.find({ medicineId: sub.medicineId._id });
          const totalStock = inventoryItems.reduce((sum, item) => {
            // Only count non-expired stock
            if (new Date(item.expiryDate) > new Date()) return sum + item.quantity;
            return sum;
          }, 0);

          const isStockLow = totalStock < sub.quantityPerCycle;

          // 3. Send Customer SMS
          const custMsg = `Hello ${sub.customerId.name}, Your medicine ${sub.medicineId.name} will finish in ${sub.reminderDaysBefore} days. Please collect it. Thank you.`;
          await sendSMS(sub.customerId.phoneNumber, custMsg, sub._id, 'CUSTOMER');

          // 4. Send Staff SMS
          let staffMsg = `Reminder: Customer ${sub.customerId.name} needs ${sub.medicineId.name} on ${nextRefill.toLocaleDateString()}. Current Stock: ${totalStock}.`;
          if (isStockLow) staffMsg += ` ⚠️ LOW STOCK ALERT`;
          
          await sendSMS(STAFF_PHONE_NUMBER, staffMsg, sub._id, 'STAFF');
        }
      }
    }
  } catch (err) {
    console.error('❌ Error in reminder job:', err);
  }
};

// Start scheduler (Check every hour)
setInterval(() => {
  const now = new Date();
  // Run only if hour is 9 (9 AM)
  if (now.getHours() === 9) {
    runDailyReminders();
  }
}, 1000 * 60 * 60);

// Also run once on startup for debugging (optional, removed for prod safety)
// setTimeout(runDailyReminders, 5000); 


// --- API Routes ---

app.get('/api/health', (req, res) => {
  const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  res.json({ status: 'ok', database: dbStatus, timestamp: new Date() });
});

// Auth Routes (Existing)
app.post('/api/auth/login', async (req, res) => {
  try {
      const { username, password } = req.body;
      const user = await User.findOne({ username });
      if (!user) return res.status(400).json({ error: 'User not found' });
      const validPass = await bcrypt.compare(password, user.password);
      if (!validPass) return res.status(400).json({ error: 'Invalid password' });
      const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '12h' });
      res.json({ id: user._id, username: user.username, role: user.role, token });
  } catch(e) { res.status(500).json({error: "Login failed"}); }
});

// Medicine & Inventory Routes (Existing - condensed for brevity)
app.get('/api/medicines/search', auth, async (req, res) => {
    // ... existing search logic ...
    try {
        const { q = '', includeExpired = 'false' } = req.query;
        const isIncludeExpired = includeExpired === 'true';
        const regex = new RegExp(q, 'i');
        const medicines = await Medicine.find({
          $or: [{ name: regex }, { brand: regex }, { category: regex }, { salts: regex }]
        }).lean();
    
        const now = new Date();
        const thirtyDaysFromNow = new Date();
        thirtyDaysFromNow.setDate(now.getDate() + 30);
    
        const results = await Promise.all(medicines.map(async (med) => {
          const allInventory = await Inventory.find({ medicineId: med._id }).lean();
          const visibleInventory = isIncludeExpired ? allInventory : allInventory.filter(i => new Date(i.expiryDate) >= now);
          let totalStock = 0;
          let hasExpired = false;
          let hasNearExpiry = false;
          let hasStock = false;
          let nearestExpiry = null;
    
          allInventory.forEach(item => {
            totalStock += item.quantity;
            const exp = new Date(item.expiryDate);
            if (!nearestExpiry || exp < nearestExpiry) nearestExpiry = exp;
            if (exp < now) hasExpired = true;
            else if (exp <= thirtyDaysFromNow) { hasNearExpiry = true; if (item.quantity > 0) hasStock = true; }
            else { if (item.quantity > 0) hasStock = true; }
          });
    
          let status = 'HEALTHY';
          if (totalStock === 0) status = 'OUT_OF_STOCK';
          else if (hasExpired && !hasStock && !hasNearExpiry) status = 'EXPIRED';
          else if (hasNearExpiry) status = 'NEAR_EXPIRY';
    
          return {
            id: med._id,
            ...med,
            inventory: visibleInventory.map(i => ({...i, id: i._id, mrp: i.mrp||0, purchasePrice: i.purchasePrice||0})),
            totalStock,
            status,
            nearestExpiry: nearestExpiry ? nearestExpiry.toISOString() : null
          };
        }));
    
        const finalResults = isIncludeExpired ? results : results.filter(r => r.status !== 'EXPIRED');
        res.json(finalResults);
      } catch (err) { res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/medicines', auth, async (req, res) => {
    try {
        const newMed = new Medicine(req.body);
        await newMed.save();
        res.json(newMed);
    } catch(e) { res.status(500).json({error: e.message}); }
});

app.post('/api/medicines/:id/click', auth, async (req, res) => {
    await Medicine.findByIdAndUpdate(req.params.id, { $inc: { searchClickCount: 1 } });
    res.json({success:true});
});

app.post('/api/inventory', auth, async (req, res) => {
    try {
        const item = new Inventory(req.body);
        await item.save();
        res.json(item);
    } catch(e) { res.status(500).json({error: e.message}); }
});

app.delete('/api/inventory/:id', auth, async (req, res) => {
    await Inventory.findByIdAndDelete(req.params.id);
    res.json({success:true});
});

// --- NEW CUSTOMER ROUTES ---

// 1. Search Customers
app.get('/api/customers/search', auth, async (req, res) => {
  try {
    const { q = '' } = req.query;
    const regex = new RegExp(q, 'i');
    
    // Find customers matching name or phone
    const customers = await Customer.find({
      $or: [{ name: regex }, { phoneNumber: regex }, { notes: regex }]
    }).lean();

    // Attach basic stats
    const results = await Promise.all(customers.map(async (c) => {
      const meds = await CustomerMedicine.find({ customerId: c._id, active: true });
      let nearestRefill = null;
      meds.forEach(m => {
        if (!nearestRefill || new Date(m.nextRefillDate) < nearestRefill) {
          nearestRefill = new Date(m.nextRefillDate);
        }
      });

      return {
        id: c._id,
        ...c,
        medicineCount: meds.length,
        nextRefillDate: nearestRefill
      };
    }));

    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get Single Customer Details
app.get('/api/customers/:id', auth, async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id).lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    
    res.json({ ...customer, id: customer._id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Add Customer
app.post('/api/customers', auth, async (req, res) => {
  try {
    const newCustomer = new Customer(req.body);
    await newCustomer.save();
    res.json(newCustomer);
  } catch (err) {
    res.status(500).json({ error: 'Error creating customer. Phone number might be duplicate.' });
  }
});

// 4. Update Customer
app.put('/api/customers/:id', auth, async (req, res) => {
  try {
    const updated = await Customer.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Get Customer Medicines
app.get('/api/customer-medicines/:customerId', auth, async (req, res) => {
  try {
    const records = await CustomerMedicine.find({ customerId: req.params.customerId })
      .populate('medicineId', 'name brand imageUrl')
      .lean();

    // Check current stock for each medicine
    const results = await Promise.all(records.map(async (rec) => {
        const inventory = await Inventory.find({ medicineId: rec.medicineId._id });
        const stock = inventory.reduce((sum, i) => new Date(i.expiryDate) > new Date() ? sum + i.quantity : sum, 0);
        
        return {
            id: rec._id,
            ...rec,
            medicineName: rec.medicineId.name, // Flatten for frontend
            stockAvailable: stock
        };
    }));
    
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Add/Edit Customer Medicine
app.post('/api/customer-medicines', auth, async (req, res) => {
  try {
    const { customerId, medicineId, quantityPerCycle, cycleDays, lastPurchaseDate, reminderDaysBefore } = req.body;
    
    const nextRefillDate = calculateNextRefill(lastPurchaseDate, cycleDays);

    const newRec = new CustomerMedicine({
      customerId,
      medicineId,
      quantityPerCycle,
      cycleDays,
      lastPurchaseDate,
      nextRefillDate,
      reminderDaysBefore
    });

    await newRec.save();
    res.json(newRec);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Toggle/Update Customer Medicine
app.put('/api/customer-medicines/:id', auth, async (req, res) => {
    try {
        const { lastPurchaseDate, cycleDays, active } = req.body;
        
        let updates = { ...req.body };
        
        // Recalculate next refill if dates changed
        if (lastPurchaseDate && cycleDays) {
            updates.nextRefillDate = calculateNextRefill(lastPurchaseDate, cycleDays);
        }

        const updated = await CustomerMedicine.findByIdAndUpdate(req.params.id, updates, { new: true });
        res.json(updated);
    } catch(err) {
        res.status(500).json({error: err.message});
    }
});

app.delete('/api/customer-medicines/:id', auth, async (req, res) => {
    await CustomerMedicine.findByIdAndDelete(req.params.id);
    res.json({success: true});
});


app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Server running on port ${PORT}`);
});