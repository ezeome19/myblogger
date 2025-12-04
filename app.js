const express = require('express');
const winston = require('winston');
const config = require('config');
const app = express();
const mongoUri = process.env.MONGO_URI || config.get('db');
require('./startup/logging')(mongoUri);
require('./startup/db')(mongoUri);
require('./startup/routes')(app);
require('./startup/config')();
require('./startup/validation');
require('./startup/prod')(app);

const port = process.env.PORT || 8080;
const server = app.listen(port, () => winston.info(`listening on port ${port}...`));

module.exports = server;