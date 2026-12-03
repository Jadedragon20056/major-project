import db from './db.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('The demo biometric seed script is disabled in production.');
}

// Generate a deterministic 128-dimensional normalized unit vector
function generateMockEmbedding(seed) {
  const vector = [];
  let sumSq = 0;
  for (let i = 0; i < 128; i++) {
    const val = Math.sin(seed * (i + 1) * 0.3) * Math.cos(seed * 0.7 + i * 0.1);
    vector.push(val);
    sumSq += val * val;
  }
  const norm = Math.sqrt(sumSq);
  return vector.map(v => Number((v / norm).toFixed(6)));
}

// Generate nice colored SVG avatar as base64 data URL
function generateAvatarSvg(name, bgColor) {
  const initials = name.split(' ').map(n => n[0]).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
    <rect width="120" height="120" rx="30" fill="${bgColor}"/>
    <circle cx="60" cy="50" r="26" fill="#ffffff" fill-opacity="0.9"/>
    <ellipse cx="60" cy="105" rx="42" ry="24" fill="#ffffff" fill-opacity="0.9"/>
    <text x="60" y="58" font-family="sans-serif" font-size="20" font-weight="bold" fill="${bgColor}" text-anchor="middle">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

const employeeProfiles = [
  { id: 1, name: 'Rahul Sharma', color: '#0d9488' },
  { id: 2, name: 'Amit Kumar', color: '#3b82f6' },
  { id: 3, name: 'Priya Patel', color: '#8b5cf6' },
  { id: 4, name: 'Neha Gupta', color: '#ec4899' },
  { id: 5, name: 'Vikram Singh', color: '#f59e0b' }
];

const updateStmt = db.prepare(`
  UPDATE users
  SET face_embedding = ?, profile_image = COALESCE(?, profile_image), updated_at = CURRENT_TIMESTAMP
  WHERE id = ?
`);

for (const emp of employeeProfiles) {
  const embedding = generateMockEmbedding(emp.id * 17);
  const avatar = generateAvatarSvg(emp.name, emp.color);
  updateStmt.run(JSON.stringify(embedding), avatar, emp.id);
  console.log(`Enrolled biometric embedding & avatar for ${emp.name} (ID: ${emp.id})`);
}

console.log('Seeding completed successfully.');
