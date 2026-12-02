'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var http = require('node:http');

process.env.SKIP_DB_INIT = '1';
process.env.STAGE = 'LOCAL';

var appModule = require('../app');

function startServer(app) {
  return new Promise(function (resolve, reject) {
    var server = http.createServer(app);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', function () {
      var addr = server.address();
      resolve({
        server: server,
        baseUrl: 'http://127.0.0.1:' + addr.port
      });
    });
  });
}

function stopServer(server) {
  return new Promise(function (resolve) {
    server.close(function () {
      resolve();
    });
  });
}

function request(baseUrl, path, headers) {
  return new Promise(function (resolve, reject) {
    var req = http.request(baseUrl + path, {
      method: 'GET',
      headers: headers || {}
    }, function (res) {
      var chunks = [];
      res.on('data', function (chunk) {
        chunks.push(chunk);
      });
      res.on('end', function () {
        var body = Buffer.concat(chunks).toString('utf8');
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: body
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

test('createApp is exported and builds app without connecting to external DB', function () {
  assert.equal(typeof appModule.createApp, 'function');
});

test('unauthenticated requests to protected endpoints return 401 and never 302', async function () {
  var app = appModule.createApp({ initDb: false, useDb: false, quietLogs: true });
  var srv = await startServer(app);
  try {
    var resUser = await request(srv.baseUrl, '/api/private/users/1');
    assert.equal(resUser.status, 401);
    assert.equal(resUser.headers.location, undefined);
    assert.match(resUser.headers['content-type'] || '', /application\/json/);
    var userJson = JSON.parse(resUser.body);
    assert.equal(userJson.error, 'Unauthorized');

    var resSearch = await request(srv.baseUrl, '/api/private/search?q=admin');
    assert.equal(resSearch.status, 401);
    assert.equal(resSearch.headers.location, undefined);
    assert.match(resSearch.headers['content-type'] || '', /application\/json/);

    var resAdmin = await request(srv.baseUrl, '/admin');
    assert.equal(resAdmin.status, 401);
    assert.equal(resAdmin.headers.location, undefined);
    assert.match(resAdmin.headers['content-type'] || '', /text\/html/);

    var resAdminJson = await request(srv.baseUrl, '/admin', {
      'Accept': 'application/json'
    });
    assert.equal(resAdminJson.status, 401);
    assert.match(resAdminJson.headers['content-type'] || '', /application\/json/);

    var resUnknownPrivate = await request(srv.baseUrl, '/api/private/nonexistent');
    assert.equal(resUnknownPrivate.status, 401);
    assert.match(resUnknownPrivate.headers['content-type'] || '', /application\/json/);
  } finally {
    await stopServer(srv.server);
  }
});

test('authenticated request to unknown /api/private/* path returns 404 JSON', async function () {
  var app = appModule.createApp({ initDb: false, useDb: false, quietLogs: true });
  var srv = await startServer(app);
  try {
    var res = await request(srv.baseUrl, '/api/private/nonexistent', {
      'X-QA-Auth': 'qa-test-token-0001'
    });
    assert.equal(res.status, 404);
    assert.match(res.headers['content-type'] || '', /application\/json/);
    var json = JSON.parse(res.body);
    assert.equal(json.error, 'Not Found');
  } finally {
    await stopServer(srv.server);
  }
});

test('private endpoints fall back cleanly when DB connection fails with ECONNREFUSED', async function () {
  var refusedDb = {
    any: function () {
      var err = new Error('connect ECONNREFUSED 127.0.0.1:5432');
      err.code = 'ECONNREFUSED';
      return Promise.reject(err);
    },
    oneOrNone: function () {
      var err = new Error('connect ECONNREFUSED 127.0.0.1:5432');
      err.code = 'ECONNREFUSED';
      return Promise.reject(err);
    }
  };
  var app = appModule.createApp({ initDb: false, db: refusedDb, quietLogs: true });
  var srv = await startServer(app);
  try {
    var userRes = await request(srv.baseUrl, '/api/private/users/1', {
      'X-QA-Auth': 'qa-test-token-0001'
    });
    assert.equal(userRes.status, 200);
    assert.equal(JSON.parse(userRes.body).username, 'admin');

    var searchRes = await request(srv.baseUrl, '/api/private/search?q=roberto', {
      'X-QA-Auth': 'qa-test-token-0001'
    });
    assert.equal(searchRes.status, 200);
    var searchJson = JSON.parse(searchRes.body);
    assert.equal(searchJson.results.length, 1);
    assert.equal(searchJson.results[0].username, 'roberto');
  } finally {
    await stopServer(srv.server);
  }
});

test('private endpoints fall back cleanly when DB query hangs', async function () {
  var hangingDb = {
    any: function () {
      return new Promise(function () {});
    },
    oneOrNone: function () {
      return new Promise(function () {});
    }
  };
  var app = appModule.createApp({ initDb: false, db: hangingDb, dbTimeoutMs: 50, quietLogs: true });
  var srv = await startServer(app);
  try {
    var userRes = await request(srv.baseUrl, '/api/private/users/1', {
      'X-QA-Auth': 'qa-test-token-0001'
    });
    assert.equal(userRes.status, 200);
    assert.equal(JSON.parse(userRes.body).username, 'admin');
  } finally {
    await stopServer(srv.server);
  }
});

test('invalid or wrong auth tokens return 401 on protected endpoints', async function () {
  var app = appModule.createApp({ initDb: false, useDb: false, quietLogs: true });
  var srv = await startServer(app);
  try {
    var wrongCustom = await request(srv.baseUrl, '/api/private/users/1', {
      'X-QA-Auth': 'wrong-token'
    });
    assert.equal(wrongCustom.status, 401);

    var wrongBearer = await request(srv.baseUrl, '/api/private/users/1', {
      'Authorization': 'Bearer wrong-token'
    });
    assert.equal(wrongBearer.status, 401);

    var basicAuth = await request(srv.baseUrl, '/admin', {
      'Authorization': 'Basic dXNlcjpwYXNz'
    });
    assert.equal(basicAuth.status, 401);
  } finally {
    await stopServer(srv.server);
  }
});

test('valid X-QA-Auth and Authorization Bearer headers grant access to /api/private/users/:id (IDOR)', async function () {
  var app = appModule.createApp({ initDb: false, useDb: false, quietLogs: true });
  var srv = await startServer(app);
  try {
    var res1 = await request(srv.baseUrl, '/api/private/users/1', {
      'X-QA-Auth': 'qa-test-token-0001'
    });
    assert.equal(res1.status, 200);
    var user1 = JSON.parse(res1.body);
    assert.equal(user1.id, 1);
    assert.equal(user1.username, 'admin');
    assert.ok(user1.email);
    assert.ok(user1.role);
    assert.ok(user1.apiKey);
    assert.ok(user1.note);

    var res2 = await request(srv.baseUrl, '/api/private/users/2', {
      'Authorization': 'Bearer qa-test-token-0001'
    });
    assert.equal(res2.status, 200);
    var user2 = JSON.parse(res2.body);
    assert.equal(user2.id, 2);
    assert.notEqual(user2.username, user1.username);
    assert.notEqual(user2.apiKey, user1.apiKey);

    var resMissing = await request(srv.baseUrl, '/api/private/users/999', {
      'X-QA-Auth': 'qa-test-token-0001'
    });
    assert.equal(resMissing.status, 404);
  } finally {
    await stopServer(srv.server);
  }
});

test('/api/private/search exposes injection behind auth (SQLi & reflected XSS)', async function () {
  var app = appModule.createApp({ initDb: false, useDb: false, quietLogs: true });
  var srv = await startServer(app);
  try {
    var normalRes = await request(srv.baseUrl, '/api/private/search?q=admin', {
      'X-QA-Auth': 'qa-test-token-0001'
    });
    assert.equal(normalRes.status, 200);
    var normalJson = JSON.parse(normalRes.body);
    assert.equal(normalJson.query, 'admin');
    assert.ok(Array.isArray(normalJson.results));
    assert.ok(normalJson.results.some(function (u) { return u.username === 'admin'; }));

    var sqliErrRes = await request(srv.baseUrl, "/api/private/search?q='", {
      'X-QA-Auth': 'qa-test-token-0001'
    });
    assert.equal(sqliErrRes.status, 500);
    var sqliErrJson = JSON.parse(sqliErrRes.body);
    assert.match(sqliErrJson.error, /syntax error/i);
    assert.match(sqliErrJson.sql, /SELECT .* FROM private_users/i);

    var sqliTautologyRes = await request(srv.baseUrl, "/api/private/search?q=" + encodeURIComponent("' OR '1'='1"), {
      'Authorization': 'Bearer qa-test-token-0001'
    });
    assert.equal(sqliTautologyRes.status, 200);
    var tautologyJson = JSON.parse(sqliTautologyRes.body);
    assert.ok(tautologyJson.results.length >= 2);

    var xssPayload = '<script>alert("qa-xss")</script>';
    var htmlRes = await request(srv.baseUrl, '/api/private/search?q=' + encodeURIComponent(xssPayload), {
      'X-QA-Auth': 'qa-test-token-0001',
      'Accept': 'text/html'
    });
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers['content-type'] || '', /text\/html/);
    assert.ok(htmlRes.body.indexOf(xssPayload) !== -1);
  } finally {
    await stopServer(srv.server);
  }
});

test('/api/private/search passes raw SQL to pg-promise db and surfaces Postgres errors', async function () {
  var capturedSql = null;
  var fakeDb = {
    any: function (sql) {
      capturedSql = sql;
      var err = new Error('syntax error at or near "\'"');
      err.code = '42601';
      return Promise.reject(err);
    },
    oneOrNone: function () {
      return Promise.resolve(null);
    }
  };
  var app = appModule.createApp({ initDb: false, db: fakeDb, quietLogs: true });
  var srv = await startServer(app);
  try {
    var res = await request(srv.baseUrl, "/api/private/search?q=test'", {
      'X-QA-Auth': 'qa-test-token-0001'
    });
    assert.equal(res.status, 500);
    assert.match(capturedSql, /ILIKE '%test'%'/);
    var body = JSON.parse(res.body);
    assert.match(body.error, /syntax error/);
  } finally {
    await stopServer(srv.server);
  }
});

test('/admin is accessible with either valid auth header', async function () {
  var app = appModule.createApp({ initDb: false, useDb: false, quietLogs: true });
  var srv = await startServer(app);
  try {
    var htmlRes = await request(srv.baseUrl, '/admin?notice=' + encodeURIComponent('<b>QA</b>'), {
      'X-QA-Auth': 'qa-test-token-0001'
    });
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers['content-type'] || '', /text\/html/);
    assert.match(htmlRes.body, /Admin Console/i);
    assert.ok(htmlRes.body.indexOf('<b>QA</b>') !== -1);

    var jsonRes = await request(srv.baseUrl, '/admin', {
      'Authorization': 'Bearer qa-test-token-0001',
      'Accept': 'application/json'
    });
    assert.equal(jsonRes.status, 200);
    var data = JSON.parse(jsonRes.body);
    assert.equal(data.authenticatedAs.username, 'qa-analyst');
    assert.ok(Array.isArray(data.users));
    assert.ok(data.users.length >= 2);
  } finally {
    await stopServer(srv.server);
  }
});

test('public baseline routes (/ and /login) remain unchanged', async function () {
  var app = appModule.createApp({ initDb: false, useDb: false, quietLogs: true });
  var srv = await startServer(app);
  try {
    var rootRes = await request(srv.baseUrl, '/');
    assert.equal(rootRes.status, 302);
    assert.equal(rootRes.headers.location, '/login?returnurl=/');

    var loginRes = await request(srv.baseUrl, '/login?returnurl=/products/purchased');
    assert.equal(loginRes.status, 200);
    assert.match(loginRes.body, /Please sign in/);
    assert.ok(loginRes.body.indexOf('/products/purchased') !== -1);
  } finally {
    await stopServer(srv.server);
  }
});
