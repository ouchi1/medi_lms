const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const db = require('./config/db');
const pool = db.pool;
const apiRoutes = require('./routes');
const { verifyToken, isAdmin } = require('./middleware/authMiddleware');

const app = express();
app.use(cors());

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Health check route
app.get('/', (req, res) => {
    res.json({ status: 'ok', service: 'Medi-LMS API' });
});

// Multer Setup សម្រាប់ Upload រូបភាព
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        cb(null, 'school-' + Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

app.use('/uploads', express.static(uploadDir));

// ភ្ជាប់ Main API Routes ទាំងអស់នៅទីនេះ (Prefix: /api)
app.use('/api', apiRoutes);

// Upload Image Route ដាច់ដោយឡែក
app.post('/api/upload', verifyToken, isAdmin, upload.single('image'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'សូមជ្រើសរើសរូបភាព!' });
    }
    const imageUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    res.json({ imageUrl: imageUrl });
});

// Admin Create Student Route
app.post('/api/admin/students', verifyToken, isAdmin, async (req, res) => {
    try {
        const { name, full_name, email, password, expire_date, expireDate } = req.body;
        const studentName = String(name || full_name || '').trim();
        const cleanEmail = String(email || '').trim().toLowerCase();
        const finalExpireDate = expire_date || expireDate || null;

        if (!studentName || !cleanEmail || !password || !finalExpireDate) {
            return res.status(400).json({ message: 'សូមបំពេញព័ត៌មានឱ្យបានគ្រប់គ្រាន់!' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const [result] = await db.query(
            'INSERT INTO users (full_name, email, password_hash, expire_date, role) VALUES (?, ?, ?, ?, ?)',
            [studentName, cleanEmail, hashedPassword, finalExpireDate, 'student']
        );

        const userId = result.insertId;
        if (userId) {
            await db.query('INSERT INTO student_profiles (user_id) VALUES (?)', [userId]);
        }

        res.status(201).json({
            message: 'បង្កើតគណនីសិស្ស និងកំណត់ថ្ងៃផុតកំណត់បានជោគជ័យ!',
            studentId: userId
        });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY' || err.code === '23505') {
            return res.status(400).json({ message: 'អុីមែលនេះមានរួចហើយក្នុងប្រព័ន្ធ!' });
        }
        res.status(500).json({ message: 'មានបញ្ហាលើ Server: ' + err.message });
    }
});

app.post('/api/students', verifyToken, isAdmin, async (req, res) => {
    try {
        const { full_name, name, email, password, expire_date, expireDate } = req.body;
        const studentName = String(full_name || name || '').trim();
        const cleanEmail = String(email || '').trim().toLowerCase();
        const finalExpireDate = expire_date || expireDate || null;

        if (!studentName || !cleanEmail || !password) {
            return res.status(400).json({ message: 'សូមបំពេញព័ត៌មានឱ្យបានគ្រប់គ្រាន់ (Name, Email, Password required)' });
        }

        const [existing] = await pool.query(
            'SELECT id FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1',
            [cleanEmail]
        );
        if (existing.length > 0) {
            return res.status(409).json({ message: 'អ៊ីមែលនេះមានរួចហើយ! (This email is already registered)' });
        }

        const password_hash = await bcrypt.hash(password, 10);

        const [insertResult] = await pool.query(
            `INSERT INTO users (full_name, email, password_hash, role, expire_date, created_at)
             VALUES (?, ?, ?, 'student', ?, NOW())`,
            [studentName, cleanEmail, password_hash, finalExpireDate]
        );

        const createdId = insertResult.insertId;
        if (createdId) {
            await pool.query(
                'INSERT IGNORE INTO student_profiles (user_id) VALUES (?)',
                [createdId]
            );
        }

        res.status(201).json({
            success: true,
            message: 'បង្កើតគណនីសិស្សថ្មីបានជោគជ័យ!',
            user: {
                id: createdId,
                full_name: studentName,
                email: cleanEmail,
                role: 'student',
                expire_date: finalExpireDate
            }
        });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY' || err.code === '23505') {
            return res.status(409).json({ message: 'អ៊ីមែលនេះមានរួចហើយ! (Email must be unique)' });
        }
        console.error('Create student error:', err);
        res.status(500).json({ message: 'Server error: ' + err.message });
    }
});

// 404 Handler
app.use((req, res) => {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Global Error Handler
app.use((err, req, res, next) => {
    console.error('Unhandled server error:', err);
    res.status(err.status || 500).json({ message: err.message || 'មានបញ្ហាលើ Server!' });
});

// Server Listening Port
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Medi-LMS Server running on http://localhost:${PORT}`));