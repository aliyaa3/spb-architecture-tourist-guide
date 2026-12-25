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
// Отрисовка всех 51 точек в режиме обзора
function renderAllMarkers(placesList) {
 markersLayer.clearLayers();
 routeLayer.clearLayers();
 placesList.forEach(place => {
 const marker = L.marker([place.lat, place.lng])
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

// 6. Генератор связного текста экскурсии с логическими связками
function generateCohesiveGuideHtml(routePlaces, parsed, realDistanceKm) {
 const totalVisitMins = routePlaces.reduce((sum, p) => sum + p.visit_minutes, 0);
 const totalDistanceKm = realDistanceKm || routePlaces.reduce((sum, p) => sum + (p.walkFromPrevKm || 0),0);
 const totalWalkMins = Math.round((totalDistanceKm / parsed.speedKmh) * 60);
 const totalTripMins = totalVisitMins + totalWalkMins;
 const themesText = parsed.matchedTags.length > 0
? `по темам: ${parsed.matchedTags.map(t => `#${t}`).join(', ')}`
 : 'по знаковым архитектурным и средовым точкам Центрального района';
 const connectors = [
 'Отсюда направляемся дальше по кварталам исторического центра.',
 'Продолжаем прогулку: следующая точка раскроет район с нового ракурса.',
 'Переходим к следующей остановке, обращая внимание на смену архитектурного ритма.',
 'Двигаемся дальше по маршруту — впереди ещё одна характерная деталь петербургской среды.',
 'Не сбавляя темпа, отправляемся к следующему адресу нашей прогулки.'
 ];
 const firstStopName = routePlaces[0].name;
 const lastStopName = routePlaces[routePlaces.length - 1].name;
 let html = `
 <div class="route-summary">
 <div class="route-summary-title">Маршрут построен (${routePlaces.length} остановок)</div>
 <div class="route-metrics">
 <span>⏱ ~${totalTripMins} мин. (лимит: ${parsed.targetMinutes} мин.)</span>
 <span> ${totalDistanceKm.toFixed(1)} км (${parsed.paceLabel} темп)</span>
 </div>
 </div>
 <div class="guide-intro">
 Добро пожаловать на персональную прогулку ${themesText}. Мы стартуем у точки «${firstStopName}» и пройдём логичным пешим маршрутом без лишних кругов.
 </div>
 `;
 routePlaces.forEach((place, index) => {
 if (index > 0) {
 const stepMins = place.walkFromPrevMins || 5;
 const stepMeters = Math.round((place.walkFromPrevKm || 0.4) * 1000);
 const phrase = place.isFood
 ? 'Самое время сделать паузу, перевести дух и заглянуть в атмосферное заведение.'
 : connectors[(index - 1) % connectors.length];
 html += `
 <div class="transition-step">
 <span>↓ <b>Переход:</b> ~${stepMeters} м (${stepMins} мин. пешком). ${phrase}</span>
 </div>
 `;
 }
 html += `
 <div class="stop-card">
 <div class="stop-header">
 <span class="stop-number">${index + 1}</span>
 <span class="stop-title">${place.name}</span>
 </div>
 <div class="stop-meta">${place.address} • осмотр ~${place.visit_minutes} мин. • $ {place.atmosphere}</div>
 <div class="stop-text">${place.facts}</div>
 </div>
 `;
 });
 html += `
 <div class="guide-outro">
 Наша прогулка завершается у объекта «${lastStopName}». Общее время пути и осмотра составило около
${totalTripMins} минут. Вы можете изменить запрос выше, чтобы исследовать другие уголки района!
 </div>
 `;
 return html;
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
 color: '#2563eb',
 weight: 5,
 opacity: 0.85,
 lineJoin: 'round'
 }).addTo(routeLayer);
 map.fitBounds(polyline.getBounds(), { padding: [40, 40] });
 const guideHtml = generateCohesiveGuideHtml(routePlaces, parsed, osrmResult ? osrmResult.realDistanceKm : null);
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
