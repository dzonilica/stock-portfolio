const express = require('express');
const cors = require('cors');
require('dotenv').config();

const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const portfolioRoutes = require('./routes/portfolio');
const stockRoutes = require('./routes/stocks');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/stocks', stockRoutes);

app.get('/', (req, res) => {
  res.json({
    message: 'Stock Portfolio API radi!',
    status: 'online',
    timestamp: new Date()
  });
});

app.listen(PORT, () => {
  console.log(`\nServer pokrenut na http://localhost:${PORT}`);
  console.log(`Register: POST http://localhost:${PORT}/api/auth/register`);
  console.log(`Login:    POST http://localhost:${PORT}/api/auth/login\n`);
});
