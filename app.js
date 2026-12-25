// 1. Инициализация карты с центром в районе Невского проспекта
const map = L.map('map').setView([59.9365, 30.3350], 14);

// Подключаем светлую минималистичную карту OpenStreetMap (CartoDB Positron)
L.tileLayer('https://{s}about:sanitized{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    subdomains: 'abcd',
    maxZoom: 19
}).addTo(map);

// Хранилище всех точек и слой для маркеров
let allPlaces = [];
const markersLayer = L.layerGroup().addTo(map);

// 2. Загрузка базы данных places.json
async function loadPlaces() {
    try {
        const response = await fetch('places.json');
        if (!response.ok) {
            throw new Error(`Ошибка загрузки файла: ${response.status}`);
        }
        allPlaces = await response.json();
        console.log(`Успешно загружено объектов: ${allPlaces.length}`);
        renderMarkers(allPlaces);
    } catch (error) {
        console.error('Не удалось загрузить places.json:', error);
        document.getElementById('route-output').innerHTML = `
            <div style="color: #dc2626; background: #fef2f2; padding: 12px; border-radius: 8px;">
                <b>Ошибка чтения places.json!</b><br>
                Проверьте, что в файле нет лишних или пропущенных запятых, и что сайт открыт через сервер (GitHub Pages или Live Server).
            </div>
        `;
    }
}

// 3. Отрисовка маркеров на карте
function renderMarkers(placesList) {
    markersLayer.clearLayers();

    placesList.forEach(place => {
        const tagsHtml = place.tags
            .map(tag => `<span class="tag-badge">#${tag}</span>`)
            .join('');

        const popupContent = `
            <div class="popup-title">${place.id}. ${place.name}</div>
            <div class="popup-address">${place.address} • ~${place.visit_minutes} мин. • <i>${place.atmosphere}</i></div>
            <div class="popup-tags">${tagsHtml}</div>
            <div class="popup-facts">${place.facts}</div>
        `;

        const marker = L.marker([place.lat, place.lng])
            .bindPopup(popupContent, { maxWidth: 280 });
        
        markersLayer.addLayer(marker);
    });
}

// Кнопка сброса: показать все 51 точку
document.getElementById('reset-btn').addEventListener('click', () => {
    renderMarkers(allPlaces);
    map.setView([59.9365, 30.3350], 14);
});

// Запускаем загрузку при открытии страницы
loadPlaces();
