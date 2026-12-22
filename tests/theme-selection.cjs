const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const script=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes('id="debtTheme"'));
assert(script);
const themes=['graphite','midnight','slate','obsidian'];
function session(stored){
 const state={value:stored},writes=[],select={_value:'',get value(){return this._value},set value(v){this._value=themes.includes(v)?v:''}};
 const row={querySelector:()=>select,innerHTML:''},root={querySelector:()=>({}),insertBefore(){}},document={querySelector:()=>root,createElement:()=>row,documentElement:{dataset:{}}};
 const storage={getItem(k){assert.equal(k,'debt-theme');return state.value},setItem(k,v){assert.equal(k,'debt-theme');state.value=v;writes.push(v)}};
 vm.runInNewContext(script,{document,localStorage:storage});
 return {select,document,state,writes,row};
}
for(const value of themes){
 const {document,row,state,select}=session(value);
 assert.equal(document.documentElement.dataset.debtTheme,value);
 assert.equal(state.value,value);
 assert.deepEqual([...row.innerHTML.matchAll(/<option value="([^"]+)"/g)].map(x=>x[1]),themes);
 select.value='obsidian';select.onchange();assert.equal(state.value,'obsidian');assert.equal(document.documentElement.dataset.debtTheme,'obsidian');
 select.value='graphite';select.onchange();assert.equal(document.documentElement.dataset.debtTheme,'graphite');assert.equal(state.value,'graphite');
}
assert.equal(session('unknown').state.value,'graphite');
assert.equal(session(null).state.value,'graphite');
const css=html.match(/<style id="obsidian-amber-theme-v198">([\s\S]*?)<\/style>/)[1];
assert.match(css,/@layer obsidianAmber\s*\{\s*@media screen/);
for(const line of css.split('\n').filter(x=>x.trim().startsWith('html')))assert.match(line,/^html\[data-debt-theme="obsidian"\]/);
assert.doesNotMatch(css,/data-debt-theme="(?:graphite|midnight|slate)"|html:not\(/);
assert.match(css,/--dm-bg:#0f1317!important/);assert.match(css,/--dm-accent:#f2b84b!important/);
assert.match(css,/\.bill-schedule-tile/);assert.match(css,/\.credit-tile/);assert.match(css,/\.planner-metric/);
assert.match(css,/--rd-gr:#3ddc97!important/);assert.match(css,/--rd-rd:#ff6b6b!important/);
console.log('PASS fourth theme selection, persistence, switching back, invalid fallback, scoped screen-only CSS and new bill/card surfaces');
