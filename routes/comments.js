const { readFileSync } = require('node:fs');
const path = require('node:path');
const express = require('express');
const { randomUUID } = require('node:crypto');
const { createDbConnection } = require('../bin/db');
const router = express.Router();

const commentsPage = readFileSync(path.join(__dirname, '../html/comments.html'), 'utf8');
const pageSize = 10;
const limits = { name: 60, message: 500 };
const submissionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const loadErrorMessage = 'Comments are temporarily unavailable. Please try again in a moment.';
const lengthError = `Use a name of up to ${limits.name} characters and a comment of up to ${limits.message}.`;
const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'
});

const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function formText(value) {
  return typeof value === 'string' ? value : '';
}

function escapeHtml(value = '') {
  return value.replace(/[&<>"']/g, character => htmlEntities[character]);
}

function commentListHtml(comments, { unavailable, posted, current, pages }) {
  const parts = [];
  if (posted) parts.push('<p class="notice" role="status">Thanks for sharing your comment.</p>');
  if (unavailable) {
    parts.push(`<p class="notice" role="alert">${loadErrorMessage}</p>`);
    return parts.join('\n');
  }
  if (!comments.length) {
    parts.push('<p>Be the first to leave a comment.</p>');
  }

  for (const { name, message, created_at } of comments) {
    parts.push(`<article class="comment">
      <h3>${escapeHtml(name)}</h3>
      <time datetime="${created_at.toISOString()}">${dateFormat.format(created_at)} UTC</time>
      <p>${escapeHtml(message)}</p>
    </article>`);
  }

  if (pages > 1) {
    parts.push('<nav class="pagination" aria-label="Comment pages">');
    if (current > 1) parts.push(`<a href="/comments?page=${current - 1}#comment-list">Previous</a>`);
    parts.push(`<span>Page ${current} of ${pages}</span>`);
    if (current < pages) parts.push(`<a href="/comments?page=${current + 1}#comment-list">Next</a>`);
    parts.push('</nav>');
  }

  return parts.join('\n');
}

async function renderComments(req, res, {
  error, status = 200, fields = {}, submissionId = randomUUID()
} = {}) {
  const requested = Number(req.query.page);
  const page = Number.isSafeInteger(requested) ? Math.max(1, requested) : 1;
  let pages = 1;
  let comments = [];
  let unavailable = false;
  try {
    const db = createDbConnection();
    const [[{ total }]] = await db.query('SELECT COUNT(*) AS total FROM comments');
    pages = Math.max(1, Math.ceil(total / pageSize));
    [comments] = await db.execute(
      'SELECT name, message, created_at FROM comments ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?',
      [pageSize, (Math.min(page, pages) - 1) * pageSize]
    );
  } catch (err) {
    console.error('Unable to load comments', err);
    unavailable = true;
  }
  const pageValues = {
    submissionId: escapeHtml(submissionId),
    name: escapeHtml((fields.name || '').slice(0, limits.name)),
    message: escapeHtml((fields.message || '').slice(0, limits.message)),
    nameLimit: limits.name,
    messageLimit: limits.message,
    error: escapeHtml(error),
    errorHidden: error ? '' : ' hidden',
    commentList: commentListHtml(comments, {
      unavailable, posted: req.query.posted === '1', current: Math.min(page, pages), pages
    })
  };
  const html = commentsPage.replace(/\[\[(\w+)\]\]/g, (_, field) => pageValues[field]);
  res.status(unavailable && status === 200 ? 503 : status).send(html);
}

router.get('/', (req, res) => renderComments(req, res));

const parseComment = express.urlencoded({ extended: false, limit: '128kb', parameterLimit: 10 });
// Handle malformed or oversized form bodies before validating the fields.
async function handleFormError(err, req, res, next) {
  return renderComments(req, res, {
    status: err.status === 413 ? 413 : 400,
    error: `The submission could not be read. ${lengthError}`
  });
}

router.post('/', parseComment, handleFormError, async (req, res) => {
  const body = req.body || {};
  const name = formText(body.name);
  const message = formText(body.message);
  const fields = { name: name.trim(), message: message.trim() };
  const submissionId = formText(body.submissionId);
  const validToken = submissionIdPattern.test(submissionId);

  let error;
  if (!fields.name || !fields.message) {
    error = 'Enter both your name and a comment.';
  } else if (name.length > limits.name || message.length > limits.message) {
    error = lengthError;
  } else if (!validToken) {
    error = 'The form could not be verified. Please try submitting again.';
  }

  if (error) {
    return renderComments(req, res, {
      status: 422, error, fields, submissionId: validToken ? submissionId : undefined
    });
  }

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
