let map;
let userLocation;
let currentStation = null;
let stations = [];
let placemarks = [];

document.addEventListener('DOMContentLoaded', async function() {
    await checkAuth();
    initMap();
    loadStations();
    setupEventListeners();
    getUserLocation();
});

async function checkAuth() {
    try {
        await api.getMe();
    } catch (error) {
        window.location.href = 'login.html';
    }
}

function initMap() {
    ymaps.ready(() => {
        map = new ymaps.Map('stationMap', {
            center: [55.751574, 37.573856], // Москва по умолчанию
            zoom: 12,
            controls: ['zoomControl', 'fullscreenControl']
        }, {
            borderRadius: 12
        });

        // Стиль для меток
        const stationLayout = ymaps.templateLayoutFactory.createClass(
            '<div class="station-marker">' +
                '<div class="marker-icon">' +
                    '<i class="bx bx-battery-charging"></i>' +
                '</div>' +
                '<div class="marker-badge">{{ properties.availableCount }}</div>' +
            '</div>'
        );

        // Обработчик клика по карте
        map.events.add('click', (e) => {
            closeStationSheet();
        });

        console.log('Yandex Map initialized');
    });
}

async function loadStations() {
    try {
        const response = await api.getStations();
        stations = response.data;
        updateStationsOnMap();
    } catch (error) {
        console.error('Failed to load stations:', error);
        showError('Не удалось загрузить станции');
    }
}

function updateStationsOnMap() {
    if (!map) return;

    // Удаляем старые метки
    placemarks.forEach(pm => map.geoObjects.remove(pm));
    placemarks = [];

    stations.forEach(station => {
        // Пропускаем станции без доступных powerbank если включен фильтр
        const availableOnly = document.getElementById('availableFilter').checked;
        if (availableOnly && station.availableCount === 0) return;

        const coordinates = [
            station.location.coordinates[1], // latitude
            station.location.coordinates[0]  // longitude
        ];

        const placemark = new ymaps.Placemark(coordinates, {
            stationId: station._id,
            name: station.name,
            availableCount: station.availableCount,
            pricePerHour: station.pricePerHour,
            depositAmount: station.depositAmount,
            address: station.location.address,
            imageUrl: station.imageUrl
        }, {
            iconLayout: 'default#image',
            iconImageHref: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPGNpcmNsZSBjeD0iMjAiIGN5PSIyMCIgcj0iMjAiIGZpbGw9IiMwMDdiZmYiIGZpbGwtb3BhY2l0eT0iMC45Ii8+CjxwYXRoIGQ9Ik0xNiAxNkgyNFYyNEgxNloiIGZpbGw9IndoaXRlIi8+Cjwvc3ZnPg==',
            iconImageSize: [40, 40],
            iconImageOffset: [-20, -20]
        });

        placemark.events.add('click', (e) => {
            const stationData = e.get('target').properties.get();
            showStationDetails(stationData);
        });

        map.geoObjects.add(placemark);
        placemarks.push(placemark);
    });
}

function showStationDetails(stationData) {
    currentStation = stationData;
    
    // Заполняем информацию в нижнем меню
    document.getElementById('stationName').textContent = stationData.name;
    document.getElementById('availableCount').textContent = stationData.availableCount;
    document.getElementById('pricePerHour').textContent = stationData.pricePerHour;
    document.getElementById('depositAmount').textContent = stationData.depositAmount;
    document.getElementById('stationAddress').textContent = stationData.address;
    
    // Устанавливаем изображение станции
    const stationImage = document.getElementById('stationImage');
    stationImage.src = stationData.imageUrl || '/images/station-default.jpg';
    stationImage.onerror = () => {
        stationImage.src = '/images/station-default.jpg';
    };
    
    // Активируем/деактивируем кнопку аренды
    const rentBtn = document.getElementById('rentBtn');
    rentBtn.disabled = stationData.availableCount === 0;
    rentBtn.textContent = stationData.availableCount === 0 ? 'Нет доступных' : 'Арендовать';
    
    // Показываем нижнее меню
    document.getElementById('stationBottomSheet').classList.add('active');
    
    // Центрируем карту на выбранной станции
    if (map && stationData._id) {
        const station = stations.find(s => s._id === stationData._id);
        if (station) {
            map.setCenter([
                station.location.coordinates[1],
                station.location.coordinates[0]
            ], 16);
        }
    }
}

