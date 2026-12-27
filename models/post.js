const mongoose = require('mongoose');
const { Joi, joiObjectId } = require('../startup/validation');

const postSchema = new mongoose.Schema({
    title: { type: String, required: true, minLength: 3, maxLength: 150 },
    content: { type: String, required: true, minLength: 10, maxLength: 3500 },
    category: { type: String, enum: ['private', 'public'], default: 'private' },
    author: { type: String, required: true, minLength: 3, maxLength: 50 },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    comments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Comment' }],
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

postSchema.index({ category: 1, createdAt: -1, _id: -1 });

const Post = mongoose.model('Post', postSchema);

function validatePost(post) {
    const schema = Joi.object({
        title: Joi.string().min(3).max(150).required(),
        content: Joi.string().min(10).max(3500).required(),
        category: Joi.string().valid('private', 'public').default('private'),
        author: Joi.string().min(3).max(50).required()
    });
    return schema.validate(post);
}
exports.Post = Post;
exports.validate = validatePost;