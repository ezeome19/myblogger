const express = require('express');
const winston = require('winston');
const mongoose = require('mongoose');
const _ = require('lodash');
const auth = require('../../middleware/auth');
const validator = require('../../middleware/validate');
const { Comment, validate } = require('../../models/comment');
const { Post } = require('../../models/post');

const router = express.Router();

// CRUD

router.get('/', async (req, res) => {
    // Find all comments and populate the post field to check category
    const comments = await Comment.find()
        .populate('post', 'category')
        .sort({ createdAt: -1 });

    // Filter to only include comments on public posts
    const publicComments = comments.filter(comment =>
        comment.post && comment.post.category === 'public'
    );

    res.json(publicComments);
});

router.post('/', [auth, validator(validate)], async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        // Find the post to verify it exists and is public
        const post = await Post.findById(req.body.post).session(session);

        if (!post) {
            await session.abortTransaction();
            return res.status(404).send('Post not found');
        }

        // Check if post is public
        if (post.category !== 'public') {
            await session.abortTransaction();
            return res.status(403).send('You can only comment on public posts');
        }

        // Create the comment
        const comment = new Comment({
            content: req.body.content,
            user: req.user._id,
            post: req.body.post
        });

        await comment.save({ session });

        // Update the post's comments array
        post.comments.push(comment._id);
        await post.save({ session });

        await session.commitTransaction();
        res.send(comment);

    } catch (error) {
        await session.abortTransaction();
        winston.error('Error adding comment:', error.message);
        res.status(500).send('Failed to add comment');
    } finally {
        session.endSession();
    }
});

router.put('/:id', [auth, validator(validate)], async (req, res) => {
    // to update a comment (only the comment owner can update)
    // Find the comment by ID
    const comment = await Comment.findById(req.params.id);

    if (!comment) {
        return res.status(404).send('Comment not found');
    }

    // Verify that the authenticated user is the owner of the comment
    if (comment.user.toString() !== req.user._id && !req.user.isAdmin) {
        return res.status(403).send('You can only update your own comments');
    }

    // Update the comment content
    comment.content = req.body.content;
    comment.updatedAt = Date.now();

    // Save the updated comment
    await comment.save();

    res.json({
        success: true,
        message: 'Comment updated successfully',
        comment: comment
    });
});

router.delete('/:id', auth, async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try { // to delete a comment (only the comment owner can delete)
        // Find the comment by ID
        const comment = await Comment.findById(req.params.id).session(session);

        if (!comment) {
            await session.abortTransaction();
            return res.status(404).send('Comment not found');
        }

        // Verify that the authenticated user is the owner of the comment
        if (comment.user.toString() !== req.user._id && !req.user.isAdmin) {
            await session.abortTransaction();
            return res.status(403).send('You can only delete your own comments');
        }

        // Remove comment reference from the post
        await Post.findByIdAndUpdate(
            comment.post,
            { $pull: { comments: comment._id } },
            { session }
        );

        // Delete the comment
        await Comment.findByIdAndDelete(req.params.id).session(session);

        await session.commitTransaction();
        res.json({
            success: true,
            message: 'Comment deleted successfully',
            comment: _.pick(comment, ['_id', 'content', 'user'])
        });
    } catch (error) {
        await session.abortTransaction();
        winston.error('Error deleting comment:', error.message);
        res.status(500).send('Failed to delete comment');
    } finally {
        session.endSession();
    }
});
module.exports = router;