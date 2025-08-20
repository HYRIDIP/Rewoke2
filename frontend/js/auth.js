document.addEventListener('DOMContentLoaded', function() {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');

    // Проверяем, авторизован ли пользователь
    checkAuthStatus();

    if (loginForm) {
        loginForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const submitBtn = loginForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
            
            try {
                submitBtn.textContent = 'Вход...';
                submitBtn.disabled = true;

                const formData = new FormData(loginForm);
                const credentials = {
                    login: formData.get('login'),
                    password: formData.get('password')
                };

                const response = await api.login(credentials);
                
                api.setToken(response.token);
                
                // Проверяем, является ли пользователь админом
                if (response.user.isAdmin) {
                    console.log('Admin user detected, redirecting to admin panel');
                    window.location.href = 'admin.html';
                } else {
                    window.location.href = 'profile.html';
                }
                
            } catch (error) {
                showError(error.message || 'Ошибка входа');
            } finally {
                submitBtn.textContent = originalText;
                submitBtn.disabled = false;
            }
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const submitBtn = registerForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
            
            try {
                submitBtn.textContent = 'Регистрация...';
                submitBtn.disabled = true;

                const formData = new FormData(registerForm);
                const password = formData.get('password');
                const confirmPassword = formData.get('confirmPassword');

                if (password !== confirmPassword) {
                    throw new Error('Пароли не совпадают');
                }

                const userData = {
                    username: formData.get('username'),
                    email: formData.get('email'),
                    password: password
                };

                const response = await api.register(userData);
                api.setToken(response.token);
                window.location.href = 'profile.html';
                
            } catch (error) {
                showError(error.message || 'Ошибка регистрации');
            } finally {
                submitBtn.textContent = originalText;
                submitBtn.disabled = false;
            }
        });
    }
});

// Функция проверки статуса авторизации
async function checkAuthStatus() {
    const token = localStorage.getItem('token');
    
    if (token && !window.location.pathname.includes('login.html') && !window.location.pathname.includes('register.html')) {
        try {
            const response = await api.getMe();
            
            // Если на странице админа, но пользователь не админ - перенаправляем
            if (window.location.pathname.includes('admin.html') && !response.user.isAdmin) {
                window.location.href = 'profile.html';
                return;
            }
            
            // Если на обычной странице, но пользователь админ - перенаправляем в админку
            if (response.user.isAdmin && !window.location.pathname.includes('admin.html')) {
                window.location.href = 'admin.html';
                return;
            }
            
            // Обновляем UI
            updateNavigation(response.user);
            
        } catch (error) {
            console.log('Not authenticated or token expired');
            api.removeToken();
        }
    }
}

// Функция обновления навигации
function updateNavigation(user) {
    const authSection = document.getElementById('authSection');
    const userSection = document.getElementById('userSection');
    const adminSection = document.getElementById('adminSection');
    const userName = document.getElementById('userName');
    const userBalance = document.getElementById('userBalance');

    if (user) {
        if (authSection) authSection.style.display = 'none';
        if (userSection) {
            userSection.style.display = 'block';
            if (userName) userName.textContent = user.username;
            if (userBalance) userBalance.textContent = `${user.balance}₽`;
        }
        
        // Показываем админскую секцию если пользователь админ
        if (user.isAdmin && adminSection) {
            adminSection.style.display = 'block';
        }
    } else {
        if (authSection) authSection.style.display = 'block';
        if (userSection) userSection.style.display = 'none';
        if (adminSection) adminSection.style.display = 'none';
    }
}

function showError(message) {
    // Удаляем существующие ошибки
    document.querySelectorAll('.error-message').forEach(el => el.remove());
    
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.style.cssText = `
        background: #dc3545;
        color: white;
        padding: 12px;
        border-radius: 8px;
        margin: 15px 0;
        text-align: center;
        font-weight: 500;
    `;
    errorDiv.textContent = message;

    const forms = document.querySelectorAll('form');
    if (forms.length > 0) {
        forms[0].parentNode.insertBefore(errorDiv, forms[0]);
    } else {
        document.body.prepend(errorDiv);
    }

    setTimeout(() => {
        errorDiv.remove();
    }, 5000);
}