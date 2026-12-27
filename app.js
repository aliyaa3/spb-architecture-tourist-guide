// 1. Инициализация карты Центрального района СПб
const map = L.map('map').setView([59.9365, 30.3350], 14);
// Подключаем бесплатный слой OpenStreetMap без API-ключей
const osmUrl = 'https://' + '{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
L.tileLayer(osmUrl, {
 attribution: '&copy; OpenStreetMap contributors',
 maxZoom: 19
}).addTo(map);
let allPlaces = [];
const markersLayer = L.layerGroup().addTo(map);
const routeLayer = L.layerGroup().addTo(map);
// 2. Загрузка базы объектов places.json
async function loadPlaces() {
 try {
 const response = await fetch('places.json');
 if (!response.ok) throw new Error(`HTTP ${response.status}`);
 allPlaces = await response.json();
 renderAllMarkers(allPlaces);
 } catch (error) {
 document.getElementById('route-output').innerHTML = `
 <div style="color: #dc2626; background: #fef2f2; padding: 12px; border-radius: 8px;">
 <b>Ошибка чтения places.json:</b> ${error.message}
 </div>
 `;
 }
}
// Отрисовка всех 51 точек в режиме обзора (в терракотовой палитре)
function renderAllMarkers(placesList) {
    markersLayer.clearLayers();
    routeLayer.clearLayers();

    const dotIcon = L.divIcon({
        className: 'custom-dot-marker',
        iconSize: [14, 14],
        iconAnchor: [7, 7]
    });

    placesList.forEach(place => {
        const marker = L.marker([place.lat, place.lng], { icon: dotIcon })
            .bindPopup(createPopupHtml(place), { maxWidth: 280 });
        markersLayer.addLayer(marker);
    });
}

function createPopupHtml(place, stepNumber = null) {
    const tagsHtml = place.tags.map(t => `<span class="tag-badge">#${t}</span>`).join('');
    const titlePrefix = stepNumber ? `Остановка №${stepNumber}: ` : `${place.id}. `;
    return `
        <div class="popup-title">${titlePrefix}${place.name}</div>
        <div class="popup-address">${place.address} • ~${place.visit_minutes} мин. • <i>${place.atmosphere}</i></div>
        <div class="popup-tags">${tagsHtml}</div>
        <div class="popup-facts">${place.facts}</div>
    `;
}

