const express = require('express');
const path = require('node:path');
const indexRouter = require('./routes/index');

const app = express();
const html = path.join(__dirname, 'html');

app.use(express.static(path.join(__dirname, 'public')));
app.use('/', indexRouter);

app.use((req, res) => {
  res.status(404).sendFile('404.html', { root: html });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error(err);
  res.status(500).sendFile('500.html', { root: html });
});

module.exports = app;
