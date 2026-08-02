const express = require('express');
const winston = require('winston');
const bcrypt = require('bcrypt');
const _ = require('lodash');
const mongoose = require('mongoose');
const config = require('config');
const auth = require('../../middleware/auth');
const admin = require('../../middleware/admin');
const deletionMail = require('../../middleware/deletionMail');
const validator = require('../../middleware/validate');
const { User, validate } = require('../../models/user');
const Session = require('../../models/session');
const { Post } = require('../../models/post');
const { Comment } = require('../../models/comment');
const { sendPasswordResetEmail } = require('../../startup/email');
const { Joi } = require('../../startup/validation');
const { withTransaction } = require('../../startup/transaction');
const { loginLimiter } = require('../../middleware/rateLimiter');

const router = express.Router();

// Validation function for login (only email and password required)
function validateLogin(req) {
    const schema = Joi.object({
        email: Joi.string().min(0).max(255).required().email(),
        password: Joi.string().min(0).max(255).required()
    });
    return schema.validate(req);
}

// Validation function for profile update (name and email only)
function validateProfileUpdate(req) {
    const schema = Joi.object({
        name: Joi.string().min(5).max(50).required(),
        email: Joi.string().min(0).max(255).required().email()
    });
    return schema.validate(req);
}

// Validation function for password reset request (email only)
function validatePasswordResetRequest(req) {
    const schema = Joi.object({
        email: Joi.string().min(0).max(255).required().email()
    });
    return schema.validate(req);
}

// Validation function for password reset (password only)
function validatePasswordReset(req) {
    const schema = Joi.object({
        password: Joi.string().min(0).max(255).required()
    });
    return schema.validate(req);
}

// CRUD
router.get('/me', auth, async (req, res) => {
    const user = await User.findById(req.user._id).select('-password');
    res.send(user);
});

// To sign in a user (Option A: single active session — any prior session is revoked)
router.post('/', loginLimiter, validator(validateLogin), async (req, res) => {
    // validate email, if user email is not available return 400 bad request
    let user = await User.findOne({ email: req.body.email });
    if (!user) { return res.status(400).send('Invalid email or password'); }

    // validate password, if password is not the same return
    const validPassword = await bcrypt.compare(req.body.password, user.password);
    if (!validPassword) { return res.status(400).json('Invalid email or password'); }

    const token = user.generateAuthToken();

    // Enforce single active session: delete ALL previous sessions for this user
    await Session.deleteMany({ userId: user._id });

    // Create a new server-side session record (token stored as a SHA-256 hash)
    const jwtExpMs = 24 * 60 * 60 * 1000; // default 24 h — align with JWT expiry if set
    await Session.create({
        userId: user._id,
        tokenHash: Session.hashToken(token),
        expiresAt: new Date(Date.now() + jwtExpMs),
        userAgent: req.headers['user-agent'] || '',
        ip: req.ip
    });

    res.json({
        success: true,
        message: 'Login successful',
        token: token
    });
});

// Logout — invalidates the current server-side session immediately
router.delete('/session', auth, async (req, res) => {
    const token = req.header('x-auth-token');
    const tokenHash = Session.hashToken(token);
    await Session.findOneAndDelete({ userId: req.user._id, tokenHash });
    res.json({ success: true, message: 'Logged out successfully.' });
});

// Update profile (name and email) - authenticated users only
router.put('/profile', [auth, validator(validateProfileUpdate)], async (req, res) => {
    const user = await User.findById(req.user._id);
    if (!user) {
        return res.status(404).send('This resource not found');
    }

    // Update name and email
    user.name = req.body.name;
    user.email = req.body.email;
    await user.save();

    res.json({
        success: true,
        message: 'Profile updated successfully',
        user: _.pick(user, ['_id', 'name', 'email'])
    });
});

// Request password reset (forgot password) - no authentication required
router.post('/forgot-password', validator(validatePasswordResetRequest), async (req, res) => {
    const user = await User.findOne({ email: req.body.email });

    if (!user) {
        // Don't reveal if user exists for security
        return res.json({
            success: true,
            message: 'If an account exists with this email, a password reset link has been sent.'
        });
    }

    // Generate verification token
    user.verificationToken = user.generateToken();
    user.verificationTokenExpiry = user.getTokenExpiry();
    await user.save();

    // Send password reset email
    await sendPasswordResetEmail(user.email, user.verificationToken);

    res.json({ success: true, message: 'If an account exists with this email, a password reset link has been sent.' });
});

// Reset password with verification token
router.put('/reset-password/:token', validator(validatePasswordReset), async (req, res) => {
    const { token } = req.params;

    // Find user with valid verification token
    const user = await User.findOne({
        verificationToken: token,
        verificationTokenExpiry: { $gt: new Date() }
    });

    if (!user) {
        return res.status(400).send('Bad request | Invalid or expired verification token');
    }

    // Hash and update password only
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(req.body.password, salt);
    user.verificationToken = undefined;
    user.verificationTokenExpiry = undefined;
    user.isEmailVerified = true;

    await user.save();

    res.json({
        success: true,
        message: 'Password reset successful',
        user: _.pick(user, ['_id', 'email'])
    });
});

// Request account deletion - authenticated users only (sends notification email to admin)
router.post('/:id/request-deletion', [auth, deletionMail], async (req, res) => {
    res.json({
        success: true,
        message: 'Account deletion request sent to administrator. Your account will be reviewed and removed shortly.'
    });
});

// Admin-only: physically delete a user account and all associated data
router.delete('/:id', [auth, admin], async (req, res) => {
    const user = await User.findById(req.params.id);

    if (!user) {
        return res.status(404).send('This resource not found');
    }

    // Now perform the actual deletion in a transaction
    await withTransaction(async (session) => {
        // Find all comments by this user
        const userComments = await Comment.find({ user: user._id }).session(session);
        const commentIds = userComments.map(c => c._id);

        // Remove comment references from all posts
        await Post.updateMany(
            { comments: { $in: commentIds } },
            { $pull: { comments: { $in: commentIds } } },
            { session }
        );
        // Delete all comments by this user
        await Comment.deleteMany({ user: user._id }).session(session);
        // Delete all posts by this user
        await Post.deleteMany({ user: user._id }).session(session);
        // Delete the user
        await User.findByIdAndDelete(req.params.id).session(session);
    });

    res.json({
        success: true,
        message: 'Account and all associated data have been permanently deleted.',
        user: _.pick(user, ['_id', 'email'])
    });
});

module.exports = router;