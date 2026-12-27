import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const frontendDir = path.join(root, 'frontend');
const frontendDist = path.join(frontendDir, 'dist');
const outDir = path.join(root, 'public');

console.log('1. Installing & building React portal (frontend/)...');
if (!fs.existsSync(path.join(frontendDir, 'node_modules'))) {
  execSync('npm install', { cwd: frontendDir, stdio: 'inherit' });
}
execSync('npm run build', { cwd: frontendDir, stdio: 'inherit' });

console.log('2. Assembling unified Vercel output in public/...');
fs.rmSync(outDir, { recursive: true, force: true });
fs.cpSync(frontendDist, outDir, { recursive: true });

// Rename React entry index.html -> portal.html so root index.html remains the corporate site
fs.renameSync(path.join(outDir, 'index.html'), path.join(outDir, 'portal.html'));

// Copy public corporate website, enquiry page & logo to public/
fs.copyFileSync(path.join(root, 'index.html'), path.join(outDir, 'index.html'));
fs.copyFileSync(path.join(root, 'enquiry.html'), path.join(outDir, 'enquiry.html'));
const logoFile = 'Standalone Robotics Pvt Ltd - Logo.jpg';
if (fs.existsSync(path.join(root, logoFile))) {
  fs.copyFileSync(path.join(root, logoFile), path.join(outDir, logoFile));
}

console.log('Vercel unified build complete: public/index.html + public/portal.html + public/assets/');
