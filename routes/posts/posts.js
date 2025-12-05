const express = require('express');
const winston = require('winston');
const mongoose = require('mongoose');
const _ = require('lodash');
const auth = require('../../middleware/auth');
const validator = require('../../middleware/validate');
const { Post, validate } = require('../../models/post');
const { Comment } = require('../../models/comment');

const router = express.Router();

// CRUD
router.get('/', auth, async (req, res) => {
    // to get all posts by the authenticated user
    // Find all posts by the authenticated user (both public and private)
    const posts = await Post.find({ user: req.user._id }).sort({ createdAt: -1 });

    res.send(posts);
});

router.post('/', [auth, validator(validate)], async (req, res) => {
    // to make a post (private or public)
    // Create new post with validated data
    const post = new Post({
        title: req.body.title,
        content: req.body.content,
        category: req.body.category, // Default to private if not specified
        author: req.body.author,
        user: req.user._id,
        comments: []
    });

    // Save the post to database
    await post.save();
    res.status(201).send(post);
});

router.put('/:id', [auth, validator(validate)], async (req, res) => {
    // to update a post (private or public)
    // Find the post by ID
    const post = await Post.findById(req.params.id);
    if (!post) { return res.status(404).send('Post not found'); }

    // Verify that the authenticated user is the owner of the post
    if (post.user.toString() !== req.user._id && !req.user.isAdmin) { return res.status(403).send('You can only update your own posts'); }

    // Update post fields
    if (req.body.title) post.title = req.body.title;
    if (req.body.content) post.content = req.body.content;
    if (req.body.category && ['private', 'public'].includes(req.body.category)) {
        post.category = req.body.category;
    }
    if (req.body.author) post.author = req.body.author;

    // Update the updatedAt timestamp
    post.updatedAt = Date.now();

    // Save the updated post
    await post.save();

    res.send(post);
});

router.delete('/:id', auth, async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try { // to delete a post (private or public)
        // Find the post by ID
        const post = await Post.findById(req.params.id).session(session);
        if (!post) {
            await session.abortTransaction();
            return res.status(404).send('Post not found');
        }

        // Verify that the authenticated user is the owner of the post
        if (post.user.toString() !== req.user._id && !req.user.isAdmin) {
            await session.abortTransaction();
            return res.status(403).send('You can only delete your own posts');
        }

        // Delete all comments associated with this post
        await Comment.deleteMany({ post: post._id }).session(session);

        // Delete the post
        await Post.findByIdAndDelete(req.params.id).session(session);

        await session.commitTransaction();
        res.send(post);
    } catch (error) {
        await session.abortTransaction();
        winston.error('Error deleting post:', error.message);
        res.status(500).send('Failed to delete post');
    } finally {
        session.endSession();
    }
});
module.exports = router;
