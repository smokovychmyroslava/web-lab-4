let allNews = [];
let cart = JSON.parse(localStorage.getItem('cart') || '[]');
cart = cart.map(item => { if (!item.quantity) item.quantity = 1; return item; });
let pieChart, barChart, lineChart;
let displayedNewsCount = 5;
let sliderIndex = 0;
let currentSliderBooks = [];
let currentUser = null;
let authToken = localStorage.getItem('token') || null;

async function apiRequest(url, method = 'GET', body = null, needAuth = false) {
    const headers = { 'Content-Type': 'application/json' };
    if (needAuth && authToken) headers['Authorization'] = `Bearer ${authToken}`;
    const options = { method, headers };
    if (body) options.body = JSON.stringify(body);
    const response = await fetch(`http://localhost:5000${url}`, options);
    if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Помилка запиту' }));
        throw new Error(error.message);
    }
    return response.json();
}

async function loadBooksFromServer() {
    let url = '/api/books?';
    const price = document.getElementById('priceFilter').value;
    if (price) url += `priceMax=${price}&`;
    const search = document.getElementById('search').value.trim();
    if (search) url += `search=${encodeURIComponent(search)}&`;
    const sort = document.getElementById('sortSelect').value;
    if (sort !== 'default') url += `sort=${sort}`;
    try {
        const books = await apiRequest(url);
        renderBooks(books);
        currentSliderBooks = books.slice(0,6);
        renderSlider();
        renderCharts(books);
    } catch (err) {
        toast('Помилка завантаження книг');
    }
}

function renderBooks(data) {
    const grid = document.getElementById('booksGrid');
    if (currentUser && currentUser.isAdmin) {
        grid.innerHTML = data.map(book => `
            <div class="book-card" draggable="true" data-id="${book.id}" onclick="openBook(${book.id})">
                <img src="${book.img}" alt="${book.title}">
                <h3>${book.title}</h3>
                <p>${book.author}</p>
                <div class="price">${book.price} грн</div>
                <div style="display: flex; gap: 10px; justify-content: center; margin-top: 10px;">
                    <button class="btn-outline" onclick="event.stopPropagation(); showEditForm(${book.id})">✏️ Редагувати</button>
                    <button class="btn-outline" style="border-color: #d32f2f; color: #d32f2f;" onclick="event.stopPropagation(); deleteBook(${book.id})">🗑️ Видалити</button>
                </div>
                <button class="btn-main" onclick="event.stopPropagation(); addToCartById(${book.id})" style="margin-top: 10px;">У кошик</button>
            </div>
        `).join('');
    } else {
        grid.innerHTML = data.map(book => `
            <div class="book-card" draggable="true" data-id="${book.id}" onclick="openBook(${book.id})">
                <img src="${book.img}" alt="${book.title}">
                <h3>${book.title}</h3>
                <p>${book.author}</p>
                <div class="price">${book.price} грн</div>
                <button class="btn-main" onclick="event.stopPropagation(); addToCartById(${book.id})">У кошик</button>
            </div>
        `).join('');
    }
    document.querySelectorAll('.book-card[draggable="true"]').forEach(card => {
        card.addEventListener('dragstart', e => {
            const id = parseInt(card.dataset.id);
            apiRequest(`/api/books/${id}`).then(book => {
                e.dataTransfer.setData('text/plain', JSON.stringify({ id: book.id, title: book.title, price: book.price }));
                e.dataTransfer.effectAllowed = 'copy';
            });
        });
    });
}

window.openBook = async (id) => {
    try {
        const b = await apiRequest(`/api/books/${id}`);
        let modal = document.getElementById('bookModal');
        document.getElementById('modalBody').innerHTML = `
            <div style="display:flex; gap:20px; flex-wrap:wrap;">
                <img src="${b.img}" style="width:250px; border-radius:15px;">
                <div style="flex:1">
                    <h2>${b.title}</h2>
                    <p><strong>${b.author}</strong></p>
                    <p>${b.desc}</p>
                    <div class="price" style="font-size:1.8rem; margin:15px 0;">${b.price} грн</div>
                    <button class="btn-main" onclick="addToCartById(${b.id})">Купити</button>
                </div>
            </div>
        `;
        modal.style.display = 'block';
    } catch(err) {
        toast('Помилка завантаження книги');
    }
};

