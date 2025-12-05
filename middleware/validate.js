
module.exports = (validator) => {
    return (req, res, next) => {
        const { error } = validator(req.body);
        if (error) {// 400 bad request
            return res.status(400).send(error.details[0].message);
        }
        next();
    }
}