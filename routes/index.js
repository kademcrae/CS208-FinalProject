const express = require('express');
const { randomUUID } = require('node:crypto');
const { createDbConnection } = require('../bin/db');
const router = express.Router();

const pageSize = 10;
const limits = { name: 60, message: 500 };
const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'
});

router.get('/', (req, res) => res.render('index', { title: 'Downtown Donuts', page: 'home' }));
router.get('/menu', (req, res) => res.render('menu', { title: 'Menu', page: 'menu' }));
router.get('/about', (req, res) => res.render('about', { title: 'Our story', page: 'about' }));

async function renderComments(req, res, options = {}) {
  const { error, status = 200, fields = {}, submissionId = randomUUID() } = options;
  const requested = Number(req.query.page);
  let current = 1;
  let pages = 1;
  let comments = [];
  let loadError;
  try {
    const db = createDbConnection();
    const [[{ total }]] = await db.query('SELECT COUNT(*) AS total FROM comments');
    pages = Math.max(1, Math.ceil(total / pageSize));
    if (Number.isSafeInteger(requested)) current = Math.min(pages, Math.max(requested, 1));
    [comments] = await db.execute(
      'SELECT name, message, created_at FROM comments ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?',
      [pageSize, (current - 1) * pageSize]
    );
  } catch (err) {
    console.error('Unable to load comments', err);
    loadError = 'Comments are temporarily unavailable. Please try again in a moment.';
  }
  res.status(loadError && status === 200 ? 503 : status).render('comments', {
    title: 'Customer comments', page: 'comments', fields, limits, submissionId, error, loadError,
    posted: req.query.posted === '1', comments, current, pages, dateFormat
  });
}

router.get('/comments', (req, res) => renderComments(req, res));

const parseComment = express.urlencoded({ extended: false, limit: '128kb', parameterLimit: 10 });
router.post('/comments', (req, res, next) => {
  parseComment(req, res, err => {
    if (!err) return next();
    return renderComments(req, res, {
      status: err.status === 413 ? 413 : 400,
      error: 'The submission could not be read. Use a name of up to 60 characters and a comment of up to 500.'
    }).catch(next);
  });
}, async (req, res) => {
  const { name, message, submissionId } = req.body || {};
  const fields = {
    name: typeof name === 'string' ? name.trim() : '',
    message: typeof message === 'string' ? message.trim() : ''
  };
  const validToken = typeof submissionId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(submissionId);
  const draft = {
    name: fields.name.slice(0, limits.name),
    message: fields.message.slice(0, limits.message)
  };
  let error;
  if (!fields.name || !fields.message) error = 'Enter both your name and a comment.';
  else if (name.length > limits.name || message.length > limits.message) {
    error = 'Use a name of up to 60 characters and a comment of up to 500.';
  } else if (!validToken) error = 'The form could not be verified. Please try submitting again.';

  if (error) return renderComments(req, res, {
    status: 422, error, fields: draft, submissionId: validToken ? submissionId : undefined
  });

  try {
    await createDbConnection().execute(
      'INSERT INTO comments (submission_id, name, message) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE id = id',
      [submissionId, fields.name, fields.message]
    );
  } catch (err) {
    console.error('Unable to save comment', err);
    return renderComments(req, res, {
      status: 503, error: 'We couldn’t save your comment right now. Please try again.',
      fields, submissionId
    });
  }
  res.redirect(303, '/comments?posted=1#comment-list');
});

module.exports = router;
