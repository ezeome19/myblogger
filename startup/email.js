const nodemailer = require('nodemailer');
const winston = require('winston');

// Create a Gmail transporter using admin credentials from environment variables
function createTransporter() {
    const adminEmail = process.env.ADMIN_EMAIL;
    const adminEmailPass = process.env.ADMIN_EMAIL_PASS;

    if (!adminEmail || !adminEmailPass) {
        throw new Error('Gmail credentials not configured. Set ADMIN_EMAIL and ADMIN_EMAIL_PASS environment variables.');
    }

    return nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: adminEmail,
            pass: adminEmailPass
        }
    });
}

// Send password reset email to the requesting user
async function sendPasswordResetEmail(userEmail, verificationToken) {
    try {
        const adminEmail = process.env.ADMIN_EMAIL;
        const senderName = process.env.SENDER_NAME || 'MyBlogger';
        const appUrl = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:8080';
        const resetLink = `${appUrl}/?reset=${verificationToken}`;

        const transporter = createTransporter();

        await transporter.sendMail({
            from: `${senderName} <${adminEmail}>`,
            to: userEmail,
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

        winston.info('Password reset email sent successfully via Gmail to:', userEmail);
        return true;
    } catch (error) {
        winston.error('Error sending password reset email:', {
            message: error.message,
            name: error.name
        });
        throw error;
    }
}

// Send account deletion notification email to admin via Gmail
async function sendAccountDeletionRequestEmail(userName, userEmail, userId) {
    try {
        const adminEmail = process.env.ADMIN_EMAIL;
        const senderName = process.env.SENDER_NAME || 'MyBlogger';

        const transporter = createTransporter();

        await transporter.sendMail({
            from: `${senderName} <${adminEmail}>`,
            to: adminEmail,
            subject: 'Account Deletion Request - MyBlogger',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2 style="color: #d32f2f;">Account Deletion Request</h2>
                    <div style="background-color: #f5f5f5; padding: 15px; border-radius: 4px; margin: 20px 0;">
                        <p style="margin: 5px 0;"><strong>User Name:</strong> ${userName}</p>
                        <p style="margin: 5px 0;"><strong>User Email:</strong> ${userEmail}</p>
                        <p style="margin: 5px 0;"><strong>User ID:</strong> ${userId}</p>
                    </div>
                    <p>This user has requested account deletion. Their account and all associated data have been permanently removed.</p>
                    <p style="color: #666; font-size: 12px;">This is an automated notification from ${senderName}.</p>
                </div>
            `,
            text: `Account Deletion Request\n\nUser Name: ${userName}\nUser Email: ${userEmail}\nUser ID: ${userId}\n\nThis user has requested account deletion. Their account and all associated data have been permanently removed.`
        });

        winston.info('Account deletion email sent successfully via Gmail to:', adminEmail);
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
