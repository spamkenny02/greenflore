/* Validation d'adresses françaises via l'API Base Adresse Nationale uniquement.
 * Aucune devinette : seuls les résultats GeoJSON de data.gouv.fr sont utilisés.
 */
(() => {
  const API = 'https://api-adresse.data.gouv.fr/search/?limit=5&autocomplete=1&q=';

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );

  /**
   * @param {HTMLInputElement} input champ d'adresse
   * @param {object} options { postal, city, structured, onSelect }
   */
  function attach(input, options = {}) {
    input.setAttribute('autocomplete', 'off');
    input.dataset.banAttached = '1';

    const box = document.createElement('ol');
    box.className = 'address-suggestions';
    box.hidden = true;
    input.parentNode.appendChild(box);

    // Lien Google Maps (calcul d'itinéraire) à côté du champ adresse.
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

    let hidden = null;
    if (options.structured) {
      hidden = options.structured;
    } else {
      hidden = document.createElement('input');
      hidden.type = 'hidden';
      hidden.name = `extra_geo_${input.name.replace(/^extra_/, '')}`;
      input.parentNode.appendChild(hidden);
    }

    let timer = null;
    let seq = 0;
    let features = [];

    const close = () => {
      box.hidden = true;
      box.innerHTML = '';
    };
    const clear = () => {
      hidden.value = '';
    };

    const choose = (feature) => {
      const p = feature.properties || {};
      const coords = feature.geometry?.coordinates || [];
      const geo = {
        label: p.label || '',
        name: p.name || '',
        postcode: p.postcode || '',
        city: String(p.city || '').toUpperCase(),
        insee: p.citycode || '',
        lon: coords[0] ?? null,
        lat: coords[1] ?? null,
        score: Number(p.score ?? 0),
      };

      // Format demandé sur une seule ligne : N°, rue, code postal, ville.
      const fullLine = [geo.name || geo.label, [geo.postcode, geo.city].filter(Boolean).join(' ')]
        .filter(Boolean)
        .join(', ');
      input.value = fullLine;
      if (options.postal && geo.postcode) options.postal.value = geo.postcode;
      if (options.city && geo.city) options.city.value = geo.city;
      hidden.value = JSON.stringify(geo);
      syncMaps();
      close();
      if (typeof options.onSelect === 'function') options.onSelect(geo);
    };

    const showChoices = (items, exactSingle = false) => {
      if (exactSingle) {
        choose(items[0]);
        return;
      }
      features = items;
      box.innerHTML =
        '<li class="none">Plusieurs adresses possibles :</li>' +
        items
          .map((f, i) => {
            const p = f.properties || {};
            return (
              `<li role="option" data-i="${i}"><strong>${i + 1}. ${esc(p.name || p.label || '')}</strong>` +
              `<small>${esc([p.postcode, String(p.city || '').toUpperCase()].filter(Boolean).join(' · '))}</small></li>`
            );
          })
          .join('');
      box.hidden = false;
    };

    input.addEventListener('input', () => {
      clear();
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 3) {
        close();
        return;
      }
      timer = setTimeout(async () => {
        const current = ++seq;
        try {
          const r = await fetch(API + encodeURIComponent(q));
          if (!r.ok) throw new Error('ban');
          const data = await r.json();
          if (current !== seq) return;
          const items = (data.features || []).slice(0, 5);
          if (items.length === 0) {
            features = [];
            box.innerHTML =
              '<li class="none">Aucune adresse trouvée : précise le code postal ou le nom de la commune.</li>';
            box.hidden = false;
            return;
          }
          const top = Number(items[0].properties?.score ?? 0);
          if (items.length === 1 && top > 0.8) {
            showChoices(items, true);
          } else {
            showChoices(items, false);
          }
        } catch {
          features = [];
          box.innerHTML =
            '<li class="none">Recherche d’adresse momentanément indisponible : réessaie ou précise le code postal / la commune. Aucune adresse n’a été devinée.</li>';
          box.hidden = false;
        }
      }, 300);
    });

    box.addEventListener('mousedown', (event) => {
      const item = event.target.closest('li[data-i]');
      if (!item) return;
      event.preventDefault();
      const feature = features[Number(item.dataset.i)];
      if (feature) choose(feature);
    });

    input.addEventListener('keydown', (event) => {
      if (box.hidden || !features.length) return;
      const num = Number(event.key);
      if (num >= 1 && num <= features.length) {
        event.preventDefault();
        choose(features[num - 1]);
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

  window.GreenfloreAddress = { setup, attach };
})();
