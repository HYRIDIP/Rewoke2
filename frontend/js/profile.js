let currentTransactionsPage = 1;
const TRANSACTIONS_PER_PAGE = 10;

document.addEventListener('DOMContentLoaded', async function() {
    await loadUserProfile();
    await loadTransactions();
    setupModalHandlers();
    startRentTimer();
});

async function loadUserProfile() {
    try {
        const response = await api.getMe();
        const user = response.user;
        
        document.getElementById('userName').textContent = user.username;
        document.getElementById('userBalance').textContent = `${user.balance}₽`;
        document.getElementById('currentBalance').textContent = `${user.balance}₽`;
        document.getElementById('currentDeposit').textContent = `${user.deposit}₽`;
        
        // Обновляем статус карты
        updateCardStatus(user.yookassaPaymentMethodId);
        
        // Проверяем текущую аренду
        if (user.currentRent && user.currentRent.stationId) {
            showCurrentRent(user.currentRent);
        }
        
    } catch (error) {
        console.error('Failed to load profile:', error);
        if (error.message.includes('Not authorized')) {
            window.location.href = 'login.html';
        }
    }
}

function updateCardStatus(hasCard) {
    const cardText = document.getElementById('cardStatusText');
    cardText.textContent = hasCard ? 'Отвязать карту' : 'Привязать карту';
}

async function toggleCardBinding() {
    try {
        const response = await api.toggleCardBinding();
        updateCardStatus(response.hasCard);
        showSuccess(response.message);
    } catch (error) {
        showError(error.message);
    }
}

async function loadTransactions() {
    try {
        const response = await api.getTransactions(currentTransactionsPage, TRANSACTIONS_PER_PAGE);
        displayTransactions(response.data);
        
        const loadMoreBtn = document.getElementById('loadMoreBtn');
        if (response.pagination.pages > currentTransactionsPage) {
            loadMoreBtn.style.display = 'block';
        } else {
            loadMoreBtn.style.display = 'none';
        }
    } catch (error) {
        showError('Не удалось загрузить историю операций');
    }
}

function displayTransactions(transactions) {
    const container = document.getElementById('transactionsList');
    
    if (transactions.length === 0) {
        container.innerHTML = '<p class="text-center">Операций пока нет</p>';
        return;
    }
    
    transactions.forEach(transaction => {
        const transactionEl = document.createElement('div');
        transactionEl.className = 'transaction-item';
        transactionEl.innerHTML = `
            <div class="transaction-header">
                <span class="transaction-type">${getTransactionTypeText(transaction.type)}</span>
                <span class="transaction-amount ${getAmountClass(transaction.type, transaction.amount)}">
                    ${getAmountSign(transaction.type)}${transaction.amount}₽
                </span>
            </div>
            <div class="transaction-details">
                <p>${transaction.description}</p>
                <small>${formatDate(transaction.createdAt)} • ${getStatusBadge(transaction.status)}</small>
            </div>
        `;
        container.appendChild(transactionEl);
    });
}

function getTransactionTypeText(type) {
    const types = {
        'topup': 'Пополнение',
        'deposit': 'Депозит',
        'rent': 'Аренда',
        'refund': 'Возврат',
        'payout': 'Выплата'
    };
    return types[type] || type;
}

function getAmountClass(type, amount) {
    if (['topup', 'refund', 'payout'].includes(type)) {
        return 'positive';
    }
    if (['rent', 'deposit'].includes(type)) {
        return 'negative';
    }
    return '';
}

function getAmountSign(type) {
    return ['topup', 'refund', 'payout'].includes(type) ? '+' : '-';
}

function getStatusBadge(status) {
    const statuses = {
        'completed': '✅ Завершено',
        'pending': '⏳ Ожидание',
        'failed': '❌ Ошибка',
        'refunded': '↩️ Возврат'
    };
    return statuses[status] || status;
}

function showCurrentRent(rent) {
    const section = document.getElementById('currentRentSection');
    section.style.display = 'block';
    
    document.getElementById('rentPowerbankId').textContent = rent.powerbankId || 'Не указан';
    document.getElementById('rentStationName').textContent = 'Загрузка...';
    document.getElementById('rentStartTime').textContent = formatDate(rent.startTime);
    
    // Загружаем информацию о станции
    loadStationInfo(rent.stationId);
}

async function loadStationInfo(stationId) {
    try {
        const response = await api.getStation(stationId);
        document.getElementById('rentStationName').textContent = response.data.name;
    } catch (error) {
        document.getElementById('rentStationName').textContent = 'Неизвестная станция';
    }
}

function startRentTimer() {
    const rentSection = document.getElementById('currentRentSection');
    if (rentSection.style.display !== 'none') {
        setInterval(updateRentDuration, 60000); // Обновляем каждую минуту
    }
}

