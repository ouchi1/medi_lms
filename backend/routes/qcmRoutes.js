const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, isAdmin } = require('../middleware/authMiddleware');

// ទាញយកបញ្ជីមុខវិជ្ជា និងចំនួនសំណួរ QCM
router.get('/subjects', async (req, res) => {
    try {
        // ប្រើ CAST ដើម្បីធានាថា PostgreSQL មិនចេញ Error text = integer
        const [subjects] = await db.query(`
            SELECT 
                s.id, 
                s.name, 
                s.parent_id, 
                s.school_id, 
                s.type, 
                p.name as parent_name, 
                COUNT(q.id) as question_count
            FROM subjects s
            LEFT JOIN subjects p ON CAST(s.parent_id AS TEXT) = CAST(p.id AS TEXT)
            LEFT JOIN quizzes q ON CAST(s.id AS TEXT) = CAST(q.subject_id AS TEXT)
            GROUP BY s.id, s.name, s.parent_id, s.school_id, s.type, p.name
            ORDER BY CAST(s.parent_id AS TEXT) ASC, CAST(s.id AS TEXT) ASC
        `);
        res.json(subjects);
    } catch (err) {
        console.error("Error fetching QCM subjects:", err);
        res.status(500).json({ message: err.message });
    }
});

// ទាញយកសំណួរ និងចម្លើយតាម ID មុខវិជ្ជា
router.get('/questions/:subjectId', async (req, res) => {
    try {
        const subjectId = req.params.subjectId;
        const [questions] = await db.query(
            'SELECT * FROM quizzes WHERE CAST(subject_id AS TEXT) = ?',
            [String(subjectId)]
        );

        for (let q of questions) {
            const [options] = await db.query(
                'SELECT * FROM quiz_options WHERE CAST(quiz_id AS TEXT) = ?',
                [String(q.id)]
            );
            q.options = options;
        }
        res.json(questions);
    } catch (err) {
        console.error("Error fetching questions:", err);
        res.status(500).json({ message: err.message });
    }
});

// បន្ថែមសំណួរ QCM ម្តងមួយ (Manual)
router.post('/questions', verifyToken, isAdmin, async (req, res) => {
    try {
        const { subjectId, questionText, explanation, options } = req.body;

        // យើងប្រើ ? ធម្មតា ព្រោះ db.js របស់អ្នកបំប្លែងវាទៅ $1 ដោយស្វ័យប្រវត្តិ
        const [qResult] = await db.query(
            'INSERT INTO quizzes (subject_id, question_text, explanation, created_by) VALUES (?, ?, ?, ?)',
            [subjectId, questionText, explanation || '', req.user.id]
        );
        
        // db.js របស់អ្នកបង្កើត meta ដែលមាន insertId
        const quizId = qResult.insertId; 

        for (let opt of options) {
            await db.query(
                'INSERT INTO quiz_options (quiz_id, option_text, is_correct) VALUES (?, ?, ?)',
                [quizId, opt.option_text, opt.is_correct ? 1 : 0]
            );
        }

        res.status(201).json({ message: 'បន្ថែមសំណួរ QCM ជោគជ័យ!' });
    } catch (err) {
        console.error("Error adding question:", err);
        res.status(500).json({ message: err.message });
    }
});

// បន្ថែមសំណួរ QCM ច្រើនព្រមគ្នា (Bulk Import)
router.post('/questions/bulk', verifyToken, isAdmin, async (req, res) => {
    try {
        const { questions } = req.body;
        if (!questions || !questions.length) {
            return res.status(400).json({ message: 'គ្មានទិន្នន័យសំណួរសម្រាប់បញ្ចូលទេ!' });
        }

        for (let q of questions) {
            const [qResult] = await db.query(
                'INSERT INTO quizzes (subject_id, question_text, explanation, created_by) VALUES (?, ?, ?, ?)',
                [q.subjectId, q.questionText, q.explanation || '', req.user.id]
            );
            const quizId = qResult.insertId;

            for (let opt of q.options) {
                await db.query(
                    'INSERT INTO quiz_options (quiz_id, option_text, is_correct) VALUES (?, ?, ?)',
                    [quizId, opt.option_text, opt.is_correct ? 1 : 0]
                );
            }
        }

        res.status(201).json({ message: `បញ្ចូលសំណួរ QCM ចំនួន ${questions.length} ជោគជ័យ!` });
    } catch (err) {
        console.error("Error bulk importing questions:", err);
        res.status(500).json({ message: err.message });
    }
});

// លុបសំណួរ QCM ម្តងបានច្រើន (Bulk Delete)
router.post('/questions/bulk-delete', verifyToken, isAdmin, async (req, res) => {
    try {
        const { ids } = req.body;
        if (!ids || !ids.length) {
            return res.status(400).json({ message: 'សូមជ្រើសរើសសំណួរយ៉ាងហោចណាស់មួយសម្រាប់លុប!' });
        }

        for (let id of ids) {
            await db.query('DELETE FROM quiz_options WHERE CAST(quiz_id AS TEXT) = ?', [String(id)]);
            await db.query('DELETE FROM quizzes WHERE CAST(id AS TEXT) = ?', [String(id)]);
        }

        res.json({ message: `លុបសំណួរ QCM ចំនួន ${ids.length} បានជោគជ័យ!` });
    } catch (err) {
        console.error("Error bulk deleting questions:", err);
        res.status(500).json({ message: err.message });
    }
});

// លុបសំណួរ QCM ម្តងមួយ (Single Delete)
router.delete('/questions/:id', verifyToken, isAdmin, async (req, res) => {
    try {
        const questionId = req.params.id;
        await db.query('DELETE FROM quiz_options WHERE CAST(quiz_id AS TEXT) = ?', [String(questionId)]);
        await db.query('DELETE FROM quizzes WHERE CAST(id AS TEXT) = ?', [String(questionId)]);
        res.json({ message: 'លុបសំណួរ QCM ជោគជ័យ!' });
    } catch (err) {
        console.error("Error deleting question:", err);
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;