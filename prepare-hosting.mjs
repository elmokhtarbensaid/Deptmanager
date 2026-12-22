import {cpSync, mkdirSync, rmSync, existsSync, mkdtempSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
const files=["index.html","style1.css","style2.css","app1.js","app2.js","app3.js","app5.js","app6.js","service-worker.js","version.json","manifest.webmanifest","finance-icon-180-v120.png","finance-icon-192-v120.png","finance-icon-512-v120.png"];
for(const f of files)if(!existsSync(f))throw Error("Missing hosting asset: "+f);
rmSync("public",{recursive:true,force:true});mkdirSync("public",{recursive:true});
for(const f of files)cpSync(f,"public/"+f);
if(existsSync("assets/bank-logos")){mkdirSync("public/assets",{recursive:true});cpSync("assets/bank-logos","public/assets/bank-logos",{recursive:true})}
// Self-host the pinned browser OCR engine and English model. No customer data enters this build.
const deps=mkdtempSync(join(tmpdir(),"pfm-ocr-"));
try{
  execFileSync("npm",["install","--prefix",deps,"--no-audit","--no-fund","--ignore-scripts","--save-exact","tesseract.js@7.0.0","tesseract.js-core@7.0.0","@tesseract.js-data/eng@1.0.0"],{stdio:"inherit",timeout:180000});
  const modules=join(deps,"node_modules"),out="public/ocr-v7";
  mkdirSync(out+"/core",{recursive:true});mkdirSync(out+"/lang",{recursive:true});
  for(const f of ["tesseract.min.js","worker.min.js","tesseract.min.js.LICENSE.txt","worker.min.js.LICENSE.txt"])cpSync(join(modules,"tesseract.js","dist",f),out+"/"+f);
  for(const f of ["tesseract-core-lstm","tesseract-core-simd-lstm","tesseract-core-relaxedsimd-lstm"]){
    for(const ext of [".wasm.js",".wasm",".js"])cpSync(join(modules,"tesseract.js-core",f+ext),out+"/core/"+f+ext);
  }
  cpSync(join(modules,"tesseract.js","LICENSE.md"),out+"/Tesseract-LICENSE.md");
  cpSync(join(modules,"tesseract.js-core","LICENSE"),out+"/core/LICENSE");
  cpSync(join(modules,"@tesseract.js-data","eng","4.0.0_best_int","eng.traineddata.gz"),out+"/lang/eng.traineddata.gz");
}finally{rmSync(deps,{recursive:true,force:true})}
console.log("Prepared public hosting and self-hosted OCR assets (no financial data or deployment credentials).");
