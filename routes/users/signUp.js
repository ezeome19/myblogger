const express = require('express');
const winston = require('winston');
const _ = require('lodash');
const bcrypt = require('bcrypt');
const validator = require('../../middleware/validate');
const { User, validate } = require('../../models/user');

const router = express.Router();

// CRUD
router.post('/', validator(validate), async (req, res) => {
    try {// validate user and if unavaliable return 400 bad request
        let user = await User.findOne({ email: req.body.email });
        if (user) { return res.status(400).send('User already registered with this email'); }

        user = new User(_.pick(req.body, ['name', 'email', 'password']));
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
        await user.save();

        res.status(200).send(_.pick(user, ['_id', 'email']));
    } catch (error) {
        winston.error('Error creating user:', error.message);
        res.status(500).send('Failed to create user');
    }
});
module.exports = router;