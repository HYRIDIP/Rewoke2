const API_BASE_URL = 'http://localhost:5000/api';

class API {
    constructor() {
        this.token = localStorage.getItem('token');
    }

    async request(endpoint, options = {}) {
        const url = `${API_BASE_URL}${endpoint}`;
        
        const config = {
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            },
            ...options
        };

        if (this.token) {
            config.headers.Authorization = `Bearer ${this.token}`;
        }

        try {
            const response = await fetch(url, config);
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.message || 'Ошибка запроса');
            }

            return data;
        } catch (error) {
            console.error('API Error:', error.message);
            throw error;
        }
    }

    setToken(token) {
        this.token = token;
        localStorage.setItem('token', token);
    }

    removeToken() {
        this.token = null;
        localStorage.removeItem('token');
    }

    // Auth
    async register(userData) {
        return this.request('/auth/register', {
            method: 'POST',
            body: JSON.stringify(userData)
        });
    }

    async login(credentials) {
        return this.request('/auth/login', {
            method: 'POST',
            body: JSON.stringify(credentials)
        });
    }

    async getMe() {
        return this.request('/auth/me');
    }

    // Stations
    async getStations() {
        return this.request('/stations');
    }

    async getStation(id) {
        return this.request(`/stations/${id}`);
    }

    // Payment
    async createPayment(paymentData) {
        return this.request('/payment/create', {
            method: 'POST',
            body: JSON.stringify(paymentData)
        });
    }

    async processRent(rentData) {
        return this.request('/payment/rent', {
            method: 'POST',
            body: JSON.stringify(rentData)
        });
    }

    // User
    async getProfile() {
        return this.request('/users/profile');
    }

    async getTransactions() {
        return this.request('/users/transactions');
    }
}

const api = new API();