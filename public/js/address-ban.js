/* Extracteur et validation d'adresses françaises — Base Adresse Nationale uniquement.
 * Règle absolue : ne jamais compléter une adresse de mémoire.
 * Toute adresse mentionnée passe obligatoirement par search_french_address().
 */
(() => {
  // Proxy même origine vers https://api-adresse.data.gouv.fr (BAN, France uniquement).
  const API = '/api/address/search?q=';

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );

  /** Outil de recherche d'adresse française (BAN, France uniquement, sans clé API). */
  async function search_french_address(text) {
    const q = String(text ?? '').trim();
    if (q.length < 3) return { features: [] };
    const response = await fetch(API + encodeURIComponent(q));
    if (!response.ok) throw new Error('Recherche BAN indisponible');
    const data = await response.json();
    // Filtre explicite : codes postaux français à 5 chiffres (métropole + outre-mer).
    return {
      ...data,
      features: (data.features || []).filter((f) =>
        /^\d{5}$/.test(String(f.properties?.postcode ?? '')),
      ),
    };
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
          const city = String(p.city || '').toUpperCase();
          const line = [p.name || p.label || '', [p.postcode, city].filter(Boolean).join(' ')]
            .filter(Boolean)
            .join(', ');
          return `<li role="option" data-i="${i}">${i + 1}. ${esc(line)}</li>`;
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

    input.addEventListener('focus', () => {
      const q = input.value.trim();
      if (q.length >= 3) runSearch(q);
    });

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
  };
})();
