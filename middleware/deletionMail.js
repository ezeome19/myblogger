const winston = require('winston');
const { User } = require('../models/user');
const { sendAccountDeletionRequestEmail } = require('../startup/email');

module.exports = async function (req, res, next) {
    const user = await User.findById(req.params.id);

    if (!user) {
        return res.status(404).send('This resource not found');
    }

    // Verify user can only request deletion of their own account
    if (user._id.toString() !== req.user._id.toString()) {
        return res.status(403).send('Forbidden');
    }

    // Attach user to request so the route handler can use it without re-querying
    req.targetUser = user;

    // Send notification email to admin — do not block if email fails
    try {
        await sendAccountDeletionRequestEmail(user.name, user.email, user._id.toString());
        winston.info(`Account deletion email sent for user: ${user.email}`);
    } catch (emailError) {
        winston.warn('Failed to send deletion notification email:', emailError.message);
    }

    // Proceed to the route handler to send the final response
    next();
};
