'use strict';

// Fake, fixed test token for QA authenticated scan verification only.
var QA_AUTH_TOKEN = 'qa-test-token-0001';

function extractToken(req) {
  var customHeader = req.get('X-QA-Auth');
  if (typeof customHeader === 'string' && customHeader.trim() !== '') {
    return customHeader.trim();
  }

  var authHeader = req.get('Authorization');
  if (typeof authHeader === 'string') {
    var match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match) {
      return match[1].trim();
    }
  }

  return null;
}

function prefersJson(req) {
  var url = req.originalUrl || req.url || '';
  if (url.indexOf('/api/') === 0) {
    return true;
  }

  var accept = req.headers && req.headers.accept ? String(req.headers.accept) : '';
  if (accept.indexOf('application/json') !== -1 && accept.indexOf('text/html') === -1) {
    return true;
  }

  return false;
}

function requireQaAuth(req, res, next) {
  var token = extractToken(req);

  if (token !== QA_AUTH_TOKEN) {
    res.status(401);
    if (prefersJson(req)) {
      return res.json({
        error: 'Unauthorized',
        message: 'Valid X-QA-Auth or Authorization Bearer token is required'
      });
    }
    return res.send(
      '<!DOCTYPE html><html><head><title>401 Unauthorized</title></head>' +
      '<body><h1>401 Unauthorized</h1>' +
      '<p>Valid X-QA-Auth or Authorization Bearer token is required.</p>' +
      '</body></html>'
    );
  }

  req.qaUser = {
    id: 3,
    username: 'qa-analyst',
    role: 'qa'
  };

  return next();
}

module.exports = {
  QA_AUTH_TOKEN: QA_AUTH_TOKEN,
  extractToken: extractToken,
  requireQaAuth: requireQaAuth
};
