// ពិនិត្យមើលថាតើកំពុងដំណើរការនៅលើ Local ឬ Production (Vercel)
const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

// បើនៅ Local ប្រើ localhost, បើនៅ Vercel ប្រើ URL របស់ Render
// ⚠️ ចំណាំ៖ សូមប្តូរ 'https://medi-lms-1.onrender.com' ទៅជា URL ពិតប្រាកដរបស់ Backend អ្នកនៅលើ Render
const API_BASE = isLocalhost 
    ? "http://localhost:5000/api" 
    : "https://medi-lms-1.onrender.com/api";

export const API = {
    async request(endpoint, options = {}) {
        const token = localStorage.getItem('token');
        const headers = {
            'Content-Type': 'application/json',
            ...(token && { 'Authorization': `Bearer ${token}` }),
            ...options.headers
        };

        const response = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'មានបញ្ហាកើតឡើង!');
        return data;
    },

    login(email, password) {
        return this.request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    },

    registerStudent(fullName, email, password) {
        return this.request('/auth/register', { method: 'POST', body: JSON.stringify({ fullName, email, password }) });
    },

    getLessons() {
        return this.request('/lessons');
    },

    getQCMSubjects() {
        return this.request('/qcm/subjects');
    },

    getQCMQuestions(subjectId) {
        return this.request(`/qcm/questions/${subjectId}`);
    },

    addQCMQuestion(data) {
        return this.request('/qcm/questions', { method: 'POST', body: JSON.stringify(data) });
    },

    bulkAddQCMQuestions(questions) {
        return this.request('/qcm/questions/bulk', { method: 'POST', body: JSON.stringify({ questions }) });
    },

    deleteQCMQuestion(questionId) {
        return this.request(`/qcm/questions/${questionId}`, { method: 'DELETE' });
    },

    deleteLesson(lessonId) {
        return this.request(`/lessons/${lessonId}`, { method: 'DELETE' });
    },

    resetPassword(email, newPassword) {
        return this.request('/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({ email, newPassword })
        });
    },

    deleteSubject(subjectId) {
        return this.request(`/subjects/${subjectId}`, { method: 'DELETE' });
    },

    updateSubject(subjectId, name, parentId) {
        return this.request(`/subjects/${subjectId}`, {
            method: 'PUT',
            body: JSON.stringify({ name, parentId })
        });
    },

    getSchools() {
        return this.request('/schools');
    },

    addSchool(data) {
        return this.request('/schools', { method: 'POST', body: JSON.stringify(data) });
    },

    async updateSchool(schoolId, schoolData) {
        return await this.request(`/schools/${schoolId}`, {
            method: 'PUT',
            body: JSON.stringify(schoolData)
        });
    }
};