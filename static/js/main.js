/**
 * GLOBAL RADIO WEB APP - MAIN FRONTEND LOGIC
 */

document.addEventListener('DOMContentLoaded', () => {
  // ==========================================
  // APP STATE
  // ==========================================
  const state = {
    allStations: [],
    filteredStations: [],
    favorites: new Set(JSON.parse(localStorage.getItem('radio.favorites') || '[]')),
    lastPlayed: JSON.parse(localStorage.getItem('radio.lastPlayed') || 'null'),
    activeStation: null,
    isPlaying: false,
    viewMode: 'all', // 'all' | 'favorites'
    
    // Filter parameters
    searchQuery: '',
    selectedCountry: 'all',
    selectedTag: 'all',
    bitrateFilter: 'all', // 'all' | 'high' | 'mid' | 'low'
    sortMode: 'clicks',   // 'clicks' | 'votes' | 'name' | 'bitrate'
    
    // Sleep timer
    sleepTimerId: null,
    sleepCountdownInterval: null,
    sleepEndTime: null,
    
    // Modal search
    modalSelectedIndex: 0,
    modalResults: []
  };

  // ==========================================
  // DOM ELEMENTS
  // ==========================================
  const audio = document.getElementById('audioPlayer');
  
  // Header
  const logoLink = document.getElementById('logoLink');
  const openSearchBtn = document.getElementById('openSearchBtn');
  const favoritesTabBtn = document.getElementById('favoritesTabBtn');
  const favCountBadge = document.getElementById('favCountBadge');

  // Left Panel & Filter Panel
  const panelSearchInput = document.getElementById('panelSearchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');
  const toggleFilterPanelBtn = document.getElementById('toggleFilterPanelBtn');
  const activeFilterBadge = document.getElementById('activeFilterBadge');
  const filterPanel = document.getElementById('filterPanel');
  const bitrateSegmentedControl = document.getElementById('bitrateSegmentedControl');
  const countrySelect = document.getElementById('countrySelect');
  const sortSelect = document.getElementById('sortSelect');
  const popularTagsContainer = document.getElementById('popularTagsContainer');
  
  // Subbar & Grid
  const viewTitle = document.getElementById('viewTitle');
  const stationCountPill = document.getElementById('stationCountPill');
  const pillsContainer = document.getElementById('pillsContainer');
  const clearAllFiltersBtn = document.getElementById('clearAllFiltersBtn');
  const stationsGrid = document.getElementById('stationsGrid');
  const emptyState = document.getElementById('emptyState');
  const emptyResetBtn = document.getElementById('emptyResetBtn');

  // Map
  const mapCountText = document.getElementById('mapCountText');

  // Player Bar
  const playerFlag = document.getElementById('playerFlag');
  const playerStationName = document.getElementById('playerStationName');
  const playerSubtitle = document.getElementById('playerSubtitle');
  const playerCodecBadge = document.getElementById('playerCodecBadge');
  const playPauseBtn = document.getElementById('playPauseBtn');
  const playIcon = document.getElementById('playIcon');
  const pauseIcon = document.getElementById('pauseIcon');
  const bufferingSpinner = document.getElementById('bufferingSpinner');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const eqVisualizer = document.getElementById('eqVisualizer');
  const playerStatusText = document.getElementById('playerStatusText');
  const playerFavBtn = document.getElementById('playerFavBtn');
  const playerHeartIcon = document.getElementById('playerHeartIcon');
  const sleepTimerBtn = document.getElementById('sleepTimerBtn');
  const sleepBadge = document.getElementById('sleepBadge');
  const sleepMenu = document.getElementById('sleepMenu');
  const volumeSlider = document.getElementById('volumeSlider');
  const muteBtn = document.getElementById('muteBtn');
  const volumeIcon = document.getElementById('volumeIcon');

  // Modal Search
  const searchModal = document.getElementById('searchModal');
  const modalSearchInput = document.getElementById('modalSearchInput');
  const modalSearchResults = document.getElementById('modalSearchResults');

  // Toasts
  const toastContainer = document.getElementById('toastContainer');

  // ==========================================
  // INITIALIZE MAP (LEAFLET + MARKERCLUSTER)
  // ==========================================
  const map = L.map('map', {
    center: [20, 0],
    zoom: 2,
    zoomControl: false
  });

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 19,
    subdomains: 'abcd',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
  }).addTo(map);

  const markerClusterGroup = L.markerClusterGroup({
    showCoverageOnHover: false,
    maxClusterRadius: 40,
    spiderfyOnMaxZoom: true
  });
  map.addLayer(markerClusterGroup);

  const stationMarkerMap = new Map();

  // ==========================================
  // UTILITY FUNCTIONS
  // ==========================================
  function showToast(message, duration = 2500) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<i data-lucide="info" class="icon-sm"></i> <span>${escapeHtml(message)}</span>`;
    toastContainer.appendChild(toast);
    lucide.createIcons();

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 200ms ease';
      setTimeout(() => toast.remove(), 200);
    }, duration);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    })[m]);
  }

  function getCountryFlag(countryCode, countryName) {
    if (countryCode && countryCode.length === 2) {
      const codeUpper = countryCode.toUpperCase();
      const char1 = codeUpper.charCodeAt(0) - 65 + 0x1F1E6;
      const char2 = codeUpper.charCodeAt(1) - 65 + 0x1F1E6;
      return String.fromCodePoint(char1, char2);
    }
    return '📻';
  }

  function saveFavorites() {
    localStorage.setItem('radio.favorites', JSON.stringify(Array.from(state.favorites)));
    updateFavoritesBadge();
  }

  function updateFavoritesBadge() {
    favCountBadge.textContent = state.favorites.size;
  }

  function saveLastPlayed(station) {
    if (!station) return;
    localStorage.setItem('radio.lastPlayed', JSON.stringify(station));
  }

  // ==========================================
  // FETCH STATIONS FROM BACKEND
  // ==========================================
  async function fetchStations() {
    try {
      const response = await fetch('/api/stations');
      const data = await response.json();

      if (data.status === 'success' || data.status === 'warning') {
        state.allStations = data.stations || [];
        populateFilterControls();
        applyFilters();
        
        // Restore last played station info if present
        if (state.lastPlayed && state.lastPlayed.stationuuid) {
          const match = state.allStations.find(s => s.stationuuid === state.lastPlayed.stationuuid);
          if (match) {
            setStationInPlayer(match, false);
          } else {
            setStationInPlayer(state.lastPlayed, false);
          }
        }
      } else {
        showToast('Error loading stations: ' + (data.message || 'Unknown error'));
        renderEmptyState();
      }
    } catch (err) {
      console.error('Fetch error:', err);
      showToast('Network error fetching stations.');
      renderEmptyState();
    }
  }

  // ==========================================
  // POPULATE CLEAN FILTER CONTROLS
  // ==========================================
  function populateFilterControls() {
    const countryCounts = {};
    const tagCounts = {};

    state.allStations.forEach(s => {
      if (s.country) {
        countryCounts[s.country] = (countryCounts[s.country] || 0) + 1;
      }
      if (s.tags) {
        const rawTags = s.tags.split(',').map(t => t.trim().toLowerCase()).filter(t => t.length > 1);
        rawTags.forEach(t => {
          tagCounts[t] = (tagCounts[t] || 0) + 1;
        });
      }
    });

    // Populate Country Select Dropdown
    const sortedCountries = Object.entries(countryCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 35);

    countrySelect.innerHTML = `<option value="all">All Countries (${state.allStations.length})</option>` +
      sortedCountries.map(([c, count]) => {
        const sample = state.allStations.find(st => st.country === c);
        const flag = sample ? getCountryFlag(sample.countrycode, c) : '';
        return `<option value="${escapeHtml(c)}">${flag} ${escapeHtml(c)} (${count})</option>`;
      }).join('');

    // Popular Genres / Tags Chips
    const topTags = Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15);

    popularTagsContainer.innerHTML = topTags.map(([tag, count]) => {
      const isSel = state.selectedTag === tag ? 'selected' : '';
      return `
        <button class="genre-chip ${isSel}" data-tag="${escapeHtml(tag)}">
          #${escapeHtml(tag)}
        </button>
      `;
    }).join('');

    // Genre click events
    popularTagsContainer.querySelectorAll('.genre-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const tag = chip.dataset.tag;
        if (state.selectedTag === tag) {
          state.selectedTag = 'all';
          chip.classList.remove('selected');
        } else {
          state.selectedTag = tag;
          popularTagsContainer.querySelectorAll('.genre-chip').forEach(c => c.classList.remove('selected'));
          chip.classList.add('selected');
        }
        applyFilters();
      });
    });
  }

  // ==========================================
  // APPLY FILTERS & SORTING
  // ==========================================
  function applyFilters() {
    let result = [...state.allStations];

    // Favorites mode
    if (state.viewMode === 'favorites') {
      result = result.filter(s => state.favorites.has(s.stationuuid));
    }

    // Search Query
    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      result = result.filter(s => 
        s.name.toLowerCase().includes(q) ||
        (s.country && s.country.toLowerCase().includes(q)) ||
        (s.tags && s.tags.toLowerCase().includes(q))
      );
    }

    // Selected Country Dropdown
    if (state.selectedCountry !== 'all') {
      result = result.filter(s => s.country === state.selectedCountry);
    }

    // Selected Tag/Genre
    if (state.selectedTag !== 'all') {
      result = result.filter(s => {
        if (!s.tags) return false;
        const list = s.tags.toLowerCase().split(',').map(t => t.trim());
        return list.includes(state.selectedTag.toLowerCase());
      });
    }

    // Bitrate Segment
    if (state.bitrateFilter !== 'all') {
      result = result.filter(s => {
        const b = s.bitrate || 0;
        if (state.bitrateFilter === 'high') return b >= 192;
        if (state.bitrateFilter === 'mid') return b >= 128 && b < 192;
        if (state.bitrateFilter === 'low') return b < 128;
        return true;
      });
    }

    // Sorting
    result.sort((a, b) => {
      if (state.sortMode === 'clicks') return (b.clickcount || 0) - (a.clickcount || 0);
      if (state.sortMode === 'votes') return (b.votes || 0) - (a.votes || 0);
      if (state.sortMode === 'name') return a.name.localeCompare(b.name);
      if (state.sortMode === 'bitrate') return (b.bitrate || 0) - (a.bitrate || 0);
      return 0;
    });

    state.filteredStations = result;

    updateUI();
  }

  // ==========================================
  // UPDATE UI (GRID, MAP, BADGES, PILLS)
  // ==========================================
  function updateUI() {
    stationCountPill.textContent = `${state.filteredStations.length} station${state.filteredStations.length === 1 ? '' : 's'}`;
    viewTitle.textContent = state.viewMode === 'favorites' ? '♥ Favorite Stations' : 'All Stations';

    // Active filter count
    let activeFilterCount = 0;
    if (state.searchQuery) activeFilterCount++;
    if (state.selectedCountry !== 'all') activeFilterCount++;
    if (state.selectedTag !== 'all') activeFilterCount++;
    if (state.bitrateFilter !== 'all') activeFilterCount++;

    if (activeFilterCount > 0) {
      activeFilterBadge.textContent = activeFilterCount;
      activeFilterBadge.classList.remove('hidden');
      clearAllFiltersBtn.classList.remove('hidden');
    } else {
      activeFilterBadge.classList.add('hidden');
      clearAllFiltersBtn.classList.add('hidden');
    }

    renderActivePills();
    renderStationsGrid();
    renderMapMarkers();
  }

  function renderActivePills() {
    pillsContainer.innerHTML = '';

    if (state.searchQuery) {
      createPill(`Search: "${state.searchQuery}"`, () => {
        state.searchQuery = '';
        panelSearchInput.value = '';
        clearSearchBtn.classList.add('hidden');
        applyFilters();
      });
    }

    if (state.selectedCountry !== 'all') {
      createPill(`Country: ${state.selectedCountry}`, () => {
        state.selectedCountry = 'all';
        countrySelect.value = 'all';
        applyFilters();
      });
    }

    if (state.selectedTag !== 'all') {
      createPill(`#${state.selectedTag}`, () => {
        state.selectedTag = 'all';
        popularTagsContainer.querySelectorAll('.genre-chip').forEach(c => c.classList.remove('selected'));
        applyFilters();
      });
    }

    if (state.bitrateFilter !== 'all') {
      createPill(`Quality: ${state.bitrateFilter}`, () => {
        state.bitrateFilter = 'all';
        bitrateSegmentedControl.querySelectorAll('.segment-btn').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.bitrate === 'all');
        });
        applyFilters();
      });
    }
  }

  function createPill(text, onRemove) {
    const pill = document.createElement('div');
    pill.className = 'active-pill';
    pill.innerHTML = `
      <span>${escapeHtml(text)}</span>
      <button><i data-lucide="x" class="icon-xs"></i></button>
    `;
    pill.querySelector('button').addEventListener('click', onRemove);
    pillsContainer.appendChild(pill);
    lucide.createIcons();
  }

  // ==========================================
  // RENDER STATIONS GRID
  // ==========================================
  function renderStationsGrid() {
    if (state.filteredStations.length === 0) {
      stationsGrid.classList.add('hidden');
      emptyState.classList.remove('hidden');
      return;
    }

    stationsGrid.classList.remove('hidden');
    emptyState.classList.add('hidden');

    stationsGrid.innerHTML = state.filteredStations.map(station => {
      const isFav = state.favorites.has(station.stationuuid);
      const isPlayingCurrent = state.activeStation && state.activeStation.stationuuid === station.stationuuid;
      const flag = getCountryFlag(station.countrycode, station.country);
      
      const tagList = station.tags ? station.tags.split(',').map(t => t.trim()).filter(Boolean).slice(0, 2) : [];
      const tagsHtml = tagList.map(t => `<span class="tag-pill">#${escapeHtml(t)}</span>`).join('');
      const bitrateStr = station.bitrate > 0 ? `${station.bitrate}k` : (station.codec || 'Audio');

      return `
        <div class="station-card ${isPlayingCurrent ? 'active-playing' : ''}" data-uuid="${station.stationuuid}">
          <div class="card-top">
            <div class="flag-avatar">${flag}</div>
            <button class="fav-toggle-btn ${isFav ? 'is-fav' : ''}" data-uuid="${station.stationuuid}" title="Favorite">
              <i data-lucide="heart" class="icon-sm"></i>
            </button>
          </div>

          <div class="card-body">
            <div class="station-name" title="${escapeHtml(station.name)}">${escapeHtml(station.name)}</div>
            <div class="station-country">${escapeHtml(station.country || 'Global')}</div>
            <div class="card-tags">${tagsHtml}</div>
          </div>

          <div class="card-bottom">
            <span class="bitrate-badge">${escapeHtml(bitrateStr)}</span>
            <button class="card-play-btn" data-uuid="${station.stationuuid}" title="Play station">
              <i data-lucide="${isPlayingCurrent && state.isPlaying ? 'pause' : 'play'}" class="icon-xs"></i>
            </button>
          </div>
        </div>
      `;
    }).join('');

    lucide.createIcons();

    stationsGrid.querySelectorAll('.station-card').forEach(card => {
      const uuid = card.dataset.uuid;
      const station = state.allStations.find(s => s.stationuuid === uuid);

      card.addEventListener('click', (e) => {
        if (e.target.closest('.fav-toggle-btn')) return;
        if (station) playStation(station);
      });

      const favBtn = card.querySelector('.fav-toggle-btn');
      if (favBtn) {
        favBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleFavorite(uuid);
        });
      }
    });
  }

  // ==========================================
  // RENDER MAP MARKERS
  // ==========================================
  function renderMapMarkers() {
    markerClusterGroup.clearLayers();
    stationMarkerMap.clear();

    let plottedCount = 0;

    state.filteredStations.forEach(station => {
      const lat = parseFloat(station.geo_lat);
      const lng = parseFloat(station.geo_long);

      if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        plottedCount++;
        const flag = getCountryFlag(station.countrycode, station.country);

        const customIcon = L.divIcon({
          className: 'custom-map-marker',
          html: `<div style="font-size: 18px; cursor: pointer; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.2));">${flag}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        const marker = L.marker([lat, lng], { icon: customIcon });

        const popupContent = `
          <div class="map-popup-card">
            <div class="map-popup-title">${escapeHtml(station.name)}</div>
            <div class="map-popup-meta">${flag} ${escapeHtml(station.country || 'Global')} • ${station.bitrate ? station.bitrate + 'kbps' : station.codec}</div>
            <div class="map-popup-btn" onclick="window.__playStationByUuid('${station.stationuuid}')">▶ Play Station</div>
          </div>
        `;
        marker.bindPopup(popupContent);

        marker.on('click', () => {
          playStation(station);
        });

        markerClusterGroup.addLayer(marker);
        stationMarkerMap.set(station.stationuuid, marker);
      }
    });

    mapCountText.textContent = `${plottedCount} station${plottedCount === 1 ? '' : 's'} on map`;
  }

  window.__playStationByUuid = (uuid) => {
    const station = state.allStations.find(s => s.stationuuid === uuid);
    if (station) playStation(station);
  };

  // ==========================================
  // PLAYBACK & AUDIO CONTROLLER
  // ==========================================
  function playStation(station) {
    if (!station) return;

    if (state.activeStation && state.activeStation.stationuuid === station.stationuuid) {
      if (state.isPlaying) {
        audio.pause();
      } else {
        audio.play().catch(handlePlaybackError);
      }
      return;
    }

    setStationInPlayer(station, true);
  }

  function setStationInPlayer(station, autoPlay = true) {
    state.activeStation = station;
    saveLastPlayed(station);

    const flag = getCountryFlag(station.countrycode, station.country);
    playerFlag.textContent = flag;
    playerStationName.textContent = station.name;
    playerSubtitle.textContent = `${station.country || 'Global'} ${station.tags ? '• #' + station.tags.split(',')[0].trim() : ''}`;
    
    if (station.bitrate > 0 || station.codec) {
      playerCodecBadge.textContent = station.bitrate > 0 ? `${station.bitrate}k ${station.codec}` : station.codec;
      playerCodecBadge.classList.remove('hidden');
    } else {
      playerCodecBadge.classList.add('hidden');
    }

    updatePlayerFavState();

    if (station.geo_lat && station.geo_long) {
      const lat = parseFloat(station.geo_lat);
      const lng = parseFloat(station.geo_long);
      if (!isNaN(lat) && !isNaN(lng)) {
        map.setView([lat, lng], 6, { animate: true });
        const marker = stationMarkerMap.get(station.stationuuid);
        if (marker) marker.openPopup();
      }
    }

    const card = stationsGrid.querySelector(`.station-card[data-uuid="${station.stationuuid}"]`);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    audio.src = station.url_resolved || station.url;
    
    if (autoPlay) {
      showBufferingState();
      audio.play().catch(handlePlaybackError);
    }

    renderStationsGrid();
  }

  function showBufferingState() {
    playIcon.classList.add('hidden');
    pauseIcon.classList.add('hidden');
    bufferingSpinner.classList.remove('hidden');
    playerStatusText.textContent = 'Connecting...';
  }

  function handlePlaybackError() {
    showToast(`Station unavailable: "${state.activeStation ? state.activeStation.name : ''}"`);
    playerStatusText.textContent = 'Error';
    bufferingSpinner.classList.add('hidden');
    playIcon.classList.remove('hidden');
    state.isPlaying = false;
    
    setTimeout(() => {
      playNextStation();
    }, 1500);
  }

  function playNextStation() {
    if (state.filteredStations.length === 0) return;
    let currentIndex = state.filteredStations.findIndex(s => state.activeStation && s.stationuuid === state.activeStation.stationuuid);
    let nextIndex = (currentIndex + 1) % state.filteredStations.length;
    playStation(state.filteredStations[nextIndex]);
  }

  function playPrevStation() {
    if (state.filteredStations.length === 0) return;
    let currentIndex = state.filteredStations.findIndex(s => state.activeStation && s.stationuuid === state.activeStation.stationuuid);
    let prevIndex = (currentIndex - 1 + state.filteredStations.length) % state.filteredStations.length;
    playStation(state.filteredStations[prevIndex]);
  }

  // Audio Event Listeners
  audio.addEventListener('playing', () => {
    state.isPlaying = true;
    playIcon.classList.add('hidden');
    bufferingSpinner.classList.add('hidden');
    pauseIcon.classList.remove('hidden');
    eqVisualizer.classList.remove('hidden');
    playerStatusText.textContent = 'Playing';
    renderStationsGrid();
  });

  audio.addEventListener('pause', () => {
    state.isPlaying = false;
    pauseIcon.classList.add('hidden');
    bufferingSpinner.classList.add('hidden');
    playIcon.classList.remove('hidden');
    eqVisualizer.classList.add('hidden');
    playerStatusText.textContent = 'Paused';
    renderStationsGrid();
  });

  audio.addEventListener('waiting', showBufferingState);
  audio.addEventListener('error', handlePlaybackError);

  playPauseBtn.addEventListener('click', () => {
    if (!state.activeStation && state.filteredStations.length > 0) {
      playStation(state.filteredStations[0]);
      return;
    }
    if (state.isPlaying) {
      audio.pause();
    } else {
      audio.play().catch(handlePlaybackError);
    }
  });

  nextBtn.addEventListener('click', playNextStation);
  prevBtn.addEventListener('click', playPrevStation);

  // ==========================================
  // FAVORITES
  // ==========================================
  function toggleFavorite(stationuuid) {
    if (state.favorites.has(stationuuid)) {
      state.favorites.delete(stationuuid);
      showToast('Removed from favorites');
    } else {
      state.favorites.add(stationuuid);
      showToast('Added to favorites ♥');
    }
    saveFavorites();
    updatePlayerFavState();
    applyFilters();
  }

  function updatePlayerFavState() {
    if (!state.activeStation) return;
    const isFav = state.favorites.has(state.activeStation.stationuuid);
    if (isFav) {
      playerHeartIcon.style.fill = 'var(--accent-rose)';
      playerHeartIcon.style.color = 'var(--accent-rose)';
    } else {
      playerHeartIcon.style.fill = 'none';
      playerHeartIcon.style.color = 'var(--text-secondary)';
    }
  }

  playerFavBtn.addEventListener('click', () => {
    if (state.activeStation) {
      toggleFavorite(state.activeStation.stationuuid);
    }
  });

  favoritesTabBtn.addEventListener('click', () => {
    if (state.viewMode === 'favorites') {
      state.viewMode = 'all';
      favoritesTabBtn.classList.remove('active');
    } else {
      state.viewMode = 'favorites';
      favoritesTabBtn.classList.add('active');
    }
    applyFilters();
  });

  // ==========================================
  // SLEEP TIMER
  // ==========================================
  sleepTimerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sleepMenu.classList.toggle('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.sleep-timer-wrapper')) {
      sleepMenu.classList.add('hidden');
    }
  });

  sleepMenu.querySelectorAll('.menu-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const mins = parseInt(btn.dataset.minutes, 10);
      setSleepTimer(mins);
      sleepMenu.classList.add('hidden');
    });
  });

  function setSleepTimer(minutes) {
    if (state.sleepTimerId) clearTimeout(state.sleepTimerId);
    if (state.sleepCountdownInterval) clearInterval(state.sleepCountdownInterval);

    if (minutes === 0) {
      state.sleepEndTime = null;
      sleepBadge.textContent = 'Off';
      sleepBadge.classList.add('hidden');
      showToast('Sleep timer disabled');
      return;
    }

    const durationMs = minutes * 60 * 1000;
    state.sleepEndTime = Date.now() + durationMs;
    sleepBadge.classList.remove('hidden');

    showToast(`Sleep timer set for ${minutes} min`);

    state.sleepTimerId = setTimeout(() => {
      audio.pause();
      showToast('Sleep timer expired. Goodnight! 💤');
      setSleepTimer(0);
    }, durationMs);

    updateSleepCountdown();
    state.sleepCountdownInterval = setInterval(updateSleepCountdown, 1000);
  }

  function updateSleepCountdown() {
    if (!state.sleepEndTime) return;
    const diff = Math.max(0, Math.floor((state.sleepEndTime - Date.now()) / 1000));
    if (diff <= 0) {
      clearInterval(state.sleepCountdownInterval);
      return;
    }
    const m = Math.floor(diff / 60);
    const s = diff % 60;
    sleepBadge.textContent = `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  // ==========================================
  // VOLUME CONTROL
  // ==========================================
  let lastVolume = 0.8;
  audio.volume = 0.8;

  volumeSlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    audio.volume = val;
    updateVolumeIcon(val);
  });

  muteBtn.addEventListener('click', () => {
    if (audio.volume > 0) {
      lastVolume = audio.volume;
      audio.volume = 0;
      volumeSlider.value = 0;
    } else {
      audio.volume = lastVolume || 0.8;
      volumeSlider.value = audio.volume;
    }
    updateVolumeIcon(audio.volume);
  });

  function updateVolumeIcon(vol) {
    if (vol === 0) {
      volumeIcon.setAttribute('data-lucide', 'volume-x');
    } else if (vol < 0.5) {
      volumeIcon.setAttribute('data-lucide', 'volume-1');
    } else {
      volumeIcon.setAttribute('data-lucide', 'volume-2');
    }
    lucide.createIcons();
  }

  // ==========================================
  // CMD+K SEARCH MODAL
  // ==========================================
  function openModal() {
    searchModal.classList.remove('hidden');
    modalSearchInput.value = '';
    modalSearchInput.focus();
    renderModalResults('');
  }

  function closeModal() {
    searchModal.classList.add('hidden');
  }

  openSearchBtn.addEventListener('click', openModal);

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchModal.classList.contains('hidden')) {
        openModal();
      } else {
        closeModal();
      }
    } else if (e.key === 'Escape' && !searchModal.classList.contains('hidden')) {
      closeModal();
    }
  });

  modalSearchInput.addEventListener('input', (e) => {
    renderModalResults(e.target.value);
  });

  function renderModalResults(query) {
    const q = query.trim().toLowerCase();
    let matches = state.allStations;
    
    if (q) {
      matches = matches.filter(s =>
        s.name.toLowerCase().includes(q) ||
        (s.country && s.country.toLowerCase().includes(q)) ||
        (s.tags && s.tags.toLowerCase().includes(q))
      );
    }
    
    state.modalResults = matches.slice(0, 15);
    state.modalSelectedIndex = 0;

    if (state.modalResults.length === 0) {
      modalSearchResults.innerHTML = `
        <div style="padding: 20px; text-align: center; color: var(--text-muted); font-size: 13px;">
          No matching stations found
        </div>
      `;
      return;
    }

    modalSearchResults.innerHTML = state.modalResults.map((station, idx) => {
      const flag = getCountryFlag(station.countrycode, station.country);
      const isSel = idx === state.modalSelectedIndex;
      return `
        <div class="search-result-item ${isSel ? 'selected' : ''}" data-idx="${idx}">
          <div class="result-main">
            <span style="font-size: 18px;">${flag}</span>
            <div>
              <div class="result-title">${escapeHtml(station.name)}</div>
              <div class="result-sub">${escapeHtml(station.country || 'Global')} ${station.tags ? '• ' + escapeHtml(station.tags) : ''}</div>
            </div>
          </div>
          <div class="bitrate-badge">${station.bitrate ? station.bitrate + 'k' : station.codec}</div>
        </div>
      `;
    }).join('');

    modalSearchResults.querySelectorAll('.search-result-item').forEach(item => {
      item.addEventListener('click', () => {
        const idx = parseInt(item.dataset.idx, 10);
        if (state.modalResults[idx]) {
          playStation(state.modalResults[idx]);
          closeModal();
        }
      });
    });
  }

  modalSearchInput.addEventListener('keydown', (e) => {
    if (state.modalResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.modalSelectedIndex = (state.modalSelectedIndex + 1) % state.modalResults.length;
      updateModalSelection();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      state.modalSelectedIndex = (state.modalSelectedIndex - 1 + state.modalResults.length) % state.modalResults.length;
      updateModalSelection();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selectedStation = state.modalResults[state.modalSelectedIndex];
      if (selectedStation) {
        playStation(selectedStation);
        closeModal();
      }
    }
  });

  function updateModalSelection() {
    const items = modalSearchResults.querySelectorAll('.search-result-item');
    items.forEach((item, idx) => {
      if (idx === state.modalSelectedIndex) {
        item.classList.add('selected');
        item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        item.classList.remove('selected');
      }
    });
  }

  // ==========================================
  // PANEL FILTER CONTROLS LISTENERS
  // ==========================================
  panelSearchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    if (state.searchQuery) {
      clearSearchBtn.classList.remove('hidden');
    } else {
      clearSearchBtn.classList.add('hidden');
    }
    applyFilters();
  });

  clearSearchBtn.addEventListener('click', () => {
    state.searchQuery = '';
    panelSearchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    applyFilters();
  });

  toggleFilterPanelBtn.addEventListener('click', () => {
    filterPanel.classList.toggle('hidden');
    toggleFilterPanelBtn.classList.toggle('active');
  });

  bitrateSegmentedControl.querySelectorAll('.segment-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      bitrateSegmentedControl.querySelectorAll('.segment-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.bitrateFilter = btn.dataset.bitrate;
      applyFilters();
    });
  });

  countrySelect.addEventListener('change', (e) => {
    state.selectedCountry = e.target.value;
    applyFilters();
  });

  sortSelect.addEventListener('change', (e) => {
    state.sortMode = e.target.value;
    applyFilters();
  });

  clearAllFiltersBtn.addEventListener('click', resetAllFilters);
  emptyResetBtn.addEventListener('click', resetAllFilters);

  function resetAllFilters() {
    state.searchQuery = '';
    state.selectedCountry = 'all';
    state.selectedTag = 'all';
    state.bitrateFilter = 'all';
    state.viewMode = 'all';

    panelSearchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    countrySelect.value = 'all';
    favoritesTabBtn.classList.remove('active');

    bitrateSegmentedControl.querySelectorAll('.segment-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.bitrate === 'all');
    });

    popularTagsContainer.querySelectorAll('.genre-chip').forEach(c => c.classList.remove('selected'));

    applyFilters();
    showToast('Filters reset');
  }

  logoLink.addEventListener('click', (e) => {
    e.preventDefault();
    resetAllFilters();
  });

  // Initialize
  updateFavoritesBadge();
  fetchStations();
});
