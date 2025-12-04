const mongoose = require('mongoose');
const winston = require('winston');

module.exports = async function (mongoUri) {
	try {
		await mongoose.connect(mongoUri);
		try {
			const admin = mongoose.connection.db.admin();
			const status = await admin.command({ replSetGetStatus: 1 });
			winston.info(`\nconnected to mongodb...\nreplica set status: ok\nmyState = ${status.myState}`);
		} catch (ex) {
			// If not a replica set (standalone mongod), admin command may fail - log and continue
			winston.warn('Connected to MongoDB, but unable to get replica set status. Running standalone? ' + ex.message);
		}
	} catch (err) {
		winston.error('Could not connect to MongoDB', err);
		throw err;
	}
}