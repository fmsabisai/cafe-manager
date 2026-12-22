// The Windows app uses the same screens as the web version: copy ../public into app/
const fs = require('fs'), path = require('path'), to = path.join(__dirname, 'app'); fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(path.join(__dirname, '..', 'public'), to, { recursive: true, filter: f => !/[\\/]docs([\\/]|$)/.test(f.slice(__dirname.length)) });
