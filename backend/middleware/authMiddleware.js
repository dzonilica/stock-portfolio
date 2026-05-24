const jwt = require('jsonwebtoken');

// Middleware koji proverava da li je user ulogovan
function authenticateToken(req, res, next) {
  // Uzmi token iz header-a
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // "Bearer TOKEN"
  
  // Ako nema tokena
  if (!token) {
    return res.status(401).json({ 
      error: 'Nema tokena - pristup odbijen' 
    });
  }
  
  // Proveri da li je token validan
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ 
        error: 'Token nije validan' 
      });
    }
    
    // Token je OK - dodaj user info u request
    req.user = user;
    next(); // Nastavi
  });
}

module.exports = authenticateToken;