window.addToCartById = (id) => {
    apiRequest(`/api/books/${id}`).then(book => addToCart(book, 1));
};

function addToCart(book, quantity = 1) {
    const existing = cart.find(item => item.id === book.id);
    if (existing) {
        existing.quantity += quantity;
        toast(`"${book.title}" — тепер ${existing.quantity} шт.`);
    } else {
        cart.push({ id: book.id, title: book.title, price: book.price, quantity: quantity });
        toast(`"${book.title}" додано до кошика`);
    }
    updateCartStorageAndUI();
    apiRequest(`/api/books/${book.id}/popularity`, 'POST').catch(err => console.error(err));
    loadBooksFromServer();
}

function updateCartStorageAndUI() {
    localStorage.setItem('cart', JSON.stringify(cart));
    const totalQty = cart.reduce((sum, item) => sum + item.quantity, 0);
    document.getElementById('cartCount').innerText = totalQty;
    if (document.getElementById('cartModal').style.display === 'block') renderCartModal();
}

function renderCartModal() {
    const cartItemsDiv = document.getElementById('cartItemsList');
    const cartTotalSpan = document.getElementById('cartTotalAmount');
    if (!cartItemsDiv) return;
    if (cart.length === 0) {
        cartItemsDiv.innerHTML = '<div style="padding:20px; text-align:center;">Кошик порожній</div>';
        cartTotalSpan.innerText = '0';
        return;
    }
    let html = '';
    let totalSum = 0;
    cart.forEach((item, idx) => {
        const itemTotal = item.price * item.quantity;
        totalSum += itemTotal;
        html += `
            <div class="cart-item" data-id="${item.id}">
                <div class="cart-item-info">${item.title}</div>
                <div class="cart-item-price">${item.price} грн</div>
                <div class="cart-item-quantity">
                    <button class="quantity-btn" data-idx="${idx}" data-delta="-1">-</button>
                    <span>${item.quantity}</span>
                    <button class="quantity-btn" data-idx="${idx}" data-delta="1">+</button>
                </div>
                <button class="delete-item" data-idx="${idx}">✖</button>
            </div>
        `;
    });
    cartItemsDiv.innerHTML = html;
    cartTotalSpan.innerText = totalSum;
    document.querySelectorAll('.quantity-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(btn.dataset.idx);
            const delta = parseInt(btn.dataset.delta);
            if (cart[idx]) {
                let newQty = cart[idx].quantity + delta;
                if (newQty <= 0) {
                    cart.splice(idx, 1);
                } else {
                    cart[idx].quantity = newQty;
                }
                updateCartStorageAndUI();
                renderCartModal();
            }
        });
    });
    document.querySelectorAll('.delete-item').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const idx = parseInt(btn.dataset.idx);
            cart.splice(idx, 1);
            updateCartStorageAndUI();
            renderCartModal();
        });
    });
}

function renderSlider() {
    const sliderTrack = document.getElementById('sliderTrack');
    if (!currentSliderBooks.length) return;
    sliderTrack.innerHTML = currentSliderBooks.map(book => `
        <div class="book-card" onclick="openBook(${book.id})">
            <img src="${book.img}" style="height:160px">
            <h4>${book.title}</h4>
            <p>${book.price} грн</p>
        </div>
    `).join('');
    sliderTrack.style.transform = `translateX(-${sliderIndex * 270}px)`;
}

document.querySelector('.next').onclick = () => {
    if (sliderIndex < currentSliderBooks.length-1) sliderIndex++;
    else sliderIndex = 0;
    renderSlider();
};
document.querySelector('.prev').onclick = () => {
    if (sliderIndex > 0) sliderIndex--;
    else sliderIndex = currentSliderBooks.length-1;
    renderSlider();
};

async function loadNewsFromServer() {
    try {
        allNews = await apiRequest('/api/news');
        renderNewsSidebar(displayedNewsCount);
    } catch(err) {
        toast('Помилка завантаження новин');
    }
}

