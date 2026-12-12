(() => {
  'use strict';
  const $ = (q, root = document) => root.querySelector(q);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const id = () => globalThis.crypto?.randomUUID?.() || `item-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const DEFAULT_ORDER = ['about', 'resume', 'projects', 'experience', 'skills', 'education', 'certifications', 'achievements', 'gallery', 'sports', 'interests', 'contact'];
  function withDefaults(saved, defaults) {
    const d = defaults || {};
    const known = d.layout?.order || DEFAULT_ORDER;
    const order = [...new Set([...(Array.isArray(saved.layout?.order) ? saved.layout.order.filter(k => known.includes(k)) : []), ...known])];
    const merged = {
      ...d, ...saved,
      profile: { ...d.profile, ...(saved.profile || {}) },
      resume: { ...d.resume, ...(saved.resume || {}) },
      gallery: Array.isArray(saved.gallery) ? saved.gallery : [],
      sports: Array.isArray(saved.sports) ? saved.sports : [],
      gallerySettings: { ...d.gallerySettings, ...(saved.gallerySettings || {}) },
      layout: { ...d.layout, ...(saved.layout || {}), order, hidden: { ...(saved.layout?.hidden || {}) }, navLabels: { ...(saved.layout?.navLabels || {}) }, nav: { ...d.layout?.nav, ...(saved.layout?.nav || {}) }, text: { ...(saved.layout?.text || {}) } },
      seo: { ...d.seo, ...(saved.seo || {}) },
      contactForm: { ...d.contactForm, ...(saved.contactForm || {}) },
      appearance: {
        ...d.appearance, ...(saved.appearance || {}),
        sections: { ...d.appearance?.sections, ...(saved.appearance?.sections || {}) }
      }
    };
    merged.profile.socials = Array.isArray(merged.profile.socials) ? merged.profile.socials : [];
    merged.profile.languages = Array.isArray(merged.profile.languages) ? merged.profile.languages : [];
    merged.profile.openTo = Array.isArray(merged.profile.openTo) ? merged.profile.openTo : [];
    merged.profile.photos = [...new Set([merged.profile.avatar, ...(Array.isArray(merged.profile.photos) ? merged.profile.photos : [])].filter(Boolean))];
    return merged;
  }
  const names = {
    overview: 'Dashboard', profile: 'Profile & photos', resume: 'Résumé / CV', highlights: 'Stats & highlights', projects: 'Projects', experience: 'Experience',
    education: 'Education', skills: 'Skills', certifications: 'Courses & certificates', achievements: 'Achievements',
    gallery: 'Photo gallery', sports: 'Sports & activities', interests: 'Interests', customSections: 'Custom sections', layout: 'Sections & layout',
    design: 'Section design', messages: 'Messages', settings: 'Site settings',
    about: 'About', contact: 'Contact', hero: 'Profile (top of page)'
  };
  const nav = [
    ['overview', '⌂'], ['profile', '◉'], ['resume', '⇩'], ['gallery', '▧'], ['highlights', '✳'], ['projects', '▧'], ['experience', '⌁'],
    ['education', '▤'], ['skills', '⌘'], ['certifications', '◇'], ['achievements', '✦'], ['sports', '⚽'], ['interests', '♡'],
    ['customSections', '＋'], ['layout', '☰'], ['design', '◈'], ['messages', '✉'], ['settings', '⚙']
  ];
  let content = null, active = 'overview', saving = false, storageMode = 'tidb', stats = null, resumeMeta = { available: false };
  const openLayout = new Set();
  const loginScreen = $('#login-screen'), adminApp = $('#admin-app'), saveState = $('#save-state');

  async function request(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  }
  function showLogin() { adminApp.hidden = true; loginScreen.hidden = false; }
  async function enterStudio() {
    loginScreen.hidden = true; adminApp.hidden = false;
    try {
      const [result, defaults] = await Promise.all([
        request('/api/content'),
        fetch('content.json', { headers: { Accept: 'application/json' } }).then(response => response.ok ? response.json() : {}).catch(() => ({}))
      ]);
      content = withDefaults(result.content || {}, defaults);
      storageMode = result.storageMode || 'tidb';
      resumeMeta = result.resume || { available: false };
    } catch (e) { showNotice(`Portfolio data could not load: ${e.message}`, 'error'); }
    await refreshStats(); buildNav(); renderTab(active);
    setState(storageMode === 'local' ? 'Saved on this computer · TiDB disconnected' : 'All changes saved', storageMode === 'local' ? 'local' : '');
  }
  async function refreshStats() { try { stats = await request('/api/admin/stats'); } catch { stats = null; } }
  function buildNav() {
    $('#admin-nav').innerHTML = nav.map(([key, icon]) => `<button type="button" class="admin-nav-link ${key === active ? 'active' : ''}" data-tab="${key}"><span class="nav-symbol">${icon}</span><span>${esc(names[key])}</span>${key === 'projects' ? `<i>${content.projects?.length || 0}</i>` : ''}${key === 'messages' && stats?.messages?.unread ? `<i>${stats.messages.unread}</i>` : ''}</button>`).join('');
  }
  function setState(text, cls = '') { saveState.textContent = text; saveState.className = `save-state ${cls}`; }
  function showNotice(text, type = 'ok') {
    let node = $('#notice'); if (!node) { node = document.createElement('div'); node.id = 'notice'; node.className = 'notice'; document.body.appendChild(node); }
    node.className = `notice ${type}`; node.textContent = text; node.classList.add('visible');
    clearTimeout(showNotice.timer); showNotice.timer = setTimeout(() => node.classList.remove('visible'), 3500);
  }
  function get(path) { return path.split('.').reduce((value, part) => value?.[part], content); }
  function set(path, value) {
    const parts = path.split('.'); let node = content;
    for (const part of parts.slice(0, -1)) node = node[part];
    node[parts.at(-1)] = value; setState('Unsaved edits', 'dirty');
  }
  function input(label, value, path, type = 'text', placeholder = '') {
    return `<label class="editor-field"><span>${esc(label)}</span><input type="${type}" data-path="${esc(path)}" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;
  }
  function area(label, value, path, placeholder = '', rows = 4) {
    return `<label class="editor-field"><span>${esc(label)}</span><textarea rows="${rows}" data-path="${esc(path)}" placeholder="${esc(placeholder)}">${esc(value)}</textarea></label>`;
  }
  function lineList(label, values, path, hint = 'Separate each item with a new line.') {
    return `<label class="editor-field"><span>${esc(label)}</span><textarea rows="4" data-lines="${esc(path)}">${esc((values || []).join('\n'))}</textarea><small>${esc(hint)}</small></label>`;
  }
  function chipList(label, values, path) {
    return `<label class="editor-field"><span>${esc(label)}</span><input data-list="${esc(path)}" value="${esc((values || []).join(', '))}" placeholder="Java, React, MySQL"><small>Separate items with commas.</small></label>`;
  }
  function imageField(label, value, path) {
    const has = value ? `<span class="image-ready">Image added</span>` : '<span class="image-empty">No image selected</span>';
    const preview = /^(https:\/\/|\/media\/\d+$|data:image\/(png|jpeg|webp|gif);base64,)/i.test(String(value || '')) ? `<img src="${esc(value)}" alt="${esc(label)} preview" loading="lazy">` : '';
    return `<div class="editor-field image-field"><span>${esc(label)}</span><div class="image-tools"><input type="text" data-path="${esc(path)}" value="${esc(value)}" placeholder="https://… or upload a file"><label class="upload-button">Upload image<input type="file" accept="image/*" data-upload="${esc(path)}"></label></div>${preview ? `<div class="admin-image-preview">${preview}</div>` : ''}<small>${has} · Uploads are resized before saving.</small></div>`;
  }
  function card(title, hint, body, remove = '') {
    let actions = '';
    if (remove) {
      const parts = remove.split('.');
      const index = Number(parts.pop());
      const items = get(parts.join('.')) || [];
      actions = `<div class="card-actions"><button type="button" class="move-button" data-move="${esc(remove)}" data-direction="-1" aria-label="Move ${esc(title)} up" title="Move up" ${index <= 0 ? 'disabled' : ''}>↑</button><button type="button" class="move-button" data-move="${esc(remove)}" data-direction="1" aria-label="Move ${esc(title)} down" title="Move down" ${index >= items.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="remove-button" data-remove="${esc(remove)}">Delete</button></div>`;
    }
    return `<article class="editor-card"><div class="editor-card-heading"><div><h3>${esc(title)}</h3>${hint ? `<p>${esc(hint)}</p>` : ''}</div>${actions}</div>${body}</article>`;
  }
  function addButton(path, label, create) { return `<button type="button" class="add-button" data-add="${esc(path)}" data-create="${esc(JSON.stringify(create))}"><span>＋</span>${esc(label)}</button>`; }

  function renderTab(tab) {
    active = tab; buildNav(); $('#tab-title').textContent = names[tab];
    const root = $('#admin-content');
    if (!content) { root.innerHTML = '<div class="editor-card">Portfolio content is not available. Check the TiDB connection and reload.</div>'; return; }
    root.innerHTML = ({
      overview: dashboard, profile: profileEditor, resume: resumeEditor, layout: layoutEditor, messages: messagesEditor, highlights: highlightsEditor, projects: projectsEditor,
      experience: experienceEditor, education: educationEditor, skills: skillsEditor, certifications: certificatesEditor,
      achievements: achievementsEditor, gallery: galleryEditor, sports: sportsEditor, interests: interestsEditor, design: designEditor, customSections: customEditor,
      settings: settingsEditor
    })[tab]();
    $('#admin-sidebar').classList.remove('open');
    if (tab === 'messages') loadMessages();
    if (tab === 'overview' || tab === 'resume') refreshStats().then(() => { if (active === tab) { const el = $('[data-live-stats]'); if (el) el.innerHTML = liveStats(); buildNav(); } });
  }

  function dashboard() {
    const p = content.profile || {};
    return `${storageMode === 'local' ? '<div class="local-storage-banner"><b>Local admin mode</b><span>TiDB is currently unreachable. Your saved edits are stored in <code>data/local-content.json</code> on this computer and will sync to TiDB when it reconnects.</span></div>' : ''}<div class="welcome-panel"><div><span class="admin-kicker">YOUR PORTFOLIO, YOUR WAY</span><h2>Good morning, ${esc(p.name || 'Deepak')} <span>✳</span></h2><p>Keep your story current. Edit any section, add a new project or change the visual style from here.</p><a class="admin-primary" href="/" target="_blank" rel="noopener">Preview portfolio ↗</a></div><div class="welcome-art"><span>D.</span><i>01<br>CMS</i></div></div><div class="dashboard-stats" data-live-stats>${liveStats()}</div><div class="admin-section-heading"><div><span class="admin-kicker">QUICK ACCESS</span><h2>Pick up where you left off</h2></div></div><div class="quick-grid">${[['profile','◉','Edit your profile & photos','Change name, bio, photos'],['resume','⇩','Update your résumé','Upload a new PDF'],['gallery','▧','Manage the gallery','Upload & organise photos'],['layout','☰','Sections & layout','Show, hide, reorder'],['projects','▧','Add a project','Showcase work and links'],['messages','✉','Read messages','Contact form inbox']].map(([tab,icon,title,sub])=>`<button class="quick-card" data-goto="${tab}"><span>${icon}</span><strong>${title}</strong><small>${sub}</small><i>↗</i></button>`).join('')}</div><div class="admin-tip"><span>✳</span><p><b>Quick tip</b><br>Your edits become public only after you press <b>Save changes</b>.</p></div>`;
  }
  function highlightsEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">A SNAPSHOT OF THE JOURNEY</span><h2>Stats & highlights</h2><p>These stats appear below your about section. Use only figures that describe your real experience.</p></div><div class="collection-list">${(content.highlights || []).map((item,i)=>card(`Stat ${String(i+1).padStart(2,'0')}`,'Label, value and supporting note.',`${input('Label',item.label,`highlights.${i}.label`)}${input('Value',item.value,`highlights.${i}.value`)}${input('Note',item.note,`highlights.${i}.note`)}`,`highlights.${i}`)).join('')}</div>${addButton('highlights','Add a stat',{label:'New stat',value:'01',note:''})}`;
  }
  function projectsEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">YOUR WORK, MADE VISIBLE</span><h2>Projects</h2><p>Add projects, stack details, screenshots and working links. Project links show on the public card only when you provide them.</p></div><div class="collection-list">${(content.projects || []).map((item,i)=>card(`Project ${String(i+1).padStart(2,'0')} · ${item.name || 'Untitled'}`,'Edit the project card and its detail view.',`${input('Project name',item.name,`projects.${i}.name`)}${input('Category / type',item.category,`projects.${i}.category`)}${input('Short card description',item.summary,`projects.${i}.summary`)}${area('Full project details',item.details,`projects.${i}.details`,'What problem did it solve? What did you build?',4)}${chipList('Technologies',item.technologies,`projects.${i}.technologies`)}<div class="two-fields">${input('Live project URL',item.liveUrl,`projects.${i}.liveUrl`,'url','https://…')}${input('GitHub / source URL',item.repoUrl,`projects.${i}.repoUrl`,'url','https://github.com/…')}</div>${imageField('Project image / screenshot',item.image,`projects.${i}.image`)}<label class="toggle-field"><input type="checkbox" data-check="projects.${i}.featured" ${item.featured?'checked':''}><span>Feature this project</span></label>`,`projects.${i}`)).join('')}</div>${addButton('projects','Add project',{id:id(),name:'',category:'Project',summary:'',details:'',technologies:[],liveUrl:'',repoUrl:'',image:'',featured:false})}`;
  }
  function experienceEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">WHERE PRACTICE MEETS PROGRESS</span><h2>Experience</h2><p>Internships, jobs, freelance work or volunteering.</p></div><div class="collection-list">${(content.experience || []).map((item,i)=>card(`Role ${String(i+1).padStart(2,'0')} · ${item.role || 'Untitled'}`,'Your professional timeline.',`${input('Role / position',item.role,`experience.${i}.role`)}<div class="two-fields">${input('Organization (optional)',item.organization,`experience.${i}.organization`)}${input('Time period',item.period,`experience.${i}.period`)}</div>${input('Location (optional)',item.location,`experience.${i}.location`)}${area('Role summary',item.summary,`experience.${i}.summary`,'What did you work on?',4)}${lineList('Responsibilities / outcomes',item.points,`experience.${i}.points`)}`,`experience.${i}`)).join('')}</div>${addButton('experience','Add experience',{id:id(),role:'',organization:'',period:'',location:'',summary:'',points:[]})}`;
  }
  function educationEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">FOUNDATIONS & FOCUS</span><h2>Education</h2><p>Keep your qualifications, institution details and results up to date.</p></div><div class="collection-list">${(content.education || []).map((item,i)=>card(`Education ${String(i+1).padStart(2,'0')} · ${item.qualification || 'Untitled'}`,'Newest or most relevant entries can be moved to the top.',`${input('Qualification',item.qualification,`education.${i}.qualification`)}${input('Institution',item.institution,`education.${i}.institution`)}<div class="two-fields">${input('Location',item.location,`education.${i}.location`)}${input('Period',item.period,`education.${i}.period`)}</div><div class="two-fields">${input('Result / grade',item.result,`education.${i}.result`)}${input('Additional detail',item.details,`education.${i}.details`)}</div>`,`education.${i}`)).join('')}</div>${addButton('education','Add education',{id:id(),qualification:'',institution:'',location:'',period:'',result:'',details:''})}`;
  }
  function skillsEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">THE TOOLS IN YOUR KIT</span><h2>Skills</h2><p>Use groups to keep your technologies and foundations easy to scan.</p></div><div class="collection-list">${(content.skillGroups || []).map((item,i)=>card(`Skill group ${String(i+1).padStart(2,'0')} · ${item.name || 'Untitled'}`,'Group title and comma-separated skills.',`${input('Group name',item.name,`skillGroups.${i}.name`)}${chipList('Skills in this group',item.items,`skillGroups.${i}.items`)}`,`skillGroups.${i}`)).join('')}</div>${addButton('skillGroups','Add skill group',{id:id(),name:'New skill group',items:[]})}`;
  }
  function certificatesEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">COURSES, CERTIFICATES & TRAINING</span><h2>Learning record</h2><p>Add a proof link or image whenever you have one available.</p></div><div class="collection-list">${(content.certifications || []).map((item,i)=>card(`Certificate ${String(i+1).padStart(2,'0')} · ${item.name || 'Untitled'}`,'Course or training record.',`${input('Course / certificate name',item.name,`certifications.${i}.name`)}<div class="two-fields">${input('Issuer / platform',item.issuer,`certifications.${i}.issuer`)}${input('Year / date (optional)',item.date,`certifications.${i}.date`)}</div>${input('Credential link (optional)',item.credentialUrl,`certifications.${i}.credentialUrl`,'url','https://…')}${imageField('Certificate image (optional)',item.image,`certifications.${i}.image`)}`,`certifications.${i}`)).join('')}</div>${addButton('certifications','Add course or certificate',{id:id(),name:'',issuer:'',date:'',image:'',credentialUrl:''})}`;
  }
  function achievementsEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">MILESTONES WORTH SHARING</span><h2>Achievements</h2><p>The resume does not list separate awards, so this section starts empty. Add achievements when you are ready.</p></div><div class="collection-list">${(content.achievements || []).map((item,i)=>card(`Achievement ${String(i+1).padStart(2,'0')} · ${item.title || 'Untitled'}`,'Award, milestone or recognition.',`${input('Title',item.title,`achievements.${i}.title`)}<div class="two-fields">${input('Date / year',item.date,`achievements.${i}.date`)}${input('Issuer (optional)',item.issuer,`achievements.${i}.issuer`)}</div>${area('Description',item.description,`achievements.${i}.description`,'What did this achievement mean?',3)}${imageField('Photo / certificate image (optional)',item.image,`achievements.${i}.image`)}`,`achievements.${i}`)).join('')}</div>${addButton('achievements','Add achievement',{id:id(),title:'',date:'',issuer:'',description:'',image:''})}`;
  }
  function sportsEditor() {
    content.sports ||= [];
    content.appearance ||= { sections: {} };
    content.appearance.sections ||= {};
    content.appearance.sections.sports ||= { color: '#f5f6f2', text: '#17212e', image: '' };
    return `<div class="tab-intro"><span class="admin-kicker">SPORT, TEAMS & ACTIVE LIFE</span><h2>Sports & activities</h2><p>Add only the activities you want to share. Each entry can include your role, level, story and a photo.</p></div><div class="collection-list">${content.sports.map((item,i)=>card(`Activity ${String(i+1).padStart(2,'0')} · ${item.name || 'Untitled'}`,'Sport, team, competition or fitness milestone.',`${input('Sport / activity',item.name,`sports.${i}.name`)}<div class="two-fields">${input('Role / category (optional)',item.category,`sports.${i}.category`)}${input('Level, team or event (optional)',item.level,`sports.${i}.level`)}</div>${input('Year / period (optional)',item.period,`sports.${i}.period`)}${area('Story or achievement',item.description,`sports.${i}.description`,'What did you take part in or accomplish?',4)}${imageField('Sports photo (optional)',item.image,`sports.${i}.image`)}`,`sports.${i}`)).join('')}</div>${addButton('sports','Add sport or activity',{id:id(),name:'',category:'',level:'',period:'',description:'',image:''})}`;
  }
  function interestsEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">THE PERSON OFF SCREEN</span><h2>Interests</h2><p>List hobbies, sports or activities. Resume items are filled in; add sports or other interests here.</p></div>${card('Interests & hobbies','One item per line.',lineList('Your interests',content.interests,'interests','Each line becomes a public chip.'))}`;
  }
  function designEditor() {
    const sections = Object.entries(content.appearance.sections || {});
    return `<div class="tab-intro"><span class="admin-kicker">A LOOK THAT FEELS LIKE YOU</span><h2>Section design</h2><p>Every portfolio section has its own background and text colors. You can also add a background image URL.</p></div>${card('Accent color','Used for buttons, highlights and small details.',`<label class="color-row"><span>Portfolio accent</span><input type="color" data-path="appearance.accent" value="${esc(content.appearance.accent || '#c4f06b')}"><code>${esc(content.appearance.accent || '#c4f06b')}</code></label><label class="editor-field"><span>Portfolio font</span><select data-path="appearance.font"><option ${content.appearance.font==='Manrope'?'selected':''}>Manrope</option><option ${content.appearance.font==='Arial'?'selected':''}>Arial</option></select></label>`)}<div class="design-grid">${sections.map(([key,style])=>card(names[key] || key,`Background and text styling for ${key}.`, `<label class="color-row"><span>Background color</span><input type="color" data-path="appearance.sections.${key}.color" value="${esc(style.color || '#f5f6f2')}"><code>${esc(style.color || '#f5f6f2')}</code></label><label class="color-row"><span>Text color</span><input type="color" data-path="appearance.sections.${key}.text" value="${esc(style.text || (['hero','skills','contact'].includes(key)?'#f5f6ef':'#17212e'))}"><code>${esc(style.text || (['hero','skills','contact'].includes(key)?'#f5f6ef':'#17212e'))}</code></label>${input('Background image URL (optional)',style.image || '',`appearance.sections.${key}.image`,'url','https://…')}`)).join('')}</div>`;
  }
  function customEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">MAKE THE PORTFOLIO YOURS</span><h2>Custom sections</h2><p>Create extra sections for sports, volunteering, publications, a personal story or anything you want to show.</p></div><div class="collection-list">${(content.customSections || []).map((item,i)=>card(`Custom section ${String(i+1).padStart(2,'0')} · ${item.title || 'Untitled'}`,'Add a title, short eyebrow and body text.',`${input('Section title',item.title,`customSections.${i}.title`)}${input('Small label',item.kicker,`customSections.${i}.kicker`)}${area('Section content',item.body,`customSections.${i}.body`,'Write a few clear paragraphs…',5)}`,`customSections.${i}`)).join('')}</div>${addButton('customSections','Add custom section',{id:id(),title:'New section',kicker:'A little more',body:''})}`;
  }
  function settingsEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">FINISHING TOUCHES</span><h2>Site settings</h2><p>Control the browser title, résumé download and portfolio backups.</p></div>${card('Portfolio metadata','Used in the browser tab and page description.',`${input('Browser title',content.settings.siteTitle,'settings.siteTitle')}${input('Short tagline',content.settings.tagline,'settings.tagline')}`)}${card('Résumé download','Upload and manage your résumé from the Résumé / CV tab.',`<p class=\"admin-footnote\">Use the <b>Résumé / CV</b> tab to upload a new PDF, show or hide the download buttons and see download counts.</p><button type=\"button\" class=\"admin-ghost\" data-goto=\"resume\">Open Résumé / CV ↗</button>`)}${card('Contact form','The message form in the contact section. Messages arrive in the Messages tab.',`<label class=\"toggle-field\"><input type=\"checkbox\" data-check=\"contactForm.enabled\" ${content.contactForm.enabled!==false?'checked':''}><span>Show the contact form</span></label>${input('Form heading',content.contactForm.heading||'','contactForm.heading')}${input('Small note under the heading',content.contactForm.note||'','contactForm.note')}`)}${card('Footer','Text at the bottom of every page.',`${input('Footer note',content.settings.footerNote||'','settings.footerNote','text','Designed with intent. Built with curiosity.')}`)}${card('Backup and restore','Download a copy before large edits, or restore a backup from this portfolio.',`<div class="backup-actions"><button type="button" class="admin-ghost" data-export>Download JSON backup</button><label class="upload-button">Import backup<input type="file" accept="application/json,.json" data-import></label></div><small>Import loads the backup as unsaved edits. Review it, then press Save changes.</small>`)}`;
  }

  /* ====================================================================
     v2: media uploads, profile photos, résumé, gallery, sections & layout, messages
     ==================================================================== */
  const MAX_PHOTOS = 8, MAX_GALLERY = 80;
  const fmtBytes = n => !n ? '0 KB' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
  const fmtDate = iso => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };

  function imageToBlob(file, maxSide, quality) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`“${file.name}” could not be opened as an image.`)); };
      img.onload = async () => {
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        let q = quality, blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', q));
        while (blob && blob.size > 2.6 * 1024 * 1024 && q > 0.5) { q -= 0.1; blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', q)); }
        blob ? resolve(blob) : reject(new Error('Image could not be resized.'));
      };
      img.src = url;
    });
  }
  async function uploadBlob(blob, name) {
    const response = await fetch(`/api/admin/media?name=${encodeURIComponent(name)}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Upload failed.');
    return data;
  }
  /** Resizes in the browser and stores the picture on the server; returns its /media/… address. */
  async function uploadImage(file, { max = 1600, quality = 0.84, thumb = false } = {}) {
    if (!file.type.startsWith('image/')) throw new Error(`“${file.name}” is not an image.`);
    if (file.size > 30 * 1024 * 1024) throw new Error(`“${file.name}” is larger than 30 MB.`);
    const base = file.name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-').slice(0, 60) || 'photo';
    const full = await uploadBlob(await imageToBlob(file, max, quality), `${base}.jpg`);
    const small = thumb ? await uploadBlob(await imageToBlob(file, 640, 0.78), `${base}-thumb.jpg`) : null;
    return { url: full.url, thumb: small ? small.url : '' };
  }
  const syncAvatar = () => { content.profile.avatar = content.profile.photos[0] || ''; };
  const busy = (text) => { const el = $('#upload-status'); if (el) { el.textContent = text; el.hidden = !text; } };

  function liveStats() {
    const cards = [
      ['Résumé downloads', stats ? stats.resumeDownloads : '—', stats ? `${stats.resumeViews} online views` : 'Needs the server'],
      ['Unread messages', stats ? stats.messages.unread : '—', stats ? `${stats.messages.total} in total` : 'Contact form inbox'],
      ['Gallery photos', content.gallery?.length || 0, 'Visible in the gallery'],
      ['Projects', content.projects?.length || 0, 'Portfolio pieces']
    ];
    return cards.map(([title, value, note]) => `<div class="dashboard-stat"><span>${esc(title)}</span><strong>${esc(value)}</strong><small>${esc(note)}</small></div>`).join('');
  }

  /* ---------- profile ---------- */
  function photoManager() {
    const photos = content.profile.photos;
    return `<div class="photo-grid">${photos.map((src, i) => `<figure class="photo-tile ${i === 0 ? 'is-main' : ''}"><img src="${esc(src)}" alt="Profile photo ${i + 1}" loading="lazy">${i === 0 ? '<span class="tile-badge">Main photo</span>' : ''}<figcaption><button type="button" data-photo-main="${i}" ${i === 0 ? 'disabled' : ''}>Set as main</button><button type="button" data-photo-move="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move earlier">←</button><button type="button" data-photo-move="${i}" data-dir="1" ${i === photos.length - 1 ? 'disabled' : ''} aria-label="Move later">→</button><button type="button" class="danger" data-photo-remove="${i}">Remove</button></figcaption></figure>`).join('')}${photos.length < MAX_PHOTOS ? `<label class="photo-add"><input type="file" accept="image/*" multiple data-photo-upload><span>＋</span><b>Add photos</b><small>JPG, PNG or WebP · up to ${MAX_PHOTOS}</small></label>` : ''}</div><p class="admin-footnote">The first photo is the main portrait. Visitors can tap the others to switch. Photos are resized automatically.</p>`;
  }
  function profileEditor() {
    const p = content.profile;
    return `<div class="tab-intro"><span class="admin-kicker">YOUR FIRST IMPRESSION</span><h2>Profile & photos</h2><p>Everything shown in the profile section at the top of your portfolio. Edit any field, then press Save changes.</p></div>
    <div id="upload-status" class="upload-status" hidden></div>
    <div class="editor-grid">
      ${card('Identity', 'Your name, title and the first lines visitors read.', `${input('Display name', p.name, 'profile.name')}${input('Professional title', p.role, 'profile.role', 'text', 'e.g. Computer Science Engineer · Full-stack Developer')}${input('Headline', p.headline, 'profile.headline', 'text', 'e.g. I turn ideas into useful software.')}${input('Short tagline (under your photo)', p.tagline || '', 'profile.tagline', 'text', 'e.g. Full-stack developer · Problem solver')}${area('Short introduction', p.bio, 'profile.bio', 'A few sentences about what you build…', 5)}${area('About me (long story)', p.about, 'profile.about', 'Your story, interests and what motivates you…', 6)}`)}
      ${card('Profile photos', 'Add several photos — the first one is shown big, others become small switch buttons.', photoManager())}
      ${card('Availability & facts', 'Small details shown as cards under your profile.', `${input('Location', p.location, 'profile.location', 'text', 'City, state, country')}${input('Availability status', p.status || '', 'profile.status', 'text', 'e.g. Open to opportunities')}<label class="toggle-field"><input type="checkbox" data-check="profile.statusVisible" ${p.statusVisible !== false ? 'checked' : ''}><span>Show this status badge on the home page</span></label>${chipList('Languages', p.languages, 'profile.languages')}${chipList('Open to (roles you want)', p.openTo, 'profile.openTo')}`)}
      ${card('Contact & links', 'Contact details and the buttons shown under your name.', `${input('Email', p.email, 'profile.email', 'email')}${input('Phone', p.phone, 'profile.phone', 'tel')}${input('LinkedIn URL', p.linkedin, 'profile.linkedin', 'url', 'https://linkedin.com/in/…')}${input('GitHub URL', p.github, 'profile.github', 'url', 'https://github.com/…')}${input('Personal website URL', p.website, 'profile.website', 'url', 'https://…')}`)}
      ${card('More social links', 'Instagram, X, YouTube, LeetCode, Medium… add any link you like.', `${p.socials.map((item, i) => `<div class="social-row"><input data-path="profile.socials.${i}.label" value="${esc(item.label)}" placeholder="Label (e.g. Instagram)" aria-label="Link label"><input type="url" data-path="profile.socials.${i}.url" value="${esc(item.url)}" placeholder="https://…" aria-label="Link address"><button type="button" class="mini-danger" data-remove="profile.socials.${i}" aria-label="Remove link">✕</button></div>`).join('')}${addButton('profile.socials', 'Add a social link', { label: '', url: '' })}`)}
      ${card('Search & sharing (SEO)', 'How your portfolio appears in Google and when shared on WhatsApp / LinkedIn.', `${area('Page description', content.seo.description || '', 'seo.description', 'One or two sentences (max ~160 characters)…', 3)}${imageField('Share image (optional)', content.seo.ogImage || '', 'seo.ogImage')}<p class="admin-footnote">If left empty, your main profile photo is used.</p>`)}
    </div>`;
  }

  /* ---------- résumé ---------- */
  function resumeEditor() {
    const r = content.resume, m = resumeMeta || {};
    const fileCard = m.available
      ? `<div class="file-card"><div class="file-icon">PDF</div><div class="file-info"><b>${esc(r.fileName || m.name || 'Résumé.pdf')}</b><small>${esc(fmtBytes(m.size))}${m.updatedAt ? ` · updated ${esc(fmtDate(m.updatedAt))}` : ''} · ${r.fileId ? 'uploaded from admin' : 'default file shipped with the site'}</small></div><div class="file-actions"><a class="admin-ghost" href="${r.fileId ? `/media/${esc(r.fileId)}` : '/api/resume/view'}" target="_blank" rel="noopener">Preview ↗</a>${r.fileId ? '<button type="button" class="admin-ghost" data-resume-remove>Remove uploaded</button>' : ''}</div></div>`
      : '<div class="file-card is-empty"><div class="file-icon">PDF</div><div class="file-info"><b>No résumé available</b><small>Upload a PDF below. Visitors will see the download button once a file exists.</small></div></div>';
    return `<div class="tab-intro"><span class="admin-kicker">DOWNLOAD RÉSUMÉ</span><h2>Résumé / CV</h2><p>Upload your résumé PDF, choose where the download buttons appear and see how many people downloaded it.</p></div>
    <div id="upload-status" class="upload-status" hidden></div>
    <div class="editor-grid">
      ${card('Résumé file', 'PDF up to 5 MB. Uploading replaces the current file — press Save changes to publish.', `${fileCard}<label class="upload-button wide">${m.available ? 'Replace résumé (PDF)' : 'Upload résumé (PDF)'}<input type="file" accept="application/pdf,.pdf" data-resume-upload></label>${input('File name visitors get', r.fileName || '', 'resume.fileName', 'text', 'e.g. Deepak-Resume.pdf')}`)}
      ${card('How it appears', 'Control the résumé section and every download button.', `<label class="toggle-field"><input type="checkbox" data-check="resume.enabled" ${r.enabled !== false ? 'checked' : ''}><span>Enable résumé download on the website</span></label><label class="toggle-field"><input type="checkbox" data-check="resume.showInHero" ${r.showInHero !== false ? 'checked' : ''}><span>Show the big “Download résumé” button in the profile section</span></label><label class="toggle-field"><input type="checkbox" data-check="resume.showPreview" ${r.showPreview !== false ? 'checked' : ''}><span>Show a “View online” button (opens the PDF in a new tab)</span></label><label class="toggle-field"><input type="checkbox" data-check="resume.floatingButton" ${r.floatingButton !== false ? 'checked' : ''}><span>Show the floating “Résumé” button while scrolling</span></label>${input('Section title', r.title || '', 'resume.title', 'text', 'My résumé')}${area('Short description', r.description || '', 'resume.description', 'One or two lines above the download button…', 3)}`)}
      ${card('Activity', 'Counted every time a visitor downloads or views your résumé.', `<div class="dashboard-stats two" data-live-stats>${[['Downloads', stats ? stats.resumeDownloads : '—', 'Résumé saved by visitors'], ['Online views', stats ? stats.resumeViews : '—', 'Opened in the browser']].map(([t, v, n]) => `<div class="dashboard-stat"><span>${t}</span><strong>${esc(v)}</strong><small>${n}</small></div>`).join('')}</div>`)}
    </div>`;
  }

  /* ---------- gallery ---------- */
  function galleryEditor() {
    content.gallery ||= [];
    const s = content.gallerySettings, categories = [...new Set(content.gallery.map(g => String(g.category || '').trim()).filter(Boolean))];
    return `<div class="tab-intro"><span class="admin-kicker">MOMENTS, PLACES & PEOPLE</span><h2>Photo gallery</h2><p>Upload many photos at once, give them categories and captions, drag to reorder. Visitors can filter by category and open every photo in a full-screen viewer.</p></div>
    <div id="upload-status" class="upload-status" hidden></div>
    <div class="gallery-toolbar">
      <label class="upload-button big">＋ Upload photos<input type="file" accept="image/*" multiple data-gallery-upload></label>
      <label class="inline-field"><span>New photos go into category</span><input id="gallery-category" list="gallery-cats" placeholder="e.g. Travel" value="${esc(sessionStorage.getItem('gallery-category') || '')}"></label>
      <label class="inline-field"><span>Layout</span><select data-path="gallerySettings.layout"><option value="masonry" ${s.layout !== 'grid' ? 'selected' : ''}>Masonry (natural sizes)</option><option value="grid" ${s.layout === 'grid' ? 'selected' : ''}>Uniform grid</option></select></label>
      <label class="toggle-field"><input type="checkbox" data-check="gallerySettings.showFilters" ${s.showFilters !== false ? 'checked' : ''}><span>Category filters</span></label>
      <label class="toggle-field"><input type="checkbox" data-check="gallerySettings.showCaptions" ${s.showCaptions !== false ? 'checked' : ''}><span>Show captions</span></label>
    </div>
    <datalist id="gallery-cats">${categories.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    ${content.gallery.length ? `<p class="admin-footnote">${content.gallery.length} photo${content.gallery.length === 1 ? '' : 's'} · drag a card to reorder · ⭐ featured photos appear larger in the uniform grid.</p>` : '<div class="empty-admin"><b>No photos yet</b><span>Click “Upload photos” and select as many as you like. The gallery section stays hidden on your site until you add the first photo.</span></div>'}
    <div class="gallery-admin-grid">${content.gallery.map((item, i) => `<article class="g-tile" draggable="true" data-gdrag="${i}"><div class="g-thumb"><img src="${esc(item.thumb || item.image)}" alt="" loading="lazy"><span class="g-num">${String(i + 1).padStart(2, '0')}</span>${item.featured ? '<span class="g-star">⭐</span>' : ''}</div><div class="g-fields"><input data-path="gallery.${i}.caption" value="${esc(item.caption || '')}" placeholder="Caption" aria-label="Caption"><input data-path="gallery.${i}.category" list="gallery-cats" value="${esc(item.category || '')}" placeholder="Category" aria-label="Category"><input data-path="gallery.${i}.alt" value="${esc(item.alt || '')}" placeholder="Describe the photo (accessibility)" aria-label="Description"></div><div class="g-actions"><button type="button" data-gfeature="${i}" aria-pressed="${Boolean(item.featured)}" title="Feature">${item.featured ? '★ Featured' : '☆ Feature'}</button><button type="button" data-gmove="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move earlier">←</button><button type="button" data-gmove="${i}" data-dir="1" ${i === content.gallery.length - 1 ? 'disabled' : ''} aria-label="Move later">→</button><button type="button" class="danger" data-gremove="${i}">Delete</button></div></article>`).join('')}</div>`;
  }

  /* ---------- sections & layout ---------- */
  const SECTION_HINTS = { about: 'Your story and key numbers', resume: 'Résumé card with download button', projects: 'Project cards', experience: 'Internships & jobs', skills: 'Skill groups', education: 'Degrees & schools', certifications: 'Courses & certificates', achievements: 'Awards & milestones', gallery: 'Photo gallery (auto-hidden when empty)', sports: 'Sports & activities (auto-hidden when empty)', interests: 'Interest tags (auto-hidden when empty)', contact: 'Contact links & message form' };
  function layoutEditor() {
    const L = content.layout;
    return `<div class="tab-intro"><span class="admin-kicker">DESIGN THE PAGE</span><h2>Sections & layout</h2><p>Show or hide sections, change their order, choose what appears in the top menu and rewrite every heading. The profile section always stays at the top.</p></div>
    <div class="layout-list">${L.order.map((id, i) => {
      L.text[id] ||= {};
      const t = L.text[id], hidden = Boolean(L.hidden[id]), open = openLayout.has(id);
      return `<article class="layout-row ${hidden ? 'is-off' : ''}"><div class="layout-main"><span class="layout-num">${String(i + 1).padStart(2, '0')}</span><div class="layout-name"><b>${esc(names[id] || id)}</b><small>${esc(SECTION_HINTS[id] || '')}</small></div>
        <label class="switch"><input type="checkbox" data-layout-visible="${id}" ${hidden ? '' : 'checked'}><span>Visible</span></label>
        ${id === 'contact' ? '' : `<label class="switch"><input type="checkbox" data-layout-nav="${id}" ${L.nav?.[id] === false ? '' : 'checked'}><span>In menu</span></label>`}
        <div class="layout-move"><button type="button" data-layout-move="${id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button type="button" data-layout-move="${id}" data-dir="1" ${i === L.order.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button></div>
        <button type="button" class="layout-toggle" data-layout-open="${id}">${open ? 'Hide text ▴' : 'Edit text ▾'}</button></div>
        ${open ? `<div class="layout-text">${input('Menu label', L.navLabels[id] || '', `layout.navLabels.${id}`, 'text', 'Default: ' + (names[id] || id))}${input('Small label above the heading', t.eyebrow || '', `layout.text.${id}.eyebrow`, 'text', 'Leave empty for the default')}${area('Heading (use *word* for the highlighted part, new line = line break)', t.title || '', `layout.text.${id}.title`, 'e.g. Things I’ve\n*built.*', 3)}${area('Side note', t.aside || '', `layout.text.${id}.aside`, 'Short text on the right of the heading', 2)}${input('Section tag (top-left)', t.kicker || '', `layout.text.${id}.kicker`, 'text', 'e.g. SELECTED WORK')}</div>` : ''}</article>`;
    }).join('')}</div>
    <p class="admin-footnote">Custom sections you create always appear after these. Empty sections (no photos, no sports…) hide themselves automatically.</p>`;
  }

  /* ---------- messages ---------- */
  function messagesEditor() {
    return `<div class="tab-intro"><span class="admin-kicker">PEOPLE WHO WROTE TO YOU</span><h2>Messages</h2><p>Messages sent from the contact form on your website. Reply by email directly from here.</p></div><div id="messages-root" class="messages-list"><div class="empty-admin"><b>Loading messages…</b></div></div>`;
  }
  async function loadMessages() {
    const root = $('#messages-root'); if (!root) return;
    try {
      const { messages } = await request('/api/admin/messages');
      await refreshStats(); buildNav();
      root.innerHTML = messages.length ? messages.map(m => `<article class="message-card ${m.read ? '' : 'unread'}"><header><div><b>${esc(m.name)}</b><a href="mailto:${esc(m.email)}">${esc(m.email)}</a></div><time>${esc(fmtDate(m.createdAt))}</time></header><p>${esc(m.message)}</p><footer><a class="admin-primary" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re: your message')}">Reply by email ↗</a><button type="button" class="admin-ghost" data-msg-read="${m.id}" data-read="${m.read ? '0' : '1'}">${m.read ? 'Mark as unread' : 'Mark as read'}</button><button type="button" class="admin-ghost danger" data-msg-delete="${m.id}">Delete</button></footer></article>`).join('') : '<div class="empty-admin"><b>No messages yet</b><span>When someone uses the contact form on your website, their message will appear here.</span></div>';
    } catch (error) { root.innerHTML = `<div class="empty-admin"><b>Messages need the Node server</b><span>${esc(error.message)}</span></div>`; }
  }

  /* ---------- events for the new editors ---------- */
  document.addEventListener('click', async event => {
    const t = event.target;
    const dirty = text => setState(text || 'Unsaved edits', 'dirty');
    let el;
    if ((el = t.closest('[data-photo-main]'))) { const i = Number(el.dataset.photoMain), ph = content.profile.photos; ph.unshift(...ph.splice(i, 1)); syncAvatar(); dirty(); return renderTab('profile'); }
    if ((el = t.closest('[data-photo-move]'))) { const i = Number(el.dataset.photoMove), j = i + Number(el.dataset.dir), ph = content.profile.photos; if (j >= 0 && j < ph.length) { [ph[i], ph[j]] = [ph[j], ph[i]]; syncAvatar(); dirty(); renderTab('profile'); } return; }
    if ((el = t.closest('[data-photo-remove]'))) { if (!confirm('Remove this photo? Save changes to apply.')) return; content.profile.photos.splice(Number(el.dataset.photoRemove), 1); syncAvatar(); dirty(); return renderTab('profile'); }
    if ((el = t.closest('[data-gmove]'))) { const i = Number(el.dataset.gmove), j = i + Number(el.dataset.dir), g = content.gallery; if (j >= 0 && j < g.length) { [g[i], g[j]] = [g[j], g[i]]; dirty('Order changed · not saved yet'); renderTab('gallery'); } return; }
    if ((el = t.closest('[data-gfeature]'))) { const item = content.gallery[Number(el.dataset.gfeature)]; item.featured = !item.featured; dirty(); return renderTab('gallery'); }
    if ((el = t.closest('[data-gremove]'))) { if (!confirm('Delete this photo? Save changes to apply.')) return; content.gallery.splice(Number(el.dataset.gremove), 1); dirty(); return renderTab('gallery'); }
    if ((el = t.closest('[data-layout-move]'))) { const o = content.layout.order, i = o.indexOf(el.dataset.layoutMove), j = i + Number(el.dataset.dir); if (j >= 0 && j < o.length) { [o[i], o[j]] = [o[j], o[i]]; dirty('Order changed · not saved yet'); renderTab('layout'); } return; }
    if ((el = t.closest('[data-layout-open]'))) { const id = el.dataset.layoutOpen; openLayout.has(id) ? openLayout.delete(id) : openLayout.add(id); return renderTab('layout'); }
    if (t.closest('[data-resume-remove]')) { if (!confirm('Remove the uploaded résumé? The default file (if any) will be used instead. Save changes to apply.')) return; content.resume.fileId = null; await refreshResumeMeta(); dirty(); return renderTab('resume'); }
    if ((el = t.closest('[data-msg-read]'))) { try { await request(`/api/admin/messages/${el.dataset.msgRead}`, { method: 'PATCH', body: JSON.stringify({ read: el.dataset.read === '1' }) }); loadMessages(); } catch (e) { showNotice(e.message, 'error'); } return; }
    if ((el = t.closest('[data-msg-delete]'))) { if (!confirm('Delete this message permanently?')) return; try { await request(`/api/admin/messages/${el.dataset.msgDelete}`, { method: 'DELETE' }); loadMessages(); } catch (e) { showNotice(e.message, 'error'); } }
  });
  async function refreshResumeMeta() { try { const r = await request('/api/content'); resumeMeta = r.resume || { available: false }; } catch { /* keep */ } }

  document.addEventListener('change', async event => {
    const t = event.target;
    if (t.dataset.layoutVisible) { content.layout.hidden[t.dataset.layoutVisible] = !t.checked; setState('Unsaved edits', 'dirty'); return renderTab('layout'); }
    if (t.dataset.layoutNav) { content.layout.nav[t.dataset.layoutNav] = t.checked; setState('Unsaved edits', 'dirty'); return; }
    if (t.hasAttribute('data-photo-upload') && t.files?.length) {
      const files = [...t.files].slice(0, MAX_PHOTOS - content.profile.photos.length); let done = 0;
      for (const file of files) {
        try { busy(`Uploading photo ${done + 1} of ${files.length}…`); const r = await uploadImage(file, { max: 1400, quality: 0.86 }); content.profile.photos.push(r.url); done++; }
        catch (e) { showNotice(e.message, 'error'); }
      }
      busy(''); syncAvatar(); t.value = ''; if (done) { setState('Photos added · not saved yet', 'dirty'); showNotice(`${done} photo${done > 1 ? 's' : ''} added. Press Save changes to publish.`); } return renderTab('profile');
    }
    if (t.hasAttribute('data-gallery-upload') && t.files?.length) {
      const category = ($('#gallery-category')?.value || '').trim(); sessionStorage.setItem('gallery-category', category);
      const room = MAX_GALLERY - content.gallery.length, files = [...t.files].slice(0, Math.max(0, room)); let done = 0;
      for (const file of files) {
        try {
          busy(`Uploading photo ${done + 1} of ${files.length}…`);
          const r = await uploadImage(file, { max: 1800, quality: 0.82, thumb: true });
          content.gallery.push({ id: id(), image: r.url, thumb: r.thumb, caption: '', alt: '', category, featured: false }); done++;
        } catch (e) { showNotice(e.message, 'error'); }
      }
      busy(''); t.value = ''; if (done) { setState('Photos added · not saved yet', 'dirty'); showNotice(`${done} photo${done > 1 ? 's' : ''} uploaded. Add captions, then press Save changes.`); } return renderTab('gallery');
    }
    if (t.hasAttribute('data-resume-upload') && t.files?.[0]) {
      const file = t.files[0];
      try {
        if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) throw new Error('Please choose a PDF file.');
        if (file.size > 5 * 1024 * 1024) throw new Error('The PDF is larger than 5 MB. Compress it and try again.');
        busy('Uploading résumé…');
        const r = await uploadBlob(file.type === 'application/pdf' ? file : new Blob([await file.arrayBuffer()], { type: 'application/pdf' }), file.name);
        content.resume.fileId = r.id; if (!content.resume.fileName || content.resume.fileName === 'Deepak-Resume.pdf') content.resume.fileName = file.name.replace(/[^\w.\- ()]+/g, '_');
        resumeMeta = { available: true, size: r.size, updatedAt: new Date().toISOString(), source: 'upload', name: file.name };
        setState('Résumé uploaded · not saved yet', 'dirty'); showNotice('Résumé uploaded. Press Save changes to publish it.');
      } catch (e) { showNotice(e.message, 'error'); }
      busy(''); t.value = ''; return renderTab('resume');
    }
  });

  // drag & drop re-ordering for gallery cards
  let dragFrom = null;
  document.addEventListener('dragstart', e => { const c = e.target.closest?.('[data-gdrag]'); if (c) { dragFrom = Number(c.dataset.gdrag); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); } });
  document.addEventListener('dragend', e => { e.target.closest?.('[data-gdrag]')?.classList.remove('dragging'); });
  document.addEventListener('dragover', e => { if (dragFrom !== null && e.target.closest?.('[data-gdrag]')) e.preventDefault(); });
  document.addEventListener('drop', e => {
    const c = e.target.closest?.('[data-gdrag]'); if (dragFrom === null || !c) return;
    e.preventDefault(); const to = Number(c.dataset.gdrag), g = content.gallery;
    if (to !== dragFrom) { g.splice(to, 0, g.splice(dragFrom, 1)[0]); setState('Order changed · not saved yet', 'dirty'); renderTab('gallery'); }
    dragFrom = null;
  });


  document.addEventListener('input', event => {
    const target = event.target;
    if (target.dataset.path) set(target.dataset.path, target.value);
    else if (target.dataset.list) set(target.dataset.list, target.value.split(',').map(x => x.trim()).filter(Boolean));
    else if (target.dataset.lines) set(target.dataset.lines, target.value.split('\n').map(x => x.trim()).filter(Boolean));
    else return;
    if (target.type === 'color') target.nextElementSibling.textContent = target.value;
  });
  document.addEventListener('change', async event => {
    const target = event.target;
    if (target.dataset.check) set(target.dataset.check, target.checked);
    if (target.hasAttribute('data-import') && target.files?.[0]) {
      try {
        const imported = JSON.parse(await target.files[0].text());
        if (!imported?.profile || !Array.isArray(imported.projects) || !imported.appearance?.sections || !imported.settings) throw new Error('This file is not a valid portfolio backup.');
        if (window.confirm('Load this backup? It will replace the current editor content after you save.')) {
          content = imported;
          setState('Backup loaded · not saved yet', 'dirty');
          buildNav(); renderTab(active);
          showNotice('Backup loaded. Review it, then save to apply.');
        }
      } catch (error) { showNotice(error.message || 'Could not read this backup file.', 'error'); }
      target.value = '';
      return;
    }
    if (!target.dataset.upload || !target.files?.[0]) return;
    try {
      const file = target.files[0];
      showNotice('Uploading image…');
      const { url } = await uploadImage(file, { max: 1400, quality: 0.84 });
      set(target.dataset.upload, url); showNotice('Image uploaded. Save changes to publish it.');
      const card = target.closest('.image-field'); const status = card?.querySelector('small'); if (status) status.textContent = 'Image uploaded · Save to publish';
      const input = card?.querySelector('input[type="url"]'); if (input) input.value = url;
      if (card) { let preview = card.querySelector('.admin-image-preview'); if (!preview) { preview = document.createElement('div'); preview.className = 'admin-image-preview'; card.querySelector('.image-tools').after(preview); } preview.innerHTML = `<img src="${url}" alt="Uploaded image preview">`; }
    } catch (error) { showNotice(error.message, 'error'); }
    target.value = '';
  });

  document.addEventListener('click', event => {
    const tab = event.target.closest('[data-tab]'); if (tab) return renderTab(tab.dataset.tab);
    const goto = event.target.closest('[data-goto]'); if (goto) return renderTab(goto.dataset.goto);
    const exportButton = event.target.closest('[data-export]');
    if (exportButton && content) {
      const filename = String(content.profile?.name || 'portfolio').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'portfolio';
      const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = `${filename}-portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showNotice('Portfolio backup downloaded.');
      return;
    }
    const add = event.target.closest('[data-add]');
    if (add) {
      const path = add.dataset.add, create = JSON.parse(add.dataset.create); const arr = get(path);
      if (Array.isArray(arr)) {
        arr.push(create);
        if (path === 'customSections') {
          content.appearance.sections ||= {};
          content.appearance.sections[create.id] = { color: '#f5f6f2', text: '#17212e', image: '' };
        }
        setState('Unsaved edits', 'dirty'); renderTab(active); window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    const move = event.target.closest('[data-move]');
    if (move) {
      const parts = move.dataset.move.split('.');
      const index = Number(parts.pop()), next = index + Number(move.dataset.direction);
      const items = get(parts.join('.'));
      if (Array.isArray(items) && Number.isInteger(index) && next >= 0 && next < items.length) {
        const [item] = items.splice(index, 1); items.splice(next, 0, item);
        setState('Order changed · not saved yet', 'dirty'); renderTab(active);
      }
      return;
    }
    const remove = event.target.closest('[data-remove]');
    if (remove) {
      if (!window.confirm('Delete this item? Save changes to apply the deletion.')) return;
      const parts = remove.dataset.remove.split('.'), index = Number(parts.pop()), arr = get(parts.join('.'));
      if (Array.isArray(arr) && Number.isInteger(index)) {
        const removed = arr[index];
        arr.splice(index, 1);
        if (parts[0] === 'customSections' && removed?.id) delete content.appearance.sections[removed.id];
        setState('Unsaved edits', 'dirty'); renderTab(active);
      }
    }
  });

  $('#admin-content').addEventListener('input', () => setState('Unsaved edits', 'dirty'));
  $('#save-button').addEventListener('click', async () => {
    if (saving || !content) return;
    saving = true; $('#save-button').disabled = true; $('#save-button').textContent = 'Saving…';
    try {
      syncAvatar();
      const result = await request('/api/admin/content', { method: 'PUT', body: JSON.stringify({ content }) });
      refreshResumeMeta(); refreshStats();
      storageMode = result.storageMode || storageMode;
      setState(storageMode === 'local' ? 'Saved on this computer' : 'Saved just now', storageMode === 'local' ? 'local' : '');
      showNotice(storageMode === 'local' ? 'Saved locally. Your edits will stay on this computer until TiDB reconnects.' : 'Your portfolio updates are live.');
    }
    catch (error) { setState('Could not save', 'error'); showNotice(error.message, 'error'); }
    finally { saving = false; $('#save-button').disabled = false; $('#save-button').innerHTML = 'Save changes <span>↗</span>'; }
  });
  $('#logout-button').addEventListener('click', async () => { try { await request('/api/admin/logout', { method: 'POST' }); } catch { } showLogin(); });
  $('#sidebar-toggle').addEventListener('click', () => $('#admin-sidebar').classList.toggle('open'));
  $('#login-form').addEventListener('submit', async event => {
    event.preventDefault(); const form = event.currentTarget, button = form.querySelector('button'), error = $('#login-error'); error.hidden = true; button.disabled = true; button.textContent = 'Signing in…';
    try { await request('/api/admin/login', { method: 'POST', body: JSON.stringify({ email: form.email.value, password: form.password.value }) }); form.reset(); await enterStudio(); }
    catch (e) { error.textContent = e.message; error.hidden = false; }
    finally { button.disabled = false; button.innerHTML = 'Open my portfolio studio <span>↗</span>'; }
  });
  window.addEventListener('beforeunload', event => { if (saveState.classList.contains('dirty')) { event.preventDefault(); event.returnValue = ''; } });
  request('/api/admin/session').then(enterStudio).catch(showLogin);
})();
