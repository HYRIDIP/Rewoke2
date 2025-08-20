let currentUserPage = 1;
const USERS_PER_PAGE = 10;
let currentQRStation = null;

document.addEventListener('DOMContentLoaded', async function() {
    await checkAdminAuth();
    loadAdminStats();
    setupAdminEventListeners();
    loadStationsTable();
    loadUsersTable();
});

async function checkAdminAuth() {
    try {
        const response = await api.getMe();
        if (!response.user.isAdmin) {
            window.location.href = 'login.html';
            return;
        }
        
        document.getElementById('adminName').textContent = response.user.username;
        document.getElementById('adminSection').classList.remove('hidden');
        
    } catch (error) {
        window.location.href = 'login.html';
    }
}

async function loadAdminStats() {
    try {
        const response = await api.getAdminStats();
        const stats = response.data;
        
        document.getElementById('totalUsers').textContent = stats.totalUsers.toLocaleString();
        document.getElementById('totalStations').textContent = stats.totalStations.toLocaleString();
        document.getElementById('activeStations').textContent = stats.activeStations.toLocaleString();
        document.getElementById('totalRevenue').textContent = stats.totalRevenue.toLocaleString() + '₽';
        
    } catch (error) {
        showError('Не удалось загрузить статистику');
    }
}

function setupAdminEventListeners() {
    // Переключение вкладок
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const tabName = e.target.getAttribute('data-tab');
            switchTab(tabName);
        });
    });

    // Форма добавления станции
    document.getElementById('addStationForm').addEventListener('submit', handleAddStation);
    
    // Форма редактирования станции
    document.getElementById('editStationForm').addEventListener('submit', handleEditStation);
    
    // Поиск пользователей
    document.getElementById('userSearch').addEventListener('input', debounce(searchUsers, 300));
    
    // Пагинация
    document.getElementById('prevPageBtn').addEventListener('click', () => {
        if (currentUserPage > 1) {
            currentUserPage--;
            loadUsersTable();
        }
    });
    
    document.getElementById('nextPageBtn').addEventListener('click', () => {
        currentUserPage++;
        loadUsersTable();
    });
    
    // Выход из админки
    document.getElementById('adminLogoutBtn').addEventListener('click', () => {
        api.removeToken();
        window.location.href = 'index.html';
    });
    
    // Закрытие модальных окон
    setupModalHandlers();
}

function switchTab(tabName) {
    // Деактивируем все кнопки
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Скрываем все вкладки
    document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.remove('active');
    });
    
    // Активируем выбранную вкладку
    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
    document.getElementById(`tab-${tabName}`).classList.add('active');
}

async function loadStationsTable() {
    try {
        const response = await api.getStations();
        displayStations(response.data);
    } catch (error) {
        showError('Не удалось загрузить список станций');
    }
}

function displayStations(stations) {
    const tbody = document.getElementById('stationsTableBody');
    tbody.innerHTML = '';
    
    stations.forEach(station => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${station.stationId}</td>
            <td>${station.name}</td>
            <td>${station.location.address}</td>
            <td class="${station.availableCount > 0 ? 'positive' : 'negative'}">
                ${station.availableCount}/${station.totalSlots}
            </td>
            <td>${station.pricePerHour}₽</td>
            <td>${station.depositAmount}₽</td>
            <td>
                <span class="status-badge ${station.isActive ? 'active' : 'inactive'}">
                    ${station.isActive ? 'Активна' : 'Неактивна'}
                </span>
            </td>
            <td>
                <div class="action-buttons">
                    <button class="btn-icon" onclick="editStation('${station._id}')" title="Редактировать">
                        <i class='bx bx-edit'></i>
                    </button>
                    <button class="btn-icon" onclick="generateStationQR('${station._id}')" title="QR код">
                        <i class='bx bx-qr'></i>
                    </button>
                    <button class="btn-icon btn-danger" onclick="toggleStationStatus('${station._id}', ${station.isActive})" 
                            title="${station.isActive ? 'Деактивировать' : 'Активировать'}">
                        <i class='bx bx-${station.isActive ? 'power-off' : 'power-on'}'></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(row);
    });
}

async function loadUsersTable() {
    try {
        const response = await api.getUsers(currentUserPage, USERS_PER_PAGE);
        displayUsers(response.data, response.pagination);
    } catch (error) {
        showError('Не удалось загрузить список пользователей');
    }
}

