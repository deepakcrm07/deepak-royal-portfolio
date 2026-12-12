# Deepak — Professional Portfolio

Responsive personal portfolio aur private admin studio. Profile, photo gallery slideshow, public profile status, stats, projects, education, skills, courses, achievements, interests, custom sections, links aur har section ke backgrounds admin panel se manage hote hain. Content TiDB mein save hota hai.

## Package mein kya hai

- `public/` — public portfolio, mobile navigation, project details, resume download aur admin panel.
- `server.js` — Express API, TiDB connection, secure admin login/session, photo & résumé uploads, contact form aur résumé download counter.
- `lib/store.js` — storage layer (TiDB/MySQL + local-file fallback). `lib/seed.js` — starter content (`npm run seed` se `public/content.json` regenerate hota hai).
- `database/schema.sql` — TiDB/MySQL-compatible tables ka SQL script.
- `Dockerfile` / `Procfile` — common hosting workflows.
- `public/Deepak-Resume.pdf` — resume se include ki gayi PDF.

Resume ke verified details aur 3 projects pehle se seeded hain. Resume mein project URLs, LinkedIn/GitHub profile URLs, photo ya separate awards nahi the, isliye unhe blank chhoda hai; admin panel se baad mein add karein. Gallery mein photos add karke order, captions aur accessibility descriptions set karein. Status aur stats bhi editable hain. Site ke kisi bhi section ke background aur text colors, plus background image URL, **Section design** se badal sakte hain. Uploaded images browser mein resize hoti hain aur portfolio content ke saath TiDB JSON record mein store hoti hain.

## Version 2 — kya naya hai

**Public website**
- Naya **profile section** (top of page): bada portrait + multiple photos (chhote buttons se switch), role/status badge, name, headline, social links, **Download résumé** button, aur Location / Email / Phone / Languages / Open-to cards. Purana tilted "window" card hata diya gaya hai.
- **Résumé section**: PDF card (size + updated date), *Download* aur *View online* buttons, education/experience/skills snapshot. Scroll karne par floating **Résumé** button bhi aata hai.
- **Gallery**: category filters, masonry ya uniform grid, captions, full-screen **lightbox** (keyboard arrows, swipe, thumbnails, slideshow).
- **Contact form** (spam-protected, rate limited) + "Save contact (.vcf)" button.
- Sections ka order, visibility, menu aur headings admin se control hote hain.

**Admin (`/admin`)**
- **Profile & photos** — 8 tak photos upload/reorder/main photo, tagline, languages, open-to, availability, extra social links, SEO description + share image.
- **Résumé / CV** — PDF upload (5 MB tak), buttons on/off, title/description, download aur view counts.
- **Photo gallery** — ek saath kai photos upload, category/caption/alt text, drag & drop reorder, featured, layout choice.
- **Sections & layout** — show/hide, up/down order, menu me dikhana, har section ka heading/label text (`*word*` se highlight).
- **Messages** — contact form inbox (read/unread, reply by email, delete).
- Dashboard par résumé downloads aur unread messages.

**Technical**
- Photos ab content record me base64 nahi bante: browser me resize hoke `portfolio_media` table me jaate hain aur `/media/<id>` se serve hote hain (full + thumbnail). Image limit 3 MB, PDF limit 5 MB, sirf JPG/PNG/WebP/PDF (file ke asli bytes check hote hain).
- Jo photos/résumé kisi content me use nahi hote unhe save ke 30 minute baad automatically saaf kar diya jata hai.
- Naye tables: `portfolio_media`, `portfolio_counters`, `portfolio_messages` (app khud bana leta hai; `database/schema.sql` bhi update hai).
- Purane saved content se kuch nahi tootta: missing naye fields default se bhar jaate hain.

## TiDB aur hosting setup

