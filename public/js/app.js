(() => {
  const ready = (fn) => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  };

  const normalize = (value) =>
    String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  // -------------------------------------------------------------------------
  // Auto-complétion du client
  // -------------------------------------------------------------------------

  function setupClientAutocomplete(form) {
    const root = form.querySelector('[data-autocomplete]');
    if (!root) return;

    const input = root.querySelector('input[name="client_search"]');
    const hidden = root.querySelector('[data-client-id]');
    const list = root.querySelector('[data-autocomplete-list]');
    const summary = form.querySelector('[data-client-summary]');
    const addressInput = form.querySelector('input[name="address"]');
    const phoneInput = form.querySelector('input[name="phone"]');
    const emailInput = form.querySelector('input[name="email"]');
    if (!input || !hidden || !list) return;

    let clients = [];
    try {
      clients = JSON.parse(form.dataset.clients || '[]');
    } catch {
      clients = [];
    }

    let options = [];
    let activeIndex = -1;
    let selectedLabel = '';

    const close = () => {
      list.hidden = true;
      list.replaceChildren();
      input.setAttribute('aria-expanded', 'false');
      options = [];
      activeIndex = -1;
    };

    const addressFor = (client) =>
      [
        client.address,
        [client.postalCode, client.city].filter(Boolean).join(' '),
      ]
        .filter(Boolean)
        .join(' ');

    const renderSummary = (client) => {
      if (!summary) return;
      summary.replaceChildren();
      if (!client) {
        summary.classList.remove('is-visible');
        return;
      }
      const strong = document.createElement('strong');
      strong.textContent = client.label;
      summary.appendChild(strong);
      const details = [
        client.kind === 'entreprise' ? 'Entreprise' : 'Particulier',
        client.city,
        client.phone,
        client.email,
      ].filter(Boolean);
      if (details.length > 0) {
        const span = document.createElement('span');
        span.textContent = ` · ${details.join(' · ')}`;
        summary.appendChild(span);
      }
      summary.classList.add('is-visible');
    };

    const select = (client) => {
      hidden.value = String(client.id);
      input.value = client.label;
      selectedLabel = client.label;
      if (addressInput) {
        addressInput.value = addressFor(client);
        addressInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (phoneInput) phoneInput.value = client.phone || '';
      if (emailInput) emailInput.value = client.email || '';
      renderSummary(client);
      close();
    };

    const filter = () => {
      const term = normalize(input.value);
      const pool = term
        ? clients.filter((client) =>
            normalize(
              [client.name, client.displayName, client.city, client.reference]
                .filter(Boolean)
                .join(' '),
            ).includes(term),
          )
        : clients;
      return pool.slice(0, 8);
    };

    const open = () => {
      options = filter();
      list.replaceChildren();

      if (options.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'autocomplete__empty';
        empty.textContent = 'Aucun client trouvé — nouveau client';
        list.appendChild(empty);
      } else {
        options.forEach((client, index) => {
          const item = document.createElement('li');
          item.className = 'autocomplete__option';
          item.role = 'option';
          item.dataset.index = String(index);

          const main = document.createElement('span');
          main.textContent = client.label;
          const meta = document.createElement('span');
          meta.className = 'autocomplete__meta';
          meta.textContent = [client.city, client.reference ? `#${client.reference}` : '']
            .filter(Boolean)
            .join(' · ');

          item.append(main, meta);
          item.addEventListener('click', () => select(client));
          list.appendChild(item);
        });
      }

      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      activeIndex = -1;
    };

    const highlight = () => {
      const items = [...list.querySelectorAll('.autocomplete__option')];
      items.forEach((item, index) => item.classList.toggle('is-active', index === activeIndex));
      items[activeIndex]?.scrollIntoView({ block: 'nearest' });
    };

    input.addEventListener('input', () => {
      if (input.value !== selectedLabel) {
        hidden.value = '';
        selectedLabel = '';
        renderSummary(null);
      }
      open();
    });

    input.addEventListener('focus', () => {
      open();
    });

    input.addEventListener('keydown', (event) => {
      if (list.hidden) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          open();
        }
        return;
      }

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        activeIndex = Math.min(activeIndex + 1, options.length - 1);
        highlight();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        activeIndex = Math.max(activeIndex - 1, 0);
        highlight();
      } else if (event.key === 'Enter') {
        if (activeIndex >= 0 && options[activeIndex]) {
          event.preventDefault();
          select(options[activeIndex]);
        }
      } else if (event.key === 'Escape') {
        close();
      }
    });

    document.addEventListener('click', (event) => {
      if (!root.contains(event.target)) close();
    });

    if (hidden.value) {
      const current = clients.find((client) => String(client.id) === hidden.value);
      selectedLabel = input.value;
      renderSummary(current ?? null);
    }
  }

  // -------------------------------------------------------------------------
  // Préremplissage depuis une fiche type
  // -------------------------------------------------------------------------

  // -------------------------------------------------------------------------
  // Signatures (canvas)
  // -------------------------------------------------------------------------

  function setupSignatures(form) {
    form.querySelectorAll('canvas[data-signature]').forEach((canvas) => {
      const name = canvas.dataset.signature;
      const hidden = form.querySelector(`input[type="hidden"][name="${name}"]`);
      const clear = canvas.closest('.field')?.querySelector('[data-signature-clear]');
      const context = canvas.getContext('2d');
      if (!hidden || !context) return;

      let drawing = false;
      let dirty = false;
      let last = null;

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.max(1, Math.round(rect.width * ratio));
        canvas.height = Math.max(1, Math.round(rect.height * ratio));
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.lineWidth = 2.2;
        context.lineCap = 'round';
        context.lineJoin = 'round';
        context.strokeStyle = '#1b2a1e';
      };

      const point = (event) => {
        const rect = canvas.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
      };

      resize();
      requestAnimationFrame(resize);

      const saved = canvas.parentElement?.querySelector('[data-signature-saved]');
      const showSaved = () => {
        if (!saved || !hidden.value) return;
        const img = new Image();
        img.onload = () => {
          context.clearRect(0, 0, canvas.width, canvas.height);
          context.drawImage(img, 0, 0, canvas.width / (window.devicePixelRatio || 1), canvas.height / (window.devicePixelRatio || 1));
        };
        img.src = hidden.value;
      };
      showSaved();
      requestAnimationFrame(showSaved);

      canvas.addEventListener('pointerdown', (event) => {
        if (saved) saved.hidden = true;
        drawing = true;
        last = point(event);
        canvas.setPointerCapture(event.pointerId);
        event.preventDefault();
      });

      canvas.addEventListener('pointermove', (event) => {
        if (!drawing) return;
        const next = point(event);
        if (last) {
          context.beginPath();
          context.moveTo(last.x, last.y);
          context.lineTo(next.x, next.y);
          context.stroke();
        }
        last = next;
        dirty = true;
        event.preventDefault();
      });

      const stop = () => {
        drawing = false;
        last = null;
      };
      canvas.addEventListener('pointerup', stop);
      canvas.addEventListener('pointercancel', stop);

      clear?.addEventListener('click', () => {
        context.clearRect(0, 0, canvas.width, canvas.height);
        hidden.value = '';
        dirty = false;
        if (saved) {
          saved.removeAttribute('src');
          saved.hidden = true;
        }
      });

      form.addEventListener('submit', () => {
        if (dirty) hidden.value = canvas.toDataURL('image/png');
      });
    });
  }

  // -------------------------------------------------------------------------
  // Sélection multiple dans la liste des clients
  // -------------------------------------------------------------------------

  // -------------------------------------------------------------------------
  // Formulaire client : séparation par type (4 cartes) + sections adaptées
  // -------------------------------------------------------------------------

  function setupDynamicContacts() {
    for (const wrap of document.querySelectorAll('[data-contact-group]')) {
      const section = wrap.closest('section');
      const cards = [...wrap.querySelectorAll('[data-contact-card]')];
      const addBtn = section?.querySelector('[data-contact-add]') ?? null;

      const setVisible = (card, visible) => {
        card.hidden = !visible;
        for (const input of card.querySelectorAll('input, select, textarea')) {
          input.disabled = !visible;
        }
      };

      const refresh = () => {
        const shown = cards.filter((card) => !card.hidden);
        for (const card of cards) {
          const remove = card.querySelector('[data-contact-remove]');
          if (remove) remove.hidden = card.hidden || shown.length <= 1;
        }
        if (addBtn) addBtn.hidden = shown.length >= cards.length;
      };

      if (addBtn) {
        addBtn.addEventListener('click', () => {
          const next = cards.find((card) => card.hidden);
          if (!next) return;
          setVisible(next, true);
          refresh();
          next.scrollIntoView({ behavior: 'smooth' });
        });
      }

      for (const card of cards) {
        card.querySelector('[data-contact-remove]')?.addEventListener('click', () => {
          for (const input of card.querySelectorAll('input, select, textarea')) {
            if (input.type === 'checkbox') input.checked = false;
            else input.value = '';
          }
          setVisible(card, false);
          refresh();
        });
      }

      for (const card of cards) setVisible(card, !card.hidden);
      refresh();
    }
  }

  function setupEmployeePhoto() {
    const preview = document.querySelector('[data-avatar-preview]');
    if (!preview) return;

    document.querySelectorAll('[data-avatar-form]').forEach((form) => {
      const input = form.querySelector('[data-avatar-input]');
      if (!input) return;
      input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const url = URL.createObjectURL(file);
        preview.innerHTML = `<img src="${url}" alt="Aperçu de la photo">`;
        form.requestSubmit();
      });
    });
  }

  // -------------------------------------------------------------------------
  // Autocomplétion d'adresse : Base Adresse Nationale (api-adresse.data.gouv.fr)
  // Gratuit, sans clé API. Déclenchement à 3 caractères, debounce 300 ms.
  // -------------------------------------------------------------------------

  function setupAddressAutocomplete(form) {
    window.GreenfloreAddress?.setup(form);
  }

  function setupClientTypeSelector() {
    const escapeHtml = (s) =>
      String(s ?? '').replace(/[&<>"']/g, (c) =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
      );
    const form = document.querySelector('[data-client-type-step]')?.closest('form');
    if (!form) return;

    const setVisible = (element, visible) => {
      element.hidden = !visible;
      for (const input of element.querySelectorAll('input, select, textarea')) {
        input.disabled = !visible;
      }
    };

    const apply = () => {
      const checked = form.querySelector('input[name="kind"]:checked');
      const kind = checked ? checked.value : 'particulier';

      for (const card of form.querySelectorAll('.client-type-card')) {
        const input = card.querySelector('input[name="kind"]');
        card.classList.toggle('is-selected', Boolean(input && input.checked));
      }
      for (const section of form.querySelectorAll('.client-type-fields')) {
        setVisible(section, section.dataset.kind === kind);
      }
      for (const el of form.querySelectorAll('[data-hide-for]')) {
        setVisible(el, !el.dataset.hideFor.split(',').includes(kind));
      }
      for (const el of form.querySelectorAll('[data-show-kinds]')) {
        setVisible(el, el.dataset.showKinds.split(',').includes(kind));
      }

      // Sous-questionnaires conditionnels (adresse du chantier, contrat annuel…) :
      // on cherche le bloc dans la section du toggle, pas dans tout le formulaire,
      // afin que chaque type de client ouvre son propre encart.
      for (const toggle of form.querySelectorAll('[data-conditional-toggle]')) {
        const scope = toggle.closest('section') || form;
        const target = scope.querySelector(`[data-conditional="${toggle.dataset.conditionalToggle}"]`);
        if (target) setVisible(target, toggle.checked);
      }
    };

    form.querySelectorAll('input[name="kind"]').forEach((input) => {
      input.addEventListener('change', apply);
    });
    form.querySelectorAll('[data-conditional-toggle]').forEach((input) => {
      input.addEventListener('change', apply);
    });
    apply();

    setupAddressAutocomplete(form);
  }

  function setupClientSelection() {
    const form = document.querySelector('[data-merge-form]');
    if (!form) return;

    const checkboxes = [...document.querySelectorAll('[data-client-checkbox]')];
    const checkAll = document.querySelector('[data-client-check-all]');
    const keeper = form.querySelector('[data-merge-keeper]');
    const submit = form.querySelector('[data-merge-submit]');
    const remove = form.querySelector('[data-merge-delete]');
    const count = form.querySelector('[data-merge-count]');
    if (!keeper || !submit) return;

    const update = () => {
      const selected = checkboxes.filter((box) => box.checked);
      const previous = keeper.value;

      keeper.replaceChildren(new Option('Client à conserver…', ''));
      for (const box of selected) {
        keeper.add(new Option(box.dataset.clientLabel || box.value, box.value));
      }

      if (selected.some((box) => box.value === previous)) keeper.value = previous;
      else if (selected.length > 0) keeper.value = selected[0].value;

      submit.disabled = selected.length < 2;
      if (remove) remove.disabled = selected.length < 1;
      if (checkAll) {
        checkAll.checked = checkboxes.length > 0 && selected.length === checkboxes.length;
        checkAll.indeterminate = selected.length > 0 && selected.length < checkboxes.length;
      }
      if (count) {
        count.textContent = `${selected.length} sélectionné${selected.length > 1 ? 's' : ''}`;
      }
      checkboxes.forEach((box) => {
        box.closest('tr')?.classList.toggle('is-selected', box.checked);
      });
    };

    checkboxes.forEach((box) => box.addEventListener('change', update));
    checkAll?.addEventListener('change', () => {
      checkboxes.forEach((box) => {
        box.checked = checkAll.checked;
      });
      update();
    });

    form.addEventListener('submit', (event) => {
      const action = event.submitter?.dataset.action;
      const message =
        action === 'delete' ? form.dataset.confirmDelete : form.dataset.confirmMerge;
      if (message && !window.confirm(message)) event.preventDefault();
    });

    update();
  }

  // -------------------------------------------------------------------------
  // Éditeur de fiche (administration)
  // -------------------------------------------------------------------------

  function setupSheetEditor() {
    const form = document.querySelector('[data-sheet-editor]');
    if (!form) return;

    const nextId = (prefix) =>
      `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const workList = form.querySelector('[data-worktypes-list]');
    const workTemplate = form.querySelector('[data-template-worktype]');
    const workNew = form.querySelector('[data-worktype-new]');
    const sections = form.querySelector('[data-sections]');
    const sectionTemplate = form.querySelector('[data-template-section]');
    const fieldTemplate = form.querySelector('[data-template-field]');
    const hidden = form.querySelector('[data-sheet-config]');

    const moveRow = (row, direction) => {
      const parent = row.parentElement;
      if (!parent) return;
      if (direction === 'up') {
        const previous = row.previousElementSibling;
        if (previous) parent.insertBefore(row, previous);
      } else {
        const next = row.nextElementSibling;
        if (next) parent.insertBefore(next, row);
      }
    };

    const addWorkType = () => {
      const value = workNew?.value.trim();
      if (!value || !workTemplate || !workList) {
        workNew?.focus();
        return;
      }
      const node = workTemplate.content.firstElementChild.cloneNode(true);
      node.querySelector('[data-worktype-input]').value = value;
      workList.appendChild(node);
      workNew.value = '';
      workNew.focus();
    };

    const addSection = () => {
      if (!sectionTemplate || !sections) return;
      const node = sectionTemplate.content.firstElementChild.cloneNode(true);
      node.dataset.sectionId = nextId('section');
      sections.appendChild(node);
      node.querySelector('[data-section-title]')?.focus();
    };

    const addField = (button) => {
      const section = button.closest('[data-section]');
      if (!section || !fieldTemplate) return;

      const typeSelect = section.querySelector('[data-new-field-type]');
      const labelInput = section.querySelector('[data-new-field-label]');
      const placeholderInput = section.querySelector('[data-new-field-placeholder]');
      const label = labelInput?.value.trim();
      if (!typeSelect || !labelInput || !label) {
        labelInput?.focus();
        return;
      }

      const node = fieldTemplate.content.firstElementChild.cloneNode(true);
      node.dataset.fieldId = nextId('field');
      node.dataset.fieldType = typeSelect.value;
      const typeLabel =
        typeSelect.options[typeSelect.selectedIndex]?.textContent ?? typeSelect.value;
      node.querySelector('[data-field-type-label]').textContent = typeLabel;
      node.querySelector('[data-field-label]').value = label;
      node.querySelector('[data-field-placeholder]').value = placeholderInput?.value.trim() ?? '';
      section.querySelector('[data-fields]')?.appendChild(node);

      labelInput.value = '';
      if (placeholderInput) placeholderInput.value = '';
      labelInput.focus();
    };

    form.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;

      if (button.matches('[data-worktype-add]')) {
        addWorkType();
      } else if (button.matches('[data-section-add]')) {
        addSection();
      } else if (button.matches('[data-field-add]')) {
        addField(button);
      } else if (button.matches('[data-move]')) {
        const row = button.closest('[data-worktype], [data-section], [data-field]');
        if (row) moveRow(row, button.dataset.move);
      } else if (button.matches('[data-remove]')) {
        button.closest('[data-worktype], [data-section], [data-field]')?.remove();
      }
    });

    form.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      const target = event.target;
      if (target.matches('[data-worktype-new]')) {
        event.preventDefault();
        addWorkType();
      } else if (target.matches('[data-new-field-label]')) {
        event.preventDefault();
        target.closest('[data-section]')?.querySelector('[data-field-add]')?.click();
      }
    });

    form.addEventListener('submit', () => {
      const config = {
        workTypes: [...(workList?.querySelectorAll('[data-worktype]') ?? [])]
          .map((row) => row.querySelector('[data-worktype-input]')?.value.trim() ?? '')
          .filter(Boolean),
        sections: [...(sections?.querySelectorAll('[data-section]') ?? [])]
          .map((section) => ({
            id: section.dataset.sectionId,
            title: section.querySelector('[data-section-title]')?.value.trim() ?? '',
            description:
              section.querySelector('[data-section-description]')?.value.trim() ?? '',
            fields: [...section.querySelectorAll('[data-field]')]
              .map((field) => ({
                id: field.dataset.fieldId,
                type: field.dataset.fieldType,
                label: field.querySelector('[data-field-label]')?.value.trim() ?? '',
                placeholder:
                  field.querySelector('[data-field-placeholder]')?.value.trim() ?? '',
              }))
              .filter((field) => field.label),
          }))
          .filter((section) => section.title),
      };
      if (hidden) hidden.value = JSON.stringify(config);
    });
  }

  // -------------------------------------------------------------------------
  // Agenda semaine (positionnement + glisser-déposer)
  // -------------------------------------------------------------------------

  function initInterventionForm(form) {
    setupClientAutocomplete(form);
    setupSignatures(form);

    form.querySelectorAll('[data-other-worker-toggle]').forEach((toggle) => {
      const input = toggle.closest('.field')?.querySelector('[data-other-worker-input]');
      if (!input) return;
      toggle.addEventListener('change', () => {
        input.hidden = !toggle.checked;
        if (toggle.checked) input.focus();
      });
    });

    const addressInput = form.querySelector('input[name="address"]');
    const mapsLink = form.querySelector('[data-maps-link]');
    if (addressInput && mapsLink) {
      const syncMaps = () => {
        const query = addressInput.value.trim();
        mapsLink.href = query
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
          : '#';
        mapsLink.hidden = !query;
      };
      addressInput.addEventListener('input', syncMaps);
      syncMaps();
    }

    const titleInput = form.querySelector('input[name="title"]');
    const titleList = form.querySelector('[data-title-options]');
    const titleOptions = [...(titleList?.querySelectorAll('[data-title-choice]') ?? [])];

    const normalize = (s) =>
      String(s ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    const closeTitleList = () => {
      if (!titleList) return;
      titleList.hidden = true;
      titleInput?.setAttribute('aria-expanded', 'false');
    };

    const refreshTitleList = () => {
      if (!titleList || !titleInput) return;
      const typed = titleInput.value.trim();
      const letters = [...normalize(typed).replace(/[^a-z]/g, '')];

      // Maintenir les propositions tant que 3 lettres au plus ont été tapées ;
      // les masquer dès la 4e lettre qui diffère du préfixe des propositions.
      if (letters.length >= 4) {
        const prefixes = titleOptions.map((opt) => normalize(opt.dataset.titleChoice).slice(0, 3));
        const first3 = letters.slice(0, 3).join('');
        if (!prefixes.includes(first3)) {
          closeTitleList();
          return;
        }
      }

      let shown = 0;
      for (const option of titleOptions) {
        const match = typed
          ? normalize(option.dataset.titleChoice).startsWith(normalize(typed))
          : true;
        option.hidden = !match;
        if (match) shown += 1;
      }
      titleList.hidden = shown === 0;
      titleInput.setAttribute('aria-expanded', String(shown > 0));
    };

    titleInput?.addEventListener('focus', () => {
      refreshTitleList();
    });
    titleInput?.addEventListener('input', refreshTitleList);
    titleInput?.addEventListener('blur', () => setTimeout(closeTitleList, 180));

    for (const option of titleOptions) {
      option.addEventListener('mousedown', (event) => event.preventDefault());
      option.addEventListener('click', () => {
        titleInput.value = option.dataset.titleChoice;
        closeTitleList();
      });
    }

    const responsible = form.querySelector('[data-responsible-select]');
    const newEmployee = form.querySelector('[data-new-employee-input]');
    if (responsible && newEmployee) {
      const sync = () => {
        newEmployee.hidden = responsible.value !== '__new__';
        if (!newEmployee.hidden) newEmployee.focus();
      };
      responsible.addEventListener('change', sync);
      sync();
    }
  }

  function setupWeekAgenda() {
    document.querySelectorAll('[data-week-grid]').forEach((grid) => {
      const firstHour = grid.querySelector('.week-grid__hour');
      const hourHeight = firstHour ? firstHour.getBoundingClientRect().height : 52;
      const startHour = Number(grid.dataset.startHour) || 0;
      const endHour = Number(grid.dataset.endHour) || 24;
      const pxPerMinute = hourHeight / 60;
      const csrf = grid.dataset.csrf || '';

      grid.style.setProperty('--hour-count', String(Math.max(1, endHour - startHour)));
      grid.classList.add('is-enhanced');

      const cards = [...grid.querySelectorAll('[data-event]')];
      const place = (card) => {
        const start = Number(card.dataset.start);
        const end = Number(card.dataset.end);
        const column = Number(card.dataset.column) || 0;
        const columns = Number(card.dataset.columns) || 1;
        card.style.top = `${(start - startHour * 60) * pxPerMinute}px`;
        card.style.height = `${Math.max((end - start) * pxPerMinute, 32)}px`;
        card.style.left = `calc(${(column / columns) * 100}% + 2px)`;
        card.style.width = `calc(${100 / columns}% - 4px)`;
      };
      cards.forEach(place);

      // Indisponibilités / déplacements : bandes en arrière-plan.
      grid.querySelectorAll('[data-block]').forEach((block) => {
        const start = Number(block.dataset.start);
        const end = Number(block.dataset.end);
        block.style.top = `${(start - startHour * 60) * pxPerMinute}px`;
        block.style.height = `${Math.max((end - start) * pxPerMinute, 18)}px`;
      });

      if (grid.dataset.canEdit !== '1') {
        grid.classList.add('is-readonly');
        return;
      }

      // Clic / tap sur une plage vide OU sur une carte : petite fenêtre accolée
      // avec « Modifier », « Bon d'intervention » et « Supprimer » ( carte existante ).
      const popover = document.querySelector('[data-slot-popover]');
      const dialog = document.querySelector('[data-intervention-dialog]');
      const dialogBody = dialog?.querySelector('[data-intervention-dialog-body]');
      const dialogTitle = dialog?.querySelector('[data-intervention-dialog-title]');
      const popoverTime = popover?.querySelector('[data-slot-popover-time]');
      const deleteBtn = popover?.querySelector('[data-slot-popover-action="delete"]');
      let selectedAt = '';
      let selectedInterventionId = '';
      let selectedObjective = '';

      const fmt = (mins) =>
        `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

      const closePopover = () => {
        if (popover) popover.hidden = true;
      };

      const showPopover = (event, label, interventionId) => {
        selectedInterventionId = interventionId || '';
        if (popoverTime) popoverTime.textContent = label;
        if (deleteBtn) deleteBtn.hidden = !selectedInterventionId;
        if (!popover) return;
        popover.hidden = false;
        const width = popover.offsetWidth || 160;
        const height = popover.offsetHeight || 90;
        popover.style.left = `${Math.min(window.innerWidth - width - 12, Math.max(12, event.clientX + 14))}px`;
        popover.style.top = `${Math.min(window.innerHeight - height - 12, Math.max(12, event.clientY - 24))}px`;
      };

      // La fenêtre volante est déplaçable en saisissant son en-tête.
      const dialogHead = dialog?.querySelector('.intervention-dialog__head');
      if (dialogHead && dialog) {
        let drag = null;
        dialogHead.addEventListener('pointerdown', (event) => {
          if (event.button !== 0 || event.target.closest('button')) return;
          const rect = dialog.getBoundingClientRect();
          drag = { id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
          dialog.classList.add('is-anchored');
          try {
            dialogHead.setPointerCapture(event.pointerId);
          } catch {
            // Capture indisponible : le déplacement reste possible sur l'en-tête.
          }
        });
        dialogHead.addEventListener('pointermove', (event) => {
          if (!drag) return;
          const width = dialog.offsetWidth;
          const height = dialog.offsetHeight;
          dialog.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, event.clientX - drag.dx))}px`;
          dialog.style.top = `${Math.max(12, Math.min(window.innerHeight - height - 12, event.clientY - drag.dy))}px`;
        });
        const endDrag = (event) => {
          if (!drag) return;
          try {
            dialogHead.releasePointerCapture(event.pointerId);
          } catch {
            // Déjà relâché.
          }
          drag = null;
        };
        dialogHead.addEventListener('pointerup', endDrag);
        dialogHead.addEventListener('pointercancel', endDrag);
      }

      const anchorDialog = (event) => {
        if (!dialog) return;
        if (!event) {
          dialog.classList.remove('is-anchored');
          dialog.style.left = '';
          dialog.style.top = '';
          return;
        }
        dialog.classList.add('is-anchored');
        const width = dialog.offsetWidth || 620;
        const height = dialog.offsetHeight || 480;
        dialog.style.left = `${Math.min(window.innerWidth - width - 12, Math.max(12, event.clientX + 24))}px`;
        dialog.style.top = `${Math.min(window.innerHeight - height - 12, Math.max(12, event.clientY - 40))}px`;
      };

      const openInterventionModal = async (view, anchorEvent) => {
        if (!dialog || !dialogBody || (!selectedAt && !selectedInterventionId)) return;
        closePopover();
        dialogTitle.textContent =
          view === 'bon'
            ? "Bon d'intervention"
            : selectedInterventionId
              ? 'Modifier l’évènement'
              : 'Nouvel évènement';
        dialogBody.innerHTML = '<p class="hint">Chargement…</p>';
        try {
          const url = selectedInterventionId
            ? `/interventions/${encodeURIComponent(selectedInterventionId)}/edit?modal=1&view=${encodeURIComponent(view)}`
            : `/interventions/new?modal=1&view=${encodeURIComponent(view)}&at=${encodeURIComponent(selectedAt)}&duration=60` +
              (selectedObjective ? `&objective=${encodeURIComponent(selectedObjective)}` : '');
          const response = await fetch(url);
          if (!response.ok) throw new Error('load failed');
          dialogBody.innerHTML = await response.text();
          const form = dialogBody.querySelector('form');
          if (form) initInterventionForm(form);
          if (!dialog.open) dialog.showModal();
          anchorDialog(anchorEvent);
          dialogBody.querySelectorAll('canvas[data-signature]').forEach((c) => {
            c.dispatchEvent(new Event('resize'));
          });
        } catch {
          dialogBody.innerHTML =
            '<p class="field__error">Impossible d’ouvrir le formulaire. Réessaie.</p>';
        }
      };

      const deleteIntervention = async () => {
        if (!selectedInterventionId) return;
        if (!window.confirm('Supprimer cette intervention ? Cette action est définitive.')) return;
        closePopover();
        try {
          const response = await fetch(`/interventions/${encodeURIComponent(selectedInterventionId)}/delete`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ _csrf: csrf }),
          });
          if (!response.ok) throw new Error('delete failed');
          window.location.reload();
        } catch {
          window.alert('Suppression impossible. Réessaie.');
        }
      };

      popover?.querySelector('[data-slot-popover-close]')?.addEventListener('click', closePopover);
      popover?.querySelectorAll('[data-slot-popover-action]').forEach((button) => {
        button.addEventListener('click', () => {
          const action = button.dataset.slotPopoverAction;
          if (action === 'delete') deleteIntervention();
          else openInterventionModal(action, event);
        });
      });
      dialog?.querySelector('[data-intervention-dialog-close]')?.addEventListener('click', () => dialog.close());
      dialog?.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
      });
      document.addEventListener('pointerdown', (event) => {
        if (
          popover &&
          !popover.hidden &&
          !popover.contains(event.target) &&
          !event.target.closest('[data-day-column]')
        ) {
          closePopover();
        }
      });

      // Clic / tap sur une intervention existante : même fenêtre accolée.
      for (const card of cards) {
        card.addEventListener('click', (event) => {
          if (event.target.closest('[data-slot-actions], [data-resize]')) return;
          event.preventDefault();
          event.stopPropagation();
          selectedObjective = '';
          showPopover(
            event,
            `${fmt(Number(card.dataset.start))} – ${fmt(Number(card.dataset.end))}`,
            card.dataset.id,
          );
        });
      }

      for (const column of grid.querySelectorAll('[data-day-column]')) {
        column.classList.add('is-creatable');
        column.addEventListener('click', (event) => {
          if (event.target.closest('[data-event], [data-block], a, button')) return;
          const rect = column.getBoundingClientRect();
          const y = Math.max(0, event.clientY - rect.top);
          const rawMinutes = startHour * 60 + Math.round(y / pxPerMinute / 15) * 15;
          const startMinutes = Math.max(
            startHour * 60,
            Math.min(endHour * 60 - 60, rawMinutes),
          );
          const time = fmt(startMinutes);
          const day = column.dataset.date;
          selectedAt = `${day}T${time}`;
          const [year, month, d] = day.split('-');
          selectedObjective = `${d}/${month}/${year} ${time}`;
          selectedInterventionId = '';
          openInterventionModal('initial', event);
        });
      }

      // Le glisser-déposer est réservé aux pointeurs précis (souris/stylet) :
      // sur mobile, la carte reste un lien normal.
      if (!window.matchMedia('(pointer: fine)').matches) return;

      const columns = [...grid.querySelectorAll('[data-day-column]')];

      cards.forEach((card) => {
        const link = card.querySelector('a');
        let drag = null;
        let suppressClick = false;

        card.addEventListener('pointerdown', (event) => {
          if (event.button !== 0) return;
          drag = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originTop: Number.parseFloat(card.style.top) || 0,
            moved: false,
          };
          try {
            card.setPointerCapture(event.pointerId);
          } catch {
            // Capture indisponible : le drag reste possible tant qu'on reste dessus.
          }
        });

        card.addEventListener('pointermove', (event) => {
          if (!drag) return;
          const dx = event.clientX - drag.startX;
          const dy = event.clientY - drag.startY;
          if (!drag.moved && Math.hypot(dx, dy) < 6) return;
          if (!drag.moved) {
            drag.moved = true;
            card.classList.add('is-dragging');
          }
          card.style.transform = `translate(${dx}px, ${dy}px)`;
          event.preventDefault();
        });

        const stop = async (event) => {
          if (!drag) return;
          const current = drag;
          drag = null;

          try {
            card.releasePointerCapture(current.pointerId);
          } catch {
            // Déjà relâché.
          }
          card.classList.remove('is-dragging');
          card.style.transform = '';
          if (!current.moved) return;

          suppressClick = true;
          setTimeout(() => {
            suppressClick = false;
          }, 350);

          const start = Number(card.dataset.start);
          const duration = Number(card.dataset.end) - start;
          const rawTop = current.originTop + (event.clientY - current.startY);
          const snapped = Math.round(rawTop / pxPerMinute / 15) * 15;
          const startMinutes = Math.max(
            startHour * 60,
            Math.min(endHour * 60 - duration, startHour * 60 + snapped),
          );
          const column = columns.find((entry) => {
            const rect = entry.getBoundingClientRect();
            return event.clientX >= rect.left && event.clientX <= rect.right;
          });
          const date = column?.dataset.date;
          if (!date) return;

          const time = `${String(Math.floor(startMinutes / 60)).padStart(2, '0')}:${String(
            startMinutes % 60,
          ).padStart(2, '0')}`;

          try {
            const response = await fetch(`/interventions/${card.dataset.id}/move`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                _csrf: csrf,
                scheduled_at: `${date}T${time}`,
              }),
            });
            if (!response.ok) throw new Error('move failed');
            window.location.reload();
          } catch {
            window.alert('Déplacement impossible. Réessaie.');
          }
        };

        card.addEventListener('pointerup', stop);
        card.addEventListener('pointercancel', () => {
          if (!drag) return;
          drag = null;
          card.classList.remove('is-dragging');
          card.style.transform = '';
        });

        link?.addEventListener('click', (event) => {
          if (suppressClick) {
            event.preventDefault();
            event.stopPropagation();
            suppressClick = false;
          }
        });

        // Poignée du bas : étire ou réduit la durée du rendez-vous.
        const handle = card.querySelector('[data-resize]');
        handle?.addEventListener('pointerdown', (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.stopPropagation();

          const startY = event.clientY;
          const startMinutes = Number(card.dataset.start);
          const originDuration = Number(card.dataset.end) - startMinutes;
          let duration = originDuration;
          let moved = false;

          try {
            handle.setPointerCapture(event.pointerId);
          } catch {
            // Capture indisponible : le redimensionnement reste possible sur la poignée.
          }

          const onMove = (moveEvent) => {
            const dy = moveEvent.clientY - startY;
            if (!moved && Math.abs(dy) < 3) return;
            moved = true;
            card.classList.add('is-resizing');

            const tentative = Math.max(
              15,
              Math.round((originDuration + dy / pxPerMinute) / 15) * 15,
            );
            duration = Math.min(tentative, endHour * 60 - startMinutes);
            card.style.height = `${Math.max(duration * pxPerMinute, 32)}px`;
            moveEvent.preventDefault();
          };

          const onUp = async () => {
            handle.removeEventListener('pointermove', onMove);
            handle.removeEventListener('pointerup', onUp);
            handle.removeEventListener('pointercancel', onUp);
            try {
              handle.releasePointerCapture(event.pointerId);
            } catch {
              // Déjà relâché.
            }
            card.classList.remove('is-resizing');

            if (!moved || duration === originDuration) return;

            try {
              const response = await fetch(`/interventions/${card.dataset.id}/resize`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                  _csrf: csrf,
                  duration_min: String(duration),
                }),
              });
              if (!response.ok) throw new Error('resize failed');
              window.location.reload();
            } catch {
              window.alert('Redimensionnement impossible. Réessaie.');
              card.style.height = `${Math.max(originDuration * pxPerMinute, 32)}px`;
            }
          };

          handle.addEventListener('pointermove', onMove);
          handle.addEventListener('pointerup', onUp);
          handle.addEventListener('pointercancel', onUp);
        });
      });
    });
  }

  // -------------------------------------------------------------------------
  // Fenêtre d'actions d'une plage horaire
  // -------------------------------------------------------------------------

  function setupSlotDialog() {
    const dialog = document.querySelector('[data-slot-dialog]');
    if (!dialog) return;

    const title = dialog.querySelector('[data-slot-title]');
    const editLink = dialog.querySelector('[data-slot-edit-link]');
    const editBlock = dialog.querySelector('[data-slot-edit-block]');
    const deleteForm = dialog.querySelector('[data-slot-delete-form]');
    const blockForm = dialog.querySelector('[data-slot-block-form]');

    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-slot-actions]');
      if (!trigger) return;

      const data = trigger.dataset;
      if (title) title.textContent = data.title || 'Plage horaire';

      if (data.kind === 'intervention') {
        if (editLink) {
          editLink.href = data.editUrl || '#';
          editLink.hidden = false;
        }
        if (editBlock) editBlock.hidden = true;
        if (blockForm) blockForm.hidden = true;
        if (deleteForm) deleteForm.action = data.deleteUrl || '#';
      } else {
        if (editLink) editLink.hidden = true;
        if (editBlock) editBlock.hidden = false;
        if (deleteForm) deleteForm.action = data.deleteUrl || '#';
        if (blockForm) {
          blockForm.hidden = true;
          blockForm.action = data.updateUrl || '#';
          const set = (name, value) => {
            const input = blockForm.querySelector(`[name="${name}"]`);
            if (input) input.value = value ?? '';
          };
          set('employee_id', data.employee);
          set('type', data.type);
          set('reason', data.reason);
          set('title', data.title);
          set('starts_at', data.start);
          set('ends_at', data.end);
          set('notes', data.notes);
        }
      }

      if (!dialog.open) dialog.showModal();
    });

    dialog.querySelector('[data-slot-close]')?.addEventListener('click', () => dialog.close());
    editBlock?.addEventListener('click', () => {
      if (!blockForm) return;
      blockForm.hidden = false;
      editBlock.hidden = true;
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  // -------------------------------------------------------------------------
  // Interactions génériques
  // -------------------------------------------------------------------------

  ready(() => {
    document.querySelectorAll('[data-flash-close]').forEach((button) => {
      button.addEventListener('click', () => {
        button.closest('[data-flash]')?.remove();
      });
    });

    document.querySelectorAll('[data-password-toggle]').forEach((button) => {
      button.addEventListener('click', () => {
        const input = button.closest('.password-field')?.querySelector('[data-password-input]');
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        button.textContent = show ? 'Masquer' : 'Voir';
        button.setAttribute(
          'aria-label',
          show ? 'Masquer le mot de passe' : 'Afficher le mot de passe',
        );
      });
    });

    document.querySelectorAll('[data-select-on-focus]').forEach((input) => {
      input.addEventListener('focus', () => input.select());
    });

    document.querySelectorAll('form[data-confirm]').forEach((form) => {
      form.addEventListener('submit', (event) => {
        const message = form.dataset.confirm || 'Confirmer cette action ?';
        if (!window.confirm(message)) event.preventDefault();
      });
    });

    document.querySelectorAll('[data-auto-submit]').forEach((select) => {
      select.addEventListener('change', () => select.form?.requestSubmit());
    });

    document.querySelectorAll('[data-print]').forEach((button) => {
      button.addEventListener('click', () => window.print());
    });

    const form = document.querySelector('[data-intervention-form]');
    if (form) initInterventionForm(form);

    setupClientSelection();
    setupClientTypeSelector();
    setupDynamicContacts();
    setupEmployeePhoto();
    setupSheetEditor();
    setupWeekAgenda();
    setupSlotDialog();
  });
})();