// 3. NLP-анализатор пользовательского запроса
function parseUserQuery(query) {
 const q = query.toLowerCase();
 // Извлечение времени прогулки (в минутах)
 let targetMinutes = 90;
 if (q.includes('полчаса') || q.includes('пол часа')) {
 targetMinutes = 30;
 } else if (q.includes('полтора') || q.includes('1,5') || q.includes('1.5')) {
 targetMinutes = 90;
 } else if (q.includes('пару часов') || q.includes('два часа')) {
 targetMinutes = 120;
 } else {
 const hourMatch = q.match(/(\d+(?:[.,]\d+)?)\s*(?:час|ч\b)/);
 const minMatch = q.match(/(\d+)\s*(?:мин)/);
 if (hourMatch) {
 targetMinutes = Math.round(parseFloat(hourMatch[1].replace(',', '.')) * 60);
 } else if (minMatch) {
 targetMinutes = parseInt(minMatch[1], 10);
 }
 }
 targetMinutes = Math.max(30, Math.min(240, targetMinutes));
 // Определение темпа ходьбы (км/ч)
 let speedKmh = 4.5;
 let paceLabel = 'средний';
 if (q.includes('спокойн') || q.includes('медлен') || q.includes('не спеша') || q.includes('размерен')) {
 speedKmh = 3.5;
 paceLabel = 'спокойный';
 } else if (q.includes('быстр') || q.includes('бодр') || q.includes('активн')) {
 speedKmh = 5.5;
 paceLabel = 'бодрый';
 }
// Определение стиля речи гида (переключатель или ключевые слова в тексте)
const styleSelect = document.getElementById('guide-style');
let guideStyle = styleSelect ? styleSelect.value : 'friendly';
if (q.includes('академич') || q.includes('научн') || q.includes('строг') || q.includes('лекц')) {
    guideStyle = 'academic';
} else if (q.includes('мрачн') || q.includes('мистик') || q.includes('готич') || q.includes('достоевск')) {
    guideStyle = 'gloomy';
} else if (q.includes('урбанист') || q.includes('городск') || q.includes('средов')) {
    guideStyle = 'urban';
}

 // Определение запроса на еду/кафе и лимита заведений
 const foodWords = ['кофе', 'кафе', 'ресторан', 'поест', 'перекус', 'пышк', 'десерт', 'вкусн', 'бар',
'обед', 'завтрак', 'ужин'];
 const wantsFood = foodWords.some(w => q.includes(w));
 let maxFoodStops = 0;
 if (wantsFood) {
 if (q.includes('несколько кафе') || q.includes('гастро') || q.includes('барный') || q.includes('два раза')) {
maxFoodStops = 3;
 } else {
 maxFoodStops = 1; // По умолчанию добавляем ровно одно заведение
 }
 }
 // Словарь тематических соответствий
 const intentDictionary = [
 { words: ['модерн', 'витраж', 'северн'], tags: ['модерн'], weight: 6 },
 { words: ['конструктив', 'авангард', 'советск', 'коммун'], tags: ['конструктивизм'], weight: 6 },
 { words: ['двор', 'колодц', 'подворот', 'скрыт'], tags: ['дворы'], weight: 6 },
 { words: ['парадн', 'лестниц', 'камин', 'ромашк', 'ротонд'], tags: ['парадные'], weight: 6 },
 { words: ['истор', 'дворц', 'цар', 'импер', 'собор'], tags: ['история'], weight: 4 },
 { words: ['литератур', 'пушкин', 'бродск', 'ахматов', 'книг', 'поэт', 'писател'], tags:['литература'], weight: 6 },
 { words: ['стрит', 'мозаик', 'арт', 'современ'], tags: ['стрит-арт'], weight: 6 },
 { words: ['набережн', 'нев', 'фонтанк', 'мойк', 'канал', 'мост', 'вод'], tags: ['набережные'],weight: 5 },
 { words: ['панорам', 'вид', 'смотров', 'высот'], tags: ['панорамы'], weight: 5 },
 { words: ['символ', 'главн', 'классик', 'турист', 'известн', 'достопримечательност', 'популярн'],tags: ['символ спб'], weight: 5 },
 { words: ['фото', 'красив', 'инстаграм', 'кадр'], tags: ['хорошие фото'], weight: 3 },
 { words: ['архитектур', 'здан', 'дом', 'стил'], tags: ['архитектура'], weight: 4 },
 { words: ['тих', 'уют', 'без толп', 'уедин'], atmosphere: 'тихо', weight: 4 },
 { words: ['андеграунд', 'неформал', 'мистик', 'рок'], atmosphere: 'андеграунд', weight: 5 },
 { words: ['парадн', 'роскош', 'торжествен'], atmosphere: 'парадно', weight: 4 }
 ];
 const matchedTags = new Set();
 const matchedAtmospheres = new Set();
 intentDictionary.forEach(rule => {
 if (rule.words.some(w => q.includes(w))) {
 if (rule.tags) rule.tags.forEach(t => matchedTags.add(t));
 if (rule.atmosphere) matchedAtmospheres.add(rule.atmosphere);
 }
 });
 return {
 rawQuery: query,
 targetMinutes,
 speedKmh,
 paceLabel,
 guideStyle,
 wantsFood,
 maxFoodStops,
 matchedTags: Array.from(matchedTags),
 matchedAtmospheres: Array.from(matchedAtmospheres)
 };
}

