/* Extracteur et validation d'adresses françaises — Base Adresse Nationale uniquement.
 * Règle absolue : ne jamais compléter une adresse de mémoire.
 * Toute adresse mentionnée passe obligatoirement par search_french_address().
 */
(() => {
  const API = 'https://api-adresse.data.gouv.fr/search/?limit=5&autocomplete=1&q=';

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );

  /** Outil de recherche d'adresse française (GeoJSON BAN, sans clé API). */
  async function search_french_address(text) {
    const q = String(text ?? '').trim();
    if (q.length < 3) return { features: [] };
    const response = await fetch(API + encodeURIComponent(q));
    if (!response.ok) throw new Error('Recherche BAN indisponible');
    return await response.json();
  }

  /** Extrait une adresse ou un lieu français depuis un texte libre. */
  function extractFrenchAddress(text) {
    const value = String(text ?? '');
    const stop = '(?:pour|afin|avec|et|sur|à|au|aux|le|la|les|de|du|des|dans|près|vers)';
    const cityPart = `[A-Za-zÀ-ÿ'’\\-]+(?:\\s+(?!${stop}\\b)[A-Za-zÀ-ÿ'’\\-]+){0,2}`;
    const patterns = [
      // N°, rue, code postal, ville (sans absorber la suite de la phrase)
      new RegExp(`\\b\\d{1,4}\\s*(?:bis|ter)?\\s+(?:rue|avenue|av\\.?|boulevard|bd\\.?|place|allée|allee|chemin|impasse|route|rte|cours|quai|square|passage|voie|lotissement|résidence|residence)\\b[^,;\\n]{0,80}?\\b\\d{5}\\s+${cityPart}`, 'i'),
      // Code postal + commune
      new RegExp(`\\b\\d{5}\\s+${cityPart}`, 'i'),
      // N° + type de voie + nom
      /\b\d{1,4}\s*(?:bis|ter)?\s+(?:rue|avenue|av\.?|boulevard|bd\.?|place|allée|allee|chemin|impasse|route|rte|cours|quai|square|passage|voie)\b[^,;\n]{0,60}/i,
    ];
    for (const re of patterns) {
      const match = value.match(re);
      if (match) return match[0].trim();
    }
    return null;
  }

  function applyFeature(feature, input, options = {}) {
    const p = feature.properties || {};
    const coords = feature.geometry?.coordinates || [];
    const city = String(p.city || '').toUpperCase();
    const geo = {
      label: p.label || '',
      name: p.name || '',
      postcode: p.postcode || '',
      city,
      insee: p.citycode || '',
      lon: coords[0] ?? null,
      lat: coords[1] ?? null,
      score: Number(p.score ?? 0),
    };
    const fullLine = [geo.name || geo.label, [geo.postcode, geo.city].filter(Boolean).join(' ')]
      .filter(Boolean)
      .join(', ');
    input.value = fullLine;
    if (options.postal && geo.postcode) options.postal.value = geo.postcode;
    if (options.city && geo.city) options.city.value = geo.city;
    if (options.structured) options.structured.value = JSON.stringify(geo);
    if (typeof options.onSelect === 'function') options.onSelect(geo);
    if (typeof options.syncMaps === 'function') options.syncMaps();
    return geo;
  }

  function ensureDropdown(input) {
    let box = input.parentNode.querySelector(':scope > .address-suggestions');
    if (!box) {
      box = document.createElement('ol');
      box.className = 'address-suggestions';
      box.hidden = true;
      input.parentNode.appendChild(box);
    }
    return box;
  }

  /** Propose les 3 à 5 résultats et demande confirmation à l'utilisateur. */
  function showMultiple(features, input) {
    const box = ensureDropdown(input);
    box.features = features.slice(0, 5);
    box.innerHTML =
      '<li class="none">Plusieurs adresses possibles — confirme la bonne :</li>' +
      box.features
        .map((f, i) => {
          const p = f.properties || {};
          return (
            `<li role="option" data-i="${i}"><strong>${i + 1}. ${esc(p.name || p.label || '')}</strong>` +
            `<small>${esc([p.postcode, String(p.city || '').toUpperCase()].filter(Boolean).join(' · '))}</small></li>`
          );
        })
        .join('');
    box.hidden = false;
    return box;
  }

  function showNoResult(input, message) {
    const box = ensureDropdown(input);
    box.features = [];
    box.innerHTML = `<li class="none">${esc(message)}</li>`;
    box.hidden = false;
  }

  function attach(input, options = {}) {
    input.setAttribute('autocomplete', 'off');
    input.dataset.banAttached = '1';

    const box = ensureDropdown(input);
    let hidden = options.structured || document.createElement('input');
    if (!options.structured) {
      hidden.type = 'hidden';
      hidden.name = `extra_geo_${input.name.replace(/^extra_/, '')}`;
      input.parentNode.appendChild(hidden);
    }

    const fieldWrap = input.closest('.field, .rw-f') || input.parentNode;
    let mapsLink = fieldWrap.querySelector('[data-maps-link]');
    if (!mapsLink) {
      mapsLink = document.createElement('a');
      mapsLink.className = 'address-map-link';
      mapsLink.dataset.mapsLink = '1';
      mapsLink.target = '_blank';
      mapsLink.rel = 'noopener';
      mapsLink.title = 'Ouvrir l’itinéraire dans Google Maps';
      mapsLink.textContent = '🗺';
      input.parentNode.appendChild(mapsLink);
    }
    const syncMaps = () => {
      const q = input.value.trim();
      mapsLink.href = q
        ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q)
        : '#';
      mapsLink.hidden = !q;
    };
    input.addEventListener('input', syncMaps);

    const baseOptions = {
      ...options,
      structured: hidden,
      syncMaps,
    };
    const close = () => {
      box.hidden = true;
      box.innerHTML = '';
    };
    const clear = () => {
      hidden.value = '';
    };
    let timer = null;
    let seq = 0;

    const runSearch = async (q) => {
      const current = ++seq;
      try {
        const data = await search_french_address(q);
        if (current !== seq) return;
        const items = (data.features || []).slice(0, 5);
        if (items.length === 0) {
          showNoResult(input, 'Aucune adresse trouvée : précise le code postal ou le nom de la commune.');
          return;
        }
        if (items.length === 1 && Number(items[0].properties?.score ?? 0) > 0.8) {
          applyFeature(items[0], input, baseOptions);
          close();
        } else {
          showMultiple(items, input);
        }
      } catch {
        showNoResult(
          input,
          'Recherche d’adresse momentanément indisponible : réessaie ou précise le code postal / la commune. Aucune adresse n’a été devinée.',
        );
      }
    };

    input.addEventListener('input', () => {
      clear();
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 3) {
        close();
        return;
      }
      timer = setTimeout(() => runSearch(q), 300);
    });

    box.addEventListener('mousedown', (event) => {
      const item = event.target.closest('li[data-i]');
      if (!item) return;
      event.preventDefault();
      const feature = (box.features || [])[Number(item.dataset.i)];
      if (feature) {
        applyFeature(feature, input, baseOptions);
        close();
      }
    });

    input.addEventListener('keydown', (event) => {
      if (box.hidden || !(box.features || []).length) return;
      const num = Number(event.key);
      if (num >= 1 && num <= box.features.length) {
        event.preventDefault();
        applyFeature(box.features[num - 1], input, baseOptions);
        close();
      } else if (event.key === 'Escape') {
        close();
      }
    });

    input.addEventListener('blur', () => setTimeout(close, 220));
    syncMaps();
  }

  /**
   * Extrait une adresse d'un texte libre, appelle obligatoirement
   * search_french_address et remplit le champ cible après validation.
   */
  async function resolveText(text, input, options = {}) {
    if (!input) return;
    const extracted = extractFrenchAddress(text);
    if (!extracted) return;
    const box = ensureDropdown(input);
    const hidden = options.structured || input.parentNode.querySelector('input[type="hidden"][name^="extra_geo_"]');
    const fieldWrap = input.closest('.field, .rw-f') || input.parentNode;
    const mapsLink = fieldWrap.querySelector('[data-maps-link]');
    const syncMaps = () => {
      if (!mapsLink) return;
      const q = input.value.trim();
      mapsLink.href = q
        ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(q)
        : '#';
      mapsLink.hidden = !q;
    };
    const baseOptions = { ...options, structured: hidden, syncMaps };
    try {
      const data = await search_french_address(extracted);
      const items = (data.features || []).slice(0, 5);
      if (items.length === 0) {
        showNoResult(input, 'Aucune adresse trouvée : précise le code postal ou le nom de la commune.');
      } else if (items.length === 1 && Number(items[0].properties?.score ?? 0) > 0.8) {
        applyFeature(items[0], input, baseOptions);
      } else {
        showMultiple(items, input);
      }
    } catch {
      showNoResult(input, 'Recherche d’adresse momentanément indisponible. Aucune adresse n’a été devinée.');
    }
  }

  function setup(root, options = {}) {
    const formRoot = root || document;
    const postal = options.postal ?? formRoot.querySelector('input[name="postal_code"]');
    const city = options.city ?? formRoot.querySelector('input[name="city"]');
    for (const input of formRoot.querySelectorAll('[data-address-autocomplete]:not([data-ban-attached])')) {
      attach(input, {
        postal: input.name === 'address' ? postal : null,
        city: input.name === 'address' ? city : null,
        structured: options.structured ?? null,
        onSelect: options.onSelect,
      });
    }
  }

  window.GreenfloreAddress = {
    setup,
    attach,
    search_french_address,
    extractFrenchAddress,
    resolveText,
  };
})();
