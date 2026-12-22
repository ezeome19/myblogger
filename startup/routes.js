const express = require('express');
const path = require('path');
const signUp = require('../routes/users/signUp');
const users = require('../routes/users/users');
const posts = require('../routes/posts/posts');
const public = require('../routes/posts/public');
const comments = require('../routes/posts/comments');
const error = require('../middleware/error');
const { signupLimiter } = require('../middleware/rateLimiter');

module.exports = function (app) {
    app.use(express.json());
    // Serve static files from public directory
    app.use(express.static(path.join(__dirname, '../public')));
    // API routes
    app.use('/api/signup', signupLimiter, signUp);
    app.use('/api/users', users);
    app.use('/api/posts', posts);
    app.use('/api/public', public);
    app.use('/api/comments', comments);
    app.use(error);
}