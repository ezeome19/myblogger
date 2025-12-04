const mongoose = require('mongoose');
const { Joi, joiObjectId } = require('../startup/validation'); // returns a class

const Comment =
    mongoose.model('Comment',
        new mongoose.Schema({
            content: { type: String, required: true, minlength: 3, maxlength: 50 },
            user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
            post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post' },
            createdAt: { type: Date, default: Date.now },
            updatedAt: { type: Date, default: Date.now }
        }
        )
    );

function validateComment(comment) {
    const schema = Joi.object({
        content: Joi.string().min(1).max(150).required(),
        user: joiObjectId().required(),
        post: joiObjectId().required()
    });
    return schema.validate(comment);
}
exports.Comment = Comment;
exports.validate = validateComment;