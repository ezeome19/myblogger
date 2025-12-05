const nodemailer = require('nodemailer');
const winston = require('winston');
const config = require('config');

// Configure your email service (Gmail, SendGrid, etc.)
// For Gmail: enable "Less secure app access" or use App Passwords
let transporter;
try {
    const emailUser = config.get('emailUser');
    const emailPassword = config.get('emailPassword');

    if (!emailUser || !emailPassword) {
        winston.warn('Email credentials not configured. Email functionality will be disabled.');
        transporter = null;
    } else {
        transporter = nodemailer.createTransport({
            host: 'smtp.gmail.com',
            port: 587,
            secure: false, // true for 465, false for other ports
            auth: {
                user: emailUser,
                pass: emailPassword
            },
            tls: {
                rejectUnauthorized: false
            }
        });
        winston.info('Email transporter configured successfully');
    }
} catch (error) {
    winston.error('Failed to configure email transporter:', error.message);
    transporter = null;
}

// Send password reset email
async function sendPasswordResetEmail(userEmail, verificationToken) {
    try {
        if (!transporter) {
            throw new Error('Email service is not configured. Please set emailUser and emailPassword in config.');
        }

        const resetLink = `${config.get('appUrl')}/api/users/reset-password/${verificationToken}`;

        const mailOptions = {
            from: config.get('emailUser'),
            to: userEmail,
            subject: 'Password Reset Request',
            html: `
                <h2>Password Reset Request</h2>
                <p>You requested to reset your password.</p>
                <p>Click the link below to reset your password:</p>
                <a href="${resetLink}">Reset Password</a>
                <p>This link expires in 1 hour.</p>
                <p>If you didn't request this, please ignore this email.</p>
            `
        };

        await transporter.sendMail(mailOptions);
        winston.info('Password reset email sent successfully to:', userEmail);
        return true;
    } catch (error) {
        winston.error('Error sending password reset email:', error.message);
        throw error;
    }
}

// Send account deletion request email to admin
async function sendAccountDeletionRequestEmail(userName, userEmail, userId) {
    try {
        if (!transporter) {
            throw new Error('Email service is not configured. Please set emailUser and emailPassword in config.');
        }

        const mailOptions = {
            from: config.get('emailUser'),
            to: userEmail, // Send to admin
            subject: 'Account Deletion Request',
            html: `
                <h2>Account Deletion Request</h2>
                <p><strong>User Name:</strong> ${userName}</p>
                <p><strong>User Email:</strong> ${userEmail}</p>
                <p><strong>User ID:</strong> ${userId}</p>
                <p>This user has requested account deletion.</p>
                <p>User account will be deleted by admin within 30 days</p>
            `
        };

        await transporter.sendMail(mailOptions);
        winston.info('Account deletion email sent successfully to:', userEmail);
        return true;
    } catch (error) {
        winston.warn('Error sending account deletion email:', {
            message: error.message,
            code: error.code
        });
        throw error;
    }
}

module.exports = { sendPasswordResetEmail, sendAccountDeletionRequestEmail };
