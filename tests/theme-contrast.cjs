const fs=require('fs'),assert=require('assert');
const lum=hex=>hex.slice(1).match(/../g).map(s=>parseInt(s,16)/255).reduce((v,c,i)=>v+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4),0);
const ratio=(x,y)=>(Math.max(lum(x),lum(y))+.05)/(Math.min(lum(x),lum(y))+.05);
let count=0;
for(const [file,attr] of [['index.html','debt-theme'],['standalone/rides.css','theme']]){
 const css=fs.readFileSync(file,'utf8');
 for(const key of ['slate','navy','obsidian','ivory','graphite']){
 const v={};
 const parse=s=>{for(const [,k,c] of s.matchAll(/--dm-([\w-]+):(#\w{6})/g))v[k]=c};
 parse(css.match(file==='index.html'?/html\{--dm-bg:[^}]+/:/:root\{color-scheme:dark[^}]+/)[0]);
 for(const [,s] of css.matchAll(new RegExp('(?:html|:root)\\[data-'+attr+'="?'+key+'"?\\]\\{([^}]*)','g')))parse(s);
 const checks=[];
 for(const fg of ['text','muted','accent'])for(const bg of ['bg','panel','panel2'])checks.push([v[fg],v[bg]]);
 checks.push(['#172028',key==='ivory'?'#e5c99e':v['accent-top']],key==='ivory'?['#faf5eb','#795024']:['#172028',v.accent]);
 if(key==='graphite')checks.push([v.muted,'#39383f'],[v.accent,'#39383f']);
 if(key==='ivory')checks.push([v.muted,'#ece9e1'],[v.accent,'#e6e2d9']);
 const worst=Math.min(...checks.map(pair=>ratio(...pair)));
 console.log(file,key,worst.toFixed(2));assert(worst>=4.5);count+=checks.length;
 }}
 console.log(count,'contrast pairs passed')
