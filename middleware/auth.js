const jwt = require('jsonwebtoken');
const config = require('config');

module.exports = function (req, res, next) {
    // read request headers
    const token = req.header('x-auth-token');
    if (!token) { return res.status(401).send('Access denied. No token provided'); }

    try {// if the token is valid return decoded payload
        const decoded = jwt.verify(token, config.get('jwtPrivateKey'));
        req.user = decoded;
        next();
    } catch (ex) {
        res.status(400).send('Invalid token');
    }
}