function renderNewsSidebar(limit) {
    const limited = allNews.slice(0, limit);
    const panel = document.getElementById('newsListPanel');
    panel.innerHTML = limited.map(news => `
        <div class="news-item-side ${news.important ? 'important' : ''}" data-id="${news.id}">
            <div class="news-title">${news.title}</div>
            <div class="news-date">
                <span>${new Date(news.date).toLocaleDateString('uk-UA')}</span>
                <span>${new Date(news.date).toLocaleTimeString('uk-UA', {hour:'2-digit', minute:'2-digit'})}</span>
                ${news.important ? '⭐' : ''}
            </div>
            <div class="news-full-content" style="display:none;">${news.content}</div>
        </div>
    `).join('');
    document.querySelectorAll('.news-item-side').forEach(el => {
        el.addEventListener('click', () => {
            const id = parseInt(el.dataset.id);
            const newsItem = allNews.find(n => n.id === id);
            if (!newsItem) return;
            const central = document.getElementById('newsCentral');
            if (window.innerWidth > 768) {
                central.innerHTML = `<div><h3>${newsItem.title}</h3><div class="news-date">${new Date(newsItem.date).toLocaleString('uk-UA')} ${newsItem.important ? '(Важливо)' : ''}</div><p>${newsItem.content}</p></div>`;
            } else {
                document.querySelectorAll('.news-item-side').forEach(item => {
                    const contentDiv = item.querySelector('.news-full-content');
                    if (item === el) {
                        contentDiv.style.display = contentDiv.style.display === 'block' ? 'none' : 'block';
                        item.classList.toggle('expanded');
                    } else {
                        contentDiv.style.display = 'none';
                        item.classList.remove('expanded');
                    }
                });
            }
        });
    });
}

function loadMoreNews() {
    if (displayedNewsCount < allNews.length) {
        displayedNewsCount = Math.min(displayedNewsCount + 3, allNews.length);
        renderNewsSidebar(displayedNewsCount);
        toast('Завантажено ще новини');
    } else {
        toast('Більше новин немає');
    }
}

