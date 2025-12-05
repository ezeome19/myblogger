const winston = require('winston');
module.exports = function (err, req, res, next) {
    winston.error(err.message, { stack: err.stack, name: err.name });
    res.status(500).send('Internal Server Error | process failed');
}