const express = require('express');
const winston = require('winston');
const _ = require('lodash');
const auth = require('../../middleware/auth');
const validator = require('../../middleware/validate');
const { Comment, validate } = require('../../models/comment');
const { Post } = require('../../models/post');

const router = express.Router();

// CRUD

router.get('/', async (req, res) => {
    try {
        // Find all comments and populate the post field to check category
        const comments = await Comment.find()
            .populate('post', 'category')
            .sort({ createdAt: -1 });

        // Filter to only include comments on public posts
        const publicComments = comments.filter(comment =>
            comment.post && comment.post.category === 'public'
        );

        res.json(publicComments);

    } catch (error) {
        winston.error('Error fetching comments:', error.message);
        res.status(500).send('Failed to fetch comments');
    }
});

router.post('/', [auth, validator(validate)], async (req, res) => {
    try {
        // Find the post to verify it exists and is public
        const post = await Post.findById(req.body.post);

        if (!post) {
            return res.status(404).send('Post not found');
        }

        // Check if post is public
        if (post.category !== 'public') {
            return res.status(403).send('You can only comment on public posts');
        }

        const comment = new Comment({
            content: req.body.content,
            user: req.user._id,
            post: req.body.post
        });

        await comment.save();
        res.send(comment);

    } catch (error) {
        winston.error('Error adding comment:', error.message);
        res.status(500).send('Failed to add comment');
    }
});

router.put('/:id', [auth, validator(validate)], async (req, res) => {
    try { // to update a comment (only the comment owner can update)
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
    } catch (error) {
        winston.error('Error updating comment:', error.message);
        res.status(500).send('Failed to update comment');
    }
});

router.delete('/:id', auth, async (req, res) => {
    try { // to delete a comment (only the comment owner can delete)
        // Find the comment by ID
        const comment = await Comment.findById(req.params.id);

        if (!comment) {
            return res.status(404).send('Comment not found');
        }

        // Verify that the authenticated user is the owner of the comment
        if (comment.user.toString() !== req.user._id && !req.user.isAdmin) {
            return res.status(403).send('You can only delete your own comments');
        }

        // Delete the comment
        await Comment.findByIdAndDelete(req.params.id);

        res.json({
            success: true,
            message: 'Comment deleted successfully',
            comment: _.pick(comment, ['_id', 'content', 'user'])
        });
    } catch (error) {
        winston.error('Error deleting comment:', error.message);
        res.status(500).send('Failed to delete comment');
    }
});
module.exports = router;