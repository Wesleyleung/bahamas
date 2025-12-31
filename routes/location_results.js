var connectionManager = require('./connection_manager');

exports.fetchLocations = function(req, res) {
    connectionManager.connect(function(err, db) {
        if (err) {
            console.error('[fetchLocations] Connection error:', err.message);
            return res.send(500, { error: 'Database connection failed' });
        }

        db.collection('locations').find().sort({name: 1}).toArray(function(err, result) {
            if (err) {
                console.error('[fetchLocations] Query error:', err.message);
                return res.send(500, { error: 'Failed to fetch locations' });
            }

            console.log('[fetchLocations] Retrieved ' + (result ? result.length : 0) + ' locations');
            res.send(result);
        });
    });
};
