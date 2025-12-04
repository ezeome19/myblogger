const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const config = require('config');
const crypto = require('crypto');
const { Joi } = require('../startup/validation');

const userSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, minlength: 5, maxlength: 50 },
    email: { type: String, required: true, unique: true, min: 0, max: 255 },
    password: { type: String, required: true, min: 0, max: 1024 },
    isAdmin: Boolean,
    createdAt: { type: Date, default: Date.now },
    verificationToken: String,
    verificationTokenExpiry: Date,
    isEmailVerified: { type: Boolean, default: false }
});

userSchema.methods.generateAuthToken = function () {
    const token = jwt.sign({ _id: this._id, isAdmin: this.isAdmin }, config.get('jwtPrivateKey'));
    return token;
};

userSchema.methods.generateToken = function () {
    return crypto.randomBytes(32).toString('hex');
};

userSchema.methods.getTokenExpiry = function () {
    return new Date(Date.now() + 3600000);
};

const User = mongoose.model('User', userSchema);

function validateUser(user) {
    const schema = Joi.object({
        name: Joi.string().min(5).max(50).required(),
        email: Joi.string().min(0).max(255).required().email(),
        password: Joi.string().min(0).max(255).required()
    });
    return schema.validate(user);
}

exports.User = User;
exports.validate = validateUser;