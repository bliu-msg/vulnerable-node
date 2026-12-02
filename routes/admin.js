'use strict';

var express = require('express');

function createAdminRouter(privateModel) {
  var router = express.Router();

  router.get('/', function (req, res) {
    var notice = req.query.notice == null ? '' : String(req.query.notice);
    var accept = req.headers && req.headers.accept ? String(req.headers.accept) : '';
    var wantsJson = accept.indexOf('application/json') !== -1 && accept.indexOf('text/html') === -1;

    privateModel.listUsers()
      .then(function (users) {
        if (wantsJson) {
          return res.json({
            title: 'Admin Console',
            authenticatedAs: req.qaUser,
            notice: notice,
            users: users
          });
        }
        return res.render('admin', {
          authenticatedAs: req.qaUser,
          notice: notice,
          users: users
        });
      })
      .catch(function (err) {
        if (wantsJson) {
          return res.status(500).json({ error: err.message });
        }
        return res.status(500).send('<h1>Admin Error</h1><p>' + err.message + '</p>');
      });
  });

  return router;
}

module.exports = {
  createAdminRouter: createAdminRouter
};
