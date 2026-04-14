process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_for_jest_do_not_use_in_prod';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_for_jest_do_not_use_in_prod';
process.env.JWT_ACCESS_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
