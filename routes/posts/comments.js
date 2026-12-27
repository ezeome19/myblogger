const express = require('express');
const winston = require('winston');
const _ = require('lodash');
const auth = require('../../middleware/auth');
const validator = require('../../middleware/validate');
const { Comment, validate } = require('../../models/comment');
const { Post } = require('../../models/post');
const { withTransaction } = require('../../startup/transaction');
const { parseCursor, createCursor, cursorFilter } = require('../../utils/cursor');

const router = express.Router();
const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 30;

router.get('/', async (req, res) => {
    const postId = req.query.post;
    const limit = req.query.limit === undefined ? DEFAULT_PAGE_SIZE : Number(req.query.limit);

    if (typeof postId !== 'string' || !/^[a-f\d]{24}$/i.test(postId)) {
        return res.status(400).send('A valid post id is required');
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
        return res.status(400).send(`Limit must be an integer between 1 and ${MAX_PAGE_SIZE}`);
    }

    const cursor = req.query.cursor === undefined ? null : parseCursor(req.query.cursor);
    if (req.query.cursor !== undefined && !cursor) {
        return res.status(400).send('Invalid pagination cursor');
    }

    const post = await Post.findOne({ _id: postId, category: 'public' }).select('_id').lean();
    if (!post) {
        return res.status(404).send('This resource not found');
    }

    const query = { post: postId };
    if (cursor) Object.assign(query, cursorFilter(cursor));

    const results = await Comment.find(query)
        .populate('post', 'category')
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit + 1);
    const hasMore = results.length > limit;
    const comments = results.slice(0, limit);
    const lastComment = comments[comments.length - 1];
    const nextCursor = hasMore && lastComment ? createCursor(lastComment) : null;

    res.json({
        success: true,
        count: comments.length,
        comments,
        hasMore,
        nextCursor
    });
});

router.post('/', [auth, validator(validate)], async (req, res) => {
    // Validation: Find the post and verify it's public BEFORE starting transaction
    const post = await Post.findById(req.body.post);
    if (!post) {
        return res.status(404).send('This resource not found');
    }
    // Check if post is public
    if (post.category !== 'public') {
        return res.status(403).send('Forbidden');
    }

    // Now perform the actual creation in a transaction
    const newComment = await withTransaction(async (session) => {
        // Create the comment
        const comment = new Comment({
            content: req.body.content,
            user: req.user._id,
            post: req.body.post
        });

        await comment.save({ session });

        // Update the post's comments array
        await Post.findByIdAndUpdate(
            req.body.post,
            { $push: { comments: comment._id } },
            { session }
        );

        return comment;
    });

    res.send(newComment);
});

router.put('/:id', [auth, validator(validate)], async (req, res) => {
    // Update the comment content
    const comment = await Comment.findByIdAndUpdate(req.params.id,
        { content: req.body.content },
        { new: true });

    if (!comment) {
        return res.status(404).send('This resource not found');
    }
    // Verify that the authenticated user is the owner of the comment
    if (comment.user.toString() !== req.user._id && !req.user.isAdmin) {
        return res.status(403).send('Forbidden');
    }
    // Save the updated comment
    await comment.save();
    res.send(comment);
});

router.delete('/:id', auth, async (req, res) => {
    // Validation: Find the comment and verify ownership BEFORE starting transaction
    const comment = await Comment.findById(req.params.id);
    if (!comment) {
        return res.status(404).send('This resource not found');
    }
    // Verify that the authenticated user is the owner of the comment
    if (comment.user.toString() !== req.user._id && !req.user.isAdmin) {
        return res.status(403).send('Forbidden');
    }

    // Now perform the actual deletion in a transaction
    await withTransaction(async (session) => {
        // Remove comment reference from the post
        await Post.findByIdAndUpdate(
            comment.post,
            { $pull: { comments: comment._id } },
            { session }
        );

        // Delete the comment
        await Comment.findByIdAndDelete(req.params.id).session(session);
    });

    res.send(_.pick(comment, ['_id', 'content', 'user']));
});
module.exports = router;