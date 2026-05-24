const express = require('express');
const cors = require('cors');
require('dotenv').config();
console.log('🔑 JWT_SECRET:', process.env.JWT_SECRET ? 'POSTOJI ✅' : 'NEMA ❌');  // ← DODAJ OVO
console.log('🗄️ DATABASE_URL:', process.env.DATABASE_URL ? 'POSTOJI ✅' : 'NEMA ❌');  // ← I OVO
const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const portfolioRoutes = require('./routes/portfolio');
const stockRoutes = require('./routes/stocks');
const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/stocks', stockRoutes);
app.use('/api/auth', authRoutes); // ← NOVO

app.get('/', (req, res) => {
  res.json({ 
    message: 'Stock Portfolio API radi!',
    status: 'online',
    timestamp: new Date()
  });
});

app.get('/test-db', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW() as current_time');
    res.json({ 
      success: true,
      message: '✅ Baza podataka je povezana!',
      database_time: result.rows[0].current_time
    });
  } catch (error) {
    console.error('Greška sa bazom:', error);
    res.status(500).json({ 
      success: false,
      message: '❌ Greša prilikom povezivanja sa bazom',
      error: error.message 
    });
  }
});

app.listen(PORT, () => {
  console.log(`\n🚀 Server pokrenut na http://localhost:${PORT}`);
  console.log(`📊 Test bazu: http://localhost:${PORT}/test-db`);
  console.log(`🔐 Register: POST http://localhost:${PORT}/api/auth/register`);
  console.log(`🔑 Login: POST http://localhost:${PORT}/api/auth/login\n`);
});
