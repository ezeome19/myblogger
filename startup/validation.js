const Joi = require('joi');
// initialize joi-objectid once and export both Joi and the initializer
const joiObjectId = require('joi-objectid')(Joi);

module.exports = { Joi, joiObjectId };