const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, isAdmin } = require('../middleware/authMiddleware');

router.get('/', async (req, res) => {
    try {
        const subjectId = req.query.subjectId ?? req.query.subject_id ?? req.query.folderId ?? req.query.folder_id;

        let sql = `
            SELECT l.*, s.name AS subject_name
            FROM lessons l
            LEFT JOIN subjects s ON l.subject_id = s.id
        `;
        const params = [];

        if (subjectId !== undefined && subjectId !== null && subjectId !== '') {
            sql += ' WHERE l.subject_id = ?';
            params.push(Number(subjectId));
        }

        sql += ' ORDER BY l.id DESC';

        const [lessons] = await db.query(sql, params);
        res.json(lessons);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.post('/', verifyToken, isAdmin, async (req, res) => {
    try {
        const { title, subjectId, subject_id, folderId, folder_id, videoUrl, video_url, videoType, video_type, createdBy } = req.body;
        const resolvedSubjectId = Number(subjectId ?? subject_id ?? folderId ?? folder_id) || null;
        const resolvedVideoUrl = videoUrl ?? video_url ?? '';
        const resolvedVideoType = videoType ?? video_type ?? 'embed';

        await db.query(
            'INSERT INTO lessons (title, subject_id, video_url, video_type, created_by) VALUES (?, ?, ?, ?, ?)',
            [
                title,
                resolvedSubjectId,
                resolvedVideoUrl,
                resolvedVideoType,
                createdBy || req.user.id
            ]
        );
        res.status(201).json({ message: 'បន្ថែមមេរៀនជោគជ័យ!' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.put('/:id', verifyToken, isAdmin, async (req, res) => {
    try {
        const lessonId = req.params.id;
        const { title, subjectId, subject_id, folderId, folder_id, videoUrl, video_url } = req.body;
        const resolvedSubjectId = Number(subjectId ?? subject_id ?? folderId ?? folder_id) || null;
        const resolvedVideoUrl = videoUrl ?? video_url ?? '';

        await db.query(
            'UPDATE lessons SET title = ?, subject_id = ?, video_url = ? WHERE id = ?',
            [title, resolvedSubjectId, resolvedVideoUrl, lessonId]
        );
        res.json({ message: 'កែប្រែមេរៀនវីដេអូជោគជ័យ!' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.delete('/:id', verifyToken, isAdmin, async (req, res) => {
    try {
        const lessonId = req.params.id;
        await db.query('DELETE FROM lessons WHERE id = ?', [lessonId]);
        res.json({ message: 'លុបមេរៀនវីដេអូជោគជ័យ!' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;