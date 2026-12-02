var express = require('express');
var session = require('express-session')
var engine = require('ejs-locals');
var path = require('path');
var favicon = require('serve-favicon');
var fs = require("fs");
var logger = require('morgan');
var cookieParser = require('cookie-parser');
var bodyParser = require('body-parser');
var log4js = require("log4js");

var init_db = require('./model/init_db');
var login = require('./routes/login');
var products = require('./routes/products');
var qaAuth = require('./middleware/qa_auth');
var privateModelFactory = require('./model/private');
var privateRoutes = require('./routes/private');
var adminRoutes = require('./routes/admin');

var logConfigured = false;

function ensureLog4jsConfigured() {
  if (!logConfigured) {
    log4js.loadAppender('file');
    //log4js.addAppender(log4js.appenders.console());
    log4js.addAppender(log4js.appenders.file('app-custom.log'), 'vnode');
    logConfigured = true;
  }
  var logger4js = log4js.getLogger('vnode');
  logger4js.setLevel('INFO');
  return logger4js;
}

function createApp(options) {
  var opts = options || {};
  var app = express();

  var logger4js = opts.quietLogs ? null : ensureLog4jsConfigured();

  /*
   * Template engine
   */
  app.engine('ejs', engine);

  app.set('views', path.join(__dirname, 'views'));
  app.set('view engine', 'ejs');

  // uncomment after placing your favicon in /public
  if (!opts.quietLogs) {
    var accessLogStream = fs.createWriteStream(path.join(__dirname, 'access.log'));
    app.use(logger('combined', {stream: accessLogStream}));
  }
  app.use(bodyParser());
  app.use(bodyParser.json());
  app.use(bodyParser.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(express.static(path.join(__dirname, 'public')));
  app.use(session({
    secret: 'ñasddfilhpaf78h78032h780g780fg780asg780dsbovncubuyvqy',
    cookie: {
      secure: false,
      maxAge: 99999999999
    }
  }));

  /*
   * Routes config
   */
  var privateModel = privateModelFactory.createPrivateModel({
    useDb: opts.useDb,
    db: opts.db,
    dbTimeoutMs: opts.dbTimeoutMs
  });

  app.use('/api/private', qaAuth.requireQaAuth, privateRoutes.createPrivateRouter(privateModel));
  app.use('/admin', qaAuth.requireQaAuth, adminRoutes.createAdminRouter(privateModel));
  app.use('', products);
  app.use('', login);


  // catch 404 and forward to error handler
  app.use(function(req, res, next) {
    var err = new Error('Not Found');
    err.status = 404;
    next(err);
  });

  /*
   * Debug functions and error handlers
   */
  if (app.get('env') === 'development') {
    app.use(function(err, req, res, next) {
      res.status(err.status || 500);
      if ((req.originalUrl || '').indexOf('/api/') === 0) {
        return res.json({ error: err.message });
      }
      res.render('error', {
        message: err.message,
        error: err
      });
    });
  }

  // production error handler
  // no stacktraces leaked to user
  app.use(function(err, req, res, next) {
    res.status(err.status || 500);
    if ((req.originalUrl || '').indexOf('/api/') === 0) {
      return res.json({ error: err.message });
    }
    res.render('error', {
      message: err.message,
      error: {}
    });
  });

  /*
   * Create database
   */
  if (opts.initDb !== false) {
    if (logger4js) {
      logger4js.info("Building database");
    }
    init_db();
  }

  return app;
}

var isWwwEntrypoint = Boolean(
  require.main &&
  require.main.filename &&
  path.basename(require.main.filename) === 'www'
);

var shouldAutoInitDb =
  process.env.SKIP_DB_INIT !== '1' &&
  process.env.NODE_ENV !== 'test' &&
  (isWwwEntrypoint || Boolean(process.env.STAGE));

var app = createApp({
  initDb: shouldAutoInitDb,
  quietLogs: process.env.SKIP_DB_INIT === '1' || process.env.NODE_ENV === 'test'
});

app.createApp = createApp;
app.initDb = init_db;

module.exports = app;
