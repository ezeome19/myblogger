const jwt = require('jsonwebtoken');
const config = require('config');
const Session = require('../models/session');

module.exports = async function (req, res, next) {
    // reads request headers
    const token = req.header('x-auth-token');
    if (!token) { return res.status(401).send('Access denied. No token provided'); }

    let decoded;
    try {
        // Verify the JWT signature and expiry
        decoded = jwt.verify(token, config.get('jwtPrivateKey'));
    } catch (ex) {
        return res.status(400).send('Invalid token');
    }

    // Confirm an active server-side session exists for this token
    const tokenHash = Session.hashToken(token);
    const session = await Session.findOne({ userId: decoded._id, tokenHash });

    if (!session) {
        return res.status(401).send('Session expired or invalidated. Please log in again.');
    }

    req.user = decoded;
    next();
}
