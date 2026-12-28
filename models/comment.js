const mongoose = require('mongoose');
const { Joi, joiObjectId } = require('../startup/validation'); // returns a class

const commentSchema = new mongoose.Schema({
    content: { type: String, required: true, minlength: 1, maxlength: 150 },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post' },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

commentSchema.index({ post: 1, createdAt: -1, _id: -1 });

const Comment = mongoose.model('Comment', commentSchema);

function validateComment(comment) {
    const schema = Joi.object({
        content: Joi.string().min(1).max(150).required(),
        post: joiObjectId().required()
    });
    return schema.validate(comment);
}
exports.Comment = Comment;
exports.validate = validateComment;