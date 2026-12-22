const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('app5.js','utf8');
const source=app.slice(app.indexOf('function modal('),app.indexOf('function archive('));
let hidden=true,changes=0,amount=77.91,button;
const data={incomes:[{source:'Uber',amount:25,date:'2026-12-21'}],goals:[{name:'Trip',target:200,current:20,deadline:'2027-01-13',contributions:[]}]};
const form={set innerHTML(s){this.markup=s;button={};},querySelector(s){assert.equal(s,'[data-close-modal]');assert.match(this.markup,/<button type="button" class="secondary" data-close-modal>Cancel<\/button>/);return button}};
const nodes={'#modalForm':form,'#modalTitle':{},'#modal':{classList:{remove(c){assert.equal(c,'hidden');hidden=false}}}};
const ctx=vm.createContext({data,q:s=>nodes[s],esc:String,today:()=>'2026-12-21',availableFunds:()=>amount,setManualFunds:a=>{amount=Number(a)},closeModal:()=>{hidden=true},changed:()=>{changes++},num:Number,FormData:class{get(){return '120'}}});
vm.runInContext(source,ctx);
for(const action of ['adjustFunds()','income()','income(0)','goal()','goal(0)','contribute(0)']){
 const before=JSON.stringify(data);vm.runInContext(action,ctx);assert.equal(hidden,false,action);
 button.onclick();assert.equal(hidden,true,action);assert.equal(JSON.stringify(data),before,action);assert.equal(changes,0);assert.equal(amount,77.91);
}
vm.runInContext('adjustFunds()',ctx);assert(!hidden);form.onsubmit({preventDefault(){},target:form});assert(hidden);assert.equal(amount,120);assert.equal(changes,1);
console.log('Cancel closes all six planner form variants without saving; Save still works.');
