'use strict';

var config = require('../config');
var dummy = require('../dummy');
var pgp = require('pg-promise')();

var defaultDb = null;

function getDefaultDb() {
  if (!defaultDb) {
    defaultDb = pgp(config.db.connectionString);
  }
  return defaultDb;
}

function isConnectionOrMissingTableError(err) {
  if (!err) {
    return false;
  }
  var code = err.code ? String(err.code) : '';
  if (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENETUNREACH' ||
    code === '3D000' ||
    code === '42P01'
  ) {
    return true;
  }
  var msg = err.message ? String(err.message) : '';
  return (
    msg.indexOf('ECONNREFUSED') !== -1 ||
    msg.indexOf('connect ') !== -1 ||
    msg.indexOf('does not exist') !== -1
  );
}

function cloneUser(user) {
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    apiKey: user.apiKey,
    note: user.note
  };
}

function findFallbackUser(id) {
  var numId = parseInt(id, 10);
  if (isNaN(numId) || String(numId) !== String(id).trim()) {
    return null;
  }
  var users = dummy.privateUsers || [];
  for (var i = 0; i < users.length; i++) {
    if (users[i].id === numId) {
      return cloneUser(users[i]);
    }
  }
  return null;
}

function listFallbackUsers() {
  var users = dummy.privateUsers || [];
  return users.map(cloneUser);
}

function searchFallbackUsers(query, sql) {
  var q = query == null ? '' : String(query);

  // Unbalanced single quotes break the interpolated SQL string literal.
  var quoteCount = q.split("'").length - 1;
  if (quoteCount % 2 === 1) {
    var syntaxErr = new Error('syntax error at or near "\'"');
    syntaxErr.sql = sql;
    syntaxErr.isSqlError = true;
    throw syntaxErr;
  }

  var users = listFallbackUsers();

  // Boolean tautology SQLi payload returns all rows.
  if (/'\s+or\s+('1'\s*=\s*'1|1\s*=\s*1|true)/i.test(q)) {
    return users;
  }

  var needle = q.toLowerCase();
  return users.filter(function (u) {
    return (
      u.username.toLowerCase().indexOf(needle) !== -1 ||
      u.email.toLowerCase().indexOf(needle) !== -1 ||
      u.role.toLowerCase().indexOf(needle) !== -1 ||
      u.note.toLowerCase().indexOf(needle) !== -1
    );
  });
}

function createPrivateModel(options) {
  var opts = options || {};
  var useDb = opts.useDb !== false;
  var db = opts.db || (useDb ? getDefaultDb() : null);
  var dbTimeoutMs = typeof opts.dbTimeoutMs === 'number' ? opts.dbTimeoutMs : 1000;

  function withDbTimeout(promise) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var timer = setTimeout(function () {
        if (!settled) {
          settled = true;
          var err = new Error('DB query timed out');
          err.code = 'ETIMEDOUT';
          reject(err);
        }
      }, dbTimeoutMs);
      if (typeof timer.unref === 'function') {
        timer.unref();
      }
      Promise.resolve(promise).then(
        function (val) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(val);
          }
        },
        function (err) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
        }
      );
    });
  }

  function getUserById(id) {
    var numId = parseInt(id, 10);
    if (isNaN(numId) || String(numId) !== String(id).trim()) {
      return Promise.resolve(null);
    }

    if (!useDb || !db) {
      return Promise.resolve(findFallbackUser(numId));
    }

    return withDbTimeout(db.oneOrNone(
      'SELECT id, username, email, role, api_key AS "apiKey", note FROM private_users WHERE id = $1',
      [numId]
    )).then(function (row) {
      if (row) {
        return row;
      }
      return findFallbackUser(numId);
    }).catch(function (err) {
      if (isConnectionOrMissingTableError(err)) {
        return findFallbackUser(numId);
      }
      throw err;
    });
  }

  function listUsers() {
    if (!useDb || !db) {
      return Promise.resolve(listFallbackUsers());
    }

    return withDbTimeout(db.any(
      'SELECT id, username, email, role, api_key AS "apiKey", note FROM private_users ORDER BY id ASC'
    )).then(function (rows) {
      if (rows && rows.length > 0) {
        return rows;
      }
      return listFallbackUsers();
    }).catch(function (err) {
      if (isConnectionOrMissingTableError(err)) {
        return listFallbackUsers();
      }
      throw err;
    });
  }

  function search(query) {
    var q = query == null ? '' : String(query);
    // Deliberate SQL injection (CWE-89) behind QA header auth.
    var sql = "SELECT id, username, email, role, note FROM private_users WHERE username ILIKE '%" + q + "%' OR note ILIKE '%" + q + "%';";

    if (!useDb || !db) {
      try {
        return Promise.resolve({
          sql: sql,
          rows: searchFallbackUsers(q, sql)
        });
      } catch (err) {
        return Promise.reject(err);
      }
    }

    return withDbTimeout(db.any(sql)).then(function (rows) {
      return {
        sql: sql,
        rows: rows
      };
    }).catch(function (err) {
      if (isConnectionOrMissingTableError(err)) {
        return {
          sql: sql,
          rows: searchFallbackUsers(q, sql)
        };
      }
      err.sql = sql;
      throw err;
    });
  }

  return {
    getUserById: getUserById,
    listUsers: listUsers,
    search: search
  };
}

module.exports = {
  createPrivateModel: createPrivateModel
};
