/**
 * MongoDB Connection Manager
 * Provides connection pooling and refresh capability for repository connections
 */

var mongo = require('mongodb');

var ConnectionManager = {
    db: null,
    isConnected: false,
    connectionUri: null,
    lastConnectedAt: null,
    connectionAttempts: 0,

    /**
     * Get the MongoDB URI from environment or use default
     */
    getUri: function() {
        return process.env.MONGOLAB_URI ||
               process.env.MONGOHQ_URL ||
               'mongodb://localhost/dormLocationDB';
    },

    /**
     * Initialize or get existing database connection
     */
    connect: function(callback) {
        var self = this;

        // Return existing connection if available
        if (self.db && self.isConnected) {
            return callback(null, self.db);
        }

        self.connectionUri = self.getUri();
        self.connectionAttempts++;

        console.log('[ConnectionManager] Connecting to MongoDB...');
        console.log('[ConnectionManager] URI: ' + self.connectionUri);

        mongo.Db.connect(self.connectionUri, function(err, db) {
            if (err) {
                console.error('[ConnectionManager] Connection failed:', err.message);
                self.isConnected = false;
                self.db = null;
                return callback(err, null);
            }

            self.db = db;
            self.isConnected = true;
            self.lastConnectedAt = new Date();
            console.log('[ConnectionManager] Successfully connected to MongoDB');

            // Handle connection close events
            db.on('close', function() {
                console.log('[ConnectionManager] Connection closed');
                self.isConnected = false;
                self.db = null;
            });

            db.on('error', function(err) {
                console.error('[ConnectionManager] Database error:', err.message);
                self.isConnected = false;
            });

            callback(null, db);
        });
    },

    /**
     * Refresh the database connection by closing existing and reconnecting
     */
    refresh: function(callback) {
        var self = this;

        console.log('[ConnectionManager] Refreshing connection...');

        // Close existing connection if any
        if (self.db) {
            try {
                self.db.close(function() {
                    console.log('[ConnectionManager] Closed existing connection');
                    self.db = null;
                    self.isConnected = false;

                    // Reconnect
                    self.connect(callback);
                });
            } catch (e) {
                console.error('[ConnectionManager] Error closing connection:', e.message);
                self.db = null;
                self.isConnected = false;
                self.connect(callback);
            }
        } else {
            // No existing connection, just connect
            self.connect(callback);
        }
    },

    /**
     * Get connection status information
     */
    getStatus: function() {
        return {
            isConnected: this.isConnected,
            connectionUri: this.connectionUri ? this.connectionUri.replace(/\/\/[^:]+:[^@]+@/, '//***:***@') : null,
            lastConnectedAt: this.lastConnectedAt,
            connectionAttempts: this.connectionAttempts
        };
    },

    /**
     * Check if connection is healthy by running a simple query
     */
    healthCheck: function(callback) {
        var self = this;

        if (!self.db || !self.isConnected) {
            return callback(null, {
                healthy: false,
                message: 'No active connection',
                status: self.getStatus()
            });
        }

        // Try to list collections as a health check
        self.db.collectionNames(function(err, names) {
            if (err) {
                return callback(null, {
                    healthy: false,
                    message: 'Connection error: ' + err.message,
                    status: self.getStatus()
                });
            }

            callback(null, {
                healthy: true,
                message: 'Connection is healthy',
                collectionsCount: names ? names.length : 0,
                status: self.getStatus()
            });
        });
    },

    /**
     * Close the connection
     */
    close: function(callback) {
        var self = this;

        if (self.db) {
            self.db.close(function(err) {
                self.db = null;
                self.isConnected = false;
                console.log('[ConnectionManager] Connection closed');
                if (callback) callback(err);
            });
        } else {
            if (callback) callback(null);
        }
    }
};

module.exports = ConnectionManager;
