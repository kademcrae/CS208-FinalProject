const express = require('express');
const commentsRouter = require('./comments');

const router = express.Router();

router.get('/', (req, res) => res.render('index', { title: 'Downtown Donuts', page: 'home' }));
router.get('/menu', (req, res) => res.render('menu', { title: 'Menu', page: 'menu' }));
router.get('/about', (req, res) => res.render('about', { title: 'Our story', page: 'about' }));

router.use('/comments', commentsRouter);

module.exports = router;