function renderCharts(books) {
    const filtered = books;
    const labels = filtered.map(book => book.title.length > 20 ? book.title.slice(0,18)+'…' : book.title);
    const dataCounts = filtered.map(book => book.popularity || 0);
    const colorPalette = [
        '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40',
        '#8BC34A', '#E91E63', '#9C27B0', '#00BCD4', '#FF5722', '#CDDC39',
        '#673AB7', '#3F51B5', '#009688', '#FF9800', '#795548', '#607D8B',
        '#F44336', '#2196F3', '#4CAF50', '#FFC107', '#7E57C2', '#26A69A'
    ];
    const commonOptions = {
        responsive: true, maintainAspectRatio: true,
        plugins: { legend: { position: 'top' }, tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${ctx.raw} додавань` } } }
    };
    const nonZeroIndices = dataCounts.map((val, idx) => val > 0 ? idx : -1).filter(i => i !== -1);
    const pieLabels = nonZeroIndices.map(i => labels[i]);
    const pieData = nonZeroIndices.map(i => dataCounts[i]);
    const pieColors = pieLabels.map((_, i) => colorPalette[i % colorPalette.length]);
    if (pieChart) pieChart.destroy();
    const pieCtx = document.getElementById('pieChart').getContext('2d');
    pieChart = new Chart(pieCtx, { type: 'pie', data: { labels: pieLabels, datasets: [{ label: 'Популярність', data: pieData, backgroundColor: pieColors }] }, options: commonOptions });
    
    const barColors = labels.map((_, i) => colorPalette[i % colorPalette.length]);
    if (barChart) barChart.destroy();
    const barCtx = document.getElementById('barChart').getContext('2d');
    barChart = new Chart(barCtx, { type: 'bar', data: { labels: labels, datasets: [{ label: 'Кількість додавань', data: dataCounts, backgroundColor: barColors }] }, options: { ...commonOptions, scales: { y: { beginAtZero: true, title: { display: true, text: 'Кількість' } } } } });
    
    if (lineChart) lineChart.destroy();
    const lineCtx = document.getElementById('lineChart').getContext('2d');
    lineChart = new Chart(lineCtx, { type: 'line', data: { labels: labels, datasets: [{ label: 'Тренд популярності', data: dataCounts, borderColor: '#FF6384', backgroundColor: 'rgba(255, 99, 132, 0.2)', fill: true, tension: 0.3, pointBackgroundColor: '#36A2EB', pointBorderColor: '#fff', pointRadius: 5, pointHoverRadius: 7 }] }, options: commonOptions });
}

function switchChartType(type) {
    document.querySelectorAll('.chart-canvas-wrapper').forEach(wrapper => wrapper.classList.remove('active'));
    if (type === 'pie') document.getElementById('pieWrapper').classList.add('active');
    if (type === 'bar') document.getElementById('barWrapper').classList.add('active');
    if (type === 'line') document.getElementById('lineWrapper').classList.add('active');
    document.querySelectorAll('.chart-type-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`.chart-type-btn[data-chart="${type}"]`).classList.add('active');
}

function toast(msg) {
    let t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed; bottom:20px; left:50%; transform:translateX(-50%); background:#33691e; color:white; padding:8px 18px; border-radius:30px; z-index:3000;';
    document.body.appendChild(t);
    setTimeout(()=>t.remove(), 2000);
}

function initAuth() {
    let tabs = document.querySelectorAll('.tab-btn');
    let loginDiv = document.getElementById('loginForm');
    let regDiv = document.getElementById('registerForm');
    tabs.forEach(tab => {
        tab.onclick = () => {
            tabs.forEach(t=>t.classList.remove('active'));
            tab.classList.add('active');
            let t = tab.dataset.tab;
            loginDiv.style.display = t==='login' ? 'block' : 'none';
            regDiv.style.display = t==='register' ? 'block' : 'none';
            document.getElementById('regError').innerText = '';
            document.getElementById('loginError').innerText = '';
        };
    });
    document.getElementById('register-form').onsubmit = async (e) => {
        e.preventDefault();
        let name = document.getElementById('regName').value.trim();
        let email = document.getElementById('regEmail').value.trim();
        let pwd = document.getElementById('regPassword').value;
        let conf = document.getElementById('regConfirm').value;
        let errDiv = document.getElementById('regError');
        let errors = [];
        if (!name) errors.push("Ім'я є обов'язковим полем.");
        if (!email) errors.push("Email є обов'язковим полем.");
        if (!pwd) errors.push("Пароль є обов'язковим полем.");
        if (!conf) errors.push("Підтвердження паролю є обов'язковим полем.");
        if (email && !/^[^\s@]+@([^\s@.,]+\.)+[^\s@.,]{2,}$/.test(email)) errors.push("Введіть коректний email.");
        if (pwd && pwd.length < 6) errors.push("Пароль має містити не менше 6 символів.");
        if (pwd && conf && pwd !== conf) errors.push("Пароль та його підтвердження не співпадають.");
        if (errors.length > 0) {
            errDiv.innerText = errors.join(" • ");
        } else {
            try {
                const data = await apiRequest('/api/register', 'POST', { name, email, password: pwd });
                authToken = data.token;
                localStorage.setItem('token', authToken);
                currentUser = data.user;
                toast(`Вітаємо, ${name}! Реєстрація успішна.`);
                document.getElementById('authModal').style.display = 'none';
                errDiv.innerText = '';
                updateAuthUI();
                loadBooksFromServer();
                loadNewsFromServer();
            } catch (err) {
                errDiv.innerText = err.message;
            }
        }
    };
    document.getElementById('login-form').onsubmit = async (e) => {
        e.preventDefault();
        let email = document.getElementById('loginEmail').value.trim();
        let pwd = document.getElementById('loginPassword').value;
        let errDiv = document.getElementById('loginError');
        try {
            const data = await apiRequest('/api/login', 'POST', { email, password: pwd });
            authToken = data.token;
            localStorage.setItem('token', authToken);
            currentUser = data.user;
            toast(`Ласкаво просимо, ${data.user.name}!`);
            document.getElementById('authModal').style.display = 'none';
            errDiv.innerText = '';
            updateAuthUI();
            loadBooksFromServer();
            loadNewsFromServer();
        } catch (err) {
            errDiv.innerText = 'Невірний email або пароль. Спробуйте ще раз.';
        }
    };
}

function updateAuthUI() {
    const authBtn = document.getElementById('authBtn');
    if (currentUser) {
        authBtn.textContent = `${currentUser.name} (вийти)`;
        authBtn.onclick = () => {
            localStorage.removeItem('token');
            currentUser = null;
            authToken = null;
            updateAuthUI();
            toast('Ви вийшли');
            loadBooksFromServer();
        };
    } else {
        authBtn.textContent = 'Увійти';
        authBtn.onclick = () => document.getElementById('authModal').style.display = 'block';
    }
    const adminPanel = document.getElementById('adminPanel');
    if (adminPanel) {
        adminPanel.style.display = (currentUser && currentUser.isAdmin) ? 'block' : 'none';
    }
    loadBooksFromServer();
}

function initAdModal() {
    if (sessionStorage.getItem('adClosed')) return;
    const adModal = document.getElementById('adModal');
    const closeBtn = document.getElementById('closeAdBtn');
    const countdownSpan = document.getElementById('countdown');
    let seconds = 3;
    setTimeout(() => {
        adModal.style.display = 'block';
        const timerInterval = setInterval(() => {
            seconds--;
            countdownSpan.textContent = seconds;
            if (seconds <= 0) {
                clearInterval(timerInterval);
                closeBtn.disabled = false;
                countdownSpan.textContent = '0';
            }
        }, 1000);
        closeBtn.onclick = () => {
            if (!closeBtn.disabled) {
                adModal.style.display = 'none';
                sessionStorage.setItem('adClosed', 'true');
                toast('Дякуємо за увагу! Знижка чекає на вас!');
            }
        };
        adModal.onclick = (e) => {
            if (e.target === adModal && !closeBtn.disabled) {
                adModal.style.display = 'none';
                sessionStorage.setItem('adClosed', 'true');
                toast('Дякуємо за увагу!');
            }
        };
    }, 3000);
}

async function addBook() {
    const title = document.getElementById('newTitle').value.trim();
    const author = document.getElementById('newAuthor').value.trim();
    const price = parseInt(document.getElementById('newPrice').value);
    const img = document.getElementById('newImg').value.trim();
    const desc = document.getElementById('newDesc').value.trim();
    if (!title || !author || isNaN(price) || !img || !desc) {
        toast('Заповніть всі поля!');
        return;
    }
    try {
        await apiRequest('/api/books', 'POST', { title, author, price, img, desc, popularity: 0 }, true);
        toast('Книгу додано!');
        document.getElementById('newTitle').value = '';
        document.getElementById('newAuthor').value = '';
        document.getElementById('newPrice').value = '';
        document.getElementById('newImg').value = '';
        document.getElementById('newDesc').value = '';
        loadBooksFromServer();
    } catch (err) {
        toast('Помилка: ' + err.message);
    }
}

async function deleteBook(id) {
    if (!confirm('Ви впевнені, що хочете видалити цю книгу?')) return;
    try {
        await apiRequest(`/api/books/${id}`, 'DELETE', null, true);
        toast('Книгу видалено');
        loadBooksFromServer();
    } catch (err) {
        toast('Помилка: ' + err.message);
    }
}

async function showEditForm(id) {
    console.log('showEditForm called with id:', id);
    try {
        const book = await apiRequest(`/api/books/${id}`);
        console.log('Book loaded:', book);
        document.getElementById('editId').value = book.id;
        document.getElementById('editTitle').value = book.title;
        document.getElementById('editAuthor').value = book.author;
        document.getElementById('editPrice').value = book.price;
        document.getElementById('editImg').value = book.img;
        document.getElementById('editDesc').value = book.desc;
        const container = document.getElementById('editFormContainer');
        if (container) {
            container.style.display = 'block';
        } else {
            console.error('editFormContainer not found');
        }
    } catch (err) {
        console.error('Error in showEditForm:', err);
        toast('Помилка завантаження книги для редагування');
    }
}

async function updateBook() {
    const id = parseInt(document.getElementById('editId').value);
    const title = document.getElementById('editTitle').value.trim();
    const author = document.getElementById('editAuthor').value.trim();
    const price = parseInt(document.getElementById('editPrice').value);
    const img = document.getElementById('editImg').value.trim();
    const desc = document.getElementById('editDesc').value.trim();
    if (!title || !author || isNaN(price) || !img || !desc) {
        toast('Заповніть всі поля!');
        return;
    }
    try {
        await apiRequest(`/api/books/${id}`, 'PUT', { title, author, price, img, desc }, true);
        toast('Книгу оновлено');
        document.getElementById('editFormContainer').style.display = 'none';
        loadBooksFromServer();
    } catch (err) {
        toast('Помилка: ' + err.message);
    }
}

function cancelEdit() {
    document.getElementById('editFormContainer').style.display = 'none';
}

document.getElementById('submitOrderBtn').onclick = () => {
    if (!currentUser && !JSON.parse(localStorage.getItem('user')||'{}').email) {
        toast('Для оформлення замовлення потрібно увійти або зареєструватися.');
        document.getElementById('authModal').style.display = 'block';
        return;
    }
    if (cart.length === 0) {
        toast('Кошик порожній');
        return;
    }
    const userName = currentUser ? currentUser.name : (JSON.parse(localStorage.getItem('user')||'{}').name || 'читачу');
    toast(`Дякуємо за замовлення, ${userName}! Ваше замовлення прийнято.`);
    cart = [];
    updateCartStorageAndUI();
    document.getElementById('cartModal').style.display = 'none';
};

document.getElementById('authBtn').onclick = () => document.getElementById('authModal').style.display='block';
document.getElementById('cartBtn').onclick = () => { renderCartModal(); document.getElementById('cartModal').style.display = 'block'; };
document.querySelectorAll('.close').forEach(c => c.onclick = () => c.closest('.modal').style.display='none');
const priceRange = document.getElementById('priceFilter');
const priceSpan = document.getElementById('priceVal');
const sortSelect = document.getElementById('sortSelect');
const searchInput = document.getElementById('search');
priceRange.oninput = () => { priceSpan.innerText = priceRange.value; loadBooksFromServer(); };
sortSelect.onchange = loadBooksFromServer;
searchInput.oninput = loadBooksFromServer;
window.onscroll = () => {
    let scrollTop = window.scrollY;
    let windowHeight = window.innerHeight;
    let twoThirds = windowHeight * 2 / 3;
    document.getElementById('scrollTopBtn').style.display = scrollTop > twoThirds ? 'block' : 'none';
};
document.getElementById('scrollTopBtn').onclick = () => window.scrollTo({top:0,behavior:'smooth'});

const cartIcon = document.getElementById('cartBtn');
cartIcon.addEventListener('dragover', (e) => { e.preventDefault(); cartIcon.style.opacity = '0.7'; });
cartIcon.addEventListener('dragleave', () => { cartIcon.style.opacity = '1'; });
cartIcon.addEventListener('drop', (e) => {
    e.preventDefault();
    cartIcon.style.opacity = '1';
    const rawData = e.dataTransfer.getData('text/plain');
    if (rawData) {
        try {
            const bookData = JSON.parse(rawData);
            apiRequest(`/api/books/${bookData.id}`).then(book => addToCart(book, 1));
        } catch(e) {}
    }
});

const addBookBtn = document.getElementById('addBookBtn');
if (addBookBtn) addBookBtn.addEventListener('click', addBook);
const saveEditBtn = document.getElementById('saveEditBtn');
if (saveEditBtn) saveEditBtn.addEventListener('click', updateBook);
const cancelEditBtn = document.getElementById('cancelEditBtn');
if (cancelEditBtn) cancelEditBtn.addEventListener('click', cancelEdit);

loadBooksFromServer();
loadNewsFromServer();
initAuth();
updateAuthUI();
initAdModal();
document.getElementById('moreNewsBtn').addEventListener('click', loadMoreNews);
document.querySelectorAll('.chart-type-btn').forEach(btn => {
    btn.addEventListener('click', () => switchChartType(btn.dataset.chart));
});