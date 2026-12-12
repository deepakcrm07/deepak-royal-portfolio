'use strict';
// Starter content. Used by the server on first start and to generate public/content.json (npm run seed).
const seed = {
  profile: {
    name: 'Deepak',
    role: 'Computer Science Engineer · Full-stack Developer',
    location: '',
    email: 'deepaktech8798@gmail.com',
    phone: '8860052182',
    headline: 'I turn ideas into useful software.',
    bio: 'I build responsive web applications with thoughtful interfaces, reliable APIs and data-driven features. My work spans Java, React, Node.js, Express and relational databases, with a growing interest in cloud and AI-powered products.',
    about: 'I am a Computer Science & Engineering graduate from SR Institute of Management and Technology, Lucknow. I enjoy solving practical problems with clean, usable software—from student platforms to e-commerce experiences. I care about the details that make a product feel complete: clear interfaces, dependable backend flows and a smooth experience on every screen.',
    avatar: '',
    status: '',
    statusVisible: false,
    linkedin: '',
    github: '',
    website: ''
  },
  highlights: [
    { label: 'Projects', value: '03', note: 'Built end to end' },
    { label: 'CGPA', value: '7.23', note: 'B.Tech CSE' },
    { label: 'Internship', value: '06 weeks', note: 'Web app development' }
  ],
  gallery: [],
  projects: [
    { id: 'college-erp', name: 'College ERP Management System', category: 'Campus platform', summary: 'A centralized ERP concept for student records, attendance, examinations and faculty information.', details: 'Designed to bring everyday academic workflows into one organized platform. The project focuses on structured records and a practical, easy-to-navigate interface.', technologies: ['Java', 'MySQL', 'HTML', 'CSS', 'JavaScript'], liveUrl: '', repoUrl: '', image: '', featured: true },
    { id: 'ecommerce', name: 'E-commerce Website', category: 'Commerce experience', summary: 'A responsive shopping platform with secure sign-in, a product catalogue, cart management and payment gateway integration.', details: 'Built a full-stack commerce experience using a React frontend and a Node.js/Express backend connected to MySQL.', technologies: ['React', 'Node.js', 'Express.js', 'MySQL'], liveUrl: '', repoUrl: '', image: '', featured: true },
    { id: 'study-material', name: 'Study Material Web App', category: 'Learning resource', summary: 'A categorized study library that helps students find learning materials and notes more easily.', details: 'Created a focused web app for organizing study materials and notes by category, using a PHP and MySQL backend.', technologies: ['PHP', 'MySQL', 'HTML', 'CSS', 'JavaScript'], liveUrl: '', repoUrl: '', image: '', featured: true }
  ],
  education: [
    { id: 'btech', qualification: 'B.Tech in Computer Science & Engineering', institution: 'SR Institute of Management and Technology', location: 'Lucknow', period: '2022 – 2026', result: 'CGPA 7.23', details: 'Core focus: software engineering, databases, data structures and web development.' },
    { id: 'intermediate', qualification: 'Intermediate (12th)', institution: 'Saraswati Vidhya Mandir Inter College', location: 'Mahoba, Uttar Pradesh', period: '2022', result: '68%', details: 'UP Board' },
    { id: 'high-school', qualification: 'High School (10th)', institution: 'Shree Bala Ji Adarsh High School', location: 'Mudhahri, Uttar Pradesh', period: '2020', result: '87%', details: 'UP Board' }
  ],
  experience: [
    { id: 'web-intern', role: 'Web App Development Intern', organization: '', period: '6 weeks', location: '', summary: 'Worked on responsive, dynamic web applications using React, Node.js and MySQL.', points: ['Improved frontend responsiveness and usability', 'Integrated backend APIs with web interfaces', 'Applied deployment and software development best practices'] }
  ],
  skillGroups: [
    { id: 'languages', name: 'Programming languages', items: ['Java', 'C', 'Python'] },
    { id: 'web', name: 'Web development', items: ['HTML', 'CSS', 'JavaScript', 'React', 'Node.js', 'Express.js'] },
    { id: 'data', name: 'Databases', items: ['MySQL', 'Oracle'] },
    { id: 'tools', name: 'Tools & platforms', items: ['GitHub', 'VS Code', 'Postman'] },
    { id: 'foundations', name: 'Computer science foundations', items: ['Data structures', 'OOP', 'Operating systems', 'Computer networks', 'DBMS', 'Software engineering'] }
  ],
  certifications: [
    { id: 'genai-udemy', name: 'Generative AI', issuer: 'Udemy', date: '', image: '', credentialUrl: '' },
    { id: 'java-gfg', name: 'Java Online Course', issuer: 'GeeksforGeeks', date: '', image: '', credentialUrl: '' },
    { id: 'flutter-udemy', name: 'Flutter Web Development', issuer: 'Udemy', date: '', image: '', credentialUrl: '' },
    { id: 'powerbi', name: '30-Days Power BI Micro Course', issuer: 'eLearning Platform', date: '', image: '', credentialUrl: '' },
    { id: 'html-course', name: 'HTML Full Course', issuer: 'Additional training', date: '', image: '', credentialUrl: '' },
    { id: 'software-workshop', name: 'Workshop on Software Development', issuer: 'Workshop', date: '', image: '', credentialUrl: '' },
    { id: 'agile-seminar', name: 'Seminar on Agile Methodologies', issuer: 'Seminar', date: '', image: '', credentialUrl: '' },
    { id: 'daily-quiz', name: 'Daily Quiz on Unstop', issuer: 'Unstop', date: '', image: '', credentialUrl: '' }
  ],
  achievements: [],
  sports: [],
  interests: ['Chess', 'Reading biographies', 'Cooking & experimenting with new dishes'],
  customSections: [],
  appearance: {
    sections: {
      hero: { color: '#101a2b', image: '' },
      about: { color: '#f5f6f2', image: '' },
      projects: { color: '#eef2ed', image: '' },
      experience: { color: '#f7f7f3', image: '' },
      education: { color: '#eef2ed', image: '' },
      skills: { color: '#101a2b', image: '' },
      certifications: { color: '#f7f7f3', image: '' },
      achievements: { color: '#eef2ed', image: '' },
      gallery: { color: '#101a2b', text: '#f5f6ef', image: '' },
      sports: { color: '#f5f6f2', image: '' },
      interests: { color: '#f5f6f2', image: '' },
      contact: { color: '#101a2b', image: '' }
    },
    accent: '#c4f06b',
    font: 'Manrope'
  },
  settings: { siteTitle: 'Deepak | Software Developer', tagline: 'Computer Science Engineer · Full-stack Developer', showResume: true }
};

