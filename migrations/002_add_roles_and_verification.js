/* eslint-disable camelcase */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.addColumns('users', {
    role: {
      type: 'varchar(20)',
      notNull: true,
      default: 'user',
    },
    is_verified: {
      type: 'boolean',
      notNull: true,
      default: false,
    },
  });

  pgm.createIndex('users', 'role');
};

exports.down = (pgm) => {
  pgm.dropColumns('users', ['role', 'is_verified']);
};
