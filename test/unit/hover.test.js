/* A HOVER STYLE IS FOR A MOUSE (style.css, title.css, ui/press.js). On a phone a tap leaves the
   button it hit "hovered" until the next tap lands somewhere else, so a :hover rule outside
   @media (hover:hover) keeps a tapped button lit as if it were still under a finger. Every :hover
   rule in every stylesheet under src/ sits inside that query. */
var fs = require('fs'), path = require('path');
var { Suite } = require('../lib/assert.js');
var S = new Suite('hover');
var ROOT = path.resolve(__dirname, '../..');

function cssFiles(dir) {
  var out = [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
    var p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(cssFiles(p)); else if (/\.css$/.test(e.name)) out.push(p);
  });
  return out;
}
/* the selectors of every rule, each with the @media conditions around it */
function rules(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  var out = [], stack = [], buf = '';
  for (var i = 0; i < css.length; i++) {
    var ch = css[i];
    if (ch === '{') { stack.push(buf.trim()); buf = ''; }
    else if (ch === '}') { var head = stack.pop(); if (head && head[0] !== '@') out.push({ sel: head, at: stack.filter(function (h) { return h[0] === '@'; }) }); buf = ''; }
    else if (ch === ';' && !stack.length) buf = '';
    else buf += ch;
  }
  return out;
}
var files = cssFiles(path.join(ROOT, 'src')), hov = [], bare = [];
files.forEach(function (f) {
  rules(fs.readFileSync(f, 'utf8')).forEach(function (r) {
    if (!/:hover/.test(r.sel)) return;
    hov.push(r);
    if (!r.at.some(function (a) { return /@media[^{]*\(\s*hover\s*:\s*hover\s*\)/.test(a); })) bare.push(path.relative(ROOT, f) + ': ' + r.sel);
  });
});
S.ok('the stylesheets have hover rules to check (population)', files.length >= 2 && hov.length >= 10, files.length + ' files, ' + hov.length + ' hover rules');
S.ok('every :hover rule is inside @media (hover:hover)', !bare.length, bare.join(' | ') || 'all ' + hov.length);
/* the press style itself is there, and in the page */
var page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
S.ok('the page carries the press style and ui/press.js', /\.rts-press\{filter:brightness\(\.72\)/.test(page) && /ui\/press\.js - A BUTTON SHOWS/.test(page));

require('../lib/report.js')(S);
