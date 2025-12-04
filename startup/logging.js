const winston = require('winston');
require('winston-mongodb');
// decisions on where logs should be stored: on your machine in a flat file or on mongodb
// configure winston transports now that mongoUri is known

module.exports =function(mongoUri){
    process.on('uncaughtException', (ex) => {
        // log the error
        winston.error(ex.message, ex);
        // give winston a short time to flush transports (file / mongodb) before exiting
        setTimeout(() => process.exit(1), 200);
    });
    // this handles unhandled promise rejections (asynchronous errors)
    process.on('unhandledRejection', (ex) => {
        winston.error(ex.message, ex);
        setTimeout(() => process.exit(1), 200);
    });

    try {// console transport
        winston.add(new winston.transports.Console({
            format: winston.format.combine(
            winston.format.colorize(),
            winston.format.timestamp(),
            winston.format.printf(({ timestamp, message, stack }) =>
            `${timestamp} : ${stack || message}`))}
        ));
        // file transport
        winston.add(new winston.transports.File({ filename: 'logfile.log' }));
        // MongoDB transport, only add if a mongoUri is available
        if (mongoUri) {
            winston.add(new winston.transports.MongoDB({
                db: mongoUri, level: 'info' // setting a level lower than error will log from error logs up to that log level
            }));
        }
    } catch (err) {
        // don't crash the app  over logging setup; log to console
        console.error('winston transport setup failed:', err.message);
    }
}