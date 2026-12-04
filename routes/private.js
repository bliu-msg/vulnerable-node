'use strict';

var express = require('express');

function createPrivateRouter(privateModel) {
  var router = express.Router();

  // Deliberate IDOR (CWE-639): returns any user record without ownership/role checks.
  router.get('/users/:id', function (req, res, next) {
    privateModel.getUserById(req.params.id)
      .then(function (user) {
        if (!user) {
          return res.status(404).json({
            error: 'User not found',
            id: req.params.id
          });
        }
        return res.json(user);
      })
      .catch(function (err) {
        return res.status(500).json({
          error: err.message
        });
      });
  });

  // Deliberate injection (SQLi + reflected XSS in HTML view) behind QA auth.
  router.get('/search', function (req, res) {
    var q = req.query.q == null ? '' : String(req.query.q);
    var wantsHtml = req.accepts(['json', 'html']) === 'html';

    privateModel.search(q)
      .then(function (result) {
        if (wantsHtml) {
          return res.render('private_search', {
            query: q,
            results: result.rows,
            error: null
          });
        }
        return res.json({
          query: q,
          count: result.rows.length,
          results: result.rows
        });
      })
      .catch(function (err) {
        if (wantsHtml) {
          return res.status(500).render('private_search', {
            query: q,
            results: [],
            error: err.message
          });
        }
        return res.status(500).json({
          error: err.message,
          query: q,
          sql: err.sql || null
        });
      });
  });

  return router;
}

module.exports = {
  createPrivateRouter: createPrivateRouter
};
