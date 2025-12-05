const express = require('express');
const winston = require('winston');
const bcrypt = require('bcrypt');
const _ = require('lodash');
const mongoose = require('mongoose');
const auth = require('../../middleware/auth');
const admin = require('../../middleware/admin');
const validator = require('../../middleware/validate');
const { User, validate } = require('../../models/user');
const { Post } = require('../../models/post');
const { Comment } = require('../../models/comment');
const { sendPasswordVerificationEmail, sendAccountDeletionRequestEmail } = require('../../startup/email');
const { Joi } = require('../../startup/validation');

const router = express.Router();

// Validation function for login (only email and password required)
function validateLogin(req) {
    const schema = Joi.object({
        email: Joi.string().min(0).max(255).required().email(),
        password: Joi.string().min(0).max(255).required()
    });
    return schema.validate(req);
}

// CRUD
router.get('/me', auth, async (req, res) => {
    const user = await User.findById(req.user._id).select('-password');
    res.send(user);
});

// To sign in a user
router.post('/', validator(validateLogin), async (req, res) => {
    // validate email, if user email is not available return 400 bad request
    let user = await User.findOne({ email: req.body.email });
    if (!user) { return res.status(400).send('Invalid email or password'); }

    // validate password, if password is not the same return
    const validPassword = await bcrypt.compare(req.body.password, user.password);
    if (!validPassword) { return res.status(400).json('Invalid email or password'); }

    const token = user.generateAuthToken();

    res.json({ success: true, message: 'Login successful', token: token });
});

// To send verification mail (works with or without auth)
router.post('/:id', validator(validate), async (req, res) => {
    // Try to get user from params first (for authenticated requests)
    let user;
    if (mongoose.Types.ObjectId.isValid(req.params.id)) {
        user = await User.findById(req.params.id);
    }

    // If no user found by ID (or ID invalid like 'forgot'), try to find by email
    if (!user && req.body.email) {
        user = await User.findOne({ email: req.body.email });
        if (!user) {
            // Don't reveal if user exists for security
            return res.json({
                success: true,
                message: 'If an account exists with this email, a verification link has been sent.'
            });
        }
    }

    if (!user) { return res.status(404).send('User not found'); }

    // If authenticated, check if user is updating their own profile or is admin
    if (req.user && user._id.toString() !== req.user._id && !req.user.isAdmin) {
        return res.status(403).send('You can only update your own profile');
    }

    // Generate verification token
    user.verificationToken = user.generateToken();
    user.verificationTokenExpiry = user.getTokenExpiry();
    await user.save();

    // Send verification email
    await sendPasswordVerificationEmail(user.email, user.verificationToken);

    return res.json({
        success: true,
        message: 'Verification email sent. Please check your email to confirm password change.',
        requiresVerification: true,
        user: _.pick(user, ['_id', 'name', 'email', 'verficationTokenExpiry', 'verificationToken'])
    });
});

// To verify changes
router.put('/verify/:token', validator(validate), async (req, res) => {
    const { token } = req.params;

    // Find user with valid verification token
    const user = await User.findOne({
        verificationToken: token,
        verificationTokenExpiry: { $gt: new Date() }
    });

    if (!user) {
        return res.status(400).send('Invalid or expired verification token');
    }

    // Hash and update password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(req.body.password, salt);
    user.verificationToken = undefined;
    user.verificationTokenExpiry = undefined;
    user.isEmailVerified = true;
    user.name = req.body.name;
    user.email = req.body.email;

    await user.save();

    res.json({
        success: true,
        message: 'update successful',
        user: _.pick(user, ['_id', 'email'])
    });
});

router.delete('/:id', auth, async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const user = await User.findById(req.params.id).session(session);
        if (!user) {
            await session.abortTransaction();
            return res.status(404).send('User not found');
        }

        // If admin, delete user and all related data
        if (req.user.isAdmin) {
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

            await session.commitTransaction();
            return res.send(_.pick(user, ['_id', 'email']));
        }

        // If regular user, send email to admin (no transaction needed)
        await session.abortTransaction();
        await sendAccountDeletionRequestEmail(user.name, user.email, user._id.toString());
        return res.json({
            success: true,
            message: 'Account deletion request sent to administrator.'
        });
    } catch (error) {
        await session.abortTransaction();
        winston.error('Error processing account deletion:', error.message);
        res.status(500).send('Failed to process account deletion');
    } finally {
        session.endSession();
    }
});

module.exports = router;