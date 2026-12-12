(() => {
  'use strict';
  const $ = (q, root = document) => root.querySelector(q);
  const $$ = (q, root = document) => [...root.querySelectorAll(q)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const slug = value => String(value || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
  const validColor = value => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : '';
  /** Images may be uploaded media (/media/12), embedded data URIs (older content) or https links. */
  const safeImage = value => {
    const text = String(value || '').trim();
    if (/^\/media\/\d+$/.test(text)) return text;
    if (/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(text)) return text;
    try { const u = new URL(text, location.origin); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; }
  };
  const safeLink = value => {
    if (!String(value || '').trim()) return '';
    try { const u = new URL(String(value || ''), location.origin); return ['https:', 'mailto:', 'tel:'].includes(u.protocol) ? u.href : ''; } catch { return ''; }
  };
  const cap = value => String(value || '').trim().slice(0, 1).toUpperCase() || 'D';
  const telHref = phone => `tel:${String(phone || '').replace(/[^+\d]/g, '')}`;
  const fmtBytes = n => !n ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
  const fmtDate = iso => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const headingHtml = text => esc(text).replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');

  const SECTION_LABELS = { about: 'About', resume: 'Résumé', projects: 'Work', experience: 'Experience', skills: 'Skills', education: 'Education', certifications: 'Courses', achievements: 'Achievements', gallery: 'Gallery', sports: 'Sports', interests: 'Interests', contact: 'Contact' };
  const SOCIALS = [[/github/i, 'GH'], [/linkedin/i, 'in'], [/twitter|x\.com/i, 'X'], [/instagram/i, 'IG'], [/youtube|youtu\.be/i, 'YT'], [/leetcode/i, 'LC'], [/kaggle/i, 'KG'], [/medium/i, 'M'], [/wa\.me|whatsapp/i, 'WA'], [/facebook/i, 'f']];
  const monogram = (label, href) => (SOCIALS.find(([re]) => re.test(`${label} ${href}`)) || [0, cap(label)])[1];

  function withDefaults(saved, defaults) {
    return {
      ...defaults, ...saved,
      profile: { ...defaults.profile, ...(saved.profile || {}) },
      resume: { ...defaults.resume, ...(saved.resume || {}) },
      gallery: Array.isArray(saved.gallery) ? saved.gallery : [],
      sports: Array.isArray(saved.sports) ? saved.sports : [],
      gallerySettings: { ...defaults.gallerySettings, ...(saved.gallerySettings || {}) },
      layout: { ...defaults.layout, ...(saved.layout || {}), hidden: { ...(saved.layout?.hidden || {}) }, nav: { ...defaults.layout?.nav, ...(saved.layout?.nav || {}) }, navLabels: { ...(saved.layout?.navLabels || {}) }, text: { ...(saved.layout?.text || {}) } },
      contactForm: { ...defaults.contactForm, ...(saved.contactForm || {}) },
      seo: { ...defaults.seo, ...(saved.seo || {}) },
      appearance: { ...defaults.appearance, ...(saved.appearance || {}), sections: { ...defaults.appearance?.sections, ...(saved.appearance?.sections || {}) } }
    };
  }

  let serverMode = true;

  async function load() {
    let content, resume = { available: false };
    let localPreview = false, defaults = {};
    try { const response = await fetch('content.json', { headers: { Accept: 'application/json' } }); if (response.ok) defaults = await response.json(); } catch { /* optional */ }
    try {
      const response = await fetch('/api/content', { headers: { Accept: 'application/json' } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The portfolio is unavailable.');
      content = withDefaults(data.content || {}, defaults); resume = data.resume || resume;
    } catch (error) {
      if (!['localhost', '127.0.0.1'].includes(location.hostname)) {
        $('main').innerHTML = `<div class="load-error"><h2>Portfolio is getting ready</h2><p>${esc(error.message)}</p><p>Please reload after the server and TiDB connection are available.</p></div>`;
        return;
      }
      try {
        const preview = await fetch('content.json', { headers: { Accept: 'application/json' } });
        if (!preview.ok) throw error;
        content = withDefaults(await preview.json(), defaults); localPreview = true; serverMode = false;
        resume = { available: true, source: 'bundled', name: 'Deepak-Resume.pdf' };
      } catch {
        $('main').innerHTML = `<div class="load-error"><h2>Portfolio is getting ready</h2><p>${esc(error.message)}</p><p>Open this project’s <code>public</code> folder with Live Server, or start the Node server.</p></div>`;
        return;
      }
    }
    render(content, resume);
    if (localPreview) {
      const notice = document.createElement('aside');
      notice.className = 'preview-notice';
      notice.textContent = 'Local preview · showing starter content. Admin editing, uploads and the contact form need the Node server.';
      document.body.prepend(notice);
    }
  }

  function render(content, resume) {
    window.portfolioContent = content;
    const p = content.profile || {};
    const resumeOn = content.resume?.enabled !== false && resume.available;
    const resumeHref = serverMode ? '/api/resume' : 'Deepak-Resume.pdf';
    const resumeView = serverMode ? '/api/resume/view' : 'Deepak-Resume.pdf';

    /* ---------- SEO + brand ---------- */
    document.title = content.settings?.siteTitle || `${p.name || 'Portfolio'} | Portfolio`;
    const description = (content.seo?.description || `${p.name || 'Deepak'} — ${p.role || 'Software developer'}. ${p.bio || ''}`).slice(0, 300);
    const setMeta = (sel, value) => { const el = $(sel); if (el) el.content = value; };
    setMeta('meta[name="description"]', description); setMeta('meta[property="og:title"]', document.title); setMeta('meta[property="og:description"]', description);
    const ogImage = safeImage(content.seo?.ogImage) || safeImage((p.photos || [])[0] || p.avatar);
    if (ogImage) setMeta('meta[property="og:image"]', new URL(ogImage, location.origin).href);
    const first = String(p.name || 'Deepak').trim().split(/\s+/)[0];
    $('#brand-initial').innerHTML = `${esc(cap(p.name))}<span>.</span>`; $('#footer-initial').innerHTML = `${esc(cap(p.name))}<span>.</span>`;
    $('#brand-label').innerHTML = `${esc(first.toUpperCase())}<span class="wordmark-dot">/</span>PORTFOLIO`; $('#footer-label').innerHTML = $('#brand-label').innerHTML;
    if (content.settings?.footerNote) $('#footer-note').textContent = content.settings.footerNote;

    /* ---------- profile (hero) ---------- */
    $('#hero-role').textContent = p.role || 'Portfolio';
    $('#hero-name').textContent = p.name || 'Deepak';
    $('#hero-title').textContent = p.headline || '';
    $('#hero-bio').textContent = p.bio || '';
    const statusText = String(p.status || '').trim();
    $('#profile-status').hidden = !(p.statusVisible !== false && statusText);
    $('#profile-status-text').textContent = statusText;
    $('#portrait-name').textContent = p.name || '';
    $('#portrait-tagline').textContent = p.tagline || p.role || '';
    $('#portrait-initial').textContent = cap(p.name);

    const photos = [...new Set([p.avatar, ...(p.photos || [])].map(safeImage).filter(Boolean))];
    const portrait = $('#portrait'), thumbs = $('#portrait-thumbs');
    portrait.classList.toggle('has-photo', photos.length > 0);
    const showPhoto = index => {
      $$('img', portrait).forEach(img => img.remove());
      portrait.insertAdjacentHTML('afterbegin', `<img src="${esc(photos[index])}" alt="Portrait of ${esc(p.name)}" ${index ? '' : 'fetchpriority="high"'}>`);
      $$('button', thumbs).forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    };
    if (photos.length) {
      showPhoto(0);
      thumbs.innerHTML = photos.length > 1 ? photos.map((src, i) => `<button type="button" data-photo="${i}" aria-pressed="${i === 0}" aria-label="Show photo ${i + 1}"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join('') : '';
      thumbs.onclick = event => { const b = event.target.closest('[data-photo]'); if (b) showPhoto(Number(b.dataset.photo)); };
    } else thumbs.innerHTML = '';

    const socials = [['GitHub', p.github], ['LinkedIn', p.linkedin], ['Website', p.website], ...(p.socials || []).map(s => [s.label, s.url])]
      .map(([label, url]) => [String(label || '').trim(), safeLink(url)]).filter(([label, href]) => label && href);
    $('#hero-social').innerHTML = socials.map(([label, href]) => `<a class="social-chip" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}"><b>${esc(monogram(label, href))}</b><span>${esc(label)}</span></a>`).join('');

    const heroResume = $('#hero-resume');
    heroResume.hidden = !(resumeOn && content.resume?.showInHero !== false);
    heroResume.href = resumeHref; if (!serverMode) heroResume.download = 'Deepak-Resume.pdf';
    $('#hero-resume-meta').textContent = resume.size ? `PDF · ${fmtBytes(resume.size)}` : 'PDF';

    const facts = [];
    if (p.location) facts.push(['Based in', p.location, '⌖']);
    if (p.email) facts.push(['Email', p.email, '✉', `mailto:${p.email}`]);
    if (p.phone) facts.push(['Phone', p.phone, '☏', telHref(p.phone)]);
    if ((p.languages || []).length) facts.push(['Languages', p.languages.join(' · '), '文']);
    if ((p.openTo || []).length) facts.push(['Open to', p.openTo.join(' · '), '✦']);
    $('#profile-facts').innerHTML = facts.map(([label, value, icon, href]) => `<${href ? `a href="${esc(href)}"` : 'div'} class="fact"><span class="fact-icon" aria-hidden="true">${icon}</span><span class="fact-text"><small>${esc(label)}</small><b>${esc(value)}</b></span></${href ? 'a' : 'div'}>`).join('');

    const ticker = (content.skillGroups || []).flatMap(g => g.items || []).slice(0, 8);
    $('#marquee-track').innerHTML = [...ticker, ...ticker].map(item => `<span>✳ ${esc(String(item).toUpperCase())}</span>`).join('');
    $('.signal-marquee').hidden = !ticker.length;

    /* ---------- about ---------- */
    $('#about-copy').textContent = p.about || '';
    $('#about-detail').textContent = p.bio || '';
    $('#about-meta').innerHTML = [
      p.location ? `<span class="meta-pill"><span>⌖</span>${esc(p.location)}</span>` : '',
      p.email ? `<a class="meta-pill" href="mailto:${esc(p.email)}"><span>✉</span>${esc(p.email)}</a>` : '',
      p.phone ? `<a class="meta-pill" href="${esc(telHref(p.phone))}"><span>↗</span>${esc(p.phone)}</a>` : ''
    ].join('');
    $('#metrics').innerHTML = (content.highlights || []).map(item => `<div class="metric"><strong>${esc(item.value)}</strong><span>${esc(item.label)}</span><small>${esc(item.note)}</small></div>`).join('');

    /* ---------- résumé ---------- */
    $('#resume-title').textContent = content.resume?.title || 'My résumé';
    $('#resume-desc').textContent = content.resume?.description || '';
    $('#resume-meta').innerHTML = ['<span>PDF</span>', resume.size ? `<span>${fmtBytes(resume.size)}</span>` : '', resume.updatedAt ? `<span>Updated ${esc(fmtDate(resume.updatedAt))}</span>` : ''].join('');
    const dl = $('#resume-download'); dl.href = resumeHref; if (!serverMode) dl.download = 'Deepak-Resume.pdf';
    const view = $('#resume-view'); view.href = resumeView; view.hidden = content.resume?.showPreview === false;
    const latestEdu = (content.education || [])[0], latestExp = (content.experience || [])[0];
    const topSkills = (content.skillGroups || []).flatMap(g => g.items || []).slice(0, 10);
    $('#resume-snapshot').innerHTML = [
      latestEdu ? `<div class="snap"><small>Education</small><b>${esc(latestEdu.qualification)}</b><span>${esc([latestEdu.institution, latestEdu.period].filter(Boolean).join(' · '))}</span></div>` : '',
      latestExp ? `<div class="snap"><small>Experience</small><b>${esc(latestExp.role)}</b><span>${esc([latestExp.organization, latestExp.period].filter(Boolean).join(' · '))}</span></div>` : '',
      topSkills.length ? `<div class="snap"><small>Core skills</small><div class="snap-chips">${topSkills.map(s => `<i>${esc(s)}</i>`).join('')}</div></div>` : '',
      p.email ? `<div class="snap"><small>Contact</small><b>${esc(p.email)}</b>${p.phone ? `<span>${esc(p.phone)}</span>` : ''}</div>` : ''
    ].join('');

    /* ---------- work, experience, skills, education ---------- */
    const projects = content.projects || [];
    $('#project-grid').innerHTML = projects.map((project, i) => {
      const image = safeImage(project.image), tech = (project.technologies || []).slice(0, 5);
      const icon = ({ 'college-erp': '⌘', ecommerce: '↗', 'study-material': '▤' })[project.id] || String(i + 1).padStart(2, '0');
      const live = safeLink(project.liveUrl), repo = safeLink(project.repoUrl);
      return `<article class="project-card reveal"><div class="project-art">${image ? `<img src="${esc(image)}" alt="${esc(project.name)} project image" loading="lazy">` : ''}<span class="project-symbol">${esc(icon)}</span></div><div class="project-content"><div class="project-topline"><span>${esc(project.category || 'Selected project')}</span><span class="project-number">0${i + 1}</span></div><h3>${esc(project.name)}</h3><p>${esc(project.summary)}</p><div class="tech-list">${tech.map(t => `<span>${esc(t)}</span>`).join('')}</div><div class="project-links"><button type="button" data-project="${esc(project.id)}">Project details ↗</button>${live ? `<a href="${esc(live)}" target="_blank" rel="noopener noreferrer">Live project ↗</a>` : ''}${repo ? `<a href="${esc(repo)}" target="_blank" rel="noopener noreferrer">Source ↗</a>` : ''}</div></div></article>`;
    }).join('');
    $('#experience-list').innerHTML = (content.experience || []).map(item => `<article class="timeline-item reveal"><div class="timeline-date">${esc(item.period)}</div><div class="timeline-content"><h3>${esc(item.role)}</h3>${item.organization ? `<div class="timeline-org">${esc(item.organization)}${item.location ? ` · ${esc(item.location)}` : ''}</div>` : ''}<p>${esc(item.summary)}</p>${(item.points || []).length ? `<ul>${item.points.map(point => `<li>${esc(point)}</li>`).join('')}</ul>` : ''}</div></article>`).join('');
    $('#skill-grid').innerHTML = (content.skillGroups || []).map((group, i) => `<article class="skill-card reveal"><div class="skill-card-top"><h3>${esc(group.name)}</h3><span class="skill-index">0${i + 1}</span></div><div class="skill-chips">${(group.items || []).map(item => `<span>${esc(item)}</span>`).join('')}</div></article>`).join('');
    $('#education-list').innerHTML = (content.education || []).map(item => `<article class="education-card reveal"><div class="education-mark">${esc((item.qualification || 'ED').split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase())}</div><div class="education-main"><h3>${esc(item.qualification)}</h3><p>${esc(item.institution)}${item.location ? ` · ${esc(item.location)}` : ''}</p>${item.result ? `<span class="education-result">${esc(item.result)}</span>` : ''}</div><div class="education-period">${esc(item.period)}</div></article>`).join('');
    $('#certificate-grid').innerHTML = (content.certifications || []).map(item => {
      const image = safeImage(item.image), link = safeLink(item.credentialUrl);
      const body = `<span class="certificate-icon">✳</span><h3>${esc(item.name)}</h3><p>${esc(item.issuer)}${item.date ? ` · ${esc(item.date)}` : ''}</p>`;
      return link ? `<a class="certificate-card reveal" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${image ? `<img src="${esc(image)}" alt="" loading="lazy">` : ''}${body}</a>` : `<article class="certificate-card reveal">${image ? `<img src="${esc(image)}" alt="" loading="lazy">` : ''}${body}</article>`;
    }).join('');
    const achievements = content.achievements || [];
    $('#achievement-grid').innerHTML = achievements.length ? achievements.map(item => `<article class="achievement-card reveal">${safeImage(item.image) ? `<img src="${esc(safeImage(item.image))}" alt="${esc(item.title)}" loading="lazy">` : ''}<span class="achievement-date">${esc(item.date || 'MILESTONE')}</span><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p></article>`).join('') : '<div class="empty-milestone reveal"><b>✳</b><span>More milestones are on the way.</span></div>';
    const sports = content.sports || [];
    $('#sport-grid').innerHTML = sports.map(item => `<article class="sport-card reveal">${safeImage(item.image) ? `<div class="sport-image"><img src="${esc(safeImage(item.image))}" alt="${esc(item.name || 'Sports activity')}" loading="lazy"></div>` : '<div class="sport-image sport-image-empty" aria-hidden="true"><span>✳</span></div>'}<div class="sport-copy"><div class="sport-meta"><span>${esc(item.category || 'SPORT & ACTIVITY')}</span>${item.period ? `<time>${esc(item.period)}</time>` : ''}</div><h3>${esc(item.name)}</h3>${item.level ? `<p class="sport-level">${esc(item.level)}</p>` : ''}${item.description ? `<p class="sport-description">${esc(item.description)}</p>` : ''}</div></article>`).join('');
    $('#interest-list').innerHTML = (content.interests || []).map((item, i) => `<span>${i === 0 ? '♟ ' : i === 1 ? '⌁ ' : '✳ '}${esc(item)}</span>`).join('');

    setupGallery(content);

    /* ---------- contact ---------- */
    const links = [];
    if (p.email) links.push(`<a href="mailto:${esc(p.email)}">${esc(p.email)} <span>↗</span></a>`);
    if (p.phone) links.push(`<a href="${esc(telHref(p.phone))}">${esc(p.phone)} <span>↗</span></a>`);
    for (const [label, href] of socials) links.push(`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)} <span>↗</span></a>`);
    links.push('<button type="button" class="vcard-button" id="save-contact">Save contact (.vcf) <span>↓</span></button>');
    $('#contact-links').innerHTML = links.join('');
    $('#contact-form-title').textContent = content.contactForm?.heading || 'Send me a message';
    $('#contact-form-note').textContent = content.contactForm?.note || '';
    $('#contact-form').hidden = content.contactForm?.enabled === false;
    $('#save-contact').addEventListener('click', () => {
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${p.name || ''}`, `TITLE:${p.role || ''}`, p.email ? `EMAIL:${p.email}` : '', p.phone ? `TEL:${p.phone}` : '', p.location ? `ADR:;;${p.location};;;;` : '', 'END:VCARD'].filter(Boolean);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/vcard' })); a.download = `${slug(p.name) || 'contact'}.vcf`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    setupContactForm();

    /* ---------- custom sections ---------- */
    $('#custom-sections').innerHTML = (content.customSections || []).map((item, i) => `<section class="section-shell section-pad custom-section" data-section="${esc(slug(item.id || `custom-${i + 1}`))}"><div class="section-wrap"><div class="section-kicker"><span>${String(i + 13).padStart(2, '0')}</span><span>MORE ABOUT ME</span></div><div class="custom-content"><p class="eyebrow-light">${esc(item.kicker || 'A little more')}</p><h2>${esc(item.title)}</h2><p>${esc(item.body)}</p></div></div></section>`).join('');

    /* ---------- appearance ---------- */
    const accent = validColor(content.appearance?.accent) || '#c4f06b';
    document.documentElement.style.setProperty('--accent', accent);
    document.documentElement.style.setProperty('--lime', accent);
    document.documentElement.style.setProperty('--font', content.appearance?.font === 'Arial' ? 'Arial, system-ui, sans-serif' : 'Manrope, Inter, system-ui, sans-serif');
    for (const section of $$('[data-section]')) {
      const style = content.appearance?.sections?.[section.dataset.section] || {};
      if (validColor(style.color)) section.style.backgroundColor = style.color;
      if (validColor(style.text)) section.style.setProperty('--section-text', style.text);
      const image = safeImage(style.image);
      if (image && !/[()"'\\]/.test(image)) section.style.backgroundImage = `linear-gradient(rgba(12,20,30,.76),rgba(12,20,30,.82)),url(${image})`;
    }

    applyLayout(content, { resumeOn, resumeHref });
    setupInteractions();
  }

  /** Section order, visibility, headings and the navigation bar — all driven by the admin "Sections & layout" tab. */
  function applyLayout(content, { resumeOn, resumeHref }) {
    const layout = content.layout || {};
    const main = $('#main'), anchor = $('#custom-sections');
    const galleryHasPhotos = (content.gallery || []).some(item => safeImage(item.image));
    const empty = { resume: !resumeOn, gallery: !galleryHasPhotos, sports: !(content.sports || []).length, interests: !(content.interests || []).length };
    const order = layout.order || Object.keys(SECTION_LABELS);
    order.forEach(id => { const el = document.getElementById(id); if (el) main.insertBefore(el, anchor); });

    let n = 0;
    for (const id of order) {
      const el = document.getElementById(id); if (!el) continue;
      const hide = Boolean(layout.hidden?.[id]) || empty[id];
      el.hidden = hide;
      if (hide) continue;
      n += 1;
      const num = $('.section-kicker span', el); if (num) num.textContent = String(n).padStart(2, '0');
      const t = layout.text?.[id] || {};
      if (t.kicker) { const k = $('.section-kicker span:last-child', el); if (k) k.textContent = t.kicker.toUpperCase(); }
      if (t.eyebrow) { const e = $('.eyebrow-light, .eyebrow', el); if (e) e.textContent = t.eyebrow; }
      if (t.title) { const h = $('h2', el); if (h) h.innerHTML = headingHtml(t.title); }
      if (t.aside) { const a = $('.section-aside', el); if (a) a.innerHTML = esc(t.aside).replace(/\n/g, '<br>'); }
    }

    const items = order.filter(id => document.getElementById(id) && !document.getElementById(id).hidden && layout.nav?.[id] !== false && id !== 'contact');
    const contactVisible = document.getElementById('contact') && !document.getElementById('contact').hidden;
    $('#site-nav').innerHTML = items.map(id => `<a href="#${id}">${esc(layout.navLabels?.[id] || SECTION_LABELS[id] || id)}</a>`).join('')
      + (resumeOn ? `<a class="nav-resume" href="${resumeHref}">Résumé <span>↓</span></a>` : '')
      + (contactVisible ? '<a class="nav-cta" href="#contact">Let’s talk <span>↗</span></a>' : '');
    const fab = $('#resume-fab'); fab.hidden = !(resumeOn && content.resume?.floatingButton !== false); fab.href = resumeHref;
  }

  /* ---------- gallery: filters, masonry/grid, lightbox ---------- */
  function setupGallery(content) {
    const settings = content.gallerySettings || {};
    const items = (content.gallery || []).map(item => ({ ...item, full: safeImage(item.image), small: safeImage(item.thumb) || safeImage(item.image) })).filter(item => item.full);
    const board = $('#gallery-board'), filters = $('#gallery-filters');
    const categories = [...new Set(items.map(item => String(item.category || '').trim()).filter(Boolean))];
    let current = 'All', visible = items;
    board.className = `gallery-board reveal layout-${settings.layout === 'grid' ? 'grid' : 'masonry'}`;
    const paint = () => {
      visible = current === 'All' ? items : items.filter(item => String(item.category || '').trim() === current);
      board.innerHTML = visible.map((item, i) => `<button type="button" class="g-item${item.featured ? ' is-featured' : ''}" data-index="${i}" aria-label="Open photo: ${esc(item.caption || item.alt || `Photo ${i + 1}`)}"><img src="${esc(item.small)}" alt="${esc(item.alt || item.caption || `Gallery photo ${i + 1}`)}" loading="lazy" decoding="async"><span class="g-zoom" aria-hidden="true">⤢</span>${settings.showCaptions !== false && (item.caption || item.category) ? `<span class="g-cap">${item.caption ? `<b>${esc(item.caption)}</b>` : ''}${item.category ? `<small>${esc(item.category)}</small>` : ''}</span>` : ''}</button>`).join('');
    };
    filters.hidden = !(settings.showFilters !== false && categories.length > 0);
    filters.innerHTML = `<button type="button" class="chip on" role="tab" aria-selected="true" data-cat="All">All <i>${items.length}</i></button>` + categories.map(cat => `<button type="button" class="chip" role="tab" aria-selected="false" data-cat="${esc(cat)}">${esc(cat)} <i>${items.filter(item => String(item.category || '').trim() === cat).length}</i></button>`).join('');
    filters.onclick = event => {
      const chip = event.target.closest('[data-cat]'); if (!chip) return;
      current = chip.dataset.cat;
      $$('.chip', filters).forEach(c => { const on = c === chip; c.classList.toggle('on', on); c.setAttribute('aria-selected', String(on)); });
      paint();
    };
    paint();

    const box = $('#lightbox'), img = $('#lightbox-img'), caption = $('#lightbox-caption'), count = $('#lightbox-count'), strip = $('#lightbox-thumbs'), play = $('#lightbox-play');
    let at = 0, timer = 0;
    const show = index => {
      at = (index + visible.length) % visible.length; const item = visible[at];
      img.src = item.full; img.alt = item.alt || item.caption || '';
      caption.innerHTML = `${item.caption ? `<b>${esc(item.caption)}</b>` : ''}${item.category ? `<small>${esc(item.category)}</small>` : ''}`;
      count.textContent = `${String(at + 1).padStart(2, '0')} / ${String(visible.length).padStart(2, '0')}`;
      $$('button', strip).forEach((b, i) => { b.classList.toggle('on', i === at); if (i === at) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
      const next = visible[(at + 1) % visible.length]; if (next) new Image().src = next.full;
    };
    const stop = () => { clearInterval(timer); timer = 0; play.setAttribute('aria-pressed', 'false'); play.textContent = '▶ Slideshow'; };
    const start = () => { play.setAttribute('aria-pressed', 'true'); play.textContent = '❚❚ Pause'; timer = setInterval(() => show(at + 1), 4000); };
    const open = index => {
      strip.innerHTML = visible.map((item, i) => `<button type="button" data-i="${i}" aria-label="Photo ${i + 1}"><img src="${esc(item.small)}" alt="" loading="lazy"></button>`).join('');
      strip.hidden = visible.length < 2; $('#lightbox-prev').hidden = $('#lightbox-next').hidden = play.hidden = visible.length < 2;
      show(index); if (!box.open) box.showModal();
    };
    board.onclick = event => { const b = event.target.closest('[data-index]'); if (b) open(Number(b.dataset.index)); };
    $('#lightbox-prev').onclick = () => { stop(); show(at - 1); };
    $('#lightbox-next').onclick = () => { stop(); show(at + 1); };
    $('#lightbox-close').onclick = () => box.close();
    play.onclick = () => (timer ? stop() : start());
    strip.onclick = event => { const b = event.target.closest('[data-i]'); if (b) { stop(); show(Number(b.dataset.i)); } };
    box.addEventListener('close', stop);
    box.addEventListener('click', event => { if (event.target === box || event.target.id === 'lightbox-stage') box.close(); });
    box.addEventListener('keydown', event => { if (event.key === 'ArrowLeft') { stop(); show(at - 1); } if (event.key === 'ArrowRight') { stop(); show(at + 1); } });
    let startX = null;
    $('#lightbox-stage').addEventListener('pointerdown', event => { startX = event.pointerType === 'touch' ? event.clientX : null; });
    $('#lightbox-stage').addEventListener('pointerup', event => { if (startX === null) return; const d = event.clientX - startX; startX = null; if (Math.abs(d) > 45) { stop(); show(at + (d < 0 ? 1 : -1)); } });
  }

  function setupContactForm() {
    const form = $('#contact-form'), status = $('#contact-status');
    form.onsubmit = async event => {
      event.preventDefault();
      const button = $('button[type="submit"]', form); status.className = 'form-status'; status.textContent = '';
      if (!serverMode) { status.className = 'form-status error'; status.textContent = 'The contact form works on the live site (Node server).'; return; }
      const data = Object.fromEntries(new FormData(form));
      button.disabled = true;
      try {
        const response = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not send your message.');
        form.reset(); status.className = 'form-status ok'; status.textContent = 'Thank you! Your message was sent — I’ll get back to you soon.';
      } catch (error) { status.className = 'form-status error'; status.textContent = error.message; }
      finally { button.disabled = false; }
    };
  }

  function setupInteractions() {
    const nav = $('#site-nav'), toggle = $('#menu-toggle');
    toggle.onclick = () => { const open = nav.classList.toggle('open'); toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation'); };
    nav.onclick = event => { if (event.target.closest('a')) { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); } };
    const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('visible'); observer.unobserve(entry.target); } }), { threshold: .12 });
    $$('.reveal').forEach(el => observer.observe(el));

    const links = new Map($$('a[href^="#"]', nav).map(a => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver(entries => entries.forEach(entry => { const a = links.get(entry.target.id); if (a && entry.isIntersecting) { links.forEach(x => x.classList.remove('active')); a.classList.add('active'); } }), { rootMargin: '-45% 0px -50% 0px' });
    links.forEach((_, id) => { const el = document.getElementById(id); if (el) spy.observe(el); });

    const fab = $('#resume-fab');
    const onScroll = () => fab.classList.toggle('show', scrollY > innerHeight * 0.7);
    addEventListener('scroll', onScroll, { passive: true }); onScroll();

    const dialog = $('#project-dialog'), dialogBody = $('#dialog-content');
    $('#project-grid').onclick = event => {
      const button = event.target.closest('[data-project]'); if (!button) return;
      const item = window.portfolioContent?.projects?.find(p => p.id === button.dataset.project); if (!item) return;
      const live = safeLink(item.liveUrl), repo = safeLink(item.repoUrl), image = safeImage(item.image);
      dialogBody.className = 'dialog-content';
      dialogBody.innerHTML = `<span class="dialog-category">${esc(item.category || 'Selected project')}</span><h2>${esc(item.name)}</h2>${image ? `<img src="${esc(image)}" alt="${esc(item.name)}">` : ''}<p>${esc(item.details || item.summary)}</p><div class="tech-list">${(item.technologies || []).map(t => `<span>${esc(t)}</span>`).join('')}</div><div class="dialog-actions">${live ? `<a href="${esc(live)}" target="_blank" rel="noopener noreferrer">Open live project ↗</a>` : ''}${repo ? `<a href="${esc(repo)}" target="_blank" rel="noopener noreferrer">View source ↗</a>` : ''}</div>`;
      dialog.showModal();
    };
    $('#dialog-close').onclick = () => dialog.close();
    dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  }

  load();
})();
