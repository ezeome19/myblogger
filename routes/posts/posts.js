const express = require('express');
const winston = require('winston');
const mongoose = require('mongoose');
const _ = require('lodash');
const auth = require('../../middleware/auth');
const validator = require('../../middleware/validate');
const { Post, validate } = require('../../models/post');
const { Comment } = require('../../models/comment');
const { withTransaction } = require('../../startup/transaction');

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
    res.send(post);
});

router.put('/:id', [auth, validator(validate)], async (req, res) => {
    // Update post fields
    const post = await Post.findByIdAndUpdate(req.params.id,
        {
            title: req.body.title,
            content: req.body.content,
            category: req.body.category,
            author: req.body.author
        },
        { new: true });
    // Verify that the authenticated user is the owner of the post
    if (post.user.toString() !== req.user._id && !req.user.isAdmin) {
        return res.status(403).send('Forbidden');
    }
    if (!post) {
        return res.status(404).send('This resource not found');
    }

    await post.save();
    res.send(post);
});

router.delete('/:id', auth, async (req, res) => {
    // Validation: Find the post and verify ownership BEFORE starting transaction
    const post = await Post.findById(req.params.id);
    if (!post) {
        return res.status(404).send('This resource not found');
    }
    // Verify that the authenticated user is the owner of the post
    if (post.user.toString() !== req.user._id && !req.user.isAdmin) {
        return res.status(403).send('Forbidden');
    }
    // Now perform the actual deletion in a transaction
    await withTransaction(async (session) => {
        // Delete all comments associated with this post
        await Comment.deleteMany({ post: post._id }).session(session);

        // Delete the post
        await Post.findByIdAndDelete(req.params.id).session(session);
    });

    res.send(post);
});
module.exports = router;
