const express = require('express');
const pool = require('../config/db');
const authenticateToken = require('../middleware/authMiddleware');
const { fetchLivePrice } = require('../services/stockService');

const router = express.Router();

// ==========================================
// GET /api/portfolio - Prikaži Portfolio
// ==========================================
router.get('/', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId; // Iz JWT tokena
    
    // 1. Dobij cash balance
    const portfolioResult = await pool.query(
      'SELECT cash_balance FROM portfolios WHERE user_id = $1',
      [userId]
    );
    
    if (portfolioResult.rows.length === 0) {
      return res.status(404).json({ error: 'Portfolio ne postoji' });
    }
    
    const cashBalance = parseFloat(portfolioResult.rows[0].cash_balance);
    
    // 2. Dobij sve pozicije (akcije koje poseduje)
    const positionsResult = await pool.query(
      'SELECT symbol, quantity, avg_buy_price FROM positions WHERE user_id = $1',
      [userId]
    );
    
    const positions = positionsResult.rows.map(pos => ({
      symbol: pos.symbol,
      quantity: pos.quantity,
      avgBuyPrice: parseFloat(pos.avg_buy_price),
      totalValue: pos.quantity * parseFloat(pos.avg_buy_price) // Privremeno, biće update-ovano sa live cenom
    }));
    
    // 3. Izračunaj ukupnu vrednost portfolia
    const stocksValue = positions.reduce((sum, pos) => sum + pos.totalValue, 0);
    const totalValue = cashBalance + stocksValue;
    
    // 4. Vrati sve podatke
    res.json({
      success: true,
      portfolio: {
        cashBalance: cashBalance,
        stocksValue: stocksValue,
        totalValue: totalValue,
        positions: positions
      }
    });
    
  } catch (error) {
    console.error('Portfolio greška:', error);
    res.status(500).json({ error: 'Server greška' });
  }
});
// ==========================================
// POST /api/portfolio/buy - Kupi Akciju
// ==========================================
router.post('/buy', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { symbol, quantity } = req.body;
    
    // 1. Validacija
    if (!symbol || !quantity) {
      return res.status(400).json({ 
        error: 'Symbol i quantity su obavezni' 
      });
    }
    
    if (quantity <= 0 || !Number.isInteger(quantity)) {
      return res.status(400).json({ 
        error: 'Quantity mora biti pozitivan ceo broj' 
      });
    }
    
    // 2. Dobij trenutnu cenu akcije (Finnhub)
    let price;
    try {
      price = await fetchLivePrice(symbol.toUpperCase());
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
    const total = price * quantity;

    // 3. Proveri da li ima dovoljno novca
    const portfolioResult = await pool.query(
      'SELECT cash_balance FROM portfolios WHERE user_id = $1',
      [userId]
    );
    
    const cashBalance = parseFloat(portfolioResult.rows[0].cash_balance);
    
    if (cashBalance < total) {
      return res.status(400).json({ 
        error: `Nemaš dovoljno novca. Potrebno: $${total.toFixed(2)}, Imaš: $${cashBalance.toFixed(2)}` 
      });
    }
    
    // 4. Oduzmi novac iz portfolia
    await pool.query(
      'UPDATE portfolios SET cash_balance = cash_balance - $1 WHERE user_id = $2',
      [total, userId]
    );
    
    // 5. Dodaj transakciju
    await pool.query(
      'INSERT INTO transactions (user_id, symbol, type, quantity, price, total) VALUES ($1, $2, $3, $4, $5, $6)',
      [userId, symbol.toUpperCase(), 'BUY', quantity, price, total]
    );
    
    // 6. Update ili Insert poziciju
    const positionResult = await pool.query(
      'SELECT * FROM positions WHERE user_id = $1 AND symbol = $2',
      [userId, symbol.toUpperCase()]
    );
    
    if (positionResult.rows.length > 0) {
      // Već ima tu akciju - update
      const existingPosition = positionResult.rows[0];
      const oldQuantity = existingPosition.quantity;
      const oldAvgPrice = parseFloat(existingPosition.avg_buy_price);
      
      const newQuantity = oldQuantity + quantity;
      const newAvgPrice = ((oldQuantity * oldAvgPrice) + (quantity * price)) / newQuantity;
      
      await pool.query(
        'UPDATE positions SET quantity = $1, avg_buy_price = $2 WHERE user_id = $3 AND symbol = $4',
        [newQuantity, newAvgPrice, userId, symbol.toUpperCase()]
      );
    } else {
      // Nema tu akciju - insert novu poziciju
      await pool.query(
        'INSERT INTO positions (user_id, symbol, quantity, avg_buy_price) VALUES ($1, $2, $3, $4)',
        [userId, symbol.toUpperCase(), quantity, price]
      );
    }
    
    // 7. Vrati uspešan odgovor
    res.json({
      success: true,
      message: `Uspešno kupljeno ${quantity} ${symbol.toUpperCase()} akcija po ceni $${price.toFixed(2)}`,
      transaction: {
        symbol: symbol.toUpperCase(),
        quantity: quantity,
        price: price,
        total: total
      }
    });
    
  } catch (error) {
    console.error('Buy greška:', error);
    res.status(500).json({ error: 'Server greška pri kupovini' });
  }
});
// ==========================================
// POST /api/portfolio/sell - Prodaj Akciju
// ==========================================
router.post('/sell', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { symbol, quantity } = req.body;
    
    // 1. Validacija
    if (!symbol || !quantity) {
      return res.status(400).json({ 
        error: 'Symbol i quantity su obavezni' 
      });
    }
    
    if (quantity <= 0 || !Number.isInteger(quantity)) {
      return res.status(400).json({ 
        error: 'Quantity mora biti pozitivan ceo broj' 
      });
    }
    
    // 2. Proveri da li poseduje akciju
    const positionResult = await pool.query(
      'SELECT * FROM positions WHERE user_id = $1 AND symbol = $2',
      [userId, symbol.toUpperCase()]
    );
    
    if (positionResult.rows.length === 0) {
      return res.status(400).json({ 
        error: `Ne posedujеš ${symbol.toUpperCase()} akcije` 
      });
    }
    
    const position = positionResult.rows[0];
    
    if (position.quantity < quantity) {
      return res.status(400).json({ 
        error: `Nemaš dovoljno akcija. Posedujеš: ${position.quantity}, Pokušavaš prodati: ${quantity}` 
      });
    }
    
    // 3. Dobij trenutnu cenu akcije (Finnhub)
    let price;
    try {
      price = await fetchLivePrice(symbol.toUpperCase());
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
    const total = price * quantity;

    // 4. Dodaj novac u portfolio
    await pool.query(
      'UPDATE portfolios SET cash_balance = cash_balance + $1 WHERE user_id = $2',
      [total, userId]
    );
    
    // 5. Dodaj transakciju
    await pool.query(
      'INSERT INTO transactions (user_id, symbol, type, quantity, price, total) VALUES ($1, $2, $3, $4, $5, $6)',
      [userId, symbol.toUpperCase(), 'SELL', quantity, price, total]
    );
    
    // 6. Update poziciju
    const newQuantity = position.quantity - quantity;
    
    if (newQuantity === 0) {
      // Prodao sve - obriši poziciju
      await pool.query(
        'DELETE FROM positions WHERE user_id = $1 AND symbol = $2',
        [userId, symbol.toUpperCase()]
      );
    } else {
      // Još ima - samo umanji količinu
      await pool.query(
        'UPDATE positions SET quantity = $1 WHERE user_id = $2 AND symbol = $3',
        [newQuantity, userId, symbol.toUpperCase()]
      );
    }
    
    // 7. Vrati uspešan odgovor
    res.json({
      success: true,
      message: `Uspešno prodato ${quantity} ${symbol.toUpperCase()} akcija po ceni $${price.toFixed(2)}`,
      transaction: {
        symbol: symbol.toUpperCase(),
        quantity: quantity,
        price: price,
        total: total
      }
    });
    
  } catch (error) {
    console.error('Sell greška:', error);
    res.status(500).json({ error: 'Server greška pri prodaji' });
  }
});
module.exports = router;