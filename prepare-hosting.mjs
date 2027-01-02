import {cpSync, mkdirSync, rmSync, existsSync} from "node:fs";
const files=["index.html","grocery.js","grocery.css","daret.js","daret-share.js","daret-pdf.js","daret.css","themes.js","themes.css","moroccan.css","moroccan-ivory.webp","moroccan-soft-teal.webp","moroccan-menu-lattice.webp","style1.css","style2.css","app1.js","app2.js","app3.js","phone.js","phone-statement.js","app5.js","app6.js","tax.js","service-worker.js","version.json","manifest.webmanifest","finance-icon-180-v120.png","finance-icon-192-v120.png","finance-icon-512-v120.png"];
for(const f of files)if(!existsSync(f))throw Error("Missing hosting asset: "+f);
rmSync("public",{recursive:true,force:true});mkdirSync("public",{recursive:true});
for(const f of files)cpSync(f,"public/"+f);
if(existsSync("assets/bank-logos")){mkdirSync("public/assets",{recursive:true});cpSync("assets/bank-logos","public/assets/bank-logos",{recursive:true})}
cpSync("grocery","public/grocery",{recursive:true});
cpSync("daret","public/daret",{recursive:true});
console.log("Prepared public hosting assets (no financial data or deployment credentials).");
await import("./standalone/build.mjs");
