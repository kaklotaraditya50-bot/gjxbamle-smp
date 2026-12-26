/* ==========================================================================
   GJ SMP — leaderboard.js
   Client-side filtering, sorting and pagination for the leaderboard page.
   ========================================================================== */

(function () {
  'use strict';

  var dataEl = document.getElementById('lbDataStore');
  if (!dataEl) return;

  var allData;
  try {
    allData = JSON.parse(dataEl.textContent);
  } catch (error) {
    return;
  }

  if (!allData || !allData.overall) return;

  var PER_PAGE = 10;
  var currentMode = 'overall';
  var currentCat = 'kills';
  var currentPage = 1;

  var searchEl = document.getElementById('lbSearch');
  var tbody = document.getElementById('lbBody');
  var thead = document.querySelector('.lb-table thead');
  var prevBtn = document.getElementById('lbPrevBtn');
  var nextBtn = document.getElementById('lbNextBtn');
  var pageInfo = document.getElementById('lbPageInfo');
  var tabs = document.getElementById('lbTabs');
  var cats = document.getElementById('lbCats');
  var resetBtn = document.getElementById('lbResetBtn');

  var catLabels = { kills: 'Kills', wins: 'Wins', losses: 'Losses', kd: 'K/D', playtime: 'Playtime' };
  var modeLabels = {};

  if (tabs) {
    Array.prototype.forEach.call(tabs.querySelectorAll('.lb-tab'), function (tab) {
      modeLabels[tab.getAttribute('data-mode')] = tab.textContent.trim();
    });
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function hueFor(name) {
    var hash = 0;
    for (var i = 0; i < name.length; i += 1) {
      hash = (hash * 31 + name.charCodeAt(i)) % 360;
    }
    return hash;
  }

  function hasMode(mode) {
    return Object.prototype.hasOwnProperty.call(allData, mode) && Array.isArray(allData[mode]);
  }

  function valueOf(player, cat) {
    if (cat === 'playtime') {
      var hours = parseFloat(String(player.time || '').replace(/,/g, '').replace(/[^0-9.]/g, ''));
      if (Number.isFinite(hours)) return hours;
      return Number(player.playtimeHours) || 0;
    }
    if (cat === 'kd') return Number(player.kd) || 0;
    return Number(player[cat]) || 0;
  }

  function displayValue(player, cat) {
    if (cat === 'kd') return (Number(player.kd) || 0).toFixed(2);
    if (cat === 'playtime') return player.time || (player.playtimeHours || 0) + 'h';
    return (Number(player[cat]) || 0).toLocaleString('en-US');
  }

  function renderEmpty(mode) {
    var label = modeLabels[mode] || mode;
    tbody.innerHTML = '<tr><td colspan="3"><div class="lb-empty">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 4 3 8 4-5 4 5 3-8"/><path d="M5 20h14"/></svg>' +
      '<p>No stats recorded for ' + escapeHtml(label) + ' yet</p>' +
      '<span>This mode is listed for launch, but its season has not started recording.</span>' +
      '</div></td></tr>';
    if (pageInfo) pageInfo.textContent = 'Page 0 of 0';
    if (prevBtn) prevBtn.disabled = true;
    if (nextBtn) nextBtn.disabled = true;
    if (thead) {
      thead.innerHTML = '<tr><th scope="col">#</th><th scope="col">Player</th><th scope="col" class="lb-cat-th">' + catLabels[currentCat] + '</th></tr>';
    }
  }

  function render() {
    if (!tbody) return;

    var mode = currentMode;
    if (!hasMode(mode)) {
      renderEmpty(mode);
      syncControls();
      return;
    }

    var items = allData[mode].slice();
    var query = searchEl ? searchEl.value.trim().toLowerCase() : '';

    if (query) {
      items = items.filter(function (player) {
        return String(player.name || '').toLowerCase().indexOf(query) !== -1;
      });
    }

    if (!items.length && !query) {
      renderEmpty(mode);
      syncControls();
      return;
    }

    items.sort(function (a, b) {
      return valueOf(b, currentCat) - valueOf(a, currentCat);
    });

    var totalPages = Math.max(1, Math.ceil(items.length / PER_PAGE));
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    var start = (currentPage - 1) * PER_PAGE;
    var pageItems = items.slice(start, start + PER_PAGE);

    if (!pageItems.length) {
      tbody.innerHTML = '<tr><td colspan="3"><div class="lb-empty">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<p>No player matches "' + escapeHtml(query) + '"</p>' +
        '<span>Try a shorter name or reset the filters.</span>' +
        '</div></td></tr>';
    } else {
      tbody.innerHTML = pageItems.map(function (player, index) {
        var rank = start + index + 1;
        var name = String(player.name || 'Unknown');
        var initials = name.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '??';
        var level = Number(player.level) || 0;

        return '<tr>' +
          '<td><span class="lb-rank">' + rank + '</span></td>' +
          '<td><div class="lb-player">' +
            '<span class="lb-avatar" style="--h:' + hueFor(name) + '" aria-hidden="true">' + escapeHtml(initials) + '</span>' +
            '<span class="lb-player__meta"><span class="lb-name">' + escapeHtml(name) + '</span>' +
            '<span class="lb-level">Level ' + level + '</span></span>' +
          '</div></td>' +
          '<td>' + displayValue(player, currentCat) + '</td>' +
        '</tr>';
      }).join('');
    }

    if (thead) {
      thead.innerHTML = '<tr><th scope="col">#</th><th scope="col">Player</th><th scope="col" class="lb-cat-th">' + catLabels[currentCat] + '</th></tr>';
    }

    if (pageInfo) {
      pageInfo.textContent = 'Page ' + currentPage + ' of ' + totalPages + ' · ' + items.length + ' players';
    }
    if (prevBtn) prevBtn.disabled = currentPage <= 1;
    if (nextBtn) nextBtn.disabled = currentPage >= totalPages;

    syncControls();
  }

  function syncControls() {
    if (tabs) {
      Array.prototype.forEach.call(tabs.querySelectorAll('.lb-tab'), function (tab) {
        var active = tab.getAttribute('data-mode') === currentMode;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
      });
    }

    if (cats) {
      Array.prototype.forEach.call(cats.querySelectorAll('.lb-cat'), function (cat) {
        cat.classList.toggle('active', cat.getAttribute('data-cat') === currentCat);
      });
    }
  }

  if (tabs) {
    tabs.addEventListener('click', function (event) {
      var button = event.target.closest('.lb-tab');
      if (!button) return;
      currentMode = button.getAttribute('data-mode') || 'overall';
      currentPage = 1;
      render();
    });
  }

  if (cats) {
    cats.addEventListener('click', function (event) {
      var button = event.target.closest('.lb-cat');
      if (!button) return;
      currentCat = button.getAttribute('data-cat') || 'kills';
      currentPage = 1;
      render();
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', function () {
      if (currentPage <= 1) return;
      currentPage -= 1;
      render();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', function () {
      currentPage += 1;
      render();
    });
  }

  if (searchEl) {
    searchEl.addEventListener('input', function () {
      currentPage = 1;
      render();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      currentMode = 'overall';
      currentCat = 'kills';
      currentPage = 1;
      if (searchEl) searchEl.value = '';
      render();
      if (searchEl) searchEl.focus();
    });
  }

  if (searchEl) {
    var params = new URLSearchParams(window.location.search);
    var initialQuery = params.get('q');
    if (initialQuery) searchEl.value = initialQuery;
  }

  render();
})();
