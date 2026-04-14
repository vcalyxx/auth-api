require('dotenv').config();
const app = require('./app');
const redisClient = require('./config/redis');
const pool = require('./config/db');

const PORT = process.env.PORT || 3000;

const start = async () => {
  await redisClient.connect();
  console.log('Redis connected');

  await pool.query('SELECT 1');
  console.log('PostgreSQL connected');

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT} [${process.env.NODE_ENV}]`);
  });
};

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