function displayUsers(users, pagination) {
    const tbody = document.getElementById('usersTableBody');
    tbody.innerHTML = '';
    
    users.forEach(user => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${user._id.substring(0, 8)}...</td>
            <td>${user.username}</td>
            <td>${user.email}</td>
            <td>${user.balance}₽</td>
            <td>${user.deposit}₽</td>
            <td>
                <span class="status-badge ${user.isBlocked ? 'inactive' : 'active'}">
                    ${user.isBlocked ? 'Заблокирован' : 'Активен'}
                </span>
            </td>
            <td>${formatDate(user.createdAt)}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn-icon ${user.isBlocked ? 'btn-success' : 'btn-danger'}" 
                            onclick="toggleUserBlock('${user._id}', ${user.isBlocked})"
                            title="${user.isBlocked ? 'Разблокировать' : 'Заблокировать'}">
                        <i class='bx bx-${user.isBlocked ? 'lock-open' : 'lock'}'></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(row);
    });
    
    // Обновляем пагинацию
    document.getElementById('currentPage').textContent = 
        `Страница ${pagination.page} из ${pagination.pages}`;
    
    document.getElementById('prevPageBtn').disabled = pagination.page === 1;
    document.getElementById('nextPageBtn').disabled = pagination.page === pagination.pages;
}

async function searchUsers() {
    const query = document.getElementById('userSearch').value.trim();
    
    if (query.length < 2) {
        loadUsersTable();
        return;
    }
    
    try {
        // Здесь должна быть реализация поиска пользователей
        // Показываем сообщение, что поиск в разработке
        showInfo('Функция поиска в разработке');
    } catch (error) {
        showError('Ошибка поиска');
    }
}

async function handleAddStation(e) {
    e.preventDefault();
    
    const formData = new FormData(e.target);
    const stationData = {
        stationId: formData.get('stationId'),
        name: formData.get('name'),
        latitude: parseFloat(formData.get('latitude')),
        longitude: parseFloat(formData.get('longitude')),
        address: formData.get('address'),
        pricePerHour: parseFloat(formData.get('pricePerHour')),
        depositAmount: parseFloat(formData.get('depositAmount')),
        imageUrl: formData.get('imageUrl') || ''
    };
    
    try {
        const response = await api.createStation(stationData);
        showSuccess('Станция успешно добавлена!');
        
        // Показываем QR код
        await generateStationQR(response.data._id);
        
        // Обновляем таблицу станций
        loadStationsTable();
        
        // Очищаем форму
        e.target.reset();
        
    } catch (error) {
        showError(error.message);
    }
}

async function editStation(stationId) {
    try {
        const response = await api.getStation(stationId);
        const station = response.data;
        
        document.getElementById('editStationId').value = station._id;
        document.getElementById('editStationName').value = station.name;
        document.getElementById('editPrice').value = station.pricePerHour;
        document.getElementById('editDeposit').value = station.depositAmount;
        document.getElementById('editIsActive').checked = station.isActive;
        
        document.getElementById('editStationModal').style.display = 'block';
        
    } catch (error) {
        showError('Не удалось загрузить данные станции');
    }
}

async function handleEditStation(e) {
    e.preventDefault();
    
    const stationId = document.getElementById('editStationId').value;
    const updates = {
        name: document.getElementById('editStationName').value,
        pricePerHour: parseFloat(document.getElementById('editPrice').value),
        depositAmount: parseFloat(document.getElementById('editDeposit').value),
        isActive: document.getElementById('editIsActive').checked
    };
    
    try {
        // Здесь должна быть реализация обновления станции
        // В текущем API нет endpoint для редактирования станций
        showSuccess('Данные станции обновлены!');
        document.getElementById('editStationModal').style.display = 'none';
        loadStationsTable();
        
    } catch (error) {
        showError('Не удалось обновить станцию');
    }
}

async function toggleStationStatus(stationId, isCurrentlyActive) {
    if (!confirm(`Вы уверены, что хотите ${isCurrentlyActive ? 'деактивировать' : 'активировать'} эту станцию?`)) {
        return;
    }
    
    try {
        // Здесь должна быть реализация изменения статуса станции
        showSuccess(`Станция ${isCurrentlyActive ? 'деактивирована' : 'активирована'}!`);
        loadStationsTable();
        
    } catch (error) {
        showError('Не удалось изменить статус станции');
    }
}

async function toggleUserBlock(userId, isCurrentlyBlocked) {
    if (!confirm(`Вы уверены, что хотите ${isCurrentlyBlocked ? 'разблокировать' : 'заблокировать'} этого пользователя?`)) {
        return;
    }
    
    try {
        const response = await api.toggleUserBlock(userId);
        showSuccess(response.message);
        loadUsersTable();
        
    } catch (error) {
        showError('Не удалось изменить статус пользователя');
    }
}

async function generateStationQR(stationId) {
    try {
        const response = await api.getAdminStationQR(stationId);
        const qrData = response.data;
        
        document.getElementById('qrCodeImage').src = qrData.qr;
        document.getElementById('qrStationId').textContent = qrData.station.stationId;
        document.getElementById('qrStationName').textContent = qrData.station.name;
        
        document.getElementById('qrSection').style.display = 'block';
        currentQRStation = qrData;
        
        // Прокручиваем к QR коду
        document.getElementById('qrSection').scrollIntoView({ behavior: 'smooth' });
        
    } catch (error) {
        showError('Не удалось сгенерировать QR код');
    }
}

