const path = require('node:path');
const express = require('express');
const commentsRouter = require('./comments');

const router = express.Router();

const html = path.join(__dirname, '../html');

router.get('/', (req, res) => res.sendFile('index.html', { root: html }));
router.get('/menu', (req, res) => res.sendFile('menu.html', { root: html }));
router.get('/about', (req, res) => res.sendFile('about.html', { root: html }));

router.use('/comments', commentsRouter);

module.exports = router;
