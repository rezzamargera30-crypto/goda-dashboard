// One AI agent persona per division. J.A.R.V.I.S is the main agent; the others
// are its sub-agents, each with its own name, colour and management components.
// `href` points a component at the dashboard section that serves it (if any).
const AGENTS = {
  jarvis: {
    name: 'J.A.R.V.I.S', role: 'Asisten Utama', color: '38d6ff', dark: '1a7fd0', hue: 0,
    desc: 'Asisten agen utama yang menangani keamanan, enkripsi data, dan pemeliharaan sistem (cache), serta menjadi pusat kendali yang menaungi seluruh server agen lainnya.',
    comps: [['Mencakup semua AI Asisten', '#agents']]
  },
  friday: {
    name: 'F.R.I.D.A.Y', role: 'Retail Specialist', color: 'ff6fae', dark: 'b8326f', hue: 140,
    desc: 'Asisten agen strategis dan komunikator lintas titik area yang menganalisis perkembangan branding serta performa penjualan.',
    comps: [['Area Manager', '#lightbox'], ['Vendor Management'], ['Store Quality', '#sidak']]
  },
  edith: {
    name: 'E.D.I.T.H', role: 'Area Trainer', color: '4dffa6', dark: '139e5c', hue: -45,
    desc: 'Asisten agen yang berfokus pada peningkatan kualitas manpower, pengembangan product knowledge, serta pemantauan pencapaian dan pertumbuhan tim pendukung.',
    comps: [['Sinkronisasi ke Area Manager', '#lightbox'], ['Manpower (Internal & Eksternal)'], ['Support Partner (Polis & Payment)']]
  },
  dume: {
    name: 'D.U.M.-E', role: '3D Designer', color: 'ffa040', dark: 'c0620e', hue: -165,
    desc: 'Asisten agen kreatif yang membantu visualisasi 3D, rancangan layout, serta pengembangan image branding di setiap area.',
    comps: [['Sinkronisasi ke Area Manager', '#lightbox'], ['Visualisasi Desain & Mockup 3D'], ['Standarisasi Display & Branding Area', '#sidak']]
  },
  u: {
    name: 'V.E.R.O.N.I.C.A', role: 'Admin Retail', color: 'b48cff', dark: '6a3fd0', hue: 75,
    desc: 'Asisten agen operasional yang mengelola manajemen data, administrasi, dan penyusunan laporan secara terpusat.',
    comps: [['Sinkronisasi ke Area Manager', '#lightbox'], ['Retail Team Support'], ['Data & Reporting', '#report']]
  }
};
const BY_ROLE = { superadmin: 'jarvis', admin: 'u', rs: 'friday', trainer: 'edith', design: 'dume' };
const agentFor = user => ({ id: BY_ROLE[user.role] || 'jarvis', ...AGENTS[BY_ROLE[user.role] || 'jarvis'] });

// Recolour a page from the J.A.R.V.I.S cyan to the agent's colour.
const theme = (html, a) => a.id === 'jarvis' ? html
  : html.split('38d6ff').join(a.color).split('1a7fd0').join(a.dark)
    .replace('</style>', `.reactor video,.reactor .poster{filter:hue-rotate(${a.hue}deg)}</style>`);

module.exports = { AGENTS, BY_ROLE, agentFor, theme };