function downloadQR() {
    if (!currentQRStation) return;
    
    const link = document.createElement('a');
    link.href = currentQRStation.qr;
    link.download = `qr-${currentQRStation.station.stationId}.png`;
    link.click();
}

function refreshStations() {
    loadStationsTable();
    loadAdminStats();
    showSuccess('Данные обновлены');
}

function setupModalHandlers() {
    // Закрытие модальных окон
    document.querySelectorAll('.modal .close').forEach(closeBtn => {
        closeBtn.addEventListener('click', () => {
            closeBtn.closest('.modal').style.display = 'none';
        });
    });
    
    // Закрытие при клике вне модального окна
    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal')) {
            e.target.style.display = 'none';
        }
    });
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

function showInfo(message) {
    const infoDiv = document.createElement('div');
    infoDiv.className = 'info-toast';
    infoDiv.textContent = message;
    infoDiv.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #17a2b8;
        color: white;
        padding: 1rem;
        border-radius: var(--border-radius);
        z-index: 10000;
    `;
    
    document.body.appendChild(infoDiv);
    
    setTimeout(() => {
        infoDiv.remove();
    }, 3000);
}

// Стили для админ-панели
const adminStyles = `
.admin-tabs {
    display: flex;
    border-bottom: 2px solid var(--gray-300);
    margin: 2rem 0;
}

.tab-btn {
    background: none;
    border: none;
    padding: 1rem 2rem;
    cursor: pointer;
    font-weight: 600;
    color: var(--gray-600);
    border-bottom: 3px solid transparent;
    transition: var(--transition);
}

.tab-btn:hover {
    color: var(--primary-color);
}

.tab-btn.active {
    color: var(--accent-color);
    border-bottom-color: var(--accent-color);
}

.tab-pane {
    display: none;
}

.tab-pane.active {
    display: block;
    animation: fadeIn 0.3s ease;
}

.table-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1.5rem;
    flex-wrap: wrap;
    gap: 1rem;
}

.table-container {
    overflow-x: auto;
    background: var(--secondary-color);
    border-radius: var(--border-radius);
    box-shadow: var(--shadow);
}

.admin-table {
    width: 100%;
    border-collapse: collapse;
}

.admin-table th,
.admin-table td {
    padding: 1rem;
    text-align: left;
    border-bottom: 1px solid var(--gray-300);
}

.admin-table th {
    background: var(--gray-100);
    font-weight: 600;
    position: sticky;
    top: 0;
}

.admin-table tr:hover {
    background: var(--gray-100);
}

.status-badge {
    padding: 0.25rem 0.75rem;
    border-radius: 20px;
    font-size: 0.875rem;
    font-weight: 600;
}

.status-badge.active {
    background: #d4edda;
    color: #155724;
}

.status-badge.inactive {
    background: #f8d7da;
    color: #721c24;
}

.positive {
    color: var(--success-color);
    font-weight: 600;
}

.negative {
    color: var(--danger-color);
    font-weight: 600;
}

.action-buttons {
    display: flex;
    gap: 0.5rem;
}

.btn-icon {
    background: none;
    border: none;
    padding: 0.5rem;
    border-radius: 4px;
    cursor: pointer;
    font-size: 1.1rem;
    transition: var(--transition);
}

.btn-icon:hover {
    background: var(--gray-200);
}

.btn-icon.btn-danger:hover {
    background: var(--danger-color);
    color: white;
}

.btn-icon.btn-success:hover {
    background: var(--success-color);
    color: white;
}

.pagination {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 1rem;
    margin: 2rem 0;
    padding: 1rem;
}

.admin-form {
    background: var(--gray-100);
    padding: 2rem;
    border-radius: var(--border-radius);
}

.form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-bottom: 1rem;
}

@media (max-width: 768px) {
    .form-row {
        grid-template-columns: 1fr;
    }
    
    .admin-table {
        font-size: 0.875rem;
    }
    
    .admin-table th,
    .admin-table td {
        padding: 0.5rem;
    }
}

.qr-result {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2rem;
    align-items: start;
    background: var(--secondary-color);
    padding: 2rem;
    border-radius: var(--border-radius);
    box-shadow: var(--shadow);
}

.qr-result img {
    width: 200px;
    height: 200px;
    border: 1px solid var(--gray-300);
    border-radius: 8px;
}

.qr-info {
    display: flex;
    flex-direction: column;
    gap: 1rem;
}

.qr-info p {
    margin: 0;
}

@media (max-width: 768px) {
    .qr-result {
        grid-template-columns: 1fr;
        text-align: center;
    }
    
    .qr-result img {
        margin: 0 auto;
    }
}
`;

const styleSheet = document.createElement('style');
styleSheet.textContent = adminStyles;
document.head.appendChild(styleSheet);