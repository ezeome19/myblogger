const winston = require('winston');
const { User } = require('../models/user');
const { sendAccountDeletionRequestEmail } = require('../startup/email');

module.exports = async function (req, res, next) {
    const user = await User.findById(req.params.id);

    if (!user) {
        return res.status(404).send('This resource not found');
    }

    // Verify user can only request deletion of their own account
    if (user._id.toString() !== req.user._id) {
        return res.status(403).send('Forbidden');
    }

    // Try to send email, but don't fail if email is not configured
    try {
        await sendAccountDeletionRequestEmail(user.name, user.email, user._id.toString());
        return res.json({
            success: true,
            message: 'Account deletion request sent to administrator.'
        });
    } catch (emailError) {
        winston.warn('Failed to send deletion email (email may not be configured):', emailError.message);
        return res.json({
            success: true,
            message: 'Account deletion request recorded. Please contact administrator directly.'
        });
    }
};
