import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const EXE = [process.env.BROWSER_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
export const launch = () => puppeteer.launch({ executablePath: EXE, headless: true, args: ['--no-first-run', '--enable-unsafe-swiftshader', '--force-color-profile=srgb'] });
export const wait = ms => new Promise(r => setTimeout(r, ms));