function closeStationSheet() {
    document.getElementById('stationBottomSheet').classList.remove('active');
    currentStation = null;
}

function setupEventListeners() {
    // Закрытие нижнего меню
    document.getElementById('closeSheet').addEventListener('click', closeStationSheet);
    
    // Кнопка аренды
    document.getElementById('rentBtn').addEventListener('click', () => {
        if (currentStation) {
            showRentModal(currentStation);
        }
    });
    
    // Кнопка построения маршрута
    document.getElementById('navigateBtn').addEventListener('click', () => {
        if (currentStation && userLocation) {
            openNavigation();
        }
    });
    
    // Фильтр доступности
    document.getElementById('availableFilter').addEventListener('change', updateStationsOnMap);
    
    // Поиск
    document.getElementById('searchInput').addEventListener('input', (e) => {
        filterStations(e.target.value);
    });
    
    // Модальное окно аренды
    setupRentModal();
}

function showRentModal(station) {
    document.getElementById('rentStationName').textContent = station.name;
    document.getElementById('rentAvailableCount').textContent = station.availableCount;
    document.getElementById('hourPrice').textContent = station.pricePerHour;
    document.getElementById('rentDeposit').textContent = station.depositAmount;
    
    updateRentPrice();
    document.getElementById('rentModal').style.display = 'block';
}

function setupRentModal() {
    const rentModal = document.getElementById('rentModal');
    const rentForm = document.getElementById('rentForm');
    const rentHours = document.getElementById('rentHours');
    
    // Обновление цены при изменении часов
    rentHours.addEventListener('input', updateRentPrice);
    
    // Закрытие модального окна
    rentModal.querySelector('.close').addEventListener('click', () => {
        rentModal.style.display = 'none';
    });
    
    // Обработка формы аренды
    rentForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const hours = parseInt(rentHours.value);
        const totalCost = calculateRentCost(currentStation.pricePerHour, currentStation.depositAmount, hours);
        
        try {
            const response = await api.processRent({
                stationId: currentStation._id,
                hours: hours
            });
            
            showSuccess('Аренда начата успешно!');
            rentModal.style.display = 'none';
            closeStationSheet();
            
            // Обновляем список станций
            await loadStations();
            
        } catch (error) {
            showError(error.message);
        }
    });
}

function updateRentPrice() {
    if (!currentStation) return;
    
    const hours = parseInt(document.getElementById('rentHours').value) || 2;
    const rentCost = currentStation.pricePerHour * hours;
    const totalCost = rentCost + currentStation.depositAmount;
    
    document.getElementById('hoursCount').textContent = hours;
    document.getElementById('rentCost').textContent = rentCost;
    document.getElementById('rentTotal').textContent = totalCost;
}

function calculateRentCost(pricePerHour, deposit, hours) {
    return (pricePerHour * hours) + deposit;
}

function openNavigation() {
    if (!currentStation || !userLocation) return;
    
    const stationCoords = [
        currentStation.location.coordinates[1],
        currentStation.location.coordinates[0]
    ];
    
    const url = `https://yandex.ru/maps/?rtext=${userLocation[0]},${userLocation[1]}~${stationCoords[0]},${stationCoords[1]}&rtt=auto`;
    window.open(url, '_blank');
}

function getUserLocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                userLocation = [
                    position.coords.latitude,
                    position.coords.longitude
                ];
                
                document.getElementById('currentLocation').textContent = 
                    `Ваше местоположение: ${position.coords.latitude.toFixed(4)}, ${position.coords.longitude.toFixed(4)}`;
                
                // Центрируем карту на пользователе
                if (map) {
                    map.setCenter(userLocation, 14);
                    
                    // Добавляем метку пользователя
                    const userPlacemark = new ymaps.Placemark(userLocation, {
                        hintContent: 'Ваше местоположение'
                    }, {
                        preset: 'islands#blueCircleIcon'
                    });
                    
                    map.geoObjects.add(userPlacemark);
                }
            },
            (error) => {
                console.error('Geolocation error:', error);
                document.getElementById('currentLocation').textContent = 
                    'Не удалось определить местоположение';
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    }
}

function filterStations(query) {
    const filteredStations = stations.filter(station => 
        station.name.toLowerCase().includes(query.toLowerCase()) ||
        station.location.address.toLowerCase().includes(query.toLowerCase())
    );
    
    // Временно обновляем метки на карте
    updateFilteredStations(filteredStations);
}

