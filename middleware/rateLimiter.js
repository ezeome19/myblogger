const rateLimit = require('express-rate-limit');

/**
 * Rate limiter for the login endpoint.
 * Allows 10 attempts per IP per 15-minute window.
 */
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10,
    standardHeaders: true,   // Return rate limit info in RateLimit-* headers
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many login attempts. Please try again after 15 minutes.'
    },
    skipSuccessfulRequests: false // count every attempt, even successful ones
});

/**
 * Rate limiter for the signup endpoint.
 * Allows 5 registration attempts per IP per hour.
 */
const signupLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many account creation attempts. Please try again after an hour.'
    }
});

module.exports = { loginLimiter, signupLimiter };
