class PowerBankRent {
    constructor() {
        this.currentUser = null;
        this.init();
    }

    async init() {
        this.setupEventListeners();
        await this.checkAuth();
        this.updateNavigation();
    }

    setupEventListeners() {
        // Кнопки авторизации
        document.getElementById('loginBtn')?.addEventListener('click', () => this.navigateTo('login'));
        document.getElementById('registerBtn')?.addEventListener('click', () => this.navigateTo('register'));
        
        // Навигация
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const page = e.target.getAttribute('data-page');
                this.navigateTo(page);
            });
        });

        // Выход
        document.getElementById('logoutBtn')?.addEventListener('click', () => this.handleLogout());
    }

    async checkAuth() {
        const token = localStorage.getItem('token');
        if (token) {
            try {
                const response = await api.getMe();
                this.currentUser = response.user;
                
                // Перенаправляем админа в админку
                if (this.currentUser.isAdmin && !window.location.pathname.includes('admin.html')) {
                    window.location.href = 'admin.html';
                }
                
            } catch (error) {
                console.error('Auth check failed:', error);
                this.handleLogout();
            }
        }
    }

    updateNavigation() {
        const authSection = document.getElementById('authSection');
        const userSection = document.getElementById('userSection');
        const adminSection = document.getElementById('adminSection');

        if (this.currentUser) {
            if (authSection) authSection.style.display = 'none';
            if (userSection) {
                userSection.style.display = 'block';
                document.getElementById('userName').textContent = this.currentUser.username;
                document.getElementById('userBalance').textContent = `${this.currentUser.balance}₽`;
            }
            
            // Показываем админскую секцию
            if (this.currentUser.isAdmin && adminSection) {
                adminSection.style.display = 'block';
            }
        } else {
            if (authSection) authSection.style.display = 'block';
            if (userSection) userSection.style.display = 'none';
            if (adminSection) adminSection.style.display = 'none';
        }
    }

    navigateTo(page) {
        switch (page) {
            case 'login':
                window.location.href = 'login.html';
                break;
            case 'register':
                window.location.href = 'register.html';
                break;
            case 'profile':
                window.location.href = 'profile.html';
                break;
            case 'map':
                window.location.href = 'map.html';
                break;
            case 'scanner':
                window.location.href = 'scanner.html';
                break;
            case 'admin':
                if (this.currentUser?.isAdmin) {
                    window.location.href = 'admin.html';
                } else {
                    this.navigateTo('login');
                }
                break;
            case 'home':
            default:
                window.location.href = 'index.html';
                break;
        }
    }

    handleLogout() {
        api.removeToken();
        this.currentUser = null;
        this.updateNavigation();
        window.location.href = 'index.html';
    }
}

// Инициализация приложения
const app = new PowerBankRent();