1. TiDB Cloud mein cluster aur application database banayein. Cluster ke **Connect** panel se host, port, username aur password lein. Hosting provider ki outbound IP ko TiDB network access list mein allow karein.
2. TiDB SQL Editor mein pehle apna target database select karke `database/schema.sql` run karein. Ye script application tables banati hai; TiDB Cloud database user create nahi karti.
3. Hosting service mein project upload karein ya Git repository connect karein. Runtime Node.js **20 ya naya** rakhein.
4. Host ke Environment Variables settings mein `.env.example` ke values set karein:
   - `TIDB_HOST`, `TIDB_PORT` (aam taur par `4000`), `TIDB_USER`, `TIDB_PASSWORD`, `TIDB_DATABASE`
   - `TIDB_ENABLE_SSL=true` rakhein. TiDB Cloud ke liye TLS connection use karein. Agar aapka Dedicated cluster CA maange, CA file host par rakhein aur `TIDB_CA_PATH` mein uska path dein.
   - `ADMIN_EMAIL` aur ek unique `ADMIN_PASSWORD` dein (kam se kam 12 characters). Ye aapke admin panel ke credentials hain.
   - `NODE_ENV=production` aur hosting platform se milne wala `PORT` configure karein.
5. Build/install command `npm install`, start command `npm start` set karein. Docker ke liye project folder mein `docker build -t deepak-portfolio .` chalayein aur container ko wahi environment variables dein.
6. Deploy ke baad `/api/health` khol kar database connection check karein. Portfolio `/` par aur private content manager `/admin` par milega. Pehle successful startup par seed content insert hota hai; baad ki deployments saved content ko overwrite nahi karti.

TiDB ke Node.js `mysql2` connection setup ke liye [official TiDB guide](https://docs.pingcap.com/tidb/stable/dev-guide-sample-application-nodejs-mysql2/) dekhein.

## Local development

Sirf design/website ka preview dekhna ho to VS Code mein `public/index.html` par right-click karke **Open with Live Server** chunein. CSS, images aur starter content localhost preview mein load honge. Live Server preview mein admin save API nahi hoti. Full admin ke liye Node server chalao; local development mein TiDB down ho to JSON fallback use hota hai, aur deploy par TiDB required hai.

`.env.example` ko `.env` mein copy karke apne TiDB aur admin values bhar dein. Local chalane ke liye `NODE_ENV=development` rakhein. TiDB unreachable ho to admin login aur edits `data/local-content.json` mein save hote rahenge; dashboard is mode ko clearly label karta hai. Firewall theek hone ke baad, agar TiDB mein abhi starter content hi hai, local edits startup par TiDB mein copy ho jayenge. Phir:

```bash
npm install
npm start
```

Browser mein `http://localhost:3000` (portfolio) ya `http://localhost:3000/admin` (admin) kholein. Local `.env` ko kabhi ZIP, Git ya public host file area mein upload na karein. Is package mein `.env` aur database credentials nahi hain.

## Admin panel mein kya edit hoga

Profile/bio/contact, public profile status, profile photo, stats, project details aur links, experience, education, skill groups, courses/certificates, achievements, dedicated sports entries, reorderable gallery slideshow photos/captions, interests, custom sections, browser title, resume download toggle, accent/font aur har section ka background/text style. Admin ke readable forms mein edits karke **Save changes** dabayein; tabhi public site update hoti hai. JSON backup export/import bhi available hai. Production mode mein hashed admin sessions TiDB mein store hote hain; local fallback sessions sirf current app process mein rehte hain. Production cookie secure/HTTP-only hai.

## Deployment notes

- TiDB database create karne ke liye app runtime identity ko table permissions chahiye. App startup missing tables ko bhi create kar sakta hai; hosted database user ko required `CREATE TABLE`, `SELECT`, `INSERT`, `UPDATE` aur `DELETE` access dein, ya schema ko pehle privileged user se apply karke runtime identity ko table access dein.
- Admin sessions 12 ghante baad expire hote hain. Admin password change karne ke baad running app restart karein.
- Photos aur résumé `portfolio_media` table me save hote hain (TiDB me ~6 MB per row limit hoti hai, isliye image 3 MB aur PDF 5 MB tak limited hain). Purane base64 images bhi chalte rehte hain; naye uploads automatically `/media/…` use karte hain.
- `/api/health` database connectivity dikhata hai. Production deployment ke liye HTTPS enable karein.
