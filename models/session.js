const mongoose = require('mongoose');
const crypto = require('crypto');

const sessionSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Store a SHA-256 hash of the token — never the raw JWT
    tokenHash: { type: String, required: true, unique: true },
    createdAt: { type: Date, default: Date.now },
    // MongoDB will auto-delete the document once this timestamp is reached
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    userAgent: { type: String, default: '' },
    ip: { type: String, default: '' }
});

/**
 * Hash a raw JWT token with SHA-256 for safe storage.
 * @param {string} token - Raw JWT string
 * @returns {string} Hex digest
 */
sessionSchema.statics.hashToken = function (token) {
    return crypto.createHash('sha256').update(token).digest('hex');
};

const Session = mongoose.model('Session', sessionSchema);

module.exports = Session;
