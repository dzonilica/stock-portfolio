const express = require('express');
const { getCachedQuote, getWatchlist } = require('../services/stockService');

const router = express.Router();

router.get('/quote/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    const data = await getCachedQuote(symbol);
    res.json({ success: true, ...data });
  } catch (error) {
    console.error('Stock quote greška:', error.message);
    res.status(500).json({ error: error.message || 'Greška pri dobijanju cene' });
  }
});

router.get('/watchlist', async (req, res) => {
  try {
    const force = req.query.refresh === 'true';
    const data = await getWatchlist(force);
    res.json({ success: true, ...data });
  } catch (error) {
    console.error('Watchlist greška:', error.message);
    res.status(500).json({ error: error.message || 'Greška pri učitavanju watchlist-e' });
  }
});

module.exports = router;
