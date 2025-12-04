const nodemailer = require('nodemailer');
const winston = require('winston');
const config = require('config');

// Configure your email service (Gmail, SendGrid, etc.)
// For Gmail: enable "Less secure app access" or use App Passwords
const transporter = nodemailer.createTransport({
    service: config.get('emailService') || 'gmail',
    auth: {
        user: config.get('emailUser'),
        pass: config.get('emailPassword')
    }
});

// Send verification email for password change
async function sendPasswordVerificationEmail(userEmail, verificationToken) {
    try {
        const verificationLink = `${config.get('appUrl')}/api/users/verify/${verificationToken}`;

        const mailOptions = {
            from: `testmailonproduction${config.get('emailUser')}`,
            to: userEmail,
            subject: 'Verification',
            html: `
                <h2>Verification</h2>
                <p>Click the link below to verify:</p>
                <a href="${verificationLink}">Verify </a>
                <p>This link expires in 1 hour.</p>
                <p>If you didn't request this, please ignore this email.</p>
            `
        };

        await transporter.sendMail(mailOptions);
        return true;
    } catch (error) {
        winston.error('Error sending email:', error.message);
        throw error;
    }
}

// Send account deletion request email to admin
async function sendAccountDeletionRequestEmail(userName, userEmail, userId) {
    try {
        const mailOptions = {
            from: config.get('emailUser'),
            to: config.get('emailUser'), // Send to admin
            subject: 'Account Deletion Request',
            html: `
                <h2>Account Deletion Request</h2>
                <p><strong>User Name:</strong> ${userName}</p>
                <p><strong>User Email:</strong> ${userEmail}</p>
                <p><strong>User ID:</strong> ${userId}</p>
                <p>A user has requested account deletion. Please review and process this request.</p>
                <p>To delete this account, use your admin privileges to call DELETE /api/users/${userId}</p>
            `
        };

        await transporter.sendMail(mailOptions);
        return true;
    } catch (error) {
        winston.error('Error sending account deletion email:', error.message);
        throw error;
    }
}

module.exports = { sendPasswordVerificationEmail, sendAccountDeletionRequestEmail };