function updateRentDuration() {
    const startTime = document.getElementById('rentStartTime').textContent;
    if (startTime) {
        const start = new Date(startTime);
        const now = new Date();
        const minutes = Math.floor((now - start) / 60000);
        document.getElementById('rentDuration').textContent = minutes;
    }
}

function setupModalHandlers() {
    // Topup modal
    const topupModal = document.getElementById('topupModal');
    const topupForm = document.getElementById('topupForm');
    
    window.showTopupModal = function() {
        topupModal.style.display = 'block';
    };
    
    topupForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        const amount = parseFloat(this.querySelector('input').value);
        
        try {
            const response = await api.createPayment({
                amount: amount,
                type: 'topup',
                description: `Пополнение баланса на ${amount}₽`
            });
            
            window.location.href = response.paymentUrl;
        } catch (error) {
            showError(error.message);
        }
    });

    // Deposit modal
    const depositModal = document.getElementById('depositModal');
    const depositForm = document.getElementById('depositForm');
    
    window.showDepositModal = function() {
        depositModal.style.display = 'block';
    };
    
    depositForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        const amount = parseFloat(this.querySelector('input').value);
        
        if (amount < 700) {
            showError('Минимальная сумма депозита 700₽');
            return;
        }
        
        try {
            const response = await api.createPayment({
                amount: amount,
                type: 'deposit',
                description: `Внесение депозита ${amount}₽`
            });
            
            window.location.href = response.paymentUrl;
        } catch (error) {
            showError(error.message);
        }
    });

    // Close modals
    document.querySelectorAll('.close').forEach(closeBtn => {
        closeBtn.addEventListener('click', function() {
            this.closest('.modal').style.display = 'none';
        });
    });

    // Return button
    document.getElementById('returnBtn')?.addEventListener('click', async function() {
        if (!confirm('Вы уверены, что хотите вернуть powerbank?')) return;
        
        try {
            const response = await api.processReturn();
            showSuccess('Powerbank успешно возвращен!');
            
            // Обновляем профиль
            await loadUserProfile();
            await loadTransactions();
            
        } catch (error) {
            showError(error.message);
        }
    });

    // Load more transactions
    document.getElementById('loadMoreBtn')?.addEventListener('click', async function() {
        currentTransactionsPage++;
        await loadTransactions();
    });
}

// Close modal when clicking outside
window.addEventListener('click', function(event) {
    if (event.target.classList.contains('modal')) {
        event.target.style.display = 'none';
    }
});

// CSS для транзакций
const style = document.createElement('style');
style.textContent = `
.transaction-item {
    background: var(--gray-100);
    padding: 1rem;
    border-radius: var(--border-radius);
    margin-bottom: 1rem;
}

.transaction-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.5rem;
}

.transaction-type {
    font-weight: 600;
}

.transaction-amount {
    font-weight: bold;
}

.transaction-amount.positive {
    color: var(--success-color);
}

.transaction-amount.negative {
    color: var(--danger-color);
}

.actions-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 1rem;
    margin: 2rem 0;
}

.action-btn {
    background: var(--gray-100);
    border: 2px solid var(--gray-300);
    padding: 1.5rem;
    border-radius: var(--border-radius);
    text-align: center;
    cursor: pointer;
    transition: var(--transition);
}

.action-btn:hover {
    border-color: var(--accent-color);
    transform: translateY(-2px);
}

.action-btn i {
    font-size: 2rem;
    display: block;
    margin-bottom: 0.5rem;
    color: var(--accent-color);
}

.modal {
    position: fixed;
    z-index: 1000;
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(0,0,0,0.5);
}

.modal-content {
    background-color: var(--secondary-color);
    margin: 15% auto;
    padding: 2rem;
    border-radius: var(--border-radius);
    width: 90%;
    max-width: 400px;
    position: relative;
}

.close {
    color: #aaa;
    float: right;
    font-size: 28px;
    font-weight: bold;
    cursor: pointer;
    position: absolute;
    right: 1rem;
    top: 1rem;
}

.balance-badge {
    background: var(--accent-color);
    color: white;
    padding: 0.25rem 0.75rem;
    border-radius: 20px;
    font-weight: 600;
}

.bottom-nav {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    background: var(--secondary-color);
    display: flex;
    justify-content: space-around;
    padding: 1rem;
    border-top: 1px solid var(--gray-300);
}

.nav-link {
    background: none;
    border: none;
    font-size: 1.5rem;
    cursor: pointer;
    padding: 0.5rem;
    border-radius: 50%;
}

.nav-link.active {
    background: var(--gray-200);
}
`;
document.head.appendChild(style);