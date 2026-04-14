/* eslint-disable camelcase */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.createExtension('pgcrypto', { ifNotExists: true });

  pgm.createTable('users', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    email: {
      type: 'varchar(255)',
      notNull: false,
      unique: true,
    },
    password_hash: {
      type: 'text',
    },
    name: {
      type: 'varchar(255)',
    },
    avatar_url: {
      type: 'text',
    },
    google_id: {
      type: 'varchar(255)',
      unique: true,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
    updated_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('users', 'email');
  pgm.createIndex('users', 'google_id');
};

exports.down = (pgm) => {
  pgm.dropTable('users');
};