// Расчёт расстояния по прямой (формула гаверсинусов, в км)
function getDistanceKm(lat1, lon1, lat2, lon2) {
 const R = 6371;
 const dLat = (lat2 - lat1) * Math.PI / 180;
 const dLon = (lon2 - lon1) * Math.PI / 180;
 const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
 Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
 Math.sin(dLon / 2) * Math.sin(dLon / 2);
 return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
// Проверка, является ли объект кафе/рестораном/баром
function isFoodPlace(place) {
 const lowerName = place.name.toLowerCase();
 return place.atmosphere === 'вкусно' ||
 lowerName.includes('кафе') ||
 lowerName.includes('ресторан') ||
 lowerName.includes('кофейня') ||
 lowerName.includes('бар ') ||
 lowerName.includes('пышечная');
}

// Определение направления движения по сторонам света (азимут)
function getCardinalDirection(lat1, lon1, lat2, lon2) {
    const dLat = lat2 - lat1;
    const dLon = (lon2 - lon1) * Math.cos(lat1 * Math.PI / 180);
    const angle = Math.atan2(dLon, dLat) * 180 / Math.PI;
    if (angle >= -22.5 && angle < 22.5) return 'на север';
    if (angle >= 22.5 && angle < 67.5) return 'на северо-восток';
    if (angle >= 67.5 && angle < 112.5) return 'на восток';
    if (angle >= 112.5 && angle < 157.5) return 'на юго-восток';
    if (angle >= 157.5 || angle < -157.5) return 'на юг';
    if (angle >= -157.5 && angle < -112.5) return 'на юго-запад';
    if (angle >= -112.5 && angle < -67.5) return 'на запад';
    return 'на северо-запад';
}


// 4. Алгоритм отбора и оптимизации маршрута без зигзагов и превышения времени
function buildOptimalRoute(parsed) {
 const scoredPlaces = allPlaces.map(place => {
 let score = 0;
 place.tags.forEach(tag => {
 if (parsed.matchedTags.includes(tag)) score += 5;
 });
 if (parsed.matchedAtmospheres.includes(place.atmosphere)) {
 score += 5;
 }
 const queryWords = parsed.rawQuery.toLowerCase().split(/\s+/).filter(w => w.length > 4);
 queryWords.forEach(word => {
 const stem = word.slice(0, -1);
 if (place.name.toLowerCase().includes(stem)) score += 7;
 if (place.facts.toLowerCase().includes(stem)) score += 2;
 });
 if (parsed.matchedTags.length === 0 && parsed.matchedAtmospheres.length === 0) {
 if (place.tags.includes('символ спб') || place.tags.includes('архитектура')) score += 4;
 }
 // Небольшая случайность для разнообразия при повторных запусках
 score += Math.random() * 1.2;
 return { ...place, score, isFood: isFoodPlace(place) };
 });
 // Разделяем обычные объекты и заведения питания
 const sightCandidates = scoredPlaces
 .filter(p => !p.isFood)
 .sort((a, b) => b.score - a.score)
 .slice(0, 14);
 const foodCandidates = parsed.wantsFood
 ? scoredPlaces.filter(p => p.isFood).sort((a, b) => b.score - a.score).slice(0, 6)
 : [];
 const pool = [...sightCandidates, ...foodCandidates];
 if (pool.length === 0) return [];
 // Выбираем стартовую точку (не кафе, если есть архитектурные объекты, и чтобы влезала по времени)
 let startIdx = pool.findIndex(p => !p.isFood && p.visit_minutes <= parsed.targetMinutes * 0.6);
 if (startIdx === -1) startIdx = 0;
 const selected = [pool[startIdx]];
 const remaining = pool.filter((_, idx) => idx !== startIdx);
 let foodCount = selected[0].isFood ? 1 : 0;
 let totalMinutes = selected[0].visit_minutes;
 const walkFactor = 1.45; // Реалистичный коэффициент извилистости улиц и мостов
 // Строго геометрический алгоритм ближайшего соседа (исключает зигзаги)
 while (remaining.length > 0 && selected.length < 7) {
 const lastPlace = selected[selected.length - 1];
 let bestIdx = -1;
 let minDistance = Infinity;
 for (let i = 0; i < remaining.length; i++) {
 const candidate = remaining[i];
 // Соблюдаем лимит на количество кафе/ресторанов
 if (candidate.isFood && foodCount >= parsed.maxFoodStops) {
 continue;
 }
 const distKm = getDistanceKm(lastPlace.lat, lastPlace.lng, candidate.lat, candidate.lng) *walkFactor;
 const walkMins = Math.max(3, Math.round((distKm / parsed.speedKmh) * 60));
 const projectedTotal = totalMinutes + walkMins + candidate.visit_minutes;
 // Оставляем запас 5% до жёсткого лимита времени
 if (projectedTotal <= parsed.targetMinutes * 0.95) {
 if (distKm < minDistance) {
 minDistance = distKm;
 bestIdx = i;
 }
 }
 }
 if (bestIdx === -1) break;
 const nextPlace = remaining.splice(bestIdx, 1)[0];
 const walkMins = Math.max(3, Math.round((minDistance / parsed.speedKmh) * 60));
 nextPlace.walkFromPrevKm = minDistance;
 nextPlace.walkFromPrevMins = walkMins;
 if (nextPlace.isFood) foodCount++;
 totalMinutes += walkMins + nextPlace.visit_minutes;
 selected.push(nextPlace);
 }
 return selected;
}

// 5. Получение реального пешеходного трека по улицам через OSRM
async function fetchWalkingGeometry(routePlaces) {
 if (routePlaces.length < 2) return null;
 const coordsString = routePlaces.map(p => `${p.lng},${p.lat}`).join(';');
 const osrmUrl = 'https://' + `routing.openstreetmap.de/routed-foot/route/v1/foot/${coordsString}?overview=full&geometries=geojson`;
 try {
 const response = await fetch(osrmUrl);
 if (!response.ok) throw new Error('OSRM недоступен');
 const data = await response.json();
 if (data.routes && data.routes.length > 0) {
 const latLngs = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
 const realDistanceKm = data.routes[0].distance / 1000;
 return { latLngs, realDistanceKm };
 }
 } catch (e) {
 console.warn('Используем упрощённую линию маршрута:', e.message);
 }
 return null;
}

// 6. Стилистический генератор связного текста экскурсии (без выдумывания фактов)
function generateCohesiveGuideHtml(routePlaces, parsed, realDistanceKm) {
    const totalVisitMins = routePlaces.reduce((sum, p) => sum + p.visit_minutes, 0);
    const totalDistanceKm = realDistanceKm || routePlaces.reduce((sum, p) => sum + (p.walkFromPrevKm || 0), 0);
    const totalWalkMins = Math.round((totalDistanceKm / parsed.speedKmh) * 60);
    const totalTripMins = totalVisitMins + totalWalkMins;

    const themesText = parsed.matchedTags.length > 0
        ? `по темам: ${parsed.matchedTags.map(t => `#${t}`).join(', ')}`
        : 'по знаковым архитектурным и средовым объектам Центрального района';

    const firstStop = routePlaces[0];
    const lastStop = routePlaces[routePlaces.length - 1];

    const styleProfiles = {
        friendly: {
            label: 'Дружеский',
            intro: `Привет! Начинаем нашу авторскую прогулку ${themesText}. Мы стартуем у точки «${firstStop.name}» (${firstStop.address}) и пройдём удобным пешим маршрутом без лишних возвратов.`,
            foodBridge: (dir) => `Двигаемся ${dir}: самое время сделать уютную паузу, перевести дух и заглянуть в атмосферное заведение.`,
            bridges: [
                (dir, prev, next) => `От «${prev.name}» сворачиваем ${dir} и идём вдоль кварталов исторического центра к следующей точке.`,
                (dir, prev, next) => `Продолжаем прогулку ${dir}: впереди объект «${next.name}», который раскроет район с нового ракурса.`,
                (dir, prev, next) => `Продвигаемся ${dir}, обращая внимание на смену фасадов, ритм окон и детали петербургской среды.`,
                (dir, prev, next) => `Не сбавляя темпа, держим курс ${dir} — через несколько минут перед нами откроется «${next.name}».`
            ],
            outro: `Наша прогулка завершается у объекта «${lastStop.name}». Весь путь и осмотр заняли около ${totalTripMins} минут. Можете поменять запрос или стиль рассказа выше, чтобы открыть другие маршруты!`
        },
        academic: {
            label: 'Академический',
            intro: `Представляем тематический краеведческий маршрут ${themesText}. Исследование городской застройки начинается от объекта «${firstStop.name}» (${firstStop.address}) и выстроено по принципу пространственной непрерывности.`,
            foodBridge: (dir) => `Переход ${dir} предусматривает остановку в исторически или культурно значимом заведении общественного питания для отдыха участников.`,
            bridges: [
                (dir, prev, next) => `От памятника «${prev.name}» маршрут следует ${dir}, демонстрируя эволюцию градостроительной среды Центрального района.`,
                (dir, prev, next) => `Продвигаясь ${dir}, мы переходим к следующему объекту наблюдения — «${next.name}» (${next.address}).`,
                (dir, prev, next) => `Дальнейшее движение ${dir} позволяет проследить стилистический контраст между соседними историческими участками.`,
                (dir, prev, next) => `Следуя ${dir} по сетке кварталов, фиксируем переход к объекту «${next.name}».`
            ],
            outro: `Маршрут завершён на точке «${lastStop.name}». Расчётная продолжительность полевого осмотра и пешеходных переходов составила ${totalTripMins} минут.`
        },
        urban: {
            label: 'Урбанистический',
            intro: `Запускаем средовое исследование района ${themesText}. Стартовая точка — «${firstStop.name}». Посмотрим, как устроены пешеходные связи, дворы, фасады и сценарии использования пространства.`,
            foodBridge: (dir) => `Смещаемся ${dir} в сторону локальной точки притяжения: посмотрим, как гастрономическая функция оживляет первый этаж исторической застройки.`,
            bridges: [
                (dir, prev, next) => `От «${prev.name}» двигаемся ${dir}, оценивая проницаемость квартала, ширину тротуаров и масштаб застройки.`,
                (dir, prev, next) => `Переходим ${dir} к точке «${next.name}» — здесь хорошо видно, как исторический каркас адаптируется под современные городские сценарии.`,
                (dir, prev, next) => `Держим путь ${dir}: обратите внимание на переход от парадного уличного фронта к камерным внутриквартальным пространствам.`,
                (dir, prev, next) => `Продолжаем трек ${dir} в направлении объекта «${next.name}», связывающего соседние пешеходные потоки.`
            ],
            outro: `Финишная точка трека — «${lastStop.name}». Итоговая дистанция составила ${totalDistanceKm.toFixed(1)} км (${totalTripMins} минут с учётом изучения среды).`
        },
        gloomy: {
            label: 'Петербургский мистический',
            intro: `Добро пожаловать в тенистый, непарадный и полный загадок Петербург (${themesText}). Наш путь начинается у места «${firstStop.name}», где за строгими фасадами скрываются городские легенды.`,
            foodBridge: (dir) => `Сворачиваем ${dir} из холодных переулков: пора согреться и перевести дух в месте с собственным петербургским характером.`,
            bridges: [
                (dir, prev, next) => `Оставляя позади «${prev.name}», уходим ${dir} вглубь старых кварталов, хранящих память прошлых столетий.`,
                (dir, prev, next) => `Шагаем ${dir} вдоль каменных стен и подворотен к следующей остановке — «${next.name}».`,
                (dir, prev, next) => `Наш маршрут тянется ${dir}: здесь особенно остро чувствуется контраст между имперским блеском и скрытой жизнью домов.`,
                (dir, prev, next) => `Двигаясь ${dir}, приближаемся к адресу ${next.address}, где нас ждёт «${next.name}».`
            ],
            outro: `Наше путешествие по петербургским лабиринтам обрывается у точки «${lastStop.name}». Прошло около ${totalTripMins} минут — самое время осмотреться вокруг.`
        }
    };

    const profile = styleProfiles[parsed.guideStyle] || styleProfiles.friendly;

    let html = `
        <div class="route-summary">
            <div class="route-summary-title">Пеший маршрут построен (${routePlaces.length} остановок)</div>
            <div class="route-metrics">
                <span>⏱ ~${totalTripMins} мин. (лимит: ${parsed.targetMinutes} мин.)</span>
                <span>🚶 ${totalDistanceKm.toFixed(1)} км (${parsed.paceLabel})</span>
                <span>🎙 ${profile.label} стиль</span>
            </div>
        </div>
        <div class="guide-intro">${profile.intro}</div>
    `;

    routePlaces.forEach((place, index) => {
        if (index > 0) {
            const prevPlace = routePlaces[index - 1];
            const stepMins = place.walkFromPrevMins || 5;
            const stepMeters = Math.round((place.walkFromPrevKm || 0.4) * 1000);
            const direction = getCardinalDirection(prevPlace.lat, prevPlace.lng, place.lat, place.lng);

            const bridgeText = place.isFood
                ? profile.foodBridge(direction)
                : profile.bridges[(index - 1) % profile.bridges.length](direction, prevPlace, place);

            html += `
                <div class="transition-step">
                    <span>↓ <b>Переход (~${stepMeters} м, ${stepMins} мин. пешком):</b> ${bridgeText}</span>
                </div>
            `;
        }

        html += `
            <div class="stop-card">
                <div class="stop-header">
                    <span class="stop-number">${index + 1}</span>
                    <span class="stop-title">${place.name}</span>
                </div>
                <div class="stop-meta">${place.address} • осмотр ~${place.visit_minutes} мин. • ${place.atmosphere}</div>
                <div class="stop-text">${place.facts}</div>
            </div>
        `;
    });

    html += `<div class="guide-outro">${profile.outro}</div>`;

    return html;
}

// Запрос к нейросети Hugging Face для генерации связного текста экскурсии
async function fetchAiGuideText(routePlaces, parsed, totalTripMins, totalDistanceKm) {
    const token = localStorage.getItem('hf_api_token');
    if (!token) return null;

    const styleDescriptions = {
        friendly: 'дружеский, живой и тёплый тон современного петербургского экскурсовода',
        academic: 'строгий академический, искусствоведческий и краеведческий стиль',
        urban: 'современный урбанистический анализ городской среды, пешеходных потоков и сценариев',
        gloomy: 'атмосферный петербургский мистический стиль в духе легенд и произведений Достоевского'
    };

    const stylePrompt = styleDescriptions[parsed.guideStyle] || styleDescriptions.friendly;

    const placesPayload = routePlaces.map((p, i) => ({
        step: i + 1,
        name: p.name,
        address: p.address,
        visit_minutes: p.visit_minutes,
        walk_from_prev_mins: p.walkFromPrevMins || 0,
        facts: p.facts
    }));

    const systemPrompt = `Ты — профессиональный гид по Санкт-Петербургу. Твоя задача — составить связный текст пешей экскурсии по переданному списку точек.
СТРОГИЕ ПРАВИЛА:
1. Используй ТОЛЬКО исторические и архитектурные факты из поля "facts" переданного JSON. Категорически запрещено выдумывать даты, имена архитекторов и события, которых нет в данных.
2. Выдерживай стиль: ${stylePrompt}.
3. Между точками обязательно пиши логические связки-переходы (указывая время ходьбы из walk_from_prev_mins), чтобы рассказ читался как единая прогулка.
4. Оформи ответ аккуратным HTML с использованием тегов <h4> для названий остановок и <p> для текста (без markdown-звёздочек ** и без тегов html/body).`;

    const userMessage = `Запрос пользователя: "${parsed.rawQuery}". Общее время: ~${totalTripMins} мин., дистанция: ${totalDistanceKm.toFixed(1)} км.\nСписок остановок:\n${JSON.stringify(placesPayload, null, 2)}`;

    const hfUrl = ['https://models', 'inference', 'ai', 'azure', 'com'].join('.') + '/chat/completions';

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);

        const response = await fetch(hfUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userMessage }
                ],
                temperature: 0.4,
                max_tokens: 1500
            }),
            signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
            throw new Error(`Ошибка API (${response.status})`);
        }

        const data = await response.json();
        const aiHtml = data.choices?.[0]?.message?.content;
        if (!aiHtml) return null;

        return `
            <div class="route-summary">
                <div class="route-summary-title">✨ ИИ-маршрут построен (${routePlaces.length} остановок)</div>
                <div class="route-metrics">
                    <span>⏱ ~${totalTripMins} мин. (лимит: ${parsed.targetMinutes} мин.)</span>
                    <span>🚶 ${totalDistanceKm.toFixed(1)} км (${parsed.paceLabel})</span>
                </div>
            </div>
            <div class="stop-card">${aiHtml.replace(/```html|```/g, '')}</div>
        `;
    } catch (err) {
        console.warn('Переключаемся на локальный генератор:', err.message);
        return null;
    }
}


