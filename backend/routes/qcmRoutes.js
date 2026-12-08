const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, isAdmin } = require('../middleware/authMiddleware');

const isPg = Boolean(process.env.DATABASE_URL);

// ទាញយកបញ្ជីមុខវិជ្ជា និងចំនួនសំណួរ QCM
router.get('/subjects', async (req, res) => {
    try {
        const sql = isPg
            ? `
                SELECT
                    s.id,
                    s.name,
                    s.parent_id,
                    s.school_id,
                    s.type,
                    p.name AS parent_name,
                    COUNT(q.id)::int AS question_count
                FROM subjects s
                LEFT JOIN subjects p
                    ON NULLIF(TRIM(COALESCE(CAST(s.parent_id AS TEXT), '')), '') ~ '^[0-9]+$'
                    AND NULLIF(TRIM(COALESCE(CAST(s.parent_id AS TEXT), '')), '')::integer = p.id
                LEFT JOIN quizzes q
                    ON NULLIF(TRIM(COALESCE(CAST(q.subject_id AS TEXT), '')), '') ~ '^[0-9]+$'
                    AND s.id = NULLIF(TRIM(COALESCE(CAST(q.subject_id AS TEXT), '')), '')::integer
                GROUP BY s.id, s.name, s.parent_id, s.school_id, s.type, p.name
                ORDER BY s.parent_id ASC NULLS FIRST, s.id ASC
            `
            : `
                SELECT
                    s.id,
                    s.name,
                    s.parent_id,
                    s.school_id,
                    s.type,
                    p.name AS parent_name,
                    COUNT(q.id) AS question_count
                FROM subjects s
                LEFT JOIN subjects p ON s.parent_id = p.id
                LEFT JOIN quizzes q ON s.id = q.subject_id
                GROUP BY s.id, s.name, s.parent_id, s.school_id, s.type, p.name
                ORDER BY s.parent_id ASC, s.id ASC
            `;

        const [subjects] = await db.query(sql);
        res.json(subjects);
    } catch (err) {
        console.error('Error fetching QCM subjects:', err);
        res.status(500).json({ message: err.message });
    }
});

// ទាញយកសំណួរ និងចម្លើយតាម ID មុខវិជ្ជា
router.get('/questions/:subjectId', async (req, res) => {
    try {
        const subjectId = Number(req.params.subjectId);
        if (Number.isNaN(subjectId)) {
            return res.status(400).json({ message: 'លេខសម្គាល់មុខវិជ្ជាមិនត្រឹមត្រូវ!' });
        }

        const qSql = isPg
            ? `SELECT * FROM quizzes
               WHERE NULLIF(TRIM(COALESCE(CAST(subject_id AS TEXT), '')), '') ~ '^[0-9]+$'
                 AND NULLIF(TRIM(COALESCE(CAST(subject_id AS TEXT), '')), '')::integer = ?
               ORDER BY id ASC`
            : 'SELECT * FROM quizzes WHERE subject_id = ? ORDER BY id ASC';

        const [questions] = await db.query(qSql, [subjectId]);

        for (const q of questions) {
            const [options] = await db.query(
                'SELECT * FROM quiz_options WHERE quiz_id = ? ORDER BY id ASC',
                [Number(q.id)]
            );
            q.options = options;
        }

        res.json(questions);
    } catch (err) {
        console.error('Error fetching questions:', err);
        res.status(500).json({ message: err.message });
    }
});

