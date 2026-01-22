const { Resend } = require('resend');
const winston = require('winston');
const config = require('config');

// Configure Resend
let resend;
let isEmailConfigured = false;

try {
    const resendApiKey = config.get('resendApiKey');

    if (!resendApiKey) {
        winston.warn('Resend API key not configured. Email functionality will be disabled.');
        isEmailConfigured = false;
    } else {
        resend = new Resend(resendApiKey);
        isEmailConfigured = true;
        winston.info('Resend email service configured successfully');
    }
} catch (error) {
    winston.error('Failed to configure Resend:', error.message);
    isEmailConfigured = false;
}

// Send password reset email
async function sendPasswordResetEmail(userEmail, verificationToken) {
    try {
        if (!isEmailConfigured) {
            throw new Error('Email service is not configured. Please set resendApiKey in config.');
        }

        const resetLink = `${config.get('appUrl')}/api/users/reset-password/${verificationToken}`;
        const emailFrom = config.get('emailFrom');
        const senderName = config.get('senderName') || 'MyBlogger';

        const { data, error } = await resend.emails.send({
            from: `${senderName} <${emailFrom}>`,
            to: [userEmail],
            subject: 'Password Reset Request - MyBlogger',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2 style="color: #333;">Password Reset Request</h2>
                    <p>You requested to reset your password for your MyBlogger account.</p>
                    <p>Click the button below to reset your password:</p>
                    <div style="margin: 30px 0;">
                        <a href="${resetLink}" 
                           style="background-color: #4CAF50; color: white; padding: 12px 24px; 
                                  text-decoration: none; border-radius: 4px; display: inline-block;">
                            Reset Password
                        </a>
                    </div>
                    <p style="color: #666; font-size: 14px;">
                        Or copy and paste this link into your browser:<br>
                        <a href="${resetLink}">${resetLink}</a>
                    </p>
                    <p style="color: #999; font-size: 12px;">
                        This link expires in 1 hour.<br>
                        If you didn't request this, please ignore this email.
                    </p>
                </div>
            `,
            text: `Password Reset Request\n\nYou requested to reset your password.\n\nClick this link to reset your password: ${resetLink}\n\nThis link expires in 1 hour.\n\nIf you didn't request this, please ignore this email.`
        });

        if (error) {
            throw error;
        }

        winston.info('Password reset email sent successfully via Resend to:', userEmail);
        return true;
    } catch (error) {
        winston.error('Error sending password reset email:', {
            message: error.message,
            name: error.name
        });
        throw error;
    }
}

// Send account deletion request email to admin
async function sendAccountDeletionRequestEmail(userName, userEmail, userId) {
    try {
        if (!isEmailConfigured) {
            throw new Error('Email service is not configured. Please set resendApiKey in config.');
        }

        const emailFrom = config.get('emailFrom');
        const senderName = config.get('senderName') || 'MyBlogger';
        const adminEmail = config.get('adminEmail') || userEmail;

        const { data, error } = await resend.emails.send({
            from: `${senderName} <${emailFrom}>`,
            to: [adminEmail],
            subject: 'Account Deletion Request - MyBlogger',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2 style="color: #d32f2f;">Account Deletion Request</h2>
                    <div style="background-color: #f5f5f5; padding: 15px; border-radius: 4px; margin: 20px 0;">
                        <p style="margin: 5px 0;"><strong>User Name:</strong> ${userName}</p>
                        <p style="margin: 5px 0;"><strong>User Email:</strong> ${userEmail}</p>
                        <p style="margin: 5px 0;"><strong>User ID:</strong> ${userId}</p>
                    </div>
                    <p>This user has requested account deletion.</p>
                    <p style="color: #666;">User account will be deleted by admin within 30 days.</p>
                </div>
            `,
            text: `Account Deletion Request\n\nUser Name: ${userName}\nUser Email: ${userEmail}\nUser ID: ${userId}\n\nThis user has requested account deletion.\nUser account will be deleted by admin within 30 days.`
        });

        if (error) {
            throw error;
        }

        winston.info('Account deletion email sent successfully via Resend to:', adminEmail);
        return true;
    } catch (error) {
        winston.warn('Error sending account deletion email:', {
            message: error.message,
            name: error.name
        });
        throw error;
    }
}

module.exports = { sendPasswordResetEmail, sendAccountDeletionRequestEmail };