// 7. Обработка нажатия на кнопку «Построить маршрут»
document.getElementById('generate-btn').addEventListener('click', async () => {
 const query = document.getElementById('user-prompt').value.trim();
 if (!query) {
 alert('Пожалуйста, напишите, что вам интересно и сколько у вас времени.');
 return;
 }
 const btn = document.getElementById('generate-btn');
 btn.disabled = true;
 btn.textContent = 'Строим маршрут...';
 const parsed = parseUserQuery(query);
 let routePlaces = buildOptimalRoute(parsed);
 if (routePlaces.length === 0) {
 document.getElementById('route-output').innerHTML = '<div class="placeholder-text">Не удалось подобрать точки под запрос. Попробуйте изменить формулировку.</div>';
 btn.disabled = false;
 btn.textContent = 'Построить маршрут';
 return;
 }
 // Получаем реальный трек по улицам от OSRM
 let osrmResult = await fetchWalkingGeometry(routePlaces);
 // Контроль жёсткого лимита времени после расчёта реального километража OSRM (+15% допуск по ТЗ)
 while (osrmResult && routePlaces.length > 2) {
 const visitMins = routePlaces.reduce((s, p) => s + p.visit_minutes, 0);
 const walkMins = Math.round((osrmResult.realDistanceKm / parsed.speedKmh) * 60);
 if (visitMins + walkMins <= parsed.targetMinutes * 1.12) {
 break;
 }
 // Если реальный путь оказался длиннее лимита, убираем последнюю точку и пересчитываем
 routePlaces.pop();
 osrmResult = await fetchWalkingGeometry(routePlaces);
 }
 markersLayer.clearLayers();
 routeLayer.clearLayers();
 routePlaces.forEach((place, idx) => {
 const numberIcon = L.divIcon({
 className: 'custom-num-marker',
 html: `${idx + 1}`,
 iconSize: [28, 28],
 iconAnchor: [14, 14]
 });
 const marker = L.marker([place.lat, place.lng], { icon: numberIcon })
 .bindPopup(createPopupHtml(place, idx + 1), { maxWidth: 280 });
 markersLayer.addLayer(marker);
 });

 const lineCoords = osrmResult ? osrmResult.latLngs : routePlaces.map(p => [p.lat, p.lng]);
     const polyline = L.polyline(lineCoords, {
        color: '#B34627',
        weight: 5,
        opacity: 0.85,
        lineJoin: 'round'
    }).addTo(routeLayer);

    map.fitBounds(polyline.getBounds(), { padding: [40, 40] });

    const totalVisitMins = routePlaces.reduce((sum, p) => sum + p.visit_minutes, 0);
    const totalDistanceKm = (osrmResult && osrmResult.realDistanceKm) ? osrmResult.realDistanceKm : routePlaces.reduce((sum, p) => sum + (p.walkFromPrevKm || 0), 0);
    const totalTripMins = totalVisitMins + Math.round((totalDistanceKm / parsed.speedKmh) * 60);

    let guideHtml = await fetchAiGuideText(routePlaces, parsed, totalTripMins, totalDistanceKm);
    if (!guideHtml) {
        guideHtml = generateCohesiveGuideHtml(routePlaces, parsed, totalDistanceKm);
    }
 document.getElementById('route-output').innerHTML = guideHtml;
 btn.disabled = false;
 btn.textContent = 'Построить маршрут';
});
// Кнопка сброса к показу всех 51 точек
document.getElementById('reset-btn').addEventListener('click', () => {
 renderAllMarkers(allPlaces);
 map.setView([59.9365, 30.3350], 14);
 document.getElementById('route-output').innerHTML = `
 <div class="placeholder-text">
 На карте отмечены все <b>51 объект</b> базы Центрального района. Нажмите на любую булавку для справки или введите запрос выше.
 </div>
 `;
});
// Клик по быстрым кнопкам-подсказкам
document.querySelectorAll('.chip').forEach(chip => {
 chip.addEventListener('click', () => {
 document.getElementById('user-prompt').value = chip.dataset.text;
 document.getElementById('generate-btn').click();
 });
});
// Старт приложения
loadPlaces();

// Подставляем сохранённый токен при загрузке страницы
const savedToken = localStorage.getItem('hf_api_token');
if (savedToken && document.getElementById('hf-token')) {
    document.getElementById('hf-token').value = savedToken;
    const st = document.getElementById('token-status');
    if (st) {
        st.textContent = '✅ Ключ загружен из браузера';
        st.style.color = '#15803d';
    }
}
