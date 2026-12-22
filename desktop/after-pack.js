// Puts our icon and name on the program file itself
const path = require('path');
exports.default = async c => { const { rcedit } = await import('rcedit'); const v = c.packager.appInfo.version; await rcedit(path.join(c.appOutDir, 'Cafe Manager.exe'), { icon: path.join(__dirname, 'build', 'icon.ico'), 'file-version': v, 'product-version': v, 'version-string': { ProductName: 'Cafe Manager', FileDescription: 'Cafe Manager', CompanyName: 'Cafe Manager', LegalCopyright: 'Cafe Manager', OriginalFilename: 'Cafe Manager.exe' } }); };
