/* Assistant « Compte rendu de visite – Espaces verts » (inspiré du modèle Canva Greenflore). */
(() => {
  const root = document.querySelector('[data-report-root]');
  if (!root) return;

  const reportId = root.dataset.reportId;
  const csrf = root.dataset.csrf;
  const canSendEmail = root.dataset.canSendEmail === '1';
  const mailFrom = root.dataset.mailFrom || '';
  const C = JSON.parse(document.getElementById('rw-constants').textContent);
  const CLIENTS = JSON.parse(document.getElementById('rw-clients').textContent);
  const S = JSON.parse(document.getElementById('rw-initial').textContent);

  const STEPS = ['1 · Visite', '2 · Diagnostic', '3 · Propositions', '4 · Compte rendu'];
  const PGROUP = {
    'Haie taillée': 'Haie',
    'Haie vive': 'Haie',
    Stationnement: 'Circulation',
  };
  const PTITLE = {
    Pelouse: 'Pelouse',
    Arbre: 'Arbres',
    Haie: 'Haies',
    Massif: 'Massifs',
    Friche: 'Friche',
    'Sous-bois': 'Sous-bois',
    Circulation: 'Circulation / stationnement',
  };
  const ECOL = { Bon: '#3d7a14', Moyen: '#9a6a00', 'Dégradé': '#c2571a', Critique: '#a63a1f' };
  const PCOL = {
    Urgent: '#a63a1f',
    'Court terme': '#c2571a',
    'Moyen terme': '#4a6b12',
    Confort: '#5d6a48',
  };

  const $ = (sel) => document.querySelector(sel);
  const esc = (t) =>
    String(t ?? '').replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const uid = () => Math.random().toString(36).slice(2, 9);
  const fdate = (d) => {
    if (!d) return '—';
    const parts = String(d).split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : String(d);
  };
  const surf = (i, u = 'm²') => (i.surface ? `${i.surface} ${u}` : 'Non renseigné');
  const typeLabel = (x) =>
    !x.type ? 'Type non précisé' : x.type === 'Autre' && x.typeAutre ? `Autre : ${x.typeAutre}` : x.type;
  const probsOf = (x) =>
    (x.probs || []).map((p) =>
      p === 'Autre' ? `Autre${x.probAutre ? ' : ' + x.probAutre : ''}` : p,
    );
  const actList = (p) =>
    (p.actions || []).map((a) =>
      a === 'Autre' ? `Autre${p.actionAutre ? ' : ' + p.actionAutre : ''}` : a,
    );
  const demList = (i) =>
    (i.demandeurs || [])
      .filter((d) => (C.demandeurs[i.kind] || []).includes(d))
      .map((d) => (d === 'Autre' ? `Autre${i.demandeurAutre ? ' : ' + i.demandeurAutre : ''}` : d));

  // ---------------------------------------------------------------------------
  // Enregistrement automatique sur le serveur
  // ---------------------------------------------------------------------------

  let saveTimer = null;
  let saveSeq = 0;

  function save() {
    const status = $('[data-rw-status]');
    if (status) status.textContent = 'Enregistrement…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const seq = ++saveSeq;
      try {
        const r = await fetch(`/reports/${reportId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ _csrf: csrf, client_id: S.client_id || null, state: S }),
        });
        if (!r.ok) throw new Error('save failed');
        if (seq === saveSeq && status) status.textContent = '✓ Enregistré sur le serveur';
      } catch {
        if (status) status.textContent = '⚠ Enregistrement impossible : vérifie ta connexion';
      }
    }, 400);
  }

  function go(step) {
    S.step = Math.max(0, Math.min(STEPS.length - 1, step));
    save();
    render();
    window.scrollTo(0, 0);
  }

  function nav() {
    $('[data-rw-nav]').innerHTML = STEPS.map(
      (label, i) =>
        `<button type="button" class="rw__step ${i === S.step ? 'is-on' : ''}" data-step="${i}">${label}</button>`,
    ).join('');
    $('[data-rw-nav]')
      .querySelectorAll('[data-step]')
      .forEach((b) => (b.onclick = () => go(+b.dataset.step)));

    const prev = $('[data-rw-prev]');
    const next = $('[data-rw-next]');
    if (prev) prev.style.visibility = S.step ? 'visible' : 'hidden';
    if (next) next.style.display = S.step < STEPS.length - 1 ? '' : 'none';

    $('[data-rw-title]').textContent = S.info.client || 'Nouveau compte rendu';
    $('[data-rw-sub]').textContent = `${S.info.adresse || 'Adresse non renseignée'} · ${fdate(S.info.date)}`;
  }

  // ---------------------------------------------------------------------------
  // Étape 1 · Visite
  // ---------------------------------------------------------------------------

  const fld = (label, key, type = 'text', ph = '') =>
    `<label class="rw-f">${esc(label)}<input type="${type}" data-k="${key}" value="${esc(S.info[key])}" placeholder="${esc(ph)}"${key === 'adresse' ? ' data-address-autocomplete autocomplete="off"' : ''}></label>`;

  const fldSurf = () =>
    `<label class="rw-f">Surface espaces verts (m²)
      <input type="number" inputmode="decimal" data-k="surface" value="${esc(S.info.surface)}" placeholder="Non renseigné" ${S.info.surfaceNR ? 'disabled' : ''}>
    </label>`;

  function demCard() {
    const opts = C.demandeurs[S.info.kind] || [];
    const chosen = (S.info.demandeurs || []).filter((d) => opts.includes(d));
    return `<div class="rw-card">
      <h2>Qui demande ce compte rendu ?</h2>
      <p class="rw-h">Plusieurs réponses possibles.</p>
      <div class="rw-chips">
        ${opts
          .map(
            (x) =>
              `<label class="rw-chip ${chosen.includes(x) ? 'is-on' : ''}">
                <input type="checkbox" data-dem="${esc(x)}" ${chosen.includes(x) ? 'checked' : ''}>${esc(x)}
              </label>`,
          )
          .join('')}
      </div>
      ${
        chosen.includes('Autre')
          ? `<label class="rw-f rw-f--mt">Précisez qui<input type="text" data-k="demandeurAutre" value="${esc(S.info.demandeurAutre)}" placeholder="ex. un locataire, la mairie…"></label>`
          : ''
      }
    </div>`;
  }

  function clientPicker() {
    const datalist = CLIENTS.map(
      (c) => `<option value="${esc(c.name)}" data-id="${c.id}" data-addr="${esc(c.address)}"></option>`,
    ).join('');
    return `<div class="rw-card">
      <h2>Client existant (facultatif)</h2>
      <p class="rw-h">Choisis un client du fichier pour préremplir le nom et l'adresse du site.</p>
      <label class="rw-f">Rechercher un client
        <input type="text" list="rw-client-list" id="rw-client-pick" placeholder="Commence à taper un nom…" autocomplete="off">
        <datalist id="rw-client-list">${datalist}</datalist>
      </label>
    </div>`;
  }

  function typeDetailsCard() {
    const i = S.info;
    if (i.kind === 'Résidence') {
      return `<div class="rw-card"><h2>La résidence</h2><p class="rw-h">Le site visité et la personne qui vous accueille.</p>
        <div class="rw-grid">
          ${fld('Nom de la résidence', 'client')}${fldSurf()}
          <div class="rw-full">${fld('Adresse de la résidence', 'adresse')}</div>
          ${fld('Nom du contact sur place', 'siteNom')}${fld('Fonction du contact sur place', 'siteFonction', 'text', 'ex. gardien, président du conseil syndical')}
          ${fld('Téléphone du contact sur place', 'siteTel', 'tel')}${fld('E-mail du contact sur place', 'siteMail', 'email')}
        </div></div>
        <div class="rw-card"><h2>Le syndic</h2><p class="rw-h">Le gestionnaire de la copropriété.</p>
        <div class="rw-grid">
          ${fld('Nom du syndic', 'syndic')}${fld('Nom du contact du syndic', 'syndicContact')}
          ${fld('Fonction du contact du syndic', 'syndicFonction', 'text', 'ex. gestionnaire de copropriété')}${fld('Téléphone du contact du syndic', 'syndicTel', 'tel')}
          <div class="rw-full">${fld('E-mail du contact du syndic', 'syndicMail', 'email')}</div>
        </div></div>`;
    }
    if (i.kind === 'Société') {
      return `<div class="rw-card"><h2>La société</h2><p class="rw-h">L'entreprise dont les espaces verts sont visités.</p>
        <div class="rw-grid">
          ${fld('Nom de la société', 'client')}${fldSurf()}
          <div class="rw-full">${fld('Adresse de la société', 'adresse')}</div>
          ${fld('Nom du contact sur place', 'siteNom')}${fld('Fonction du contact sur place', 'siteFonction', 'text', 'ex. responsable des services généraux')}
          ${fld('Téléphone du contact sur place', 'siteTel', 'tel')}${fld('E-mail du contact sur place', 'siteMail', 'email')}
        </div></div>`;
    }
    if (i.kind === 'Institution') {
      return `<div class="rw-card"><h2>L'institution</h2><p class="rw-h">Collectivité, établissement public, école, hôpital…</p>
        <div class="rw-grid">
          ${fld("Nom de l'organisme", 'client')}${fldSurf()}
          <div class="rw-full">${fld("Adresse de l'établissement", 'adresse')}</div>
          ${fld('Nature', 'instNature', 'text', 'ex. commune, établissement scolaire')}${fld('Service / direction concerné', 'instService')}
          ${fld('SIRET', 'instSiret')}${fld("Code d'accès / consignes", 'acces')}
        </div></div>
        <div class="rw-card"><h2>Référent du service</h2>
        <div class="rw-grid">
          ${fld('Nom du référent', 'instRefNom')}${fld('Fonction', 'instRefFonction')}
          ${fld('Téléphone', 'instRefTel', 'tel')}${fld('E-mail', 'instRefMail', 'email')}
        </div></div>`;
    }
    return `<div class="rw-card"><h2>Le client</h2>
      <div class="rw-grid">
        ${fld('Nom du client', 'client')}${fld('Téléphone / e-mail', 'contact')}
        <div class="rw-full">${fld('Adresse du site', 'adresse')}</div>
        ${fldSurf()}${fld('Interlocuteur sur place / accès', 'acces')}
      </div></div>`;
  }

  function stepInfo() {
    const i = S.info;
    return `
      ${clientPicker()}
      <div class="rw-card">
        <h2>Type de visite</h2>
        <p class="rw-h">Résidence, société, particulier ou institution.</p>
        <div class="rw-seg">
          ${C.kinds
            .map((k) => `<button type="button" class="${i.kind === k ? 'is-on' : ''}" data-kind="${esc(k)}">${esc(k)}</button>`)
            .join('')}
        </div>
      </div>
      ${demCard()}
      ${typeDetailsCard()}
      <div class="rw-card"><h2>La visite</h2>
        <div class="rw-grid">
          ${fld('Date', 'date', 'date')}${fld('Heure', 'heure', 'time')}
          ${fld('Visite réalisée par', 'visiteur')}${fld('Météo / saison', 'meteo', 'text', 'ex. ensoleillé, 8 °C, hiver')}
          <label class="rw-f rw-full">Objet de la visite / demande du client
            <textarea data-k="objet" placeholder="Ce que le client attend, contraintes, budget indicatif…">${esc(i.objet)}</textarea>
          </label>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Étape 2 · Diagnostic
  // ---------------------------------------------------------------------------

  function probGroups(type) {
    if (type === 'Jardin') return Object.keys(C.problems).map((k) => [PTITLE[k], C.problems[k]]);
    const key = PGROUP[type] || type;
    return C.problems[key] ? [[null, C.problems[key]]] : [];
  }

  function probsHTML(z) {
    if (!z.type) {
      return '<div class="rw-note">Choisis d’abord un type d’espace pour afficher les problèmes possibles.</div>';
    }
    const chip = (p) =>
      `<label class="rw-chip ${(z.probs || []).includes(p) ? 'is-on' : ''}">
        <input type="checkbox" data-prob="${esc(p)}" ${(z.probs || []).includes(p) ? 'checked' : ''}>${esc(p)}
      </label>`;
    const groups = probGroups(z.type);
    const multi = groups.length > 1;
    return (
      groups
        .map(([title, list]) => `${multi ? `<div class="rw-pgt">${esc(title || '')}</div>` : ''}<div class="rw-chips">${list.map(chip).join('')}</div>`)
        .join('') +
      `<div class="rw-chips rw-chips--mt">${chip('Autre')}</div>` +
      ((z.probs || []).includes('Autre')
        ? `<label class="rw-f rw-f--mt">Précisez le problème<input type="text" data-zk="probAutre" value="${esc(z.probAutre)}" placeholder="ex. présence de rongeurs…"></label>`
        : '')
    );
  }

  function zoneCard(z, index) {
    const photos = z.photos || [];
    return `<div class="rw-card rw-zone" data-z="${esc(z.id)}">
      <div class="rw-zhead">
        <input type="text" data-zk="nom" value="${esc(z.nom)}" placeholder="Nom du thème (ex. Pelouse, Arbres, Arrosage)" aria-label="Nom du thème">
        <button type="button" class="btn btn--danger btn--xs" data-delz="${esc(z.id)}">${z.conf ? 'Confirmer ?' : 'Supprimer'}</button>
      </div>
      <div class="rw-grid">
        <label class="rw-f">Type d'espace
          <select data-zk="type">
            <option value="">—</option>
            ${[...C.types, ...(!C.types.includes(z.type) && z.type ? [z.type] : [])]
              .map((t) => `<option value="${esc(t)}" ${z.type === t ? 'selected' : ''}>${esc(t)}</option>`)
              .join('')}
          </select>
        </label>
        ${z.type === 'Autre' ? `<label class="rw-f">Préciser le type<input type="text" data-zk="typeAutre" value="${esc(z.typeAutre)}" placeholder="ex. aire de jeux"></label>` : ''}
      </div>
      <div class="rw-label">État général</div>
      <div class="rw-seg rw-seg--states">
        ${C.states
          .map(
            (e) =>
              `<button type="button" class="rw-state-btn ${z.etat === e ? 'is-on' : ''}" data-etat="${esc(e)}" data-z="${esc(z.id)}" style="--rw-state:${ECOL[e] || '#294100'}">${esc(e)}</button>`,
          )
          .join('')}
      </div>
      <div class="rw-label">Problèmes constatés</div>
      ${probsHTML(z)}
      <label class="rw-f rw-f--mt">Diagnostic / observations
        <textarea data-zk="obs" placeholder="Ce que vous observez : cause probable, étendue, âge des végétaux…">${esc(z.obs)}</textarea>
      </label>
      <div class="rw-label">Photos (${photos.length})</div>
      <div class="rw-photos">
        ${photos
          .map(
            (p) => `<div class="rw-photo">
              <img src="${esc(p.url)}" alt="">
              <button type="button" class="rw-photo__x" data-delp="${p.id}" data-z="${esc(z.id)}" aria-label="Supprimer la photo">×</button>
              <input type="text" data-cap="${p.id}" value="${esc(p.caption)}" placeholder="Légende">
            </div>`,
          )
          .join('')}
      </div>
      <label class="rw-addphoto">📷 Prendre / ajouter des photos
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple data-addp data-z="${esc(z.id)}">
      </label>
    </div>`;
  }

  function stepZones() {
    return `<div class="rw-card">
      <h2>Diagnostic de l'existant</h2>
      <p class="rw-h">Une fiche par thème : notez l'état, cochez les problèmes, ajoutez vos photos.</p>
      <button type="button" class="btn btn--primary btn--sm" data-addz>+ Ajouter un thème</button>
    </div>
    ${S.zones.length ? S.zones.map(zoneCard).join('') : '<div class="rw-empty">Aucun thème pour l’instant. Ajoutez le premier.</div>'}
    ${S.zones.length ? '<button type="button" class="btn btn--ghost btn--sm" data-addz>+ Ajouter un thème</button>' : ''}`;
  }

  // ---------------------------------------------------------------------------
  // Étape 3 · Propositions
  // ---------------------------------------------------------------------------

  function propCard(p) {
    return `<div class="rw-card rw-prop" data-p="${esc(p.id)}">
      <div class="rw-zhead"><h3>Proposition</h3>
        <button type="button" class="btn btn--danger btn--xs" data-delpr="${esc(p.id)}">${p.conf ? 'Confirmer ?' : 'Supprimer'}</button>
      </div>
      <div class="rw-grid">
        <label class="rw-f rw-full">Titre<input type="text" data-pk="titre" data-p="${esc(p.id)}" value="${esc(p.titre)}" placeholder="ex. Regarnissage et sur-semis de la pelouse"></label>
        <label class="rw-f">Thème concerné
          <select data-pk="zone" data-p="${esc(p.id)}">
            <option value="">Toutes / général</option>
            ${S.zones
              .map((z) => `<option value="${esc(z.id)}" ${p.zone === z.id ? 'selected' : ''}>${esc(z.nom || 'Thème sans nom')}</option>`)
              .join('')}
          </select>
        </label>
        <label class="rw-f">Priorité
          <select data-pk="prio" data-p="${esc(p.id)}">
            ${C.priorities.map((x) => `<option value="${esc(x)}" ${p.prio === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}
          </select>
        </label>
        <label class="rw-f">Délai / période idéale<input type="text" data-pk="delai" data-p="${esc(p.id)}" value="${esc(p.delai)}" placeholder="ex. mars–avril"></label>
      </div>
      <div class="rw-label">Suite proposée</div>
      <div class="rw-chips">
        ${C.actions
          .map(
            (a) => `<label class="rw-chip ${(p.actions || []).includes(a) ? 'is-on' : ''}">
              <input type="checkbox" data-act="${esc(a)}" data-p="${esc(p.id)}" ${(p.actions || []).includes(a) ? 'checked' : ''}>${esc(a)}
            </label>`,
          )
          .join('')}
      </div>
      ${(p.actions || []).includes('Autre')
        ? `<label class="rw-f rw-f--mt">Préciser<input type="text" data-pk="actionAutre" data-p="${esc(p.id)}" value="${esc(p.actionAutre)}" placeholder="Précisez la suite à donner…"></label>`
        : ''}
      <label class="rw-f rw-f--mt">Description des travaux
        <textarea data-pk="desc" data-p="${esc(p.id)}" placeholder="Travaux, végétaux, fréquence d'entretien…">${esc(p.desc)}</textarea>
      </label>
    </div>`;
  }

  function stepProps() {
    return `<div class="rw-card">
      <h2>Propositions d'amélioration</h2>
      <p class="rw-h">Chaque proposition peut être reliée à un thème, priorisée, avec la suite proposée.</p>
      <button type="button" class="btn btn--primary btn--sm" data-addpr>+ Ajouter une proposition</button>
    </div>
    ${S.props.length ? S.props.map(propCard).join('') : '<div class="rw-empty">Aucune proposition pour l’instant.</div>'}`;
  }

  // ---------------------------------------------------------------------------
  // Étape 4 · Compte rendu + aperçu imprimable + e-mail
  // ---------------------------------------------------------------------------

  function reportHTML() {
    const i = S.info;
    const zones = S.zones || [];
    const props = S.props || [];
    const cnt = (e) => zones.filter((x) => x.etat === e).length;
    const np = zones.reduce((a, x) => a + (x.photos || []).length, 0);
    const rows = [];

    if (i.kind === 'Particulier') {
      rows.push(['Contact', i.contact], ['Surface', surf(i)]);
      rows.push(['Visite par', i.visiteur], ['Météo', i.meteo]);
    } else if (i.kind === 'Institution') {
      rows.push(['Surface', surf(i)], ['Météo', i.meteo]);
      rows.push(['Nature', i.instNature], ['Service / direction', i.instService]);
      rows.push(['SIRET', i.instSiret], ['Référent', [i.instRefNom, i.instRefFonction].filter(Boolean).join(' · ')]);
      rows.push(['Coordonnées référent', [i.instRefTel, i.instRefMail].filter(Boolean).join(' · ')]);
      rows.push(['Visite par', i.visiteur]);
    } else {
      rows.push(['Surface', surf(i)], ['Météo', i.meteo]);
      rows.push(
        ['Contact sur place', [i.siteNom, i.siteFonction].filter(Boolean).join(' · ')],
        ['Coordonnées', [i.siteTel, i.siteMail].filter(Boolean).join(' · ')],
      );
      if (i.kind === 'Résidence') {
        rows.push(['Syndic', i.syndic], ['Contact syndic', [i.syndicContact, i.syndicFonction].filter(Boolean).join(' · ')]);
        rows.push(['Coordonnées syndic', [i.syndicTel, i.syndicMail].filter(Boolean).join(' · ')]);
      }
      rows.push(['Visite par', i.visiteur]);
    }
    rows.push(['Objet', i.objet]);
    rows.push(['À la demande de', demList(i).join(', ')]);

    const sortedProps = [...props].sort(
      (a, b) => C.priorities.indexOf(a.prio) - C.priorities.indexOf(b.prio),
    );

    return `<div class="rw-report" id="rw-report">
      <div class="rw-report__banner">
        <div>
          <div class="rw-report__kick">Compte rendu de visite</div>
          <h2>${esc(i.client || 'Nom non renseigné')}</h2>
          <div class="rw-report__meta">
            <span>${esc(i.adresse || 'Adresse non renseignée')}</span>
            <span>${fdate(i.date)}${i.heure ? ' à ' + esc(i.heure) : ''}</span>
          </div>
        </div>
        <div class="rw-report__brand">greenflore</div>
      </div>

      <h3>Informations</h3>
      <table class="rw-table"><tbody>
        ${rows
          .filter(([, v]) => v)
          .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v).replace(/\n/g, '<br>')}</td></tr>`)
          .join('')}
      </tbody></table>

      <div class="rw-kpis">
        <div class="rw-kpi"><b>${zones.length}</b><span>thèmes abordés</span></div>
        <div class="rw-kpi"><b>${cnt('Dégradé') + cnt('Critique')}</b><span>thèmes dégradés ou critiques</span></div>
        <div class="rw-kpi"><b>${np}</b><span>photos</span></div>
        <div class="rw-kpi"><b>${props.length}</b><span>propositions</span></div>
      </div>

      <h3>Diagnostic de l'existant</h3>
      ${
        zones.length
          ? zones
              .map(
                (x) => `<div class="rw-zr">
                  <div class="rw-zr__head"><b>${esc(x.nom || 'Thème sans nom')}</b>
                    <span class="rw-note">· ${esc(typeLabel(x))}</span>
                    ${x.etat ? `<span class="rw-pill" style="background:${ECOL[x.etat] || '#294100'}">${esc(x.etat)}</span>` : ''}
                  </div>
                  ${x.probs && x.probs.length ? `<div class="rw-note">Problèmes : ${probsOf(x).map(esc).join(', ')}</div>` : ''}
                  ${x.obs ? `<div>${esc(x.obs).replace(/\n/g, '<br>')}</div>` : ''}
                  ${
                    x.photos && x.photos.length
                      ? `<div class="rw-photos rw-photos--report">
                          ${x.photos
                            .map(
                              (p) => `<figure><img src="${esc(p.url)}" alt="">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`,
                            )
                            .join('')}
                        </div>`
                      : ''
                  }
                </div>`,
              )
              .join('')
          : '<div class="rw-empty">Aucun thème renseigné.</div>'
      }

      <h3>Propositions d'amélioration</h3>
      ${
        sortedProps.length
          ? `<table class="rw-table rw-table--props"><thead><tr>
              <th>Proposition</th><th>Thème</th><th>Priorité</th><th>Délai</th><th>Suite proposée</th>
            </tr></thead><tbody>
            ${sortedProps
              .map((p) => {
                const z = zones.find((q) => q.id === p.zone);
                return `<tr>
                  <td><b>${esc(p.titre || '—')}</b>${p.desc ? `<br><small>${esc(p.desc).replace(/\n/g, '<br>')}</small>` : ''}</td>
                  <td>${esc(z ? z.nom || 'Thème sans nom' : 'Général')}</td>
                  <td><span class="rw-pill" style="background:${PCOL[p.prio] || '#5d6a48'}">${esc(p.prio || '—')}</span></td>
                  <td>${esc(p.delai || '—')}</td>
                  <td>${esc(actList(p).join(', ') || '—')}</td>
                </tr>`;
              })
              .join('')}
            </tbody></table>`
          : '<div class="rw-empty">Aucune proposition.</div>'
      }

      ${S.synth ? `<h3>Synthèse</h3><p>${esc(S.synth).replace(/\n/g, '<br>')}</p>` : ''}
      ${S.suite ? `<h3>Suite à donner</h3><p>${esc(S.suite).replace(/\n/g, '<br>')}</p>` : ''}
      <div class="rw-report__foot">Greenflore · ${esc(mailFrom)} · Compte rendu de visite – ${fdate(S.info.date)}</div>
    </div>`;
  }

  function mailText() {
    const i = S.info;
    const zones = S.zones || [];
    let t = `Bonjour${i.kind === 'Résidence' && i.syndicContact ? ' ' + i.syndicContact : ''},\n\n`;
    t += `Voici le compte rendu de notre visite des espaces verts${i.client ? ' (' + i.client + ')' : ''} du ${fdate(i.date)}${i.adresse ? ', ' + i.adresse : ''}.\n`;
    if (S.synth) t += `\nSYNTHÈSE\n${S.synth}\n`;
    if (zones.length) {
      t += `\nDIAGNOSTIC\n`;
      t += zones
        .map(
          (x) =>
            `- ${x.nom || 'Thème'} (${typeLabel(x)})${x.etat ? ' : ' + x.etat : ''}${x.probs && x.probs.length ? ' – ' + probsOf(x).join(', ') : ''}${x.obs ? '\n  ' + x.obs.replace(/\n/g, ' ') : ''}`,
        )
        .join('\n');
      t += '\n';
    }
    if (S.props.length) {
      t += `\nPROPOSITIONS D'AMÉLIORATION\n`;
      t += S.props
        .map(
          (p) =>
            `- [${p.prio || '—'}] ${p.titre || '—'}${p.delai ? ' (' + p.delai + ')' : ''}${actList(p).length ? ' - suite proposée : ' + actList(p).join(', ') : ''}${p.desc ? '\n  ' + p.desc.replace(/\n/g, ' ') : ''}`,
        )
        .join('\n');
      t += '\n';
    }
    if (S.suite) t += `\nSUITE À DONNER\n${S.suite}\n`;
    return `${t}\nCordialement,\n${i.visiteur || ''}`;
  }

  function mailLink() {
    const subject = `Compte rendu de visite – espaces verts${S.info.client ? ' – ' + S.info.client : ''}`;
    const body = $('[data-rw-mail-body]')?.value || mailText();
    return `mailto:${encodeURIComponent(S.to || '').replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  function stepReport() {
    return `<div class="rw-card rw-noprint">
      <h2>Synthèse &amp; suite</h2>
      <div class="rw-grid">
        <label class="rw-f rw-full">Synthèse générale
          <textarea data-k2="synth" placeholder="Impression d'ensemble, points forts, enjeux majeurs…">${esc(S.synth)}</textarea>
        </label>
        <label class="rw-f rw-full">Suite à donner
          <textarea data-k2="suite" placeholder="Devis à envoyer, prochaine visite, validation du client…">${esc(S.suite)}</textarea>
        </label>
      </div>
      <div class="rw-actions">
        <button type="button" class="btn btn--primary btn--sm" data-print>🖨 Imprimer / enregistrer en PDF</button>
      </div>
      <p class="rw-note">Le compte rendu ci-dessous se met à jour automatiquement. « Imprimer » permet aussi d'enregistrer en PDF.</p>
    </div>

    <div class="rw-card rw-noprint">
      <h2>Envoyer au client</h2>
      <label class="rw-f">E-mail du destinataire
        <input type="email" inputmode="email" data-k2="to" value="${esc(S.to)}" placeholder="client@exemple.fr">
      </label>
      <label class="rw-f rw-f--mt">Message (modifiable avant l'envoi)
        <textarea data-rw-mail-body style="min-height:200px">${esc(mailText())}</textarea>
      </label>
      <div class="rw-actions">
        <a class="btn btn--ghost btn--sm" id="rw-mail-link" href="#">✉ Ouvrir dans ma messagerie</a>
        <button type="button" class="btn btn--ghost btn--sm" data-copy>Copier le texte</button>
      </div>
      ${
        canSendEmail
          ? `<form class="rw-smtp" data-rw-smtp>
              <p class="rw-note">Envoi direct depuis la boîte configurée (${esc(mailFrom)}) :</p>
              <input type="hidden" name="_csrf" value="${esc(csrf)}">
              <label class="rw-f">Objet<input type="text" name="subject" value="Compte rendu de visite – ${esc(S.info.client || 'espaces verts')}" required></label>
              <div class="rw-actions"><button class="btn btn--primary btn--sm" type="submit">Envoyer par SMTP</button></div>
              <div class="rw-note" data-rw-mail-result></div>
            </form>`
          : '<p class="rw-note">Pour un envoi direct depuis la boîte Greenflore, active le SMTP dans <code>config/app.yaml</code> et le droit « Envoi client » sur ton compte.</p>'
      }
    </div>

    <div data-rw-report>${reportHTML()}</div>
    <div class="rw-card rw-noprint" style="text-align:center">
      <button type="button" class="btn btn--primary btn--sm" data-print>📄 Imprimer / PDF du compte rendu</button>
    </div>`;
  }

  // ---------------------------------------------------------------------------
  // Rendu & interactions
  // ---------------------------------------------------------------------------

  function render() {
    nav();
    const main = $('[data-rw-main]');
    main.innerHTML = [stepInfo, stepZones, stepProps, stepReport][S.step]();
    bind();
    window.GreenfloreAddress?.setup(main, {
      postal: null,
      city: null,
      onSelect: (geo) => {
        S.info.adresse = [geo.name || geo.label, [geo.postcode, geo.city].filter(Boolean).join(' ')]
          .filter(Boolean)
          .join(', ');
        save();
      },
    });
  }

  function zoneOf(el) {
    return S.zones.find((z) => z.id === el.closest('[data-z]')?.dataset.z);
  }
  function propOf(el) {
    return S.props.find((p) => p.id === el.closest('[data-p]')?.dataset.p || el.dataset.p);
  }

  function bind() {
    const main = $('[data-rw-main]');

    // Étape 1 : sélection d'un client du fichier
    const pick = main.querySelector('#rw-client-pick');
    if (pick) {
      pick.onchange = () => {
        const client = CLIENTS.find((c) => c.name === pick.value.trim());
        if (!client) return;
        S.client_id = client.id;
        S.info.client = client.name;
        if (client.address) S.info.adresse = client.address;
        save();
        render();
      };
    }

    main.querySelectorAll('[data-k]').forEach((el) => {
      el.oninput = () => {
        S.info[el.dataset.k] = el.value;
        save();
        $('[data-rw-title]').textContent = S.info.client || 'Nouveau compte rendu';
        $('[data-rw-sub]').textContent = `${S.info.adresse || 'Adresse non renseignée'} · ${fdate(S.info.date)}`;
      };
    });
    main.querySelectorAll('[data-k2]').forEach((el) => {
      el.oninput = () => {
        S[el.dataset.k2] = el.value;
        save();
        const mailBody = main.querySelector('[data-rw-mail-body]');
        if (mailBody && el.dataset.k2 !== 'to') mailBody.value = mailText();
        const link = main.querySelector('#rw-mail-link');
        if (link) link.href = mailLink();
        const preview = main.querySelector('[data-rw-report]');
        if (preview) {
          clearTimeout(window._rwPreviewTimer);
          window._rwPreviewTimer = setTimeout(() => {
            preview.innerHTML = reportHTML();
          }, 250);
        }
      };
    });
    main.querySelectorAll('[data-kind]').forEach((b) => {
      b.onclick = () => {
        S.info.kind = b.dataset.kind;
        save();
        render();
      };
    });
    main.querySelectorAll('[data-dem]').forEach((c) => {
      c.onchange = () => {
        const v = c.dataset.dem;
        const list = S.info.demandeurs || [];
        S.info.demandeurs = c.checked ? [...list, v] : list.filter((x) => x !== v);
        save();
        render();
      };
    });

    // Étape 2 : thèmes / diagnostic / photos
    main.querySelectorAll('[data-addz]').forEach((b) => {
      b.onclick = () => {
        S.zones.push({ id: uid(), nom: '', type: '', etat: '', probs: [], probAutre: '', typeAutre: '', obs: '', photos: [] });
        save();
        render();
        const cards = main.querySelectorAll('.rw-zone');
        cards[cards.length - 1]?.scrollIntoView({ behavior: 'smooth' });
      };
    });
    main.querySelectorAll('[data-zk]').forEach((el) => {
      el.oninput = () => {
        const z = zoneOf(el);
        const k = el.dataset.zk;
        z[k] = el.value;
        if (k === 'type') {
          const allowed = Object.values(C.problems).flat().concat('Autre');
          z.probs = (z.probs || []).filter((p) => allowed.includes(p));
          save();
          render();
        } else {
          save();
        }
      };
    });
    main.querySelectorAll('[data-etat]').forEach((b) => {
      b.onclick = () => {
        const z = S.zones.find((x) => x.id === b.dataset.z);
        if (!z) return;
        z.etat = z.etat === b.dataset.etat ? '' : b.dataset.etat;
        save();
        render();
      };
    });
    main.querySelectorAll('[data-prob]').forEach((c) => {
      c.onchange = () => {
        const z = zoneOf(c);
        const p = c.dataset.prob;
        const list = z.probs || [];
        z.probs = c.checked ? [...list, p] : list.filter((x) => x !== p);
        save();
        render();
      };
    });
    main.querySelectorAll('[data-delz]').forEach((b) => {
      b.onclick = () => {
        const z = S.zones.find((x) => x.id === b.dataset.delz);
        if (!z) return;
        if (!z.conf) {
          z.conf = true;
          b.textContent = 'Confirmer ?';
          setTimeout(() => {
            delete z.conf;
            b.textContent = 'Supprimer';
          }, 3500);
        } else {
          S.zones = S.zones.filter((x) => x !== z);
          S.props.forEach((p) => {
            if (p.zone === z.id) p.zone = '';
          });
          save();
          render();
        }
      };
    });
    main.querySelectorAll('[data-addp]').forEach((input) => {
      input.onchange = async () => {
        const zoneId = input.dataset.z;
        const fd = new FormData();
        fd.append('_csrf', csrf);
        fd.append('zone_id', zoneId);
        for (const file of input.files) fd.append('photos', file);
        const status = $('[data-rw-status]');
        if (status) status.textContent = 'Envoi des photos…';
        try {
          const r = await fetch(`/reports/${reportId}/photos`, { method: 'POST', body: fd });
          const json = await r.json();
          if (!r.ok || !json.ok) throw new Error(json.error || 'upload');
          const z = S.zones.find((x) => x.id === zoneId);
          if (z) z.photos = [...(z.photos || []), ...json.photos];
          if (status) status.textContent = '✓ Enregistré sur le serveur';
          render();
        } catch (e) {
          if (status) status.textContent = `⚠ ${e.message || 'Envoi de photo impossible'}`;
        }
      };
    });
    main.querySelectorAll('[data-delp]').forEach((b) => {
      b.onclick = async () => {
        const z = S.zones.find((x) => x.id === b.dataset.z);
        const photoId = Number(b.dataset.delp);
        const r = await fetch(`/reports/${reportId}/photos/${photoId}/delete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ _csrf: csrf }),
        });
        if (!r.ok) return;
        if (z) z.photos = (z.photos || []).filter((p) => p.id !== photoId);
        render();
      };
    });
    main.querySelectorAll('[data-cap]').forEach((el) => {
      el.onchange = async () => {
        const photoId = Number(el.dataset.cap);
        await fetch(`/reports/${reportId}/photos/${photoId}/caption`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ _csrf: csrf, caption: el.value }),
        });
      };
    });

    // Étape 3 : propositions
    main.querySelectorAll('[data-addpr]').forEach((b) => {
      b.onclick = () => {
        S.props.push({
          id: uid(),
          titre: '',
          zone: '',
          prio: 'Court terme',
          delai: '',
          actions: [],
          actionAutre: '',
          desc: '',
        });
        save();
        render();
      };
    });
    main.querySelectorAll('[data-pk]').forEach((el) => {
      const handler = () => {
        const p = propOf(el);
        if (p) p[el.dataset.pk] = el.value;
        save();
      };
      el.oninput = handler;
      el.onchange = handler;
    });
    main.querySelectorAll('[data-act]').forEach((c) => {
      c.onchange = () => {
        const p = S.props.find((x) => x.id === c.dataset.p);
        if (!p) return;
        const v = c.dataset.act;
        const list = p.actions || [];
        p.actions = c.checked ? [...list, v] : list.filter((x) => x !== v);
        save();
        render();
      };
    });
    main.querySelectorAll('[data-delpr]').forEach((b) => {
      b.onclick = () => {
        const p = S.props.find((x) => x.id === b.dataset.delpr);
        if (!p) return;
        if (!p.conf) {
          p.conf = true;
          b.textContent = 'Confirmer ?';
          setTimeout(() => {
            delete p.conf;
            b.textContent = 'Supprimer';
          }, 3500);
        } else {
          S.props = S.props.filter((x) => x !== p);
          save();
          render();
        }
      };
    });

    // Étape 4 : impression, copie, e-mail
    main.querySelectorAll('[data-print]').forEach((b) => {
      b.onclick = () => window.print();
    });
    const copy = main.querySelector('[data-copy]');
    if (copy) {
      copy.onclick = async () => {
        const text = $('[data-rw-mail-body]')?.value || mailText();
        try {
          await navigator.clipboard.writeText(text);
          copy.textContent = '✓ Texte copié';
          setTimeout(() => (copy.textContent = 'Copier le texte'), 2000);
        } catch {
          copy.textContent = 'Copie impossible';
        }
      };
    }
    const link = main.querySelector('#rw-mail-link');
    if (link) {
      link.href = mailLink();
      const body = main.querySelector('[data-rw-mail-body]');
      if (body) body.oninput = () => (link.href = mailLink());
    }
    const smtp = main.querySelector('[data-rw-smtp]');
    if (smtp) {
      smtp.onsubmit = async (ev) => {
        ev.preventDefault();
        const result = smtp.querySelector('[data-rw-mail-result]');
        const fd = new FormData(smtp);
        fd.set('to', S.to || '');
        const r = await fetch(`/reports/${reportId}/mail`, { method: 'POST', body: fd });
        const json = await r.json();
        if (result) result.textContent = json.ok ? '✓ E-mail envoyé.' : `⚠ ${json.error || 'Envoi impossible'}`;
      };
    }
  }

  $('[data-rw-prev]').onclick = () => go(S.step - 1);
  $('[data-rw-next]').onclick = () => go(S.step + 1);
  render();
})();
