/* A SKILL WORKS FROM ANY SESSION (.claude/skills/). Sessions from the owner's other apps attach this
   repo, often read-only and in another folder, on a branch of their own. A skill that named one
   session's clone (/home/user/...) or branch (claude/...) sent them to a folder that was not there
   and a branch that was not theirs. So no file under .claude/ names either: a skill reaches the
   clone's root from its own base directory and takes the branch from git. */
var fs = require('fs'), path = require('path');
var { Suite } = require('../lib/assert.js');
var S = new Suite('skillpaths');
var ROOT = path.resolve(__dirname, '../..');

function files(dir) {
  var out = [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
    var p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(files(p)); else if (/\.(md|js|sh|json)$/.test(e.name)) out.push(p);
  });
  return out;
}
var all = files(path.join(ROOT, '.claude')), skills = all.filter(function (f) { return /SKILL\.md$/.test(f); }), bad = [];
all.forEach(function (f) {
  fs.readFileSync(f, 'utf8').split('\n').forEach(function (l, i) {
    if (/\/home\/user\/|\bclaude\/[\w-]+-[a-z0-9]{6}\b/.test(l)) bad.push(path.relative(ROOT, f) + ':' + (i + 1) + ' ' + l.trim());
  });
});
S.ok('the skills are there to check (population)', skills.length >= 10, skills.length + ' skills, ' + all.length + ' files');
S.ok('no skill names one session\'s folder or branch', !bad.length, bad.join(' | ') || 'none');
require('../lib/report.js')(S);
