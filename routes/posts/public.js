const express = require('express');
const winston = require('winston');
const _ = require('lodash');
const auth = require('../../middleware/auth');
const validator = require('../../middleware/validate');
const { Post, validate } = require('../../models/post');

const router = express.Router();

// CRUD
router.get('/', async (req, res) => {
    try { // to get all public posts, optionally filtered by author and/or title
        // Get query parameters for filtering
        const { author, title } = req.query;

        // Build query - always filter for public posts
        const query = { category: 'public' };

        // Add author filter if provided
        if (author) { query.author = { $regex: author, $options: 'i' }; }

        // Add title filter if provided (case-insensitive partial match)
        if (title) { query.title = { $regex: title, $options: 'i' }; }

        // Find all posts matching the query
        const posts = await Post.find(query).sort({ createdAt: -1 });

        res.json({
            success: true,
            count: posts.length,
            posts: posts,
            filters: {
                author: author,
                title: title
            }
        });
    } catch (error) {
        winston.error('Error fetching public posts:', error.message);
        res.status(500).send('Failed to fetch posts');
    }
});

module.exports = router;