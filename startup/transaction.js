const mongoose = require('mongoose');
const winston = require('winston');

/**
 * Execute a function within a MongoDB transaction
 * Automatically handles session creation, transaction lifecycle, and cleanup
 * 
 * @param {Function} callback - Async function that receives the session and performs transactional operations
 * @param {Object} options - Optional transaction options
 * @returns {Promise<any>} - Returns the result from the callback function
 * 
 * @example
 * const result = await withTransaction(async (session) => {
 *     const user = await User.findById(id).session(session);
 *     await user.save({ session });
 *     return user;
 * });
 */
async function withTransaction(callback, options = {}) {
    const session = await mongoose.startSession();
    session.startTransaction(options);

    try {
        // Execute the callback with the session
        const result = await callback(session);

        // Commit the transaction
        await session.commitTransaction();

        return result;
    } catch (error) {
        // Abort the transaction on error
        await session.abortTransaction();

        // Log the error
        winston.error('Transaction failed:', {
            message: error.message,
            stack: error.stack
        });

        // Re-throw the error so the caller can handle it
        throw error;
    } finally {
        // Always end the session
        session.endSession();
    }
}

module.exports = { withTransaction };