// ---- v2 additions (profile photos, résumé manager, gallery categories, layout, SEO, contact form) ----
Object.assign(seed.profile, {
  tagline: 'Full-stack developer · Problem solver · Lifelong learner',
  photos: [],
  cover: '',
  languages: ['English', 'Hindi'],
  openTo: ['Full-time roles', 'Internships', 'Freelance projects'],
  socials: []
});
seed.resume = {
  enabled: true,
  title: 'My résumé',
  description: 'A concise overview of my education, projects, skills and training — ready to download, print or share.',
  fileId: null,
  fileName: 'Deepak-Resume.pdf',
  showPreview: true,
  floatingButton: true
};
seed.gallerySettings = { layout: 'masonry', showFilters: true, showCaptions: true };
seed.layout = {
  order: ['about', 'resume', 'projects', 'experience', 'skills', 'education', 'certifications', 'achievements', 'gallery', 'sports', 'interests', 'contact'],
  hidden: {},
  navLabels: {},
  nav: { certifications: false, achievements: false, interests: false, resume: false },
  text: {}
};
seed.seo = { description: '', ogImage: '' };
seed.contactForm = { enabled: true, heading: 'Send me a message', note: 'I usually reply within a day or two.' };
seed.appearance.sections.resume = { color: '#101a2b', text: '#f5f6ef', image: '' };
module.exports = seed;
