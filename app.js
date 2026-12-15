"use strict";
const $ = id => document.getElementById(id);
const labels = [
 "CPT|QUIT","ENTER|SET","↑","↓","ON/OFF",
 "2nd","CF|CLR CF","NPV","IRR","⌫|CLR ALL",
 "N|×P/Y","I/Y|P/Y","PV|C/Y","PMT|BGN","FV|CLR TVM",
 "%|Δ%","√x|x²","xʸ|ʸ√x","1/x|x!","÷",
 "ln|eˣ","7","8","9","×",
 "STO|M+","4","5","6","−",
 "RCL|M−","1","2","3","+",
 "CE/C|RESET","0",".|FORMAT","+/−|ANS","="
];
const variables = ["N","I/Y","PV","PMT","FV"];
const buttons = new Map();
for(const [i,label] of labels.entries()){
 const [key,alt=""]=label.split("|");
 const button=document.createElement("button");
 button.innerHTML="<em>"+alt+"</em><b>"+key+"</b>";
 button.className=/^[0-9.]$|^\+\/−$/.test(key)?"num":i===5?"gold":i>=19&&i%5===4?"op":"";
 button.onclick=()=>press(key,alt);
 buttons.set(key,button);
 $("keys").append(button);
}
const guide=document.querySelector("dialog");
$("help").onclick=()=>guide.showModal();
document.addEventListener("keydown",event=>{
 if(guide.open||event.ctrlKey||event.metaKey||event.altKey)return;
 const key=({Enter:"=",Escape:"CE/C",Backspace:"⌫","*":"×","/":"÷","-":"−",ArrowDown:"↓",ArrowUp:"↑","^":"xʸ"})[event.key]||event.key;
 if(buttons.has(key)){event.preventDefault();buttons.get(key).click()}
});
let x,entry,operator,left,mode,second,off=false,error,answer,precision,tvm,py,cy,begin,memory,flows,discount,sheet,index,caption;
function reset(){
 x=answer=left=discount=index=0;
 entry=operator=mode=error=sheet=caption="";
 second=begin=false;
 precision=2;
 py=cy=1;
 tvm=[0,0,0,0,0];
 memory=Array(10).fill(0);
 flows=[0];
}
function fieldName(){
 if(sheet==="CF")return index===0?"CF0":(index%2?"C":"F")+String(Math.ceil(index/2)).padStart(2,"0");
 return sheet==="NPV"&&!index?"I":sheet;
}
function show(){
 buttons.get("2nd").classList.toggle("lit",second);
 $("status").textContent=off?"":[second?"2nd":"",mode,begin?"BGN":"",operator].filter(Boolean).join(" ");
 $("field").textContent=off?"":caption||fieldName();
 const screen=$("digits");
 screen.textContent="";
 if(off)return;
 if(error){screen.textContent=error;return}
 let value=entry||x.toLocaleString("en-US",{minimumFractionDigits:precision,maximumFractionDigits:precision});
 if(!entry&&value.replace(/[,.]/g,"").length>10)value=x.toExponential(5);
 screen.setAttribute("aria-label",value);
 const paths=["2,1 14,1","15,2 15,13","15,16 15,27","2,28 14,28","1,16 1,27","1,2 1,13","2,14.5 14,14.5"];
 const segments=["abcdef","bc","abdeg","abcdg","bcfg","acdfg","acdefg","abc","abcdefg","abcdfg"];
 for(const token of value.match(/.[.,]?/g)){
  const active=segments[token[0]]||({"-":"g","+":"gbf",e:"adefg"})[token[0]]||"";
  screen.insertAdjacentHTML("beforeend",'<svg aria-hidden="true" viewBox="-1 -1 22 33" stroke="currentColor" stroke-width="2.6">'+paths.map((path,i)=>'<polyline points="'+path+'" opacity="'+(active.includes("abcdefg"[i])?1:.035)+'"/>').join("")+(token[1]?'<path d="M19 27v'+(token[1]===","?5:2)+'"/>':"")+'</svg>');
 }
}
// 在 log(1+r) 空间搜索根，保证每期利率大于 -100%。
function solve(fn){
 let previous=-20, start=fn(previous);
 for(let i=-999;i<=1000;i++){
  let end=i/50, result=fn(end);
  if(result===0)return end;
  if(start*result<0){
   for(let j=0;j<90;j++){
    const mid=(previous+end)/2, y=fn(mid);
    if(y===0)return mid;
    if(Math.sign(y)===Math.sign(start))previous=mid;
    else end=mid;
   }
   return (previous+end)/2;
  }
  previous=end;start=result;
 }
 throw Error();
}
function computeTVM(target){
 const [n,rate,pv,pmt,fv]=tvm;
 const logRate=cy/py*Math.log1p(rate/100/cy);
 const factor=t=>t===0?n:Math.expm1(n*t)/Math.expm1(t)*(begin?Math.exp(t):1);
 if(target===1){
  if(n<=0||!(pv||pmt||fv))throw Error();
  const root=solve(t=>pv*Math.exp(n*t)+pmt*factor(t)+fv);
  return 100*cy*Math.expm1(root*py/cy);
 }
 if(!Number.isFinite(logRate))throw Error();
 if(target===0){
  const amount=pmt*(begin?Math.exp(logRate):1);
  const r=Math.expm1(logRate);
  return r===0?-(pv+fv)/amount:Math.log((amount-fv*r)/(amount+pv*r))/logRate;
 }
 if(n<=0)throw Error();
 const growth=Math.exp(n*logRate), annuity=factor(logRate);
 if(target===2)return -(fv+pmt*annuity)/growth;
 if(target===3)return -(fv+pv*growth)/annuity;
 return -(pv*growth+pmt*annuity);
}
function present(t){
 let sum=flows[0],period=0;
 for(let i=1;i<flows.length;i+=2){
  const count=flows[i+1]??1;
  if(flows[i])sum+=flows[i]*(t===0?count:Math.exp(-(period+1)*t)*Math.expm1(-count*t)/Math.expm1(-t));
  period+=count;
 }
 return sum;
}
function loadField(){
 entry=operator=mode="";
 x=sheet==="CF"?flows[index]??(index%2?0:1):sheet==="NPV"&&!index?discount:({"P/Y":py,"C/Y":cy,FORMAT:precision})[sheet]??0;
}
function press(key,alt){
 if(key==="ON/OFF"){off=!off;show();return}
 if(off)return;
 if(error){error=entry=mode=operator="";x=0}
 if(key==="2nd"){second=!second;show();return}
 if(second&&alt)key=alt;
 second=false;caption="";
 try{
  handle(key);
  if(!Number.isFinite(x))throw Error();
 }catch{error="Error";x=0;entry=mode=operator=""}
 show();
}
function handle(key){
 const action=mode;
 mode="";
 const variable=variables.indexOf(key);
 if(key==="RESET"||key==="CLR ALL"){reset();return}
 if(key==="QUIT"){sheet=entry=operator="";return}
 if(key==="CLR TVM"){tvm.fill(0);sheet=entry=operator="";x=0;return}
 if(key==="CLR CF"){flows=[0];discount=0;key="CF"}
 if(key==="BGN"||key==="SET"&&!sheet){begin=!begin;caption=begin?"BGN":"END";return}
 if(["CF","NPV","IRR","P/Y","C/Y","FORMAT"].includes(key)){
  sheet=key;index=0;loadField();return;
 }
 if(key==="CE/C"){
  if(!entry)operator="";
  entry="";x=0;return;
 }
 if(key==="↑"||key==="↓"){
  if(!sheet)return;
  if(sheet==="P/Y"||sheet==="C/Y")sheet=sheet==="P/Y"?"C/Y":"P/Y";
  index=Math.max(0,Math.min(sheet==="CF"?198:1,index+(key==="↓"?1:-1)));
  loadField();return;
 }
 if(key==="ENTER"||key==="SET"){
  if(sheet==="CF"){
   if(index&&index%2===0&&(!Number.isInteger(x)||x<1||x>9999))throw Error();
   while(flows.length<index)flows.push(flows.length%2?0:1);
   flows[index]=x;
  }else if(sheet==="NPV"&&!index){
   if(x<=-100)throw Error();
   discount=x;
  }else if(sheet==="P/Y"||sheet==="C/Y"||sheet==="FORMAT"){
   if(!Number.isInteger(x)||x<(sheet==="FORMAT"?0:1)||x>(sheet==="FORMAT"?9:9999))throw Error();
   if(sheet==="FORMAT")precision=x;
   else {cy=x;if(sheet==="P/Y")py=x}
   sheet="";
  }
  entry="";return;
 }
 if(key==="CPT"&&(sheet==="NPV"||sheet==="IRR")){
  if(sheet==="NPV"){if(entry&&!index){if(x<=-100)throw Error();discount=x}index=1;x=present(Math.log1p(discount/100))}
  else{
   const amounts=flows.filter((_,i)=>!i||i%2);
   if(!amounts.some(v=>v>0)||!amounts.some(v=>v<0))throw Error();
   x=100*Math.expm1(solve(present));
  }
  entry="";answer=x;return;
 }
 if(["CPT","STO","RCL","M+","M−"].includes(key)){mode=key;entry="";return}
 if(variable>=0){
  sheet=entry="";
  if(action==="CPT"){
   x=computeTVM(variable);
   if(!Number.isFinite(x)||(!variable&&x<0))throw Error();
   answer=x;
  }
  if(action==="RCL")x=tvm[variable];
  else tvm[variable]=x;
  caption=key;return;
 }
 if(/^\d$/.test(key)&&action&&action!=="CPT"){
  if(action==="RCL")x=memory[key];
  else memory[key]=action==="STO"?x:memory[key]+(action==="M+"?x:-x);
  caption="M"+key;return;
 }
 if(/^[0-9.]$/.test(key)){
  if(key==="."&&entry.includes("."))return;
  if(entry.replace(/\D/g,"").length<10)entry+=key==="."&&!entry?"0.":key;
  x=Number(entry);return;
 }
 if(key==="⌫"){entry=entry.slice(0,-1);if(entry==="-")entry="";x=Number(entry);return}
 if(key==="+/−"){x=-x;if(entry)entry=entry.startsWith("-")?entry.slice(1):"-"+entry;return}
 entry="";
 const binary={"+":()=>left+x,"−":()=>left-x,"×":()=>left*x,"÷":()=>left/x,"xʸ":()=>left**x,"ʸ√x":()=>left**(1/x),"Δ%":()=>100*(x-left)/left};
 if(binary[key]||key==="="){
  if(operator)x=binary[operator]();
  operator=key==="="?"":key;
  left=answer=x;return;
 }
 if(key==="x!"){
  if(!Number.isInteger(x)||x<0||x>170)throw Error();
  let n=x;x=1;while(n>1)x*=n--;
 }else x=({"ANS":()=>answer,"%":()=>x/100*(["+","−"].includes(operator)?left:1),"√x":()=>Math.sqrt(x),"x²":()=>x*x,"1/x":()=>1/x,ln:()=>Math.log(x),"eˣ":()=>Math.exp(x)})[key]();
 if(Number.isFinite(x))answer=x;
}
reset();
show();
