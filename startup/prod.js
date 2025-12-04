const helmet = require('helmet');
const compression = require('compression');
// helmet is used to protect your application from well known vulnerabilities
// compression is used to compress the http response sent to the client

module.exports = function (app) {
    app.use(helmet());
    app.use(compression());
}