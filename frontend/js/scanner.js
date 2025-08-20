let html5QrcodeScanner;
let isScanning = false;

document.addEventListener('DOMContentLoaded', async function() {
    await checkAuth();
    initScanner();
    setupEventListeners();
});

async function checkAuth() {
    try {
        await api.getMe();
    } catch (error) {
        window.location.href = 'login.html';
    }
}

function initScanner() {
    const scannerContainer = document.getElementById('qr-reader');
    
    if (!scannerContainer) return;

    // Проверяем поддержку QR-сканирования
    if (!Html5Qrcode.getCameras) {
        showError('Ваш браузер не поддерживает сканирование QR-кодов');
        return;
    }

    // Получаем доступные камеры
    Html5Qrcode.getCameras().then(cameras => {
        if (cameras && cameras.length) {
            startScanner(cameras[0].id);
        } else {
            showError('Не удалось получить доступ к камере');
            enableManualInput();
        }
    }).catch(err => {
        console.error('Camera error:', err);
        showError('Ошибка доступа к камере');
        enableManualInput();
    });
}

function startScanner(cameraId) {
    html5QrcodeScanner = new Html5Qrcode("qr-reader");
    
    const config = {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        supportedScanTypes: [Html5QrcodeScanType.SCAN_TYPE_QR_CODE]
    };

    html5QrcodeScanner.start(
        cameraId,
        config,
        onScanSuccess,
        onScanFailure
    ).then(() => {
        isScanning = true;
        console.log('QR Scanner started successfully');
    }).catch(err => {
        console.error('Scanner start failed:', err);
        showError('Не удалось запустить сканер');
        enableManualInput();
    });
}

function onScanSuccess(decodedText, decodedResult) {
    console.log('QR Code scanned:', decodedText);
    
    // Останавливаем сканер после успешного сканирования
    if (isScanning) {
        html5QrcodeScanner.stop().then(() => {
            isScanning = false;
            processScannedCode(decodedText);
        }).catch(err => {
            console.error('Scanner stop failed:', err);
            processScannedCode(decodedText);
        });
    } else {
        processScannedCode(decodedText);
    }
}

function onScanFailure(error) {
    // Игнорируем обычные ошибки сканирования (когда код не найден)
    if (!error.includes('No MultiFormat Readers')) {
        console.warn('Scan error:', error);
    }
}

function processScannedCode(code) {
    try {
        const data = JSON.parse(code);
        
        if (data.type === 'powerbank_station' && data.stationId) {
            redirectToStation(data.stationId);
        } else {
            showError('Неверный QR-код станции');
            restartScanner();
        }
    } catch (e) {
        // Если это не JSON, пробуем обработать как простой код станции
        if (isValidStationCode(code)) {
            redirectToStation(code);
        } else {
            showError('Неверный формат QR-кода');
            restartScanner();
        }
    }
}

function isValidStationCode(code) {
    // Проверяем, что код соответствует ожидаемому формату
    return /^[A-Z0-9_]{3,20}$/.test(code);
}

async function redirectToStation(stationId) {
    try {
        // Проверяем существование станции
        const response = await api.getStation(stationId);
        const station = response.data;
        
        // Сохраняем данные станции для перехода
        sessionStorage.setItem('selectedStation', JSON.stringify({
            _id: station._id,
            stationId: station.stationId,
            name: station.name,
            availableCount: station.availableCount,
            pricePerHour: station.pricePerHour,
            depositAmount: station.depositAmount,
            address: station.location.address,
            imageUrl: station.imageUrl
        }));
        
        // Переходим на карту
        window.location.href = 'map.html';
        
    } catch (error) {
        showError('Станция не найдена: ' + stationId);
        restartScanner();
    }
}

function restartScanner() {
    if (!isScanning) {
        initScanner();
    }
}

function enableManualInput() {
    const manualInput = document.querySelector('.manual-input');
    if (manualInput) {
        manualInput.style.display = 'block';
    }
}

function setupEventListeners() {
    // Ручной ввод кода
    const manualSubmit = document.getElementById('manualSubmit');
    const stationCodeInput = document.getElementById('stationCode');
    
    if (manualSubmit && stationCodeInput) {
        manualSubmit.addEventListener('click', () => {
            const code = stationCodeInput.value.trim();
            if (code && isValidStationCode(code)) {
                processScannedCode(code);
            } else {
                showError('Введите корректный код станции');
            }
        });
        
        stationCodeInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                manualSubmit.click();
            }
        });
    }
    
    // Остановка сканера при уходе со страницы
    window.addEventListener('beforeunload', () => {
        if (isScanning && html5QrcodeScanner) {
            html5QrcodeScanner.stop().catch(console.error);
        }
    });
}

// Стили для сканера
const scannerStyles = `
.scanner-page {
    padding: 2rem 0;
    text-align: center;
}

.scanner-description {
    color: var(--gray-800);
    margin-bottom: 2rem;
    font-size: 1.1rem;
}

.scanner-container {
    position: relative;
    width: 100%;
    max-width: 400px;
    margin: 0 auto 2rem;
    border-radius: var(--border-radius);
    overflow: hidden;
    box-shadow: var(--shadow);
}

#qr-reader {
    width: 100% !important;
}

#qr-reader__dashboard {
    padding: 1rem;
    background: var(--gray-100);
}

#qr-reader__camera_selection {
    width: 100%;
    margin-bottom: 1rem;
}

.manual-input {
    margin: 2rem 0;
    padding: 2rem;
    background: var(--gray-100);
    border-radius: var(--border-radius);
}

.input-group {
    display: flex;
    gap: 1rem;
    margin-top: 1rem;
}

.input-group input {
    flex: 1;
    padding: 0.75rem;
    border: 2px solid var(--gray-300);
    border-radius: var(--border-radius);
    font-size: 1rem;
}

.scanner-help {
    text-align: left;
    max-width: 500px;
    margin: 0 auto;
    padding: 1.5rem;
    background: var(--gray-100);
    border-radius: var(--border-radius);
}

.scanner-help h4 {
    margin-bottom: 1rem;
    color: var(--accent-color);
}

.scanner-help ul {
    list-style: none;
    padding: 0;
}

.scanner-help li {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--gray-300);
}

.scanner-help li:last-child {
    border-bottom: none;
}

.scanner-help li:before {
    content: '•';
    color: var(--accent-color);
    font-weight: bold;
    display: inline-block;
    width: 1em;
    margin-right: 0.5em;
}

@media (max-width: 768px) {
    .input-group {
        flex-direction: column;
    }
    
    .scanner-container {
        margin: 0 auto 1rem;
    }
}
`;

const styleSheet = document.createElement('style');
styleSheet.textContent = scannerStyles;
document.head.appendChild(styleSheet);