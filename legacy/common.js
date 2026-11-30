const {createClient}=supabase;
const sb=createClient(CFG.url,CFG.key,{auth:{storageKey:window.STORAGE_KEY||'tasmee3'}});
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isAr=s=>/[\u0600-\u06FF]/.test(s);
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
// Arabic leniency: true = (أ إ ا) (ة ه) (ى ي) count as the same letter. Set false for strict spelling.
const LENIENT_AR=true;
const norm=(s,ar)=>{s=String(s).replace(/\s+/g,' ').trim();if(!ar)return s.toLowerCase();s=s.replace(/[\u064B-\u065F\u0670\u0640]/g,'');return LENIENT_AR?s.replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه'):s};
const KB={en:['qwertyuiop','asdfghjkl','zxcvbnm'],ar:['ضصثقفغعهخحجد','شسيبلاتنمكطذ','ئءؤرىةوزظ','أإآ']};
function keyboard(el,lang,onKey,del){
  el.dir=lang=='ar'?'rtl':'ltr';
  el.innerHTML=KB[lang].map(r=>'<div class="kr">'+[...r].map(c=>`<button data-k="${c}">${c}</button>`).join('')+'</div>').join('')+(del?'<div class="kr"><button class="wide" data-k="⌫">⌫ مسح</button></div>':'');
  el.onclick=e=>{const b=e.target.closest('button');if(b)onKey(b.dataset.k)};
}
function speak(t,lang,slow){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang=lang=='ar'?'ar-SA':'en-US';u.rate=slow?.5:.9;speechSynthesis.speak(u)}catch(e){}}
let _ac;function beep(ok){try{_ac=_ac||new(window.AudioContext||window.webkitAudioContext)();(ok?[660,880,1100]:[280]).forEach((f,i)=>{const o=_ac.createOscillator(),g=_ac.createGain();o.frequency.value=f;g.gain.value=.12;o.connect(g);g.connect(_ac.destination);o.start(_ac.currentTime+i*.12);o.stop(_ac.currentTime+i*.12+.15)})}catch(e){}}