function updateFilteredStations(filteredStations) {
    if (!map) return;
    
    // Удаляем все метки
    placemarks.forEach(pm => map.geoObjects.remove(pm));
    placemarks = [];
    
    // Добавляем отфильтрованные метки
    filteredStations.forEach(station => {
        const coordinates = [
            station.location.coordinates[1],
            station.location.coordinates[0]
        ];
        
        const placemark = new ymaps.Placemark(coordinates, {
            stationId: station._id,
            name: station.name,
            availableCount: station.availableCount
        }, {
            iconLayout: 'default#image',
            iconImageHref: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPGNpcmNsZSBjeD0iMjAiIGN5PSIyMCIgcj0iMjAiIGZpbGw9IiMwMDdiZmYiIGZpbGwtb3BhY2l0eT0iMC45Ii8+CjxwYXRoIGQ9Ik0xNiAxNkgyNFYyNEgxNloiIGZpbGw9IndoaXRlIi8+Cjwvc3ZnPg==',
            iconImageSize: [40, 40],
            iconImageOffset: [-20, -20]
        });
        
        placemark.events.add('click', (e) => {
            const stationData = e.get('target').properties.get();
            showStationDetails(stationData);
        });
        
        map.geoObjects.add(placemark);
        placemarks.push(placemark);
    });
}

// Стили для карты
const mapStyles = `
.station-marker {
    position: relative;
    width: 40px;
    height: 40px;
}

.marker-icon {
    width: 40px;
    height: 40px;
    background: #007bff;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: white;
    font-size: 20px;
}

.marker-badge {
    position: absolute;
    top: -5px;
    right: -5px;
    background: #28a745;
    color: white;
    border-radius: 10px;
    padding: 2px 6px;
    font-size: 12px;
    font-weight: bold;
}

.map-controls {
    display: flex;
    gap: 1rem;
    margin: 1rem 0;
    flex-wrap: wrap;
}

.search-box {
    position: relative;
    flex: 1;
    min-width: 250px;
}

.search-box i {
    position: absolute;
    left: 1rem;
    top: 50%;
    transform: translateY(-50%);
    color: #666;
}

.search-box input {
    width: 100%;
    padding: 0.75rem 1rem 0.75rem 2.5rem;
    border: 2px solid #ddd;
    border-radius: var(--border-radius);
    font-size: 1rem;
}

.filters {
    display: flex;
    align-items: center;
}

.filter-checkbox {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
}

.filter-checkbox input {
    width: 18px;
    height: 18px;
}

.location-info {
    background: var(--gray-100);
    padding: 1rem;
    border-radius: var(--border-radius);
    margin: 1rem 0;
    text-align: center;
}

.station-header {
    position: relative;
}

.close-sheet-btn {
    position: absolute;
    top: 1rem;
    right: 1rem;
    background: rgba(0,0,0,0.7);
    color: white;
    border: none;
    border-radius: 50%;
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    font-size: 1.5rem;
}

.station-stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1rem;
    margin: 1.5rem 0;
}

.stat-item {
    text-align: center;
    padding: 1rem;
    background: var(--gray-100);
    border-radius: var(--border-radius);
}

.stat-item i {
    display: block;
    font-size: 1.5rem;
    margin-bottom: 0.5rem;
    color: var(--accent-color);
}

.station-actions {
    display: grid;
    grid-template-columns: 2fr 1fr;
    gap: 1rem;
    margin: 1.5rem 0;
}

.station-address {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 1rem;
    background: var(--gray-100);
    border-radius: var(--border-radius);
    color: var(--gray-800);
}

.rent-summary {
    background: var(--gray-100);
    padding: 1rem;
    border-radius: var(--border-radius);
    margin-bottom: 1.5rem;
}

.price-breakdown {
    margin: 1.5rem 0;
}

.price-item {
    display: flex;
    justify-content: space-between;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--gray-300);
}

.price-item.total {
    border-top: 2px solid var(--gray-800);
    border-bottom: none;
    margin-top: 0.5rem;
    padding-top: 1rem;
    font-size: 1.1rem;
}
`;

const styleSheet = document.createElement('style');
styleSheet.textContent = mapStyles;
document.head.appendChild(styleSheet);