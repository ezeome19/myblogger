const express = require('express');
const winston = require('winston');
const _ = require('lodash');
const auth = require('../../middleware/auth');
const validator = require('../../middleware/validate');
const { Post, validate } = require('../../models/post');
const { parseCursor, createCursor, cursorFilter } = require('../../utils/cursor');

const router = express.Router();
const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 30;

router.get('/', async (req, res) => {
    const { author, title } = req.query;
    const limit = req.query.limit === undefined ? DEFAULT_PAGE_SIZE : Number(req.query.limit);

    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
        return res.status(400).send(`Limit must be an integer between 1 and ${MAX_PAGE_SIZE}`);
    }
    if ((author !== undefined && typeof author !== 'string') ||
        (title !== undefined && typeof title !== 'string')) {
        return res.status(400).send('Author and title filters must be strings');
    }

    const query = { category: 'public' };

    if (author) { query.author = { $regex: author, $options: 'i' }; }
    if (title) { query.title = { $regex: title, $options: 'i' }; }

    if (req.query.cursor !== undefined) {
        const cursor = parseCursor(req.query.cursor);
        if (!cursor) {
            return res.status(400).send('Invalid pagination cursor');
        }

        Object.assign(query, cursorFilter(cursor));
    }

    const results = await Post.find(query)
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit + 1);
    const hasMore = results.length > limit;
    const posts = results.slice(0, limit);
    const lastPost = posts[posts.length - 1];
    const nextCursor = hasMore && lastPost
        ? createCursor(lastPost)
        : null;

    res.json({
        success: true,
        count: posts.length,
        posts,
        hasMore,
        nextCursor,
        filters: {
            author: author,
            title: title
        }
    });
});

router.get('/:id', async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
        return res.status(400).send('Invalid post id');
    }

    const post = await Post.findOne({ _id: req.params.id, category: 'public' });
    if (!post) {
        return res.status(404).send('This resource not found');
    }

    res.json(post);
});

module.exports = router;