// បន្ថែមសំណួរ QCM ម្តងមួយ (Manual)
router.post('/questions', verifyToken, isAdmin, async (req, res) => {
    try {
        const { subjectId, questionText, explanation, options } = req.body;
        const numericSubjectId = Number(subjectId);

        if (!numericSubjectId || !questionText) {
            return res.status(400).json({ message: 'សូមបំពេញមុខវិជ្ជា និងខ្លឹមសារសំណួរ!' });
        }

        const insertSql = isPg
            ? 'INSERT INTO quizzes (subject_id, question_text, explanation, created_by) VALUES (?, ?, ?, ?) RETURNING id'
            : 'INSERT INTO quizzes (subject_id, question_text, explanation, created_by) VALUES (?, ?, ?, ?)';

        const [qRows, qMeta] = await db.query(insertSql, [
            numericSubjectId,
            questionText,
            explanation || '',
            req.user.id
        ]);

        const quizId = qMeta?.insertId ?? qRows?.[0]?.id;

        for (const opt of options || []) {
            await db.query(
                'INSERT INTO quiz_options (quiz_id, option_text, is_correct) VALUES (?, ?, ?)',
                [quizId, opt.option_text, opt.is_correct ? 1 : 0]
            );
        }

        res.status(201).json({ message: 'បន្ថែមសំណួរ QCM ជោគជ័យ!', quizId });
    } catch (err) {
        console.error('Error adding question:', err);
        res.status(500).json({ message: err.message });
    }
});

// បន្ថែមសំណួរ QCM ច្រើនព្រមគ្នា (Bulk Import)
router.post('/questions/bulk', verifyToken, isAdmin, async (req, res) => {
    try {
        const { questions } = req.body;
        if (!Array.isArray(questions) || questions.length === 0) {
            return res.status(400).json({ message: 'គ្មានទិន្នន័យសំណួរសម្រាប់បញ្ចូលទេ!' });
        }

        const insertSql = isPg
            ? 'INSERT INTO quizzes (subject_id, question_text, explanation, created_by) VALUES (?, ?, ?, ?) RETURNING id'
            : 'INSERT INTO quizzes (subject_id, question_text, explanation, created_by) VALUES (?, ?, ?, ?)';

        for (const q of questions) {
            const [qRows, qMeta] = await db.query(insertSql, [
                Number(q.subjectId),
                q.questionText,
                q.explanation || '',
                req.user.id
            ]);
            const quizId = qMeta?.insertId ?? qRows?.[0]?.id;

            for (const opt of q.options || []) {
                await db.query(
                    'INSERT INTO quiz_options (quiz_id, option_text, is_correct) VALUES (?, ?, ?)',
                    [quizId, opt.option_text, opt.is_correct ? 1 : 0]
                );
            }
        }

        res.status(201).json({ message: `បញ្ចូលសំណួរ QCM ចំនួន ${questions.length} ជោគជ័យ!` });
    } catch (err) {
        console.error('Error bulk importing questions:', err);
        res.status(500).json({ message: err.message });
    }
});

// លុបសំណួរ QCM ម្តងបានច្រើន (Bulk Delete)
router.post('/questions/bulk-delete', verifyToken, isAdmin, async (req, res) => {
    try {
        const { ids } = req.body;
        if (!Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ message: 'សូមជ្រើសរើសសំណួរយ៉ាងហោចណាស់មួយសម្រាប់លុប!' });
        }

        for (const id of ids) {
            const numericId = Number(id);
            await db.query('DELETE FROM quiz_options WHERE quiz_id = ?', [numericId]);
            await db.query('DELETE FROM quizzes WHERE id = ?', [numericId]);
        }

        res.json({ message: `លុបសំណួរ QCM ចំនួន ${ids.length} បានជោគជ័យ!` });
    } catch (err) {
        console.error('Error bulk deleting questions:', err);
        res.status(500).json({ message: err.message });
    }
});

// លុបសំណួរ QCM ម្តងមួយ (Single Delete)
router.delete('/questions/:id', verifyToken, isAdmin, async (req, res) => {
    try {
        const questionId = Number(req.params.id);
        await db.query('DELETE FROM quiz_options WHERE quiz_id = ?', [questionId]);
        await db.query('DELETE FROM quizzes WHERE id = ?', [questionId]);
        res.json({ message: 'លុបសំណួរ QCM ជោគជ័យ!' });
    } catch (err) {
        console.error('Error deleting question:', err);
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;