const express = require('express');
const cors = require('cors');
const fs = require('fs').promises;
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = 'your_secret_key_change_me';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATA_DIR = path.join(__dirname, 'data');
const BOOKS_FILE = path.join(DATA_DIR, 'books.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const NEWS_FILE = path.join(DATA_DIR, 'news.json');

async function readJSON(file) {
    const data = await fs.readFile(file, 'utf8');
    return JSON.parse(data);
}
async function writeJSON(file, data) {
    await fs.writeFile(file, JSON.stringify(data, null, 2));
}

function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Токен відсутній' });
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ message: 'Невірний токен' });
        req.user = user;
        next();
    });
}

function isAdmin(req, res, next) {
    if (req.user && req.user.isAdmin) return next();
    return res.status(403).json({ message: 'Потрібні права адміністратора' });
}

app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;
        if (!name || !email || !password || password.length < 6)
            return res.status(400).json({ message: 'Невірні дані' });
        const users = await readJSON(USERS_FILE);
        if (users.find(u => u.email === email))
            return res.status(400).json({ message: 'Email вже використовується' });
        const newUser = { id: users.length + 1, name, email, password: password, isAdmin: false };
        users.push(newUser);
        await writeJSON(USERS_FILE, users);
        const token = jwt.sign({ id: newUser.id, email: newUser.email, isAdmin: newUser.isAdmin }, JWT_SECRET);
        res.status(201).json({ token, user: { name, email, isAdmin: false } });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const users = await readJSON(USERS_FILE);
        const user = users.find(u => u.email === email);
        if (!user) return res.status(401).json({ message: 'Невірний email або пароль' });
        // Просте порівняння рядків
        if (user.password !== password) return res.status(401).json({ message: 'Невірний email або пароль' });
        const token = jwt.sign({ id: user.id, email: user.email, isAdmin: user.isAdmin }, JWT_SECRET);
        res.json({ token, user: { name: user.name, email: user.email, isAdmin: user.isAdmin } });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/api/books', async (req, res) => {
    try {
        let books = await readJSON(BOOKS_FILE);
        const { priceMax, search, sort } = req.query;
        if (priceMax) books = books.filter(b => b.price <= Number(priceMax));
        if (search) {
            const s = search.toLowerCase();
            books = books.filter(b => b.title.toLowerCase().includes(s) || b.author.toLowerCase().includes(s));
        }
        if (sort === 'price-asc') books.sort((a,b) => a.price - b.price);
        if (sort === 'price-desc') books.sort((a,b) => b.price - a.price);
        if (sort === 'name') books.sort((a,b) => a.title.localeCompare(b.title));
        res.json(books);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/api/books/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const books = await readJSON(BOOKS_FILE);
        const book = books.find(b => b.id === id);
        if (!book) return res.status(404).json({ message: 'Книга не знайдена' });
        res.json(book);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/api/books', authenticateToken, isAdmin, async (req, res) => {
    try {
        const books = await readJSON(BOOKS_FILE);
        const newId = books.length ? Math.max(...books.map(b => b.id)) + 1 : 1;
        const newBook = { ...req.body, id: newId, popularity: 0 };
        books.push(newBook);
        await writeJSON(BOOKS_FILE, books);
        res.status(201).json(newBook);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.put('/api/books/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const books = await readJSON(BOOKS_FILE);
        const index = books.findIndex(b => b.id === id);
        if (index === -1) return res.status(404).json({ message: 'Книга не знайдена' });
        const updated = { ...books[index], ...req.body, id };
        books[index] = updated;
        await writeJSON(BOOKS_FILE, books);
        res.json(updated);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.delete('/api/books/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        let books = await readJSON(BOOKS_FILE);
        const newBooks = books.filter(b => b.id !== id);
        if (books.length === newBooks.length) return res.status(404).json({ message: 'Книга не знайдена' });
        await writeJSON(BOOKS_FILE, newBooks);
        res.json({ message: 'Видалено' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/api/books/:id/popularity', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const books = await readJSON(BOOKS_FILE);
        const index = books.findIndex(b => b.id === id);
        if (index === -1) return res.status(404).json({ message: 'Книга не знайдена' });
        books[index].popularity += 1;
        await writeJSON(BOOKS_FILE, books);
        res.json({ popularity: books[index].popularity });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/api/news', async (req, res) => {
    try {
        const news = await readJSON(NEWS_FILE);
        news.sort((a,b) => new Date(b.date) - new Date(a.date));
        res.json(news);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/api/news', authenticateToken, isAdmin, async (req, res) => {
    try {
        const news = await readJSON(NEWS_FILE);
        const newId = news.length ? Math.max(...news.map(n => n.id)) + 1 : 1;
        const newItem = { ...req.body, id: newId };
        news.push(newItem);
        await writeJSON(NEWS_FILE, news);
        res.status(201).json(newItem);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/{*splat}', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});