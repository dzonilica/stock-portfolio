const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const router = express.Router();

// ==========================================
// REGISTER - Kreiranje novog korisnika
// ==========================================
router.post('/register', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // 1. Validacija
    if (!email || !password) {
      return res.status(400).json({ 
        error: 'Email i password su obavezni' 
      });
    }
    
    if (password.length < 6) {
      return res.status(400).json({ 
        error: 'Password mora imati minimum 6 karaktera' 
      });
    }
    
    // 2. Proveri da li email već postoji
    const userExists = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );
    
    if (userExists.rows.length > 0) {
      return res.status(400).json({ 
        error: 'Email već postoji' 
      });
    }
    
    // 3. Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // 4. Sačuvaj korisnika u bazu
    const newUser = await pool.query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at',
      [email, hashedPassword]
    );
    
    const userId = newUser.rows[0].id;
    
    // 5. Kreiraj portfolio sa $10,000
    await pool.query(
      'INSERT INTO portfolios (user_id, cash_balance) VALUES ($1, $2)',
      [userId, 10000.00]
    );
    
    // 6. Uspešno!
    res.status(201).json({
      success: true,
      message: 'Registracija uspešna! 🎉',
      user: {
        id: newUser.rows[0].id,
        email: newUser.rows[0].email,
        created_at: newUser.rows[0].created_at
      }
    });
    
  } catch (error) {
    console.error('Register greška:', error);
    res.status(500).json({ 
      error: 'Server greška' 
    });
  }
});

// ==========================================
// LOGIN - Prijavljivanje
// ==========================================
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // 1. Validacija
    if (!email || !password) {
      return res.status(400).json({ 
        error: 'Email i password su obavezni' 
      });
    }
    
    // 2. Nađi korisnika
    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );
    
    if (result.rows.length === 0) {
      return res.status(401).json({ 
        error: 'Pogrešan email ili password' 
      });
    }
    
    const user = result.rows[0];
    
    // 3. Proveri password
    const validPassword = await bcrypt.compare(password, user.password_hash);
    
    if (!validPassword) {
      return res.status(401).json({ 
        error: 'Pogrešan email ili password' 
      });
    }
    
    // 4. Generiši JWT token
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    // 5. Uspešan login!
    res.json({
      success: true,
      message: 'Login uspešan! 🎉',
      token: token,
      user: {
        id: user.id,
        email: user.email
      }
    });
    
  } catch (error) {
    console.error('Login greška:', error);
    res.status(500).json({ 
      error: 'Server greška' 
    });
  }
});

module.exports = router;