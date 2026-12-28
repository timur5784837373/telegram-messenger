/* existing-script */

const $=s=>document.querySelector(s), app=$('#app');
const seed=[{id:'saved',name:'Избранное',initial:'★',color:'purple',status:'личное пространство',kind:'personal',messages:[{text:'Здесь можно сохранять важные сообщения и заметки.',mine:false,time:'09:41'}]},{id:'welcome',name:'Snow Global',initial:'S',color:'green',status:'сервисные сообщения',kind:'personal',messages:[{text:'Добро пожаловать в Snow Global!',mine:false,time:'09:42'}]},{id:'team',name:'Команда',initial:'К',color:'orange',status:'группа',kind:'groups',messages:[{text:'Здесь появится ваш групповой чат.',mine:false,time:'09:43'}]}];
function readJSON(key,fallback){try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw):fallback}catch(e){console.warn('Повреждённые локальные данные:',key,e);return fallback}}
let storedChats=readJSON('tg_demo_chats',null);
let chats=Array.isArray(storedChats)?storedChats.filter(c=>c&&typeof c==='object').map((c,i)=>({...c,id:String(c.id||('restored-'+i)),name:String(c.name||'Чат'),initial:String(c.initial||initials(String(c.name||'Чат'))),color:String(c.color||'green'),status:String(c.status||''),kind:String(c.kind||'personal'),messages:Array.isArray(c.messages)?c.messages.filter(m=>m&&typeof m==='object').map(m=>({...m,text:String(m.text||''),time:String(m.time||'')})):[]})):seed;
if(!chats.some(c=>c.id==='saved'))chats.unshift(seed[0]);
let active=chats[0]?.id||'saved',filter='all';
function save(){localStorage.setItem('tg_demo_chats',JSON.stringify(chats))}

function initials(n){return n.trim().slice(0,1).toUpperCase()||'?'}
/* Private-chat daily streaks: the database trigger is the source of truth. */
const sgStreakCache=new Map();
function sgStreakCurrent(peerId){
 const row=sgStreakCache.get(String(peerId));if(!row)return 0;
 const today=new Date().toISOString().slice(0,10),yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10);
 return row.last_counted_date>=yesterday?Number(row.current_streak||0):0;
}
async function sgLoadStreak(peerId){
 if(!sbUser||!peerId)return null;
 const ids=[String(sbUser.id),String(peerId)].sort();
 const {data,error}=await sb.from('private_chat_streaks').select('user_low,user_high,current_streak,best_streak,last_counted_date').eq('user_low',ids[0]).eq('user_high',ids[1]).maybeSingle();
 if(error){console.warn('Не удалось загрузить серию переписки:',error.message);return null}
 if(data)sgStreakCache.set(String(peerId),data);else sgStreakCache.delete(String(peerId));
 if(String(active)==='dm-'+String(peerId))sgRenderHeaderStreak(peerId);
 renderList();
 return data||null;
}
function sgRenderHeaderStreak(peerId){
 let badge=document.getElementById('sgStreakHeader');
 if(!String(active).startsWith('dm-')||!peerId){badge?.remove();return}
 if(!badge){badge=document.createElement('button');badge.type='button';badge.id='sgStreakHeader';badge.className='sg-streak-header';badge.title='Статистика серии переписки';$('#headStatus')?.after(badge)}
 const count=sgStreakCurrent(peerId);badge.textContent='🔥 '+count;badge.onclick=()=>sgOpenStreakStats(peerId);
}
async function sgOpenStreakStats(peerId){
 await sgLoadStreak(peerId);
 const row=sgStreakCache.get(String(peerId));
 const count=sgStreakCurrent(peerId),best=Number(row?.best_streak||0);
 let modal=document.getElementById('sgStreakModal');
 if(!modal){modal=document.createElement('div');modal.id='sgStreakModal';modal.className='sg-streak-modal';modal.innerHTML='<section class="sg-streak-card" role="dialog" aria-modal="true" aria-labelledby="sgStreakTitle"><button class="sg-streak-close" type="button" aria-label="Закрыть">×</button><div class="sg-streak-flame">🔥</div><h2 id="sgStreakTitle">Серия переписки</h2><div class="sg-streak-current" id="sgStreakCurrent">0</div><div class="sg-streak-caption">дней подряд</div><div class="sg-streak-best" id="sgStreakBest">Лучшая серия: 0 дней</div><div class="sg-streak-achievements" id="sgStreakAchievements"></div><p id="sgStreakHint"></p></section>';document.body.append(modal);modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('.sg-streak-close'))modal.classList.remove('show')})}
 const person=chats.find(c=>String(c.id)==='dm-'+String(peerId));
 modal.querySelector('#sgStreakTitle').textContent='Серия с '+(person?.name||'другом');
 modal.querySelector('#sgStreakCurrent').textContent=String(count);
 modal.querySelector('#sgStreakBest').textContent='Лучшая серия: '+best+' '+(best===1?'день':best>=2&&best<=4?'дня':'дней');
 modal.querySelector('#sgStreakAchievements').innerHTML=[7,14,30,50,100].map(n=>'<span class="'+(best>=n?'unlocked':'')+'">'+(best>=n?'✓':'🔒')+' '+n+'</span>').join('');
 const today=new Date().toISOString().slice(0,10);
 const yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10);
 const last=row?.last_counted_date;
 modal.querySelector('#sgStreakHint').textContent=last===today?'Вы оба уже написали сегодня. Серия продлена!':last===yesterday?'Напишите друг другу сегодня, чтобы сохранить серию.':'Чтобы начать серию, каждый из вас должен отправить хотя бы одно сообщение сегодня.';
 modal.classList.add('show');
}
$('#chatlist')?.addEventListener('click',e=>{const badge=e.target.closest('.sg-streak-mini');if(!badge)return;e.preventDefault();e.stopPropagation();sgOpenStreakStats(badge.dataset.peerId)});

function renderList(){const search=$('#search'),list=$('#chatlist');if(!search||!list)return;const q=search.value.toLowerCase();list.innerHTML='';chats.filter(c=>(filter==='all'||c.kind===filter)&&String(c.name||'').toLowerCase().includes(q)).forEach(c=>{const messages=Array.isArray(c.messages)?c.messages:[];const last=messages.length?messages[messages.length-1]:null;const b=document.createElement('button');b.type='button';b.className='chatrow'+(c.id===active?' active':'');b.innerHTML='<div class="avatar"></div><div class="chatmeta"><div class="chatline"><span class="chatname"></span><span class="time"></span></div><div class="preview"></div></div>';b.querySelector('.avatar').className='avatar '+String(c.color||'green');if(c.id==='global'&&!c.avatarUrl){b.querySelector('.avatar').innerHTML='<svg class="sg-global-group-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19v-1.2A4.8 4.8 0 0 1 8.3 13h1.4a4.8 4.8 0 0 1 4.8 4.8V19"/><path d="M16 5.3a3 3 0 0 1 0 5.8M17 13.4a4.3 4.3 0 0 1 3.5 4.3V19"/></svg>';b.querySelector('.avatar').classList.add('sg-global-avatar')}else{b.querySelector('.avatar').textContent=c.avatarUrl?'':String(c.initial||initials(c.name||'Чат'))}b.querySelector('.avatar').style.backgroundImage=c.avatarUrl?'url("'+String(c.avatarUrl).replace(/"/g,'%22')+'")':'';b.querySelector('.avatar').style.backgroundSize='cover';b.querySelector('.avatar').style.backgroundPosition='center';b.querySelector('.chatname').textContent=String(c.name||'Чат');if(String(c.id).startsWith('dm-')){const peerId=String(c.id).slice(3),count=sgStreakCurrent(peerId),badge=document.createElement('span');badge.className='sg-streak-mini';badge.dataset.peerId=peerId;badge.textContent='🔥 '+count;badge.title='Серия переписки — нажмите для статистики';badge.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();sgOpenStreakStats(peerId)});b.querySelector('.chatline').append(badge)}b.querySelector('.time').textContent=last?.time||'';b.querySelector('.preview').textContent=last?.text||'Нет сообщений';b.onclick=()=>selectChat(c.id);list.append(b)})}
function selectChat(id){active=id;let c=chats.find(x=>x.id===id);if(!c)return;app.classList.add('openchat');$('#headAvatar').textContent=c.initial;$('#headAvatar').style.backgroundImage='';$('#headAvatar').className='avatar '+c.color;$('#headName').textContent=c.name;$('#headStatus').textContent=c.status||'был(а) недавно';if(String(c.id).startsWith('dm-')){const peerId=String(c.id).slice(3);sgRenderHeaderStreak(peerId);if(!sgStreakCache.has(peerId))sgLoadStreak(peerId)}else{document.getElementById('sgStreakHeader')?.remove()}$('#messageInput').disabled=false;renderMessages();renderList();$('#messageInput').focus()}
function addMessageMenu(el, text, deleteAction){
  const wrap=document.createElement('div');wrap.className='message-menu-wrap';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='message-dots';trigger.textContent='⋮';trigger.title='Действия с сообщением';trigger.setAttribute('aria-label','Действия с сообщением');
  const menu=document.createElement('div');menu.className='message-menu';
  const add=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{menu.classList.remove('show');fn()};menu.append(b)};
  add('Скопировать',()=>{if(navigator.clipboard?.writeText)navigator.clipboard.writeText(text).then(()=>alert('Скопировано')).catch(()=>prompt('Скопируй сообщение:',text));else prompt('Скопируй сообщение:',text)});
  add('Переслать',()=>{const targets=chats.filter(x=>x.id!==active);if(!targets.length){alert('Сначала создай другой чат.');return}const names=targets.map((x,i)=>(i+1)+'. '+x.name).join('\n');const choice=prompt('Куда переслать? Введи номер чата:\n'+names);const target=targets[Number(choice)-1];if(!target)return;target.messages.push({text:'Переслано: '+text,mine:true,time:new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})});save();if(target.id===active)renderMessages();renderList();alert('Переслано в «'+target.name+'»')});
  if(deleteAction)add('Удалить',deleteAction);
  trigger.onclick=e=>{e.stopPropagation();document.querySelectorAll('.message-menu.show').forEach(x=>{if(x!==menu)x.classList.remove('show')});menu.classList.toggle('show')};
  wrap.append(trigger,menu);el.append(wrap);
}
document.addEventListener('click',e=>{if(!e.target.closest('.message-menu-wrap'))document.querySelectorAll('.message-menu.show').forEach(x=>x.classList.remove('show'))});
function renderMessages(){let c=chats.find(x=>x.id===active),box=$('#messages');box.innerHTML='';if(!c){box.innerHTML='<div class="empty">Выберите чат, чтобы начать общение</div>';return}let day=document.createElement('div');day.className='day';day.textContent='Сегодня';box.append(day);c.messages.forEach(m=>{let el=document.createElement('div');el.className='msg'+(m.mine?' mine':'');let t=document.createElement('div');t.textContent=m.text;let tm=document.createElement('div');tm.className='msgtime';tm.textContent=m.time+(m.mine?' ✓✓':'');el.append(t,tm);addMessageMenu(el,m.text,m.mine?()=>{let idx=c.messages.indexOf(m);if(idx>=0)c.messages.splice(idx,1);save();renderMessages();renderList()}:null);box.append(el)});box.scrollTop=box.scrollHeight}
$('#composer').addEventListener('submit',e=>{e.preventDefault();let input=$('#messageInput'),value=input.value.trim(),c=chats.find(x=>x.id===active);if(!value||!c)return;c.messages.push({text:value,mine:true,time:new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})});input.value='';input.style.height='40px';save();renderMessages();renderList()});
$('#messageInput').addEventListener('input',e=>{e.target.style.height='40px';e.target.style.height=Math.min(e.target.scrollHeight,120)+'px'});
function openModal(){$('#newName').value='';$('#modalbg').classList.add('show');$('#newName').focus()}
$('#newBtn').onclick=openModal;$('#cancelModal').onclick=()=>$('#modalbg').classList.remove('show');$('#modalbg').onclick=e=>{if(e.target.id==='modalbg')$('#modalbg').classList.remove('show')};
$('#createChat').onclick=()=>{let name=$('#newName').value.trim();if(!name)return;let c={id:'c'+Date.now(),name,initial:initials(name),color:['green','orange','purple'][chats.length%3],status:'был(а) недавно',kind:'personal',messages:[]};chats.unshift(c);save();$('#modalbg').classList.remove('show');selectChat(c.id)};
$('#search').oninput=renderList;document.querySelectorAll('.filter').forEach(b=>b.onclick=()=>{const friends=b.dataset.filter==='friends';filter=friends?'all':b.dataset.filter;document.querySelectorAll('.filter').forEach(x=>x.classList.toggle('active',x===b));$('#friendsTools')?.classList.toggle('show',friends);$('#chatlist')?.classList.toggle('friends-mode',friends);if(!friends)renderList()});
$('#backBtn').onclick=()=>app.classList.remove('openchat');
$('#menuBtn').onclick=()=>{
 let panel=document.getElementById('sgQuickMenu');
 if(!panel){
  panel=document.createElement('div');panel.id='sgQuickMenu';panel.className='sg-quick-menu';
  panel.innerHTML='<div class="sg-quick-card"><div class="sg-quick-head"><strong>Snow Global</strong><button type="button" id="sgQuickClose">×</button></div><button data-action="profile">👤 Мой профиль</button><button data-action="friends">👥 Друзья и заявки</button><button data-action="groups">💬 Мои группы</button><button data-action="settings">⚙ Настройки приложения</button><button data-action="global">🌐 Общий чат</button><div class="sg-quick-foot">Быстрый доступ к разделам</div></div>';
  document.body.append(panel);
  panel.addEventListener('click',e=>{
   if(e.target===panel||e.target.id==='sgQuickClose'){panel.classList.remove('show');return}
   const action=e.target.closest('[data-action]')?.dataset.action;if(!action)return;
   panel.classList.remove('show');
   if(action==='profile')document.getElementById('sidebarProfileBtn')?.click();
   if(action==='friends')document.querySelector('.filters [data-filter="friends"]')?.click();
   if(action==='groups')document.querySelector('.filters [data-filter="groups"]')?.click();
   if(action==='settings')document.getElementById('sgSettingsBtn')?.click();
   if(action==='global'){const g=chats.find(c=>c.id==='global');if(g)selectChat('global')}
  });
 }
 panel.classList.add('show');
};$('#profileBtn').onclick=()=>{document.body.classList.toggle('dark')};
$('#attachBtn').onclick=()=>$('#fileInput').click();$('#fileInput').onchange=()=>{let f=$('#fileInput').files[0];if(f)$('#messageInput').value+='[Файл: '+f.name+'] ';};
renderList();active='';app.classList.remove('openchat');
const PROFILE_KEY='snow_global_profile_v1';
function makeProfileId(){return 'SG-'+Math.random().toString(36).slice(2,8).toUpperCase()}
let profile=readJSON(PROFILE_KEY,null)||{name:'Пользователь',bio:'',id:makeProfileId(),avatar:''};if(!profile||typeof profile!=='object')profile={name:'Пользователь',bio:'',id:makeProfileId(),avatar:''};
function profileGlyph(){const span=document.createElement('span');span.className='profile-avatar-fallback';span.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4.25 4.25 0 1 0 0-8.5A4.25 4.25 0 0 0 12 12Zm0 2c-4.1 0-7.5 2.1-7.5 4.7V21h15v-2.3c0-2.6-3.4-4.7-7.5-4.7Z"/></svg>';return span;}
function renderProfileBanner(){const banner=$('#profileBanner');if(!banner)return;if(profile.banner){banner.classList.add('has-image');banner.style.backgroundImage='url("'+profile.banner+'")'}else{banner.classList.remove('has-image');banner.style.backgroundImage=''} }
function renderProfilePreview(){let p=$('#profilePreview');p.innerHTML='';if(profile.avatar){let img=document.createElement('img');img.src=profile.avatar;img.alt='Фото профиля';p.append(img)}else p.append(profileGlyph());renderProfileBanner();renderSidebarProfile();}
function renderSidebarProfile(){const button=$('#sidebarProfileBtn');if(!button)return;button.innerHTML='';if(profile.avatar){const img=document.createElement('img');img.src=profile.avatar;img.alt='Фото профиля';button.append(img)}else{const label=profileGlyph();label.className='profile-button-fallback';button.append(label)}button.title=profile.name?('Профиль: '+profile.name):'Мой профиль';}
function openProfile(){ $('#profileName').value=profile.name||'';$('#profileUsername').value=profile.username||'';$('#profileBio').value=profile.bio||'';$('#profileStatus').value=profile.status||'';$('#profileShowOnline').checked=profile.showOnline!==false;$('#profilePresence').querySelector('span').textContent=profile.showOnline===false?'Не показывать статус':'В сети';$('#profilePresence').querySelector('i').style.background=profile.showOnline===false?'#8293a8':'#55d69a';$('#profileId').textContent=profile.id;renderProfilePreview();$('#profileModal').classList.add('show');}
$('#profileBtn').onclick=openProfile;
$('#closeProfile').onclick=()=>$('#profileModal').classList.remove('show');
$('#profileModal').onclick=e=>{if(e.target.id==='profileModal')$('#profileModal').classList.remove('show')};
$('#chooseAvatar').onclick=()=>$('#avatarUpload').click();
function resizeProfileImage(file,maxW,maxH,quality=0.82){return new Promise((resolve,reject)=>{if(!file||!file.type.startsWith('image/')){reject(new Error('Выберите изображение.'));return}const reader=new FileReader();reader.onerror=()=>reject(new Error('Не удалось прочитать изображение.'));reader.onload=()=>{const img=new Image();img.onerror=()=>reject(new Error('Не удалось открыть изображение.'));img.onload=()=>{const canvas=document.createElement('canvas');canvas.width=maxW;canvas.height=maxH;const ctx=canvas.getContext('2d');const scale=Math.max(maxW/img.width,maxH/img.height);const sw=maxW/scale,sh=maxH/scale,sx=(img.width-sw)/2,sy=(img.height-sh)/2;ctx.drawImage(img,sx,sy,sw,sh,0,0,maxW,maxH);resolve(canvas.toDataURL('image/jpeg',quality))};img.src=reader.result};reader.readAsDataURL(file)})}
$('#avatarUpload').onchange=async()=>{const file=$('#avatarUpload').files[0];if(!file)return;try{profile.avatar=await resizeProfileImage(file,480,480,.82);renderProfilePreview()}catch(e){alert(e.message||'Не удалось обработать фото.')}$('#avatarUpload').value=''};
const openBannerPicker=()=>$('#bannerUpload').click();
$('#chooseBanner').onclick=openBannerPicker;$('#chooseBannerBottom').onclick=openBannerPicker;
$('#bannerUpload').onchange=async()=>{const file=$('#bannerUpload').files[0];if(!file)return;try{profile.banner=await resizeProfileImage(file,1200,400,.8);renderProfileBanner()}catch(e){alert(e.message||'Не удалось обработать баннер.')}$('#bannerUpload').value=''};
$('#saveProfile').onclick=()=>{let name=$('#profileName').value.trim(),username=$('#profileUsername').value.trim().replace(/^@/,'').toLowerCase();if(!name){alert('Введите имя.');return}if(username&&!/^[a-z0-9_]{3,24}$/.test(username)){alert('Username: от 3 до 24 символов, латинские буквы, цифры и _.');return}profile.name=name;profile.username=username;profile.bio=$('#profileBio').value.trim();profile.status=$('#profileStatus').value.trim();profile.showOnline=$('#profileShowOnline').checked;localStorage.setItem(PROFILE_KEY,JSON.stringify(profile));renderSidebarProfile();$('#profileModal').classList.remove('show');};
if(!profile.id){profile.id=makeProfileId();localStorage.setItem(PROFILE_KEY,JSON.stringify(profile))}
$('#copyProfileId').onclick=()=>{let id=profile.id;if(navigator.clipboard?.writeText)navigator.clipboard.writeText(id).then(()=>alert('ID скопирован: '+id)).catch(()=>alert('Ваш ID: '+id));else alert('Ваш ID: '+id)};


$('#sidebarProfileBtn').onclick=openProfile;
renderSidebarProfile();
$('#findById').onclick=()=>{
 const raw=$('#idSearch').value.trim().toUpperCase();
 const result=$('#idResult');result.classList.add('show');result.innerHTML='';
 if(!raw){result.textContent='Введи ID пользователя.';return}
 if(raw===profile.id.toUpperCase()){
   let title=document.createElement('strong');title.textContent=profile.name;
   let desc=document.createElement('div');desc.textContent='Это твой профиль · '+profile.id;
   let bio=document.createElement('div');bio.textContent=profile.bio||'Описание не заполнено';
   result.append(title,desc,bio);return;
 }
 result.textContent='Пользователь с таким ID не найден среди локально сохранённых профилей. Для глобального поиска нужно подключить общую базу пользователей.';
};
$('#idSearch').addEventListener('keydown',e=>{if(e.key==='Enter')$('#findById').click()});

/* Supabase Auth + real shared global chat */
const SB_URL = 'https://krzfgqonubawrjpfmfud.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtyemZncW9udWJhd3JqcGZtZnVkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxNzgyMDQsImV4cCI6MjExMzc1NDIwNH0.kB3ecL8VMeC9v12q_Z-uMtiwIE5l961ZZ4ygTdWBymI';
const sb = window.supabase.createClient(SB_URL, SB_KEY, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage}});
let sbUser = null;
let globalChannel = null;
const globalChat = {id:'global',name:'Общий чат',initial:'🌐',color:'green',status:'общий чат Snow Global',kind:'groups',messages:[]};
if (!chats.some(x=>x.id==='global')) { chats.unshift(globalChat); save(); }
renderList();
// При открытии сайта показываем список чатов, а не открываем общий чат автоматически.
active='';
$('#messageInput').disabled=true;
$('#headAvatar').textContent='❄';
$('#headName').textContent='Snow Global';
$('#headStatus').textContent='Выберите чат слева';
$('#messages').innerHTML='<div class="home-screen"><div class="home-mark">❄</div><div class="home-kicker">SNOW GLOBAL</div><h1>Общение начинается здесь</h1><p>Выберите переписку слева или найдите человека по ID, чтобы начать общаться.</p><div class="home-actions"><button type="button" class="primary" id="homeFindFriends">Найти друзей</button><button type="button" class="secondary" id="homeOpenGlobal">Открыть общий чат</button></div><div class="home-hint">Личные сообщения и группы будут отображаться в этом списке.</div></div>';
const baseSelectChat = selectChat;
selectChat = function(id){ baseSelectChat(id); if(id==='global') loadGlobalMessages(); };
function setAuthStatus(s){ $('#authStatus').textContent=s; }
function updateAuthUi(){
  $('#authBtn').textContent = sbUser ? 'Аккаунт' : 'Войти';
  $('#authBtn').title = sbUser ? 'Аккаунт: '+(sbUser.email||'выполнен вход') : 'Вход / регистрация';
  $('#authSignOut').style.display = sbUser ? 'inline-flex' : 'none';
  $('#authSignOut').disabled = false;
  $('#authSignIn').style.display = sbUser ? 'none' : 'inline-flex';
  $('#authSignUp').style.display = sbUser ? 'none' : 'inline-flex';
  $('#messageInput').disabled = !sbUser && active==='global';
  if(sbUser) setAuthStatus('Вы вошли: '+(sbUser.email||'аккаунт активен'));
  else setAuthStatus('Вы вышли из аккаунта. Чтобы писать в общий чат, войдите снова.');
}
$('#authBtn').onclick=()=>$('#authModal').classList.add('show');
document.querySelectorAll('#fab,.fab').forEach(el=>el.remove());
$('#authClose').onclick=()=>$('#authModal').classList.remove('show');
$('#authModal').onclick=e=>{if(e.target.id==='authModal')$('#authModal').classList.remove('show')};
$('#authSignUp').onclick=async()=>{
  const email=$('#authEmail').value.trim(), password=$('#authPassword').value;
  if(!email||password.length<6){setAuthStatus('Укажите почту и пароль не короче 6 символов.');return}
  setAuthStatus('Создаём аккаунт…');
  const {data,error}=await sb.auth.signUp({email,password});
  if(error){setAuthStatus('Ошибка регистрации: '+error.message);return}
  if(data.session){sbUser=data.user;updateAuthUi();$('#authModal').classList.remove('show');}
  else setAuthStatus('Аккаунт создан. Проверьте почту и подтвердите регистрацию, затем войдите.');
};
$('#authSignIn').onclick=async()=>{
  const email=$('#authEmail').value.trim(), password=$('#authPassword').value;
  if(!email||!password){setAuthStatus('Введите почту и пароль.');return}
  setAuthStatus('Входим…');
  const {data,error}=await sb.auth.signInWithPassword({email,password});
  if(error){setAuthStatus('Ошибка входа: '+error.message);return}
  sbUser=data.user;updateAuthUi();$('#authModal').classList.remove('show');
  if(active==='global')loadGlobalMessages();
};
$('#authSignOut').onclick=async()=>{
  const button=$('#authSignOut');
  button.disabled=true;
  setAuthStatus('Выполняется выход…');
  try{
    const {error}=await sb.auth.signOut({scope:'local'});
    if(error) throw error;
    sbUser=null;
    updateAuthUi();
    $('#authModal').classList.remove('show');
    if(active==='global') await loadGlobalMessages();
  }catch(error){
    setAuthStatus('Не удалось выйти: '+(error?.message||String(error)));
    button.disabled=false;
  }
};
let globalLoadSequence=0;
let globalLoadTimer=null;
async function loadGlobalMessages(){
  const box=$('#messages');
  if(active!=='global')return;
  const requestId=++globalLoadSequence;
  if(!sbUser){
    box.innerHTML='<div class="empty sg-global-login-card"><div class="sg-global-login-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg></div><strong>Snow Global</strong><span>Войдите в аккаунт, чтобы читать и отправлять сообщения общего чата.</span><button class="primary" type="button" id="globalLoginInline">Войти или зарегистрироваться</button></div>';
    $('#messageInput').disabled=true;
    return;
  }
  $('#messageInput').disabled=false;
  let timer;
  try{
    const result=await Promise.race([
      sb.from('global_messages').select('id,user_id,display_name,body,created_at').order('created_at',{ascending:true}).limit(100),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Сервер не ответил за 10 секунд. Проверьте соединение и попробуйте ещё раз.')),10000)})
    ]);
    clearTimeout(timer);
    if(requestId!==globalLoadSequence||active!=='global')return;
    if(result.error){
      box.innerHTML='<div class="empty">Не удалось загрузить чат: '+escapeHtml(result.error.message)+'</div>';
      return;
    }
    renderGlobalMessages(result.data||[]);
  }catch(error){
    clearTimeout(timer);
    if(requestId!==globalLoadSequence||active!=='global')return;
    box.innerHTML='<div class="empty">Не удалось загрузить общий чат: '+escapeHtml(error?.message||String(error))+'<br><button class="secondary" type="button" id="retryGlobalMessages" style="margin-top:12px">Повторить загрузку</button></div>';
    $('#retryGlobalMessages')?.addEventListener('click',loadGlobalMessages,{once:true});
  }
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}
function reconcileMessageRows(box,rows,make){
 const near=box.scrollHeight-box.scrollTop-box.clientHeight<100;
 let day=box.querySelector(':scope > .day');if(!day){day=document.createElement('div');day.className='day';day.textContent='Сегодня';box.prepend(day)}
 const old=new Map([...box.querySelectorAll(':scope > .msg[data-message-id]')].map(e=>[e.dataset.messageId,e]));
 const next=[];for(const m of rows){let el=old.get(String(m.id));if(el)old.delete(String(m.id));else{el=make(m);el.dataset.messageId=String(m.id)}next.push(el)}
 old.forEach(e=>e.remove());let anchor=day.nextElementSibling;for(const el of next){if(el!==anchor)box.insertBefore(el,anchor);anchor=el.nextElementSibling}
 if(near)box.scrollTop=box.scrollHeight;
}
function renderGlobalMessages(rows){
 if(active!=='global')return;const box=$('#messages');
 reconcileMessageRows(box,rows,m=>{const el=document.createElement('div');el.className='msg'+(m.user_id===sbUser?.id?' mine':'');const who=document.createElement('div');who.style.cssText='font-size:11px;font-weight:700;color:#f6d88c;margin-bottom:3px';who.textContent=m.display_name;const body=document.createElement('div');body.textContent=m.body;const tm=document.createElement('div');tm.className='msgtime';tm.textContent=new Date(m.created_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});el.append(who,body,tm);addMessageMenu(el,m.body,m.user_id===sbUser?.id?async()=>{const {error}=await sb.from('global_messages').delete().eq('id',m.id);if(error)alert('Не удалось удалить: '+error.message);else loadGlobalMessages()}:null);return el});
}
$('#composer').addEventListener('submit',async e=>{
  if(active!=='global')return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!sbUser){$('#authModal').classList.add('show');return}
  const input=$('#messageInput'), body=input.value.trim();if(!body)return;
  input.value='';input.style.height='40px';
  const display_name=(profile.name||sbUser.email?.split('@')[0]||'Пользователь').slice(0,32);
  const {error}=await sb.from('global_messages').insert({user_id:sbUser.id,display_name,body});
  if(error){alert('Сообщение не отправлено: '+error.message);input.value=body;return}
  loadGlobalMessages();
},true);
sb.auth.getSession().then(({data,error})=>{
  if(error)setAuthStatus('Ошибка проверки аккаунта: '+error.message);
  sbUser=data.session?.user||null;updateAuthUi();
  if(active==='global')loadGlobalMessages();
  if(globalChannel)sb.removeChannel(globalChannel);
  globalChannel=sb.channel('global-messages-live').on('postgres_changes',{event:'*',schema:'public',table:'global_messages'},()=>{if(active==='global'&&sbUser){clearTimeout(globalLoadTimer);globalLoadTimer=setTimeout(()=>loadGlobalMessages(),350)}}).subscribe();
});


/* SNOW GLOBAL: FRIENDS + REAL GROUP CHATS */
(()=>{
 const $id=id=>document.getElementById(id);
 const style=document.createElement('style');
 style.textContent=`
 #friendsBtn{width:calc(100% - 24px);margin:0 12px 10px;padding:9px;border:1px solid #344a63;border-radius:10px;background:#192b41;color:#f6d88c;font-weight:650}
 .sg-panel{position:fixed;inset:0;background:#0009;z-index:30;display:none;place-items:center;padding:14px}
 .sg-panel.show{display:grid}.sg-card{width:min(480px,100%);max-height:88dvh;overflow:auto;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:16px;padding:18px;box-shadow:0 15px 50px #0008}
 .sg-card h2{margin:0 0 12px;font-size:19px}.sg-card input{width:100%;padding:11px;border:1px solid var(--line);border-radius:9px;background:var(--hover);color:var(--text);margin:5px 0 10px}
 .sg-list{display:flex;flex-direction:column;gap:7px;margin:10px 0}.sg-person{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--hover)}
 .sg-person span{flex:1;min-width:0}.sg-person small{display:block;color:var(--muted)}.sg-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px;flex-wrap:wrap}
 .sg-create-card{width:min(720px,100%);max-height:90dvh;overflow:auto;padding:26px!important;background:linear-gradient(145deg,#111f32,#0d192a)!important}
 .sg-create-head{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:18px}.sg-eyebrow{font-size:10px;letter-spacing:1.7px;font-weight:800;color:#69b5ff;margin-bottom:7px}.sg-create-head h2{font-size:25px;margin:0 0 5px}.sg-create-head p{margin:0;color:#8da3bf;font-size:13px}.sg-create-close{width:36px;height:36px;border-radius:11px;background:#1a2c43;border:1px solid #2d4561;color:#c7d9ed;font-size:23px}
 .sg-cover-upload{height:150px;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;overflow:hidden;border:1px dashed #47729c;border-radius:16px;background:linear-gradient(120deg,#172e49,#13243a);color:#d8eaff;cursor:pointer}.sg-cover-upload img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.sg-create-grid{display:grid;grid-template-columns:142px minmax(0,1fr);gap:22px;margin-top:22px}.sg-avatar-upload{width:132px;height:132px;border-radius:50%;border:1px dashed #47729c;background:#0a1728;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;overflow:hidden;cursor:pointer;color:#dcecff}.sg-avatar-upload img{width:100%;height:100%;object-fit:cover}
 .sg-create-fields{display:grid;gap:12px;min-width:0}.sg-field{display:grid;gap:6px}.sg-field>span{font-size:12px;font-weight:700;color:#a9bdd5}.sg-field input,.sg-field textarea,.sg-field select{width:100%;padding:11px 12px;border-radius:10px;background:#091626;border:1px solid #2a415e;color:#edf5ff;font:inherit;font-size:13px}.sg-field textarea{resize:vertical;min-height:72px}
 .sg-members-title,.sg-create-footer{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:18px;color:#dceaff;font-size:13px}.sg-members-title span,.sg-create-footer>span{font-size:11px;color:#829ab7;font-weight:400}.sg-create-footer{border-top:1px solid #263d58;padding-top:16px}
 @media(max-width:560px){.sg-create-card{padding:18px!important}.sg-create-grid{grid-template-columns:1fr;gap:14px}.sg-avatar-upload{width:104px;height:104px;justify-self:center}.sg-members-title,.sg-create-footer{align-items:flex-start;flex-direction:column}.sg-create-footer .primary{width:100%}}
 .sg-empty{color:var(--muted);padding:12px;text-align:center}.sg-tabs{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0}.sg-tabs button{padding:7px 10px;border-radius:8px;background:var(--hover);border:1px solid var(--line)}
 .sg-person input{width:auto;margin:0}
 `;
 document.head.append(style);
 const friendsBtn=document.createElement('button');friendsBtn.id='friendsBtn';friendsBtn.textContent='Открыть список друзей и заявок';$id('idResult').after(friendsBtn);
 const homeFriends=document.getElementById('homeFindFriends');if(homeFriends)homeFriends.onclick=()=>friendsBtn.click();
 const homeGlobal=document.getElementById('homeOpenGlobal');if(homeGlobal)homeGlobal.onclick=()=>selectChat('global');
 const panel=document.createElement('div');panel.id='friendsPanel';panel.className='sg-panel';
 panel.innerHTML='<div class="sg-card"><h2>Друзья Snow Global</h2><div class="sg-tabs"><button data-tab="friends">Друзья</button><button data-tab="incoming">Входящие</button><button data-tab="outgoing">Отправленные</button></div><div id="sgFriendsContent" class="sg-list"></div><div class="sg-actions"><button class="secondary" id="sgFriendsClose">Закрыть</button></div></div>';
 document.body.append(panel);
 const groupPanel=document.createElement('div');groupPanel.id='groupPanel';groupPanel.className='sg-panel';
 groupPanel.innerHTML='<div class="sg-card sg-create-card"><div class="sg-create-head"><div><div class="sg-eyebrow">SNOW GLOBAL · СООБЩЕСТВО</div><h2>Создать группу</h2><p>Создай пространство для общения своей команды.</p></div><button type="button" class="sg-create-close" id="sgGroupCancel">×</button></div><label class="sg-cover-upload" for="sgGroupCover"><img id="sgGroupCoverPreview" alt="" hidden><span>▧</span><strong>Загрузить обложку</strong><small>Широкое изображение · до 5 МБ</small><input id="sgGroupCover" type="file" accept="image/png,image/jpeg,image/webp" hidden></label><div class="sg-create-grid"><label class="sg-avatar-upload" for="sgGroupAvatar"><img id="sgGroupAvatarPreview" alt="" hidden><strong>＋</strong><small>Аватар</small><input id="sgGroupAvatar" type="file" accept="image/png,image/jpeg,image/webp" hidden></label><div class="sg-create-fields"><label class="sg-field"><span>Название группы *</span><input id="sgGroupName" maxlength="60" placeholder="Например, Snow Team" required></label><label class="sg-field"><span>Описание</span><textarea id="sgGroupDescription" maxlength="500" rows="3" placeholder="Расскажи участникам о группе…"></textarea></label><label class="sg-field"><span>Тип группы</span><select id="sgGroupType"><option value="community">Сообщество</option><option value="gaming">Игровая команда</option><option value="friends">Для друзей</option></select></label></div></div><div class="sg-members-title"><strong>Участники</strong><span>Добавь друзей сейчас или позже</span></div><div id="sgGroupFriends" class="sg-list"></div><div class="sg-create-footer"><span>Создатель группы управляет её настройками.</span><button class="primary" id="sgGroupCreate" type="button">Создать группу →</button></div></div>';
 document.body.append(groupPanel);
 let currentTab='friends', friendCache=[];
 const previewGroupImage=(i,p)=>{const input=$id(i),img=$id(p);input.addEventListener('change',()=>{const file=input.files?.[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880){alert('Выбери JPG, PNG или WebP до 5 МБ.');input.value='';return}img.src=URL.createObjectURL(file);img.hidden=false})};previewGroupImage('sgGroupCover','sgGroupCoverPreview');previewGroupImage('sgGroupAvatar','sgGroupAvatarPreview');
 const show=(el)=>el.classList.add('show'),hide=(el)=>el.classList.remove('show');
 const status=(msg)=>{const box=$id('sgFriendsContent');box.innerHTML='';const p=document.createElement('div');p.className='sg-empty';p.textContent=msg;box.append(p)};
 const call=async(name,args)=>{const {data,error}=await sb.rpc(name,args);if(error)throw error;return data};
 async function ensureProfile(){
   if(!sbUser)return;
   const data=await call('ensure_my_profile',{p_display_name:(profile.name||sbUser.email?.split('@')[0]||'Пользователь').slice(0,32)});
   profile.id=data.public_id;profile.name=data.display_name||profile.name;localStorage.setItem(PROFILE_KEY,JSON.stringify(profile));
   renderSidebarProfile();$id('profileId').textContent=profile.id;
 }
 async function loadFriendData(){
   if(!sbUser){status('Сначала войдите в аккаунт.');return}
   status('Загрузка…');
   const {data:rows,error}=await sb.from('friend_requests').select('id,requester_id,addressee_id,status,created_at').or('requester_id.eq.'+sbUser.id+',addressee_id.eq.'+sbUser.id).order('created_at',{ascending:false});
   if(error){status('Ошибка загрузки: '+error.message);return}
   const ids=[...new Set((rows||[]).flatMap(x=>[x.requester_id,x.addressee_id]).filter(x=>x!==sbUser.id))];
   const {data:profiles,error:pe}=ids.length?await sb.from('user_profiles').select('id,public_id,display_name,bio,avatar_url,banner_url').in('id',ids):{data:[],error:null};
   if(pe){status('Ошибка профилей: '+pe.message);return}
   const byId=new Map((profiles||[]).map(x=>[x.id,x]));
   friendCache=(rows||[]).map(x=>({...x,person:byId.get(x.requester_id===sbUser.id?x.addressee_id:x.requester_id)})).filter(x=>x.person);
   window.friendCache=friendCache;
   renderFriendTab();
 }
 function renderFriendTab(){
   const box=$id('sgFriendsContent');box.innerHTML='';
   const items=friendCache.filter(x=>currentTab==='friends'?x.status==='accepted':currentTab==='incoming'?x.status==='pending'&&x.addressee_id===sbUser.id:x.status==='pending'&&x.requester_id===sbUser.id);
   if(!items.length){status(currentTab==='friends'?'Пока нет друзей. Найдите человека по ID выше.':currentTab==='incoming'?'Входящих заявок нет.':'Отправленных заявок нет.');return}
   items.forEach(item=>{
     const row=document.createElement('div');row.className='sg-person';
     const span=document.createElement('span');span.textContent=item.person.display_name;const small=document.createElement('small');small.textContent=item.person.public_id;span.append(small);row.append(span);
     if(currentTab==='friends'){const write=document.createElement('button');write.className='primary';write.textContent='Написать';write.onclick=()=>openDirectChat(item.person);row.append(write)}
     if(currentTab==='incoming'){
       const yes=document.createElement('button');yes.className='primary';yes.textContent='Принять';yes.onclick=async()=>{try{await call('respond_friend_request',{p_request_id:item.id,p_accept:true});await loadFriendData();await loadRemoteGroups()}catch(e){alert(e.message)}};
       const no=document.createElement('button');no.className='secondary';no.textContent='Отклонить';no.onclick=async()=>{try{await call('respond_friend_request',{p_request_id:item.id,p_accept:false});await loadFriendData()}catch(e){alert(e.message)}};
       row.append(yes,no);
     }else if(currentTab==='outgoing'){const tag=document.createElement('small');tag.textContent='Ожидает ответа';row.append(tag)}
     box.append(row);
   });
 }
 panel.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{currentTab=b.dataset.tab;renderFriendTab()});
 friendsBtn.onclick=async()=>{show(panel);await loadFriendData()};
 $id('sgFriendsClose').onclick=()=>hide(panel);panel.onclick=e=>{if(e.target===panel)hide(panel)};
 async function findPerson(){
   const raw=$id('idSearch').value.trim().toUpperCase(),box=$id('idResult');box.classList.add('show');box.innerHTML='';
   if(!raw){box.textContent='Введи ID пользователя.';return}
   if(!sbUser){box.textContent='Сначала войди в аккаунт.';return}
   try{
     const {data,error}=await sb.from('user_profiles').select('id,public_id,display_name,bio,avatar_url,banner_url').eq('public_id',raw).maybeSingle();
     if(error)throw error;if(!data){box.textContent='Пользователь не найден.';return}
     const title=document.createElement('strong');title.textContent=data.display_name;
     const desc=document.createElement('div');desc.textContent=data.public_id+(data.id===sbUser.id?' · Это вы':'');
     const bio=document.createElement('div');bio.textContent=data.bio||'Описание не заполнено';
     box.append(title,desc,bio);
     if(data.id!==sbUser.id){
       const existing=friendCache.find(x=>x.status==='accepted'&&x.person.id===data.id);
       const incoming=friendCache.find(x=>x.status==='pending'&&x.requester_id===data.id);
       const outgoing=friendCache.find(x=>x.status==='pending'&&x.addressee_id===data.id);
       const btn=document.createElement('button');btn.className='primary';btn.style.marginTop='9px';
       if(existing){btn.textContent='Уже в друзьях';btn.disabled=true}
       else if(incoming){btn.textContent='Открыть заявки';btn.onclick=()=>{currentTab='incoming';show(panel);loadFriendData()}}
       else if(outgoing){btn.textContent='Заявка отправлена';btn.disabled=true}
       else{btn.textContent='Добавить в друзья';btn.onclick=async()=>{try{await call('send_friend_request',{p_public_id:data.public_id});btn.textContent='Заявка отправлена';btn.disabled=true;await loadFriendData()}catch(e){alert(e.message)}}}
       box.append(btn);
     }
   }catch(e){box.textContent='Ошибка поиска: '+e.message}
 }
 $id('findById').onclick=findPerson;$id('idSearch').addEventListener('keydown',e=>{if(e.key==='Enter')findPerson()});
 async function openCreateGroup(){
   if(!sbUser){alert('Сначала войдите в аккаунт.');return}
   try{
     await loadFriendData();
     const friends=friendCache.filter(x=>x.status==='accepted');
     const list=$id('sgGroupFriends');list.innerHTML='';
     if(!friends.length){list.textContent='Сначала добавьте хотя бы одного друга.'}
     friends.forEach(f=>{const label=document.createElement('label');label.className='sg-person';const cb=document.createElement('input');cb.type='checkbox';cb.value=f.person.id;const span=document.createElement('span');span.textContent=f.person.display_name;const small=document.createElement('small');small.textContent=f.person.public_id;span.append(small);label.append(cb,span);list.append(label)});
     $id('sgGroupName').value='';$id('sgGroupDescription').value='';$id('sgGroupType').value='community';['sgGroupCover','sgGroupAvatar'].forEach(id=>$id(id).value='');['sgGroupCoverPreview','sgGroupAvatarPreview'].forEach(id=>{$id(id).hidden=true;$id(id).removeAttribute('src')});show(groupPanel);
   }catch(e){alert('Не удалось загрузить друзей: '+e.message)}
 }
 $id('sgGroupCancel').onclick=()=>hide(groupPanel);groupPanel.onclick=e=>{if(e.target===groupPanel)hide(groupPanel)};
 $id('sgGroupCreate').onclick=async()=>{
   const name=$id('sgGroupName').value.trim(),description=$id('sgGroupDescription').value.trim(),groupType=$id('sgGroupType').value,ids=[...$id('sgGroupFriends').querySelectorAll('input:checked')].map(x=>x.value),button=$id('sgGroupCreate');if(!name){alert('Введите название группы.');return}
   const upload=async(file,id,kind)=>{if(!file)return null;const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg',path=id+'/'+kind+'-'+Date.now()+'.'+ext,{error}=await sb.storage.from('snow-group-images').upload(path,file,{contentType:file.type,upsert:true});if(error)throw error;return sb.storage.from('snow-group-images').getPublicUrl(path).data.publicUrl};
   button.disabled=true;button.textContent='Создаём…';try{const id=await call('create_group_with_friends',{p_name:name,p_friend_ids:ids}),cover=await upload($id('sgGroupCover').files?.[0],id,'cover'),avatar=await upload($id('sgGroupAvatar').files?.[0],id,'avatar'),{error}=await sb.from('chat_groups').update({description,group_type:groupType,...(cover?{cover_url:cover}:{}),...(avatar?{avatar_url:avatar}:{})}).eq('id',id).eq('created_by',sbUser.id);if(error)throw error;hide(groupPanel);await loadRemoteGroups();selectChat('grp-'+id)}catch(e){alert('Не удалось завершить создание группы: '+e.message)}finally{button.disabled=false;button.textContent='Создать группу →'}
 };
 window.sgOpenCreateGroup=openCreateGroup;
 async function loadRemoteGroups(){
   if(!sbUser)return;
   const {data:members,error}=await sb.from('group_members').select('group_id').eq('user_id',sbUser.id);
   if(error){console.warn('Group members:',error.message);return}
   const ids=[...new Set((members||[]).map(x=>x.group_id))];
   if(!ids.length)return;
   const {data:groups,error:ge}=await sb.from('chat_groups').select('id,name,created_by,created_at,avatar_url,cover_url,description,group_type').in('id',ids);
   if(ge){console.warn('Groups:',ge.message);return}
   (groups||[]).forEach(g=>{
     const id='grp-'+g.id;let c=chats.find(x=>x.id===id);
     if(!c){c={id,name:g.name,initial:(String(g.name||'Группа').trim().charAt(0)||'Г').toLocaleUpperCase('ru-RU'),color:'purple',status:'групповой чат',kind:'groups',messages:[],avatarUrl:g.avatar_url||'',coverUrl:g.cover_url||'',description:g.description||'',groupType:g.group_type||'community'};chats.unshift(c)}
     else{c.name=g.name;c.initial=(String(g.name||'Группа').trim().charAt(0)||'Г').toLocaleUpperCase('ru-RU');c.status='групповой чат';c.kind='groups';c.avatarUrl=g.avatar_url||c.avatarUrl||'';c.coverUrl=g.cover_url||c.coverUrl||'';c.description=g.description||'';c.groupType=g.group_type||c.groupType||'community'}
   });
   save();renderList();
 }
 window.sgRefreshGroups=loadRemoteGroups;
 async function loadGroupMessages(groupId){
   if(active!=='grp-'+groupId)return;
   const box=$id('messages');
   const {data:rows,error}=await sb.from('group_messages').select('id,user_id,body,created_at').eq('group_id',groupId).order('created_at',{ascending:true}).limit(150);
   if(error){box.innerHTML='<div class="empty">Ошибка загрузки: '+escapeHtml(error.message)+'</div>';return}
   const userIds=[...new Set((rows||[]).map(x=>x.user_id))],{data:people}=userIds.length?await sb.from('user_profiles').select('id,display_name').in('id',userIds):{data:[]},names=new Map((people||[]).map(x=>[x.id,x.display_name]));if(active!=='grp-'+groupId)return;
   reconcileMessageRows(box,rows||[],m=>{const el=document.createElement('div');el.className='msg'+(m.user_id===sbUser.id?' mine':'');const who=document.createElement('div');who.style.cssText='font-size:11px;font-weight:700;color:#f6d88c;margin-bottom:3px';who.textContent=names.get(m.user_id)||'Пользователь';const body=document.createElement('div');body.textContent=m.body;const tm=document.createElement('div');tm.className='msgtime';tm.textContent=new Date(m.created_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});el.append(who,body,tm);addMessageMenu(el,m.body,m.user_id===sbUser.id?async()=>{const {error}=await sb.from('group_messages').delete().eq('id',m.id);if(error)alert(error.message);else loadGroupMessages(groupId)}:null);return el});
 }
 const previousSelect=selectChat;
 selectChat=function(id){previousSelect(id);const isGroup=String(id).startsWith('grp-');const isGlobal=id==='global';const chat=chats.find(x=>String(x.id)===String(id));const avatar=$id('headAvatar'),info=$id('profileBtn');avatar.innerHTML='';if(isGroup){avatar.style.backgroundImage=chat?.avatarUrl?'url("'+chat.avatarUrl+'")':'';avatar.style.backgroundSize='cover';avatar.style.backgroundPosition='center';avatar.textContent=chat?.avatarUrl?'':(chat?.initial||'Г');info.textContent='⚙';info.title='Настройки группы';loadGroupMessages(String(id).slice(4))}else if(isGlobal){avatar.style.backgroundImage='';avatar.innerHTML='<svg class="sg-global-group-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19v-1.2A4.8 4.8 0 0 1 8.3 13h1.4a4.8 4.8 0 0 1 4.8 4.8V19"/><path d="M16 5.3a3 3 0 0 1 0 5.8M17 13.4a4.3 4.3 0 0 1 3.5 4.3V19"/></svg>';info.textContent='ⓘ';info.title='Общий чат'}else{avatar.style.backgroundImage='';avatar.textContent=chat?.initial||'';info.textContent='ⓘ';info.title='Профиль собеседника'}};
 const oldNewBtn=$id('newBtn').onclick;
 $id('newBtn').addEventListener('click',e=>{e.preventDefault();if(typeof window.sgOpenCreateGroup==='function')window.sgOpenCreateGroup();else alert('Окно создания группы ещё загружается. Обнови страницу.')});
 const oldSubmit=$id('composer').onsubmit;
 $id('composer').addEventListener('submit',async e=>{
   if(!String(active).startsWith('grp-'))return;
   e.preventDefault();e.stopImmediatePropagation();
   if(!sbUser){$id('authModal').classList.add('show');return}
   const input=$id('messageInput'),body=input.value.trim();if(!body)return;
   input.value='';input.style.height='40px';
   const groupId=String(active).slice(4);
   const {error}=await sb.from('group_messages').insert({group_id:groupId,user_id:sbUser.id,body});
   if(error){alert('Не отправлено: '+error.message);input.value=body;return}
   loadGroupMessages(groupId);
 },true);
 const originalUpdateAuthUi=updateAuthUi;
 updateAuthUi=function(){originalUpdateAuthUi();if(sbUser){ensureProfile().then(()=>{loadFriendData();loadRemoteGroups()}).catch(e=>console.warn('Profile sync:',e.message))}};
 const originalSignIn=$id('authSignIn').onclick;
 // Existing sign-in handler updates UI; wrapper performs data sync after it completes.
 $id('authSignIn').onclick=async()=>{await originalSignIn();if(sbUser){try{await ensureProfile();await loadFriendData();await loadRemoteGroups()}catch(e){setAuthStatus('Вход выполнен, ошибка профиля: '+e.message)}}};
 const originalSignUp=$id('authSignUp').onclick;
 $id('authSignUp').onclick=async()=>{await originalSignUp();if(sbUser){try{await ensureProfile();await loadFriendData();await loadRemoteGroups()}catch(e){setAuthStatus('Аккаунт создан, ошибка профиля: '+e.message)}}};
 sb.auth.onAuthStateChange((_event,session)=>{sbUser=session?.user||null;if(sbUser){setTimeout(async()=>{try{await ensureProfile();await loadFriendData();await loadRemoteGroups()}catch(e){console.warn(e.message)}},0)}});
 if(sbUser){ensureProfile().then(()=>{loadFriendData();loadRemoteGroups()}).catch(e=>console.warn(e.message))}
 const channel=sb.channel('snow-global-groups-live').on('postgres_changes',{event:'*',schema:'public',table:'group_messages'},payload=>{if(String(active)==='grp-'+payload.new?.group_id||String(active)==='grp-'+payload.old?.group_id)loadGroupMessages(String(active).slice(4))}).subscribe();
})();




;

/* existing-script */

/* Independent auth recovery: works even if the main app script stops early. */
(async function(){
  const status=document.getElementById('authStatus');
  const signIn=document.getElementById('authSignIn');
  const signUp=document.getElementById('authSignUp');
  const close=document.getElementById('authClose');
  const modal=document.getElementById('authModal');
  const email=document.getElementById('authEmail');
  const password=document.getElementById('authPassword');
  const setStatus=(message)=>{if(status)status.textContent=message};
  function loadScript(src){
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=src;script.onload=resolve;script.onerror=()=>reject(new Error('Не удалось загрузить библиотеку авторизации'));
      document.head.appendChild(script);
    });
  }
  try{
    if(!window.supabase?.createClient){
      try{await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');}
      catch(e){await loadScript('https://unpkg.com/@supabase/supabase-js@2');}
    }
    if(!window.supabase?.createClient)throw new Error('Библиотека Supabase не загрузилась. Проверь интернет и обнови страницу.');
    const client=window.supabase.createClient('https://krzfgqonubawrjpfmfud.supabase.co','eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtyemZncW9udWJhd3JqcGZtZnVkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxNzgyMDQsImV4cCI6MjExMzc1NDIwNH0.kB3ecL8VMeC9v12q_Z-uMtiwIE5l961ZZ4ygTdWBymI', {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage}});
    const run=async(button,action)=>{
      if(!button)return;
      button.onclick=async()=>{
        const mail=email?.value.trim(),pass=password?.value||'';
        if(!mail||!pass){setStatus('Введите электронную почту и пароль.');return}
        if(action==='signup'&&pass.length<6){setStatus('Пароль должен содержать минимум 6 символов.');return}
        signIn.disabled=true;signUp.disabled=true;
        setStatus(action==='signup'?'Создаём аккаунт…':'Проверяем данные…');
        try{
          const result=action==='signup'
            ?await client.auth.signUp({email:mail,password:pass})
            :await client.auth.signInWithPassword({email:mail,password:pass});
          if(result.error)throw result.error;
          if(action==='signup'&&!result.data.session){
            setStatus('Аккаунт создан. Подтверди почту по письму, затем войди.');
          }else{
            setStatus(action==='signup'?'Аккаунт создан. Открываем мессенджер…':'Вход выполнен. Открываем мессенджер…');
            if(modal)modal.classList.remove('show');
            setTimeout(()=>window.location.reload(),500);
          }
        }catch(error){setStatus((action==='signup'?'Ошибка регистрации: ':'Ошибка входа: ')+(error?.message||String(error)))}
        finally{signIn.disabled=false;signUp.disabled=false}
      };
    };
    await run(signIn,'signin');await run(signUp,'signup');
    if(close)close.onclick=()=>modal?.classList.remove('show');
    setStatus('Авторизация готова. Введите почту и пароль.');
  }catch(error){
    setStatus('Ошибка запуска авторизации: '+(error?.message||String(error)));
    if(signIn)signIn.disabled=true;if(signUp)signUp.disabled=true;
  }
})();


;

/* existing-script */

/* Snow Global: chat removal + voice messages */
(()=>{
 const $=s=>document.querySelector(s);
 const style=document.createElement('style');
 style.textContent=".chatrow{position:relative;padding-right:42px}.chat-delete{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:30px;height:30px;border-radius:9px;display:grid;place-items:center;color:#ff9da4;background:#d94b5518;font-size:19px;z-index:2;cursor:pointer}.voice-record{width:42px;height:42px;flex:none;border-radius:50%;display:grid;place-items:center;background:#243b55;color:#f6d88c;font-size:19px;border:1px solid #ffffff20}.voice-record.recording{background:#b93449;color:#fff;animation:voicePulse 1.2s infinite}.voice-record:disabled{opacity:.5}@keyframes voicePulse{50%{box-shadow:0 0 0 7px #df596333}}.voice-player{display:flex;align-items:center;gap:10px;min-width:190px;max-width:min(280px,70vw);padding:4px 2px}.voice-play{width:38px;height:38px;flex:none;border-radius:50%;background:#229ed9;color:#fff;display:grid;place-items:center}.voice-track{flex:1;min-width:0}.voice-track audio{display:none}.voice-seek{display:block;width:100%;height:4px;accent-color:#229ed9;cursor:pointer}.voice-caption{font-size:11px;color:var(--muted);margin-top:2px}@media(max-width:700px){.chat-delete{right:5px}.voice-player{max-width:68vw}}";
 document.head.append(style);
 const hiddenChatKey='sg_hidden_chats_v1';
 const getHidden=()=>{try{return new Set(JSON.parse(localStorage.getItem(hiddenChatKey)||'[]'))}catch(_){return new Set()}};
 const originalRenderList=renderList;
 renderList=function(){
   const hidden=getHidden();
   const oldChats=chats.slice();
   chats=chats.filter(c=>!hidden.has(String(c.id)));
   originalRenderList();
   chats=oldChats;
   const q=$('#search').value.toLowerCase();
   const visible=chats.filter(c=>!hidden.has(String(c.id))&&(filter==='all'||c.kind===filter)&&String(c.name||'').toLowerCase().includes(q));
   document.querySelectorAll('#chatlist .chatrow').forEach((row,index)=>{
     const item=visible[index];
     if(item)row.dataset.chatId=String(item.id);
   });
 };
 const composer=$('#composer');
 const voiceBtn=document.createElement('button');
 voiceBtn.type='button';voiceBtn.className='voice-record';voiceBtn.id='voiceRecordBtn';voiceBtn.title='Записать голосовое сообщение';voiceBtn.setAttribute('aria-label','Записать голосовое сообщение');voiceBtn.textContent='🎙';
 composer.insertBefore(voiceBtn,composer.querySelector('.send'));
 let recorder=null,stream=null,chunks=[],recording=false,startedAt=0;
 const setVoiceState=on=>{recording=on;voiceBtn.classList.toggle('recording',on);voiceBtn.textContent=on?'■':'🎙';voiceBtn.title=on?'Остановить и отправить запись':'Записать голосовое сообщение'};
 async function sendVoice(blob,duration){
   if(!sbUser){$('#authModal').classList.add('show');throw new Error('Войдите в аккаунт, чтобы отправить голосовое сообщение.')}
   const ext=blob.type.includes('mp4')?'m4a':blob.type.includes('ogg')?'ogg':'webm';
   const path=sbUser.id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
   const uploaded=await sb.storage.from('voice-messages').upload(path,blob,{contentType:blob.type||'audio/webm',upsert:false});
   if(uploaded.error)throw new Error('Не удалось загрузить аудио: '+uploaded.error.message);
   const body='VOICE:'+path+'|'+Math.max(1,Math.round(duration));
   if(String(active).startsWith('dm-')){
     const peerId=String(active).slice(3);
     const result=await sb.from('private_messages').insert({sender_id:sbUser.id,recipient_id:peerId,body});
     if(result.error)throw result.error;
     await loadPrivateMessages(peerId);
   }else if(active==='global'){
     const display_name=(profile.name||sbUser.email?.split('@')[0]||'Пользователь').slice(0,32);
     const result=await sb.from('global_messages').insert({user_id:sbUser.id,display_name,body});
     if(result.error)throw result.error;await loadGlobalMessages();
   }else if(String(active).startsWith('grp-')){
     const groupId=String(active).slice(4);
     const result=await sb.from('group_messages').insert({group_id:groupId,user_id:sbUser.id,body});
     if(result.error)throw result.error;selectChat(active);
   }else{
     const chat=chats.find(c=>c.id===active);if(!chat)throw new Error('Сначала выберите чат.');
     chat.messages.push({text:body,mine:true,time:new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})});
     save();renderMessages();renderList();
   }
 }
 voiceBtn.onclick=async()=>{
   if(!recording){
     if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){alert('Запись аудио не поддерживается этим браузером. Откройте сайт в актуальном Chrome.');return}
     try{
       stream=await navigator.mediaDevices.getUserMedia({audio:true});
       const mime=['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(x=>MediaRecorder.isTypeSupported?.(x));
       recorder=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
       chunks=[];startedAt=Date.now();
       recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
       recorder.onerror=()=>{setVoiceState(false);stream?.getTracks().forEach(t=>t.stop());alert('Ошибка записи аудио.')};
       recorder.onstop=async()=>{
         const duration=(Date.now()-startedAt)/1000;
         stream?.getTracks().forEach(t=>t.stop());stream=null;
         const blob=new Blob(chunks,{type:recorder.mimeType||'audio/webm'});
         setVoiceState(false);voiceBtn.disabled=true;
         try{if(blob.size)await sendVoice(blob,duration);else alert('Запись получилась пустой.')}
         catch(e){alert(e.message||'Не удалось отправить голосовое сообщение.')}
         finally{voiceBtn.disabled=false}
       };
       recorder.start();setVoiceState(true);
     }catch(e){alert('Нет доступа к микрофону: '+(e.message||e))}
   }else if(recorder&&recorder.state!=='inactive'){recorder.stop()}
 };
 const parseVoice=value=>{const m=String(value||'').match(/^VOICE:([^|]+)\\|(\\d+)/);return m?{path:m[1],duration:Number(m[2])}:null};
 const formatDuration=value=>{const n=Math.max(0,Math.floor(Number(value)||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')};
 async function patchVoicePlayers(){
   const nodes=[...$('#messages').querySelectorAll('.msg')];
   for(const node of nodes){
     const textNode=[...node.children].find(n=>/^VOICE:/.test(n.textContent.trim()));
     if(!textNode||node.querySelector('.voice-player'))continue;
     const voice=parseVoice(textNode.textContent.trim());if(!voice)continue;
     const player=document.createElement('div');player.className='voice-player';
     const button=document.createElement('button');button.type='button';button.className='voice-play';button.textContent='▶';button.title='Воспроизвести';
     const track=document.createElement('div');track.className='voice-track';
     const audio=document.createElement('audio');audio.controls=false;audio.preload='metadata';
     const seek=document.createElement('input');seek.type='range';seek.min='0';seek.max=String(Math.max(1,voice.duration));seek.value='0';seek.className='voice-seek';seek.setAttribute('aria-label','Перемотка голосового сообщения');
     const caption=document.createElement('div');caption.className='voice-caption';caption.textContent='Голосовое сообщение · '+formatDuration(voice.duration);
     track.append(seek,caption,audio);player.append(button,track);textNode.replaceWith(player);
     button.disabled=true;caption.textContent='Загрузка аудио…';
     try{
       const result=await sb.storage.from('voice-messages').createSignedUrl(voice.path,3600);
       if(result.error)throw result.error;
       audio.src=result.data.signedUrl;audio.load();button.disabled=false;
       caption.textContent='Голосовое сообщение · '+formatDuration(voice.duration);
     }catch(error){
       caption.textContent='Аудио недоступно. '+(error.message||'Не удалось открыть файл.');
       button.disabled=true;seek.disabled=true;continue;
     }
     button.onclick=()=>{
       if(audio.paused)audio.play().catch(error=>{caption.textContent='Не удалось воспроизвести аудио: '+(error.message||'ошибка')});
       else audio.pause();
     };
     audio.onplay=()=>{button.textContent='Ⅱ';button.title='Пауза'};
     audio.onpause=()=>{button.textContent='▶';button.title='Воспроизвести'};
     audio.onended=()=>{button.textContent='▶';button.title='Воспроизвести';seek.value='0';caption.textContent='Голосовое сообщение · '+formatDuration(voice.duration)};
     audio.ontimeupdate=()=>{
       if(Number.isFinite(audio.currentTime))seek.value=String(audio.currentTime);
       const total=Number.isFinite(audio.duration)?audio.duration:voice.duration;
       caption.textContent=formatDuration(audio.currentTime)+' / '+formatDuration(total);
     };
     audio.onerror=()=>{
       caption.textContent='Формат аудио не поддерживается браузером или файл недоступен.';
       button.disabled=true;seek.disabled=true;
     };
     seek.oninput=()=>{if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=Math.min(Number(seek.value),audio.duration)};
     audio.onloadedmetadata=()=>{if(Number.isFinite(audio.duration)&&audio.duration>0)seek.max=String(audio.duration)};
   }
 }
 const observer=new MutationObserver(()=>{patchVoicePlayers()});
 observer.observe($('#messages'),{childList:true,subtree:true});
 window.addEventListener('beforeunload',()=>stream?.getTracks().forEach(t=>t.stop()));
})();


;

/* existing-script */

/* Stable long-press menu and chat removal */
(()=>{
 const style=document.createElement('style');
 style.textContent=`
 #chatLongMenu{position:fixed;z-index:10050;display:none;min-width:190px;padding:7px;background:#1b2d45;border:1px solid #526b85;border-radius:13px;box-shadow:0 12px 35px #0009}
 #chatLongMenu.show{display:block}
 #chatLongMenu button{display:block;width:100%;padding:13px;text-align:left;border-radius:9px;color:#fff;font-size:15px}
 #chatLongMenu button:hover{background:#ffffff18}
 #chatLongMenu .danger{color:#ff9da4}
 #chatDeleteDialog{position:fixed;inset:0;z-index:10060;display:none;align-items:center;justify-content:center;padding:18px;background:#000a}
 #chatDeleteDialog.show{display:flex}
 #chatDeleteDialog .inner{width:min(360px,100%);padding:20px;border-radius:18px;background:#1b2b3d;color:#f5f8fc;border:1px solid #ffffff24;box-shadow:0 16px 50px #0009}
 #chatDeleteDialog p{color:#c3d0dc;line-height:1.45}
 #chatDeleteDialog .actions{display:flex;justify-content:flex-end;gap:9px;margin-top:18px}
 #chatDeleteDialog button{padding:10px 14px;border-radius:10px;background:#31465d;color:#fff}
 #chatDeleteDialog .confirm{background:#b83f4a}
 #chatDeleteDialog button:disabled{opacity:.5}
 .chat-delete{display:none!important}
 `;
 document.head.append(style);
 const menu=document.createElement('div');menu.id='chatLongMenu';
 menu.innerHTML='<button type="button" class="danger" id="chatMenuDelete">Удалить чат</button><button type="button" id="chatMenuMute">Заглушить общий чат</button>';
 document.body.append(menu);
 const dialog=document.createElement('div');dialog.id='chatDeleteDialog';
 dialog.innerHTML='<div class="inner"><strong id="chatDeleteTitle">Удалить чат?</strong><p id="chatDeleteText">Чат исчезнет из твоего списка.</p><div class="actions"><button type="button" id="chatDeleteCancel">Отмена</button><button type="button" class="confirm" id="chatDeleteConfirm">Удалить</button></div></div>';
 document.body.append(dialog);
 let timer=null,selectedId=null,selectedName='';
 const hiddenChatKey='sg_hidden_chats_v1';
 const getHidden=()=>{
   try{
     const value=JSON.parse(localStorage.getItem(hiddenChatKey)||'[]');
     return new Set(Array.isArray(value)?value.map(String):[]);
   }catch(_){return new Set()}
 };
 const closeMenu=()=>{menu.classList.remove('show')};
 const showMenu=(row,x,y)=>{
   const id=String(row.dataset.chatId||'');
   if(!id)return;
   selectedId=id;selectedName=row.querySelector('.chatname')?.textContent||'чат';
   menu.dataset.chatId=id;
   const global=id==='global'||selectedName==='Общий чат';
   menu.querySelector('#chatMenuDelete').style.display=global||id==='saved'?'none':'block';
   menu.querySelector('#chatMenuMute').style.display=global?'block':'none';
   menu.querySelector('#chatMenuMute').textContent=localStorage.getItem('sg_global_muted')==='1'?'Включить звук общего чата':'Заглушить общий чат';
   menu.style.left=Math.max(8,Math.min(x,innerWidth-205))+'px';
   menu.style.top=Math.max(8,Math.min(y,innerHeight-100))+'px';
   menu.classList.add('show');
 };
 document.addEventListener('pointerdown',e=>{
   const row=e.target.closest('#chatlist .chatrow');
   if(!row||e.target.closest('#chatLongMenu'))return;
   clearTimeout(timer);
   const x=e.clientX,y=e.clientY;
   timer=setTimeout(()=>showMenu(row,x,y),520);
 },{passive:true});
 ['pointerup','pointercancel','pointermove'].forEach(type=>document.addEventListener(type,()=>clearTimeout(timer),{passive:true}));
 document.addEventListener('contextmenu',e=>{
   const row=e.target.closest('#chatlist .chatrow');if(!row)return;
   e.preventDefault();clearTimeout(timer);showMenu(row,e.clientX,e.clientY);
 });
 document.addEventListener('click',e=>{
   if(e.target.closest('#chatLongMenu')||e.target.closest('#chatDeleteDialog'))return;
   if(menu.classList.contains('show'))closeMenu();
 },true);
 const hideChat=async id=>{
   const item=chats.find(c=>String(c.id)===String(id));
   if(!item)throw new Error('Чат уже отсутствует в списке. Обнови страницу.');
   if(id==='global'||id==='saved')throw new Error('Этот чат нельзя удалить.');
   if(String(id).startsWith('grp-')){
     if(!sbUser)throw new Error('Войди в аккаунт, чтобы покинуть группу.');
     const groupId=String(id).slice(4);
     let check;
     try{
       check=await sb.from('group_members').select('group_id').eq('group_id',groupId).eq('user_id',sbUser.id).maybeSingle();
     }catch(error){
       throw new Error('Не удалось связаться с базой Supabase. Проверь интернет и повтори попытку.');
     }
     if(check.error){
       const msg=check.error.message||String(check.error);
       if(/fetch|network|failed to fetch/i.test(msg))throw new Error('Нет соединения с Supabase. Проверь интернет и нажми «Удалить» ещё раз.');
       throw new Error('Не удалось проверить участие в группе: '+msg);
     }
     if(!check.data)throw new Error('Ты уже не состоишь в этой группе.');
     let result=null,lastError=null;
     // Повторяем один раз при кратковременном сетевом сбое.
     for(let attempt=0;attempt<2;attempt++){
       try{
         result=await sb.from('group_members').delete().eq('group_id',groupId).eq('user_id',sbUser.id);
         lastError=result.error||null;
       }catch(error){lastError=error}
       if(!lastError)break;
       const message=lastError.message||String(lastError);
       if(attempt===0&&/fetch|network|failed to fetch|timeout/i.test(message)){
         await new Promise(resolve=>setTimeout(resolve,900));
         continue;
       }
       break;
     }
     if(lastError){
       const msg=lastError.message||String(lastError);
       if(/fetch|network|failed to fetch|timeout/i.test(msg))throw new Error('Supabase не ответил на запрос выхода из группы. Проверь подключение к интернету и попробуй ещё раз.');
       throw new Error('База не разрешила выйти из группы: '+msg);
     }
   }
   const hidden=getHidden();hidden.add(String(id));
   localStorage.setItem(hiddenChatKey,JSON.stringify([...hidden]));
   const index=chats.findIndex(c=>String(c.id)===String(id));if(index>=0)chats.splice(index,1);
   if(String(active)===String(id)){
     active='';app.classList.remove('openchat');
     $('#messageInput').disabled=true;$('#headName').textContent='Snow Global';
     $('#headStatus').textContent='Выберите чат слева';
     $('#messages').innerHTML='<div class="empty">Выберите чат слева, чтобы открыть переписку</div>';
   }
   save();renderList();
 };
 menu.querySelector('#chatMenuDelete').onclick=async()=>{
   const id=String(menu.dataset.chatId||selectedId||'');
   if(!id)return;
   const item=chats.find(c=>String(c.id)===id);
   if(!item)return;
   selectedId=id;selectedName=item.name||'чат';
   closeMenu();
   const button=menu.querySelector('#chatMenuDelete');
   button.disabled=true;
   try{await hideChat(id)}
   catch(err){
     const note=document.createElement('div');
     note.textContent=err.message||'Не удалось удалить чат.';
     note.style.cssText='position:fixed;z-index:9999;left:16px;right:16px;bottom:24px;padding:12px 14px;border:1px solid #b94b5a;background:#251923;color:#fff;border-radius:12px;text-align:center';
     document.body.append(note);setTimeout(()=>note.remove(),3500);
   }finally{button.disabled=false}
 };
 dialog.querySelector('#chatDeleteCancel').onclick=()=>dialog.classList.remove('show');
 dialog.querySelector('#chatDeleteConfirm').onclick=async()=>{
   const btn=dialog.querySelector('#chatDeleteConfirm');btn.disabled=true;btn.textContent='Удаляем…';
   try{
     await hideChat(selectedId);
     dialog.classList.remove('show');
   }catch(err){
     dialog.querySelector('#chatDeleteText').textContent=err.message||'Не удалось удалить чат.';
   }finally{btn.disabled=false;btn.textContent='Удалить'}
 };
 menu.querySelector('#chatMenuMute').onclick=()=>{
   const muted=localStorage.getItem('sg_global_muted')==='1';
   localStorage.setItem('sg_global_muted',muted?'0':'1');
   if(active==='global')$('#headStatus').textContent=muted?'Общий чат':'Общий чат · без уведомлений';
   menu.querySelector('#chatMenuMute').textContent=muted?'Заглушить общий чат':'Включить звук общего чата';
 };
})();


;

/* existing-script */

/* Real one-to-one messaging by Snow Global user ID */
(()=>{
 const $=s=>document.querySelector(s);
 const dmName=id=>'dm-'+id;
 async function openDirectChat(person){
   if(!sbUser){$('#authModal').classList.add('show');return}
   if(!person?.id||person.id===sbUser.id)return;
   let chat=chats.find(x=>x.id===dmName(person.id));
   if(!chat){chat={id:dmName(person.id),peerId:person.id,name:person.display_name||'Пользователь',initial:(person.display_name||'П').slice(0,1).toUpperCase(),color:'green',status:person.public_id||'личный чат',kind:'personal',messages:[]};chats.unshift(chat);save()}
   selectChat(chat.id);await loadPrivateMessages(person.id);
 }
 window.openDirectChat=openDirectChat;
 async function loadPrivateMessages(peerId){
   if(!sbUser||active!==dmName(peerId))return;
   const box=$('#messages');
   const {data,error}=await sb.from('private_messages').select('id,sender_id,recipient_id,body,created_at').or('sender_id.eq.'+sbUser.id+',recipient_id.eq.'+sbUser.id).order('created_at',{ascending:true}).limit(300);
   if(error){box.innerHTML='<div class="empty">Не удалось загрузить сообщения: '+escapeHtml(error.message)+'</div>';return}
   const rows=(data||[]).filter(m=>(m.sender_id===sbUser.id&&m.recipient_id===peerId)||(m.sender_id===peerId&&m.recipient_id===sbUser.id));if(active!==dmName(peerId))return;
   reconcileMessageRows(box,rows,m=>{const el=document.createElement('div');el.className='msg'+(m.sender_id===sbUser.id?' mine':'');const body=document.createElement('div');body.textContent=m.body;const tm=document.createElement('div');tm.className='msgtime';tm.textContent=new Date(m.created_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});el.append(body,tm);addMessageMenu(el,m.body,m.sender_id===sbUser.id?async()=>{const {error}=await sb.from('private_messages').delete().eq('id',m.id);if(error)alert('Не удалось удалить: '+error.message);else loadPrivateMessages(peerId)}:null);return el});
   await sgLoadStreak(peerId);
 }
 const composer=$('#composer');
 composer.addEventListener('submit',async e=>{
   if(!String(active).startsWith('dm-'))return;
   e.preventDefault();e.stopImmediatePropagation();
   if(!sbUser){$('#authModal').classList.add('show');return}
   const input=$('#messageInput'),body=input.value.trim();if(!body)return;
   const peerId=String(active).slice(3);
   input.value='';input.style.height='40px';
   const send=composer.querySelector('.send');send.disabled=true;
   try{
     const {error}=await sb.from('private_messages').insert({sender_id:sbUser.id,recipient_id:peerId,body});
     if(error)throw error;
     await loadPrivateMessages(peerId);
   }catch(error){input.value=body;alert('Сообщение не отправлено: '+error.message)}
   finally{send.disabled=false;input.focus()}
 },true);
 sb.auth.onAuthStateChange((_event,session)=>{if(session?.user&&String(active).startsWith('dm-'))loadPrivateMessages(String(active).slice(3))});
 const channel=sb.channel('snow-global-private-messages')
   .on('postgres_changes',{event:'*',schema:'public',table:'private_messages'},payload=>{
     const row=payload.new||payload.old;
     if(row&&String(active).startsWith('dm-')&&(row.sender_id===sbUser?.id||row.recipient_id===sbUser?.id)){
       const peer=String(active).slice(3);
       if(row.sender_id===peer||row.recipient_id===peer)loadPrivateMessages(peer);
     }
   }).subscribe();
 window.addEventListener('focus',()=>{if(String(active).startsWith('dm-'))loadPrivateMessages(String(active).slice(3))});
})();


;

/* existing-script */

/* Snow Global: always check the published page instead of relying on an old WebView cache. */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js?v=20261227-7', { updateViaCache: 'none' })
    .then(registration => registration.update())
    .catch(error => console.warn('Обновление приложения недоступно:', error));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!sessionStorage.getItem('snow-global-sw-reloaded')) {
      sessionStorage.setItem('snow-global-sw-reloaded', '1');
      location.reload();
    }
  });
}


;

/* existing-script */

/* Snow Global: reliable live updates + unread counters + optional browser notifications */
(()=>{
 const style=document.createElement('style');
 style.textContent=`
 .chatrow .sg-unread{margin-left:auto;flex:none;min-width:21px;padding:2px 6px;border-radius:12px;background:#d94b55;color:#fff;text-align:center;font-size:11px;font-weight:750}
 #sgNotifyBtn{position:relative;width:34px;height:34px;border-radius:10px;background:#243b55;color:#f6d88c;font-size:17px}
 #sgNotifyBtn .sg-bell-count{position:absolute;right:-5px;top:-6px;min-width:16px;padding:1px 4px;border-radius:10px;background:#d94b55;color:white;font-size:10px}
 #sgToast{position:fixed;z-index:60;left:50%;bottom:22px;transform:translate(-50%,20px);opacity:0;pointer-events:none;max-width:min(90vw,360px);padding:11px 15px;border:1px solid #ffffff24;border-radius:12px;background:#1b2d45;color:#fff;box-shadow:0 8px 28px #0006;font-size:13px;transition:.2s}
 #sgToast.show{opacity:1;transform:translate(-50%,0)}
 @media(max-width:700px){#sgToast{bottom:calc(18px + env(safe-area-inset-bottom))}}
 `;
 document.head.append(style);
 const top=document.querySelector('.sidebar .top');
 if(top&&!document.getElementById('sgNotifyBtn')){
   const b=document.createElement('button');b.type='button';b.id='sgNotifyBtn';b.title='Уведомления';b.setAttribute('aria-label','Включить уведомления');b.textContent='♧';
   b.onclick=async()=>{
     if(!('Notification'in window)){toast('Браузер не поддерживает уведомления');return}
     if(Notification.permission==='granted'){toast('Уведомления уже включены');return}
     const p=await Notification.requestPermission();toast(p==='granted'?'Уведомления включены':'Разрешение не предоставлено');
   };
   const auth=document.getElementById('authBtn');top.insertBefore(b,auth||null);
 }
 const toastBox=document.createElement('div');toastBox.id='sgToast';document.body.append(toastBox);
 let toastTimer;function toast(t){toastBox.textContent=t;toastBox.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastBox.classList.remove('show'),2600)}
 const userKey=()=>sbUser?.id||'guest';
 const key=()=> 'sg_unread_v2_'+userKey();
 const readKey=()=> 'sg_read_v2_'+userKey();
 let counts={},reads={},bootedFor='';
 const loadState=()=>{
   try{counts=JSON.parse(localStorage.getItem(key())||'{}');reads=JSON.parse(localStorage.getItem(readKey())||'{}')}catch(e){counts={};reads={}}
 };
 const saveState=()=>{localStorage.setItem(key(),JSON.stringify(counts));localStorage.setItem(readKey(),JSON.stringify(reads))};
 const baseTime=()=>{
   const k=readKey()+'_base';let v=Number(localStorage.getItem(k)||0);
   if(!v){v=Date.now();localStorage.setItem(k,String(v))}
   return new Date(v).toISOString();
 };
 const stamp=id=>reads[id]||baseTime();
 const total=()=>Object.values(counts).reduce((a,b)=>a+(Number(b)||0),0);
 function paint(){
   document.querySelectorAll('#chatlist .chatrow').forEach(row=>{
     const title=row.querySelector('.chatname')?.textContent||'';
     const item=chats.find(c=>c.name===title && (c.id===active||row.classList.contains('active'))) || chats.find(c=>c.name===title);
     if(!item)return;
     let badge=row.querySelector('.sg-unread');
     const n=Number(counts[item.id]||0);
     if(n>0){if(!badge){badge=document.createElement('span');badge.className='sg-unread';row.append(badge)}badge.textContent=n>99?'99+':String(n)}
     else badge?.remove();
   });
   const b=document.getElementById('sgNotifyBtn');if(b){let n=b.querySelector('.sg-bell-count');if(total()>0){if(!n){n=document.createElement('span');n.className='sg-bell-count';b.append(n)}n.textContent=total()>99?'99+':String(total())}else n?.remove()}
 }
 const oldRender=renderList;
 renderList=function(){oldRender();paint()};
 const oldSelect=selectChat;
 selectChat=function(id){
   oldSelect(id);
   if(!id)return;
   counts[id]=0;reads[id]=new Date().toISOString();saveState();paint();
 };
 function receive(id,row,body){
   if(!sbUser||!row||row.user_id===sbUser.id||row.sender_id===sbUser.id)return;
   const when=Date.parse(row.created_at||'');
   if(Number.isFinite(when)&&when<=Date.parse(stamp(id)))return;
   if(active===id){reads[id]=new Date().toISOString();counts[id]=0;saveState();return}
   counts[id]=(Number(counts[id])||0)+1;saveState();paint();
   const title=chats.find(c=>c.id===id)?.name||'Новое сообщение';
   if(!(id==='global'&&localStorage.getItem('sg_global_muted')==='1'))toast(title+': '+String(body||row.body||'Новое сообщение').slice(0,90));
   if(window.SnowGlobalSettings)window.SnowGlobalSettings.notify(title,String(body||row.body||'Новое сообщение').slice(0,120));
 }
 async function initialUnread(){
   if(!sbUser)return;
   const since=baseTime();
   const g=await sb.from('global_messages').select('id,user_id,created_at').gt('created_at',stamp('global')).neq('user_id',sbUser.id).limit(200);
   if(!g.error)counts.global=(g.data||[]).length;
   const p=await sb.from('private_messages').select('id,sender_id,recipient_id,created_at').eq('recipient_id',sbUser.id).gt('created_at',since).limit(500);
   if(!p.error){
     for(const m of p.data||[]){const id='dm-'+m.sender_id;if(Date.parse(m.created_at)>Date.parse(stamp(id)))counts[id]=(counts[id]||0)+1}
   }
   const memberships=await sb.from('group_members').select('group_id').eq('user_id',sbUser.id);
   if(!memberships.error){
     const ids=(memberships.data||[]).map(x=>x.group_id);
     if(ids.length){
       const gr=await sb.from('group_messages').select('id,group_id,user_id,created_at').in('group_id',ids).gt('created_at',since).neq('user_id',sbUser.id).limit(500);
       if(!gr.error)for(const m of gr.data||[]){const id='grp-'+m.group_id;if(Date.parse(m.created_at)>Date.parse(stamp(id)))counts[id]=(counts[id]||0)+1}
     }
   }
   saveState();paint();
 }
 function start(){
   if(!sbUser||bootedFor===sbUser.id)return;
   bootedFor=sbUser.id;loadState();initialUnread();
   sb.channel('sg-live-global-unread').on('postgres_changes',{event:'INSERT',schema:'public',table:'global_messages'},p=>receive('global',p.new,p.new?.body)).subscribe();
   sb.channel('sg-live-private-unread').on('postgres_changes',{event:'INSERT',schema:'public',table:'private_messages',filter:'recipient_id=eq.'+sbUser.id},p=>{
     const m=p.new;receive('dm-'+m.sender_id,m,m.body);
   }).subscribe();
   sb.channel('sg-live-group-unread').on('postgres_changes',{event:'INSERT',schema:'public',table:'group_messages'},async p=>{
     const m=p.new;if(!m||m.user_id===sbUser.id)return;
     const member=await sb.from('group_members').select('group_id').eq('group_id',m.group_id).eq('user_id',sbUser.id).maybeSingle();
     if(!member.error&&member.data)receive('grp-'+m.group_id,m,m.body);
   }).subscribe();
 }
 if(sbUser){start()}else{
   sb.auth.getSession().then(({data})=>{if(data.session?.user){sbUser=data.session.user;start()}});
 }
 sb.auth.onAuthStateChange((_event,session)=>{
   if(session?.user){sbUser=session.user;bootedFor='';start()}
   else{bootedFor='';counts={};reads={};paint()}
 });
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&sbUser){
   if(active==='global')loadGlobalMessages();
   else if(String(active).startsWith('dm-'))loadPrivateMessages(String(active).slice(3));
   else if(String(active).startsWith('grp-'))loadGroupMessages(String(active).slice(4));
 }});
})();


;

/* existing-script */

/* Snow Global: reliable group info, invitations and group avatar */
(()=>{
 const $=s=>document.querySelector(s), byId=id=>document.getElementById(id);
 // Compatibility for any older cached group-invite handler.
 window.friendCache=window.friendCache||[];
 const modal=document.createElement('div');
 modal.id='sgGroupInfo';
 modal.innerHTML='<div class="sg-info-card"><div class="sg-info-cover" id="sgiCover">Г</div><div class="sg-group-title"><h2 id="sgiName">Группа</h2><button type="button" class="secondary" id="sgiSettingsToggle">⚙ Настройки</button></div><div id="sgiAbout" class="muted">Участники: загрузка…</div><div id="sgiSettings" class="sg-group-settings" style="display:none"><div id="sgiInfoControls"><div class="sg-settings-heading">Фотография группы</div><label class="secondary sg-upload-label" id="sgiImageLabel">📷 Загрузить фотографию<input id="sgiImageInput" type="file" accept="image/*" hidden></label><div class="sg-settings-heading">Описание группы</div><textarea id="sgiDescription" maxlength="500" placeholder="Описание группы"></textarea><button type="button" class="secondary" id="sgiSaveDescription">Сохранить описание</button></div><div id="sgiInviteControls"><button type="button" class="secondary" id="sgiShowInvite">＋ Добавить участника</button><div id="sgiInviteArea" style="display:none;margin-top:10px"><div class="sg-settings-heading">Выберите друзей</div><div id="sgiInviteList" class="sg-list"></div><button type="button" class="primary" id="sgiAddSelected">Добавить выбранных</button></div></div><div id="sgiAdminControls" style="display:none"><div class="sg-settings-heading">Администраторы и разрешения</div><div id="sgiAdminList"></div></div><div id="sgiInviteStatus" class="muted"></div></div><div style="font-weight:700;margin:16px 0 8px">Участники</div><div id="sgiMembers"></div><div class="sg-actions"><button class="secondary" id="sgiClose">Закрыть</button></div></div>';
 document.body.append(modal);
 const status=t=>{byId('sgiInviteStatus').textContent=t};
 let groupId=null, groupName='', creatorId=null, memberIds=[], adminPerms=[], currentGroup=null, canEditInfo=false, canAddMembers=false;
 const initial=n=>(String(n||'Группа').trim().charAt(0)||'Г').toLocaleUpperCase('ru-RU');
 const setAvatar=(node,url,name)=>{
   if(!node)return;
   node.style.backgroundImage=url?'url("'+url.replace(/"/g,'%22')+'")':'';
   node.style.backgroundSize='cover';node.style.backgroundPosition='center';
   node.textContent=url?'':initial(name);
 };
 async function getMembers(id){
   const {data:members,error}=await sb.from('group_members').select('user_id').eq('group_id',id);
   if(error)throw error;
   memberIds=[...new Set((members||[]).map(x=>x.user_id))];
   let people=[];
   if(memberIds.length){
     const result=await sb.from('user_profiles').select('id,display_name,avatar_url').in('id',memberIds);
     people=result.data||[];
   }
   const cached=Array.isArray(window.friendCache)?window.friendCache:[];
   const cachedPeople=cached.map(x=>x.person).filter(Boolean);
   const nameFor=(uid)=>{
     if(String(uid)===String(sbUser?.id))return profile?.name||sbUser?.email?.split('@')[0]||'Вы';
     const p=people.find(x=>String(x.id)===String(uid));
     if(p?.display_name)return p.display_name;
     const friend=cachedPeople.find(x=>String(x.id)===String(uid));
     return friend?.display_name||'Пользователь';
   };
   const avatarFor=(uid)=>{
     const p=people.find(x=>String(x.id)===String(uid));
     if(p?.avatar_url)return p.avatar_url;
     return cachedPeople.find(x=>String(x.id)===String(uid))?.avatar_url||'';
   };
   const box=byId('sgiMembers');box.innerHTML='';
   const ordered=[...memberIds].sort((a,b)=>{
     if(String(a)===String(creatorId))return -1;
     if(String(b)===String(creatorId))return 1;
     return 0;
   });
   ordered.forEach(uid=>{
     const row=document.createElement('div');row.className='sg-member';
     const avatar=document.createElement('div');avatar.className='sg-member-avatar';
     const url=avatarFor(uid);
     if(url){const img=document.createElement('img');img.src=url;img.alt='';avatar.append(img)}
     else avatar.textContent=initial(nameFor(uid));
     const name=document.createElement('div');name.textContent=nameFor(uid);
     if(String(uid)===String(creatorId)){
       const small=document.createElement('small');small.textContent='Создатель группы';name.append(small);
     }
     row.append(avatar,name);box.append(row);
   });
   if(!ordered.length)box.textContent='Участников пока нет.';
   renderAdminControls(people, nameFor);
 }
 function renderAdminControls(people,nameFor){
   const box=byId('sgiAdminList');if(!box)return;box.innerHTML='';
   if(String(sbUser?.id)!==String(creatorId)){byId('sgiAdminControls').style.display='none';return}
   byId('sgiAdminControls').style.display='block';
   memberIds.filter(uid=>String(uid)!==String(creatorId)).forEach(uid=>{
     const p=adminPerms.find(x=>String(x.user_id)===String(uid))||{};
     const row=document.createElement('div');row.className='sg-member sg-admin-row';
     const name=document.createElement('strong');name.textContent=nameFor(uid);
     const role=document.createElement('label');const admin=document.createElement('input');admin.type='checkbox';admin.checked=!!p.is_admin;role.append(admin,document.createTextNode(' Администратор'));row.append(name,role);
     const edit=document.createElement('label');const editCb=document.createElement('input');editCb.type='checkbox';editCb.checked=!!p.can_edit_info;edit.append(editCb,document.createTextNode(' Может менять аватар и описание'));
     const add=document.createElement('label');const addCb=document.createElement('input');addCb.type='checkbox';addCb.checked=!!p.can_add_members;add.append(addCb,document.createTextNode(' Может добавлять участников'));
     const saveBtn=document.createElement('button');saveBtn.type='button';saveBtn.className='secondary';saveBtn.textContent='Сохранить права';
     const sync=()=>{editCb.disabled=!admin.checked;addCb.disabled=!admin.checked};
     admin.onchange=sync;sync();
     saveBtn.onclick=async()=>{saveBtn.disabled=true;try{const {error}=await sb.rpc('sg_set_group_admin_permissions',{p_group_id:groupId,p_user_id:uid,p_is_admin:admin.checked,p_can_edit_info:admin.checked&&editCb.checked,p_can_add_members:admin.checked&&addCb.checked});if(error)throw error;await loadAdminPermissions();status('Права администратора сохранены.');}catch(e){status('Не удалось сохранить права: '+e.message)}finally{saveBtn.disabled=false}};
     const controls=document.createElement('div');controls.className='sg-admin-perms';controls.append(edit,add,saveBtn);row.append(controls);box.append(row);
   });
 }
 async function loadAdminPermissions(){
   const {data,error}=await sb.rpc('sg_get_group_admin_permissions',{p_group_id:groupId});
   if(error)throw error;adminPerms=data||[];
 }
 async function loadFriends(){
   const box=byId('sgiInviteList');box.innerHTML='<div class="muted">Загружаем друзей…</div>';
   if(!sbUser){box.textContent='Сначала войдите в аккаунт.';return}
   const {data:requests,error}=await sb.from('friend_requests')
     .select('requester_id,addressee_id,status')
     .eq('status','accepted')
     .or('requester_id.eq.'+sbUser.id+',addressee_id.eq.'+sbUser.id);
   if(error)throw new Error('Не удалось получить список друзей: '+error.message);
   const ids=[...new Set((requests||[]).map(r=>String(r.requester_id)===String(sbUser.id)?r.addressee_id:r.requester_id).filter(Boolean))]
     .filter(id=>String(id)!==String(sbUser.id)&&!memberIds.map(String).includes(String(id)));
   if(!ids.length){box.textContent='У вас нет друзей в данный момент';return}
   const {data:people,error:profileError}=await sb.from('user_profiles')
     .select('id,public_id,display_name,avatar_url').in('id',ids);
   if(profileError)throw new Error('Не удалось загрузить профили друзей: '+profileError.message);
   if(!people?.length){box.textContent='У вас нет друзей в данный момент';return}
   box.innerHTML='';
   people.forEach(p=>{
     const label=document.createElement('label');label.className='sg-person';
     const cb=document.createElement('input');cb.type='checkbox';cb.value=p.id;
     const name=document.createElement('span');name.textContent=p.display_name||'Пользователь';
     const small=document.createElement('small');small.textContent=p.public_id||'';name.append(small);
     label.append(cb,name);box.append(label);
   });
 }
 async function openGroupInfo(id,name,showInvites=false){
   if(!sbUser){alert('Сначала войдите в аккаунт.');return}
   groupId=String(id);groupName=name||'Группа';
   byId('sgiName').textContent=groupName;byId('sgiAbout').textContent='Загрузка…';
   byId('sgiMembers').innerHTML='';byId('sgiInviteList').innerHTML='';
   byId('sgiSettings').style.display='none';
   byId('sgiSettingsToggle').textContent='⚙ Настройки';
   modal.classList.add('show');
   try{
     const {data:g,error}=await sb.from('chat_groups').select('id,name,created_by,avatar_url,description').eq('id',groupId).maybeSingle();
     if(error)throw error;
     if(!g)throw new Error('Группа не найдена или нет доступа.');
     groupName=g.name||groupName;creatorId=g.created_by;currentGroup=g;
     byId('sgiName').textContent=groupName;byId('sgiDescription').value=g.description||'';
     byId('sgiAbout').textContent='Участники: '+memberIds.length;
     setAvatar(byId('sgiCover'),g.avatar_url,groupName);
     const isCreator=String(creatorId)===String(sbUser.id);
     await loadAdminPermissions();
     await getMembers(groupId);
     byId('sgiAbout').textContent='Участники: '+memberIds.length;
     const myPerm=adminPerms.find(x=>String(x.user_id)===String(sbUser.id))||{};
     canEditInfo=isCreator||!!myPerm.can_edit_info;canAddMembers=isCreator||!!myPerm.can_add_members;
     byId('sgiSettingsToggle').style.display=(canEditInfo||canAddMembers||isCreator)?'inline-flex':'none';
     byId('sgiSettingsToggle').textContent='⚙ Настройки';
     byId('sgiInfoControls').style.display=canEditInfo?'block':'none';
     byId('sgiInviteControls').style.display=canAddMembers?'block':'none';
     byId('sgiAdminControls').style.display=isCreator?'block':'none';
     byId('sgiImageInput').disabled=!canEditInfo;
     byId('sgiSaveDescription').disabled=!canEditInfo;
     byId('sgiAddSelected').style.display=canAddMembers?'block':'none';
   }catch(err){
     byId('sgiAbout').textContent='Не удалось загрузить информацию: '+err.message;
     status('Проверьте SQL-обновление avatar_url в Supabase.');
   }
 }
 byId('sgiSettingsToggle').onclick=()=>{
   const box=byId('sgiSettings'),open=box.style.display!=='block';
   box.style.display=open?'block':'none';
 };
 byId('sgiSaveDescription').onclick=async()=>{
   const value=byId('sgiDescription').value.trim();const btn=byId('sgiSaveDescription');btn.disabled=true;status('Сохраняем описание…');
   try{const {error}=await sb.rpc('sg_update_group_description',{p_group_id:groupId,p_description:value});if(error)throw error;currentGroup.description=value;status('Описание группы сохранено.');}
   catch(e){status('Не удалось сохранить описание: '+e.message)}finally{btn.disabled=false}
 };
 byId('sgiShowInvite').onclick=async()=>{
   const area=byId('sgiInviteArea'),open=area.style.display!=='block';
   area.style.display=open?'block':'none';
   if(open){try{await loadFriends();status('Отметьте друзей и нажмите «Добавить выбранных».')}catch(e){status('Ошибка загрузки друзей: '+e.message)}}
 };
 byId('sgiAddSelected').onclick=async()=>{
   const chosen=[...byId('sgiInviteList').querySelectorAll('input:checked')].map(x=>x.value);
   if(!chosen.length){status('Сначала выберите хотя бы одного друга.');return}
   const btn=byId('sgiAddSelected');btn.disabled=true;status('Добавляем участников…');
   try{
     const {data:sessionData}=await sb.auth.getSession();
     if(!sessionData?.session?.user)throw new Error('Сессия истекла. Войди в аккаунт заново.');
     for(const uid of chosen){
       const {error}=await sb.rpc('sg_add_group_member',{p_group_id:groupId,p_user_id:uid});
       if(error)throw new Error('Не удалось добавить выбранного друга: '+error.message);
     }
     await getMembers(groupId);
     await loadFriends();
     status('Готово! Добавлено участников: '+chosen.length+'. Список обновлён.');
     if(typeof window.sgRefreshGroups==='function')await window.sgRefreshGroups();
   }catch(e){status('Не удалось добавить: '+e.message)}
   finally{btn.disabled=false}
 };
 byId('sgiImageInput').onchange=async e=>{
   const file=e.target.files?.[0];if(!file)return;
   if(!file.type.startsWith('image/')){status('Выберите файл изображения.');e.target.value='';return}
   const input=e.target;input.disabled=true;status('Загружаем фотографию…');
   try{
     const url=await new Promise((resolve,reject)=>{
       const reader=new FileReader();reader.onerror=()=>reject(new Error('Не удалось прочитать файл.'));
       reader.onload=()=>{const img=new Image();img.onerror=()=>reject(new Error('Не удалось открыть изображение.'));
         img.onload=()=>{const canvas=document.createElement('canvas'),size=512;canvas.width=size;canvas.height=size;
           const ctx=canvas.getContext('2d'),scale=Math.max(size/img.width,size/img.height),w=size/scale,h=size/scale;
           ctx.drawImage(img,(img.width-w)/2,(img.height-h)/2,w,h,0,0,size,size);
           canvas.toBlob(async blob=>{
             if(!blob){reject(new Error('Не удалось обработать фото.'));return}
             try{
               const path=groupId+'/avatar.jpg';
               const up=await sb.storage.from('snow-group-images').upload(path,blob,{upsert:true,contentType:'image/jpeg',cacheControl:'3600'});
               if(up.error)throw up.error;
               resolve(sb.storage.from('snow-group-images').getPublicUrl(path).data.publicUrl+'?v='+Date.now());
             }catch(err){reject(err)}
           },'image/jpeg',.84);
         };img.src=reader.result;
       };reader.readAsDataURL(file);
     });
     const {error}=await sb.rpc('sg_set_group_avatar_url',{p_group_id:groupId,p_avatar_url:url});
     if(error)throw error;
     setAvatar(byId('sgiCover'),url,groupName);
     const chat=chats.find(x=>String(x.id)==='grp-'+groupId);
     if(chat)chat.avatarUrl=url;
     const head=byId('headAvatar');if(String(active)==='grp-'+groupId)setAvatar(head,url,groupName);
     save();renderList();status('Фотография группы обновлена для всех участников.');
   }catch(err){status('Ошибка фотографии: '+err.message)}
   finally{input.disabled=false;input.value=''}
 };
 byId('sgiClose').onclick=()=>modal.classList.remove('show');
 modal.onclick=e=>{if(e.target===modal)modal.classList.remove('show')};
 const profileButton=byId('profileBtn');
 profileButton.onclick=e=>{
   if(!String(active).startsWith('grp-')){openProfile();return}
   e.preventDefault();e.stopPropagation();
   const chat=chats.find(x=>String(x.id)===String(active));
   openGroupInfo(String(active).slice(4),chat?.name||byId('headName').textContent,false);
 };
 window.sgOpenGroupInfo=openGroupInfo;
})();


;

/* existing-script */

(()=>{
 const key='snow_global_settings_v2';
 const defaults={theme:'dark',font:'normal',notifications:false,sound:false,privatePreview:true};
 let cfg={...defaults};
 try{cfg={...defaults,...JSON.parse(localStorage.getItem(key)||'{}')}}catch(e){}
 const el=id=>document.getElementById(id);
 const apply=()=>{
   document.body.classList.toggle('dark',cfg.theme==='dark');
   document.body.classList.toggle('sg-font-small',cfg.font==='small');
   document.body.classList.toggle('sg-font-large',cfg.font==='large');
 };
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(cfg))}catch(e){}};
 const fill=()=>{el('sgTheme').value=cfg.theme;el('sgFont').value=cfg.font;el('sgNotifications').checked=cfg.notifications;el('sgSound').checked=cfg.sound;el('sgPrivatePreview').checked=cfg.privatePreview};
 apply();fill();
 el('sgSettingsBtn').addEventListener('click',()=>{fill();el('sgSettings').classList.add('show')});
 el('sgSettingsClose').addEventListener('click',()=>el('sgSettings').classList.remove('show'));
 el('sgSettings').addEventListener('click',e=>{if(e.target===el('sgSettings'))el('sgSettings').classList.remove('show')});
 el('sgTheme').addEventListener('change',()=>{cfg.theme=el('sgTheme').value;save();apply()});
 el('sgFont').addEventListener('change',()=>{cfg.font=el('sgFont').value;save();apply()});
 el('sgSound').addEventListener('change',()=>{cfg.sound=el('sgSound').checked;save()});
 el('sgPrivatePreview').addEventListener('change',()=>{cfg.privatePreview=el('sgPrivatePreview').checked;save()});
 el('sgNotifications').addEventListener('change',async()=>{
   let enabled=el('sgNotifications').checked;
   if(enabled){
     if(!('Notification'in window)){enabled=false;alert('Этот браузер не поддерживает системные уведомления.')}
     else if(Notification.permission!=='granted'){enabled=(await Notification.requestPermission())==='granted';if(!enabled)alert('Разрешение на уведомления не предоставлено.')}
   }
   cfg.notifications=enabled;el('sgNotifications').checked=enabled;save();
 });
 /* Theme is changed only from the settings panel; menu button opens navigation. */
 window.SnowGlobalSettings={get:()=>({...cfg}),notify:(title,body)=>{
   if((title==='Общий чат'||title==='global')&&localStorage.getItem('sg_global_muted')==='1')return;
   if(cfg.sound){try{const C=window.AudioContext||window.webkitAudioContext;if(C){const c=new C(),o=c.createOscillator(),g=c.createGain();o.frequency.value=660;g.gain.value=.04;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.12);o.onended=()=>c.close()}}catch(e){}}
   if(cfg.notifications&&'Notification'in window&&Notification.permission==='granted'&&document.hidden){try{new Notification(title,{body:cfg.privatePreview?'Новое сообщение':body})}catch(e){}}
 }};
})();


;

/* sg-final-controls */

(()=>{
 const settings=document.getElementById('sgSettings');
 const settingsBtn=document.getElementById('sgSettingsBtn');
 if(settings&&settingsBtn){
   settingsBtn.addEventListener('click',e=>{
     e.preventDefault();e.stopPropagation();
     settings.classList.add('show');
   },true);
   settings.addEventListener('click',e=>{if(e.target===settings)settings.classList.remove('show')});
   document.getElementById('sgSettingsClose')?.addEventListener('click',()=>settings.classList.remove('show'));
 }
 const infoBtn=document.getElementById('profileBtn');
 const openGroup=()=>{
   const id=String(active||'');
   if(!id.startsWith('grp-'))return;
   const chat=chats.find(x=>String(x.id)===id);
   if(typeof window.sgOpenGroupInfo==='function')window.sgOpenGroupInfo(id.slice(4),chat?.name||document.getElementById('headName')?.textContent||'Группа',false);
 };
 infoBtn?.addEventListener('click',e=>{
   const id=String(active||'');
   if(!id.startsWith('grp-'))return;
   e.preventDefault();e.stopImmediatePropagation();openGroup();
 },true);
 const box=document.getElementById('messages');
 if(box){
   const keepBottom=()=>{box.scrollTop=box.scrollHeight};
   const observer=new MutationObserver(()=>requestAnimationFrame(keepBottom));
   observer.observe(box,{childList:true,subtree:true});
   window.addEventListener('resize',()=>requestAnimationFrame(keepBottom));
 }
})();


;

/* sg-bottom-navigation-logic */

(()=>{
 const nav=document.getElementById('sgBottomNav');if(!nav)return;
 const setActive=name=>nav.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));
 nav.addEventListener('click',e=>{
  const b=e.target.closest('button[data-tab]');if(!b)return;
  const tab=b.dataset.tab;
  if(tab==='chats'){document.getElementById('app').classList.remove('openchat');setActive(tab);return}
  if(tab==='search'){
   document.getElementById('app').classList.remove('openchat');setActive(tab);
   const input=document.getElementById('search');input?.focus();return;
  }
  if(tab==='profile'){
   setActive(tab);
   if(typeof openProfile==='function')openProfile();
   else document.getElementById('sidebarProfileBtn')?.click();
   return;
  }
  if(tab==='feed'){setActive(tab);window.SnowGlobalFeed?.open();}
 });
 document.getElementById('backBtn')?.addEventListener('click',()=>setActive('chats'));
})();


;

/* sg-feed-emoji-runtime */

(()=>{
 const panel=document.getElementById('sgFeedPanel'),items=document.getElementById('sgFeedItems');
 const open=()=>{panel.classList.add('show');document.getElementById('app').classList.remove('openchat');load()};
 const close=()=>{panel.classList.remove('show');document.querySelector('#sgBottomNav [data-tab="chats"]')?.classList.add('active');document.querySelector('#sgBottomNav [data-tab="feed"]')?.classList.remove('active')};
 document.getElementById('sgFeedClose').onclick=close;
 document.getElementById('sgFeedText').addEventListener('input',e=>document.getElementById('sgFeedCount').textContent=e.target.value.length+' / 2000');
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 async function load(){
  if(typeof sb==='undefined'||!sbUser){items.innerHTML='<div class="sg-feed-empty">Войдите в аккаунт, чтобы читать и публиковать записи.</div>';return}
  items.innerHTML='<div class="sg-feed-empty">Загрузка…</div>';
  const {data:posts,error}=await sb.from('feed_posts').select('id,user_id,body,created_at').order('created_at',{ascending:false}).limit(50);
  if(error){items.innerHTML='<div class="sg-feed-empty">Не удалось загрузить ленту. Проверьте SQL-обновление feed_posts.</div>';return}
  if(!posts?.length){items.innerHTML='<div class="sg-feed-empty">Пока нет публикаций. Создайте первую запись.</div>';return}
  const ids=[...new Set(posts.map(p=>p.user_id))];
  const [profiles,likes]=await Promise.all([
   sb.from('user_profiles').select('id,display_name,avatar_url').in('id',ids),
   sb.from('feed_post_likes').select('post_id,user_id').in('post_id',posts.map(p=>p.id))
  ]);
  const people=profiles.data||[],liked=likes.data||[];
  items.innerHTML='';
  posts.forEach(p=>{
   const person=people.find(x=>String(x.id)===String(p.user_id))||{};
   const mine=String(p.user_id)===String(sbUser.id),myLike=liked.some(x=>String(x.post_id)===String(p.id)&&String(x.user_id)===String(sbUser.id));
   const count=liked.filter(x=>String(x.post_id)===String(p.id)).length;
   const el=document.createElement('article');el.className='sg-feed-post';
   const avatar=person.avatar_url?'<img src="'+esc(person.avatar_url)+'" alt="">':esc((person.display_name||'П').slice(0,1).toUpperCase());
   el.innerHTML='<div class="sg-feed-post-head"><div class="sg-feed-avatar">'+avatar+'</div><div><div class="sg-feed-author">'+esc(person.display_name||'Пользователь')+'</div><div class="sg-feed-date">'+new Date(p.created_at).toLocaleString('ru-RU')+'</div></div></div><div class="sg-feed-body">'+esc(p.body)+'</div><div class="sg-feed-actions"><button class="'+(myLike?'liked':'')+'" data-like="'+p.id+'">♥ '+count+'</button>'+(mine?'<button data-delete="'+p.id+'">Удалить</button>':'')+'</div>';
   items.append(el);
  });
 }
 document.getElementById('sgFeedPublish').onclick=async()=>{
  const text=document.getElementById('sgFeedText').value.trim(),btn=document.getElementById('sgFeedPublish');
  if(!text)return;if(!sbUser){alert('Войдите в аккаунт.');return}
  btn.disabled=true;
  const {error}=await sb.from('feed_posts').insert({user_id:sbUser.id,body:text});
  btn.disabled=false;if(error){alert('Не удалось опубликовать: '+error.message);return}
  document.getElementById('sgFeedText').value='';document.getElementById('sgFeedCount').textContent='0 / 2000';load();
 };
 items.addEventListener('click',async e=>{
  const like=e.target.closest('[data-like]'),del=e.target.closest('[data-delete]');
  if(like){if(!sbUser){alert('Войдите в аккаунт.');return}const id=like.dataset.like,activeLike=like.classList.contains('liked');const res=activeLike?await sb.from('feed_post_likes').delete().eq('post_id',id).eq('user_id',sbUser.id):await sb.from('feed_post_likes').insert({post_id:id,user_id:sbUser.id});if(res.error)alert('Ошибка реакции: '+res.error.message);else load()}
  if(del){const {error}=await sb.from('feed_posts').delete().eq('id',del.dataset.delete);if(error)alert('Не удалось удалить: '+error.message);else load()}
 });
 window.SnowGlobalFeed={open,close,load};
 // Emoji picker: insert selected symbol at cursor in the message field.
 const composer=document.getElementById('composer'),input=document.getElementById('messageInput');
 if(composer&&input){
  const wrap=document.createElement('div');wrap.className='sg-emoji-wrap';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='iconbtn';trigger.setAttribute('aria-label','Эмодзи');trigger.title='Эмодзи';trigger.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.3 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/></svg>';
  const pop=document.createElement('div');pop.className='sg-emoji-pop';
  '😀 😃 😄 😁 😆 😅 😂 🙂 😉 😊 😍 🥰 😎 🤔 😴 😭 😡 👍 👎 ❤️ 🧡 💛 💚 💙 💜 🔥 🎉 ❄️ ⭐ 👀 🙏 💯'.split(' ').forEach(emoji=>{const b=document.createElement('button');b.type='button';b.textContent=emoji;b.onclick=()=>{const a=input.selectionStart??input.value.length,z=input.selectionEnd??a;input.value=input.value.slice(0,a)+emoji+input.value.slice(z);input.focus();input.setSelectionRange(a+emoji.length,a+emoji.length);input.dispatchEvent(new Event('input',{bubbles:true}));pop.classList.remove('show')};pop.append(b)});
  trigger.onclick=()=>pop.classList.toggle('show');wrap.append(trigger,pop);composer.insertBefore(wrap,document.getElementById('attachBtn'));
  document.addEventListener('click',e=>{if(!wrap.contains(e.target))pop.classList.remove('show')});
 }
 // Use matching inline SVG for the already implemented recorder control.
 const voice=document.getElementById('voiceRecordBtn');
 if(voice){const mic='<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"/></svg>',stop='<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';const update=()=>{voice.innerHTML=voice.classList.contains('recording')?stop:mic};update();new MutationObserver(update).observe(voice,{attributes:true,attributeFilter:['class']});}
})();


;

/* sg-social-upgrade */

(()=>{
 const $id=id=>document.getElementById(id);
 const previousFeedItems=$id('sgFeedItems');if(previousFeedItems){const cleanFeedItems=previousFeedItems.cloneNode(false);previousFeedItems.replaceWith(cleanFeedItems)}
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const PROFILE_KEY='snow_global_profile_v1';
 const localProfile=()=>{try{return JSON.parse(localStorage.getItem(PROFILE_KEY)||'{}')}catch{return {}}};
 const setPresence=()=>{const p=$id('profilePresence');if(!p)return;const visible=profile.showOnline!==false;p.classList.toggle('offline',!visible);p.querySelector('span').textContent=visible?'В сети':'Не показывать статус';p.querySelector('i').style.background=visible?'#55d69a':'#8293a8'};
 const showProfile=async()=>{
  const lp=localProfile();profile={...profile,...lp};
  if(typeof sbUser!=='undefined'&&sbUser){
   const {data,error}=await sb.from('user_profiles').select('id,public_id,display_name,bio,avatar_url,banner_url,username,status,show_online,last_seen').eq('id',sbUser.id).maybeSingle();
   if(!error&&data){profile={...profile,id:data.public_id||profile.id,name:data.display_name||profile.name,bio:data.bio||'',avatar:data.avatar_url||'',banner:data.banner_url||'',username:data.username||'',status:data.status||'',showOnline:data.show_online!==false};}
  }
  $id('profileName').value=profile.name||'';
  $id('profileUsername').value=profile.username||'';
  $id('profileBio').value=profile.bio||'';
  $id('profileStatus').value=profile.status||'';
  $id('profileShowOnline').checked=profile.showOnline!==false;
  $id('profileId').textContent=profile.id||'Создаётся…';
  renderProfilePreview();setPresence();$id('profileModal').classList.add('show');
 };
 openProfile=showProfile;
 $id('sidebarProfileBtn').onclick=showProfile;$id('profileBtn').onclick=showProfile;
 $id('profileShowOnline').onchange=setPresence;
 $id('profilePresence').title='Управляется настройкой приватности ниже';
 const uploadDataUrl=async(dataUrl,kind)=>{
  if(!dataUrl||!dataUrl.startsWith('data:'))return dataUrl||null;
  const blob=await (await fetch(dataUrl)).blob();
  const ext=blob.type==='image/png'?'png':'jpg',path=sbUser.id+'/'+kind+'-'+Date.now()+'.'+ext;
  const {error}=await sb.storage.from('profile-media').upload(path,blob,{upsert:true,contentType:blob.type,cacheControl:'3600'});
  if(error)throw error;
  return sb.storage.from('profile-media').getPublicUrl(path).data.publicUrl;
 };
 $id('saveProfile').onclick=async()=>{
  if(!sbUser){alert('Войдите в аккаунт, чтобы сохранять профиль между устройствами.');$id('authModal').classList.add('show');return}
  const name=$id('profileName').value.trim(),username=$id('profileUsername').value.trim().replace(/^@/,'').toLowerCase();
  if(!name){alert('Введите имя.');return}
  if(username&&!/^[a-z0-9_]{3,24}$/.test(username)){alert('Username: от 3 до 24 символов, латинские буквы, цифры и _.');return}
  const btn=$id('saveProfile');btn.disabled=true;btn.textContent='Сохраняем…';
  try{
   const avatar=await uploadDataUrl(profile.avatar,'avatar'),banner=await uploadDataUrl(profile.banner,'banner');
   const publicId=profile.id||('SG-'+Math.random().toString(36).slice(2,8).toUpperCase());
   const row={id:sbUser.id,public_id:publicId,display_name:name,bio:$id('profileBio').value.trim(),avatar_url:avatar,banner_url:banner,username,status:$id('profileStatus').value.trim(),show_online:$id('profileShowOnline').checked,last_seen:new Date().toISOString()};
   const {error}=await sb.from('user_profiles').upsert(row,{onConflict:'id'});
   if(error)throw error;
   profile={...profile,id:publicId,name,bio:row.bio,avatar,banner,username,status:row.status,showOnline:row.show_online};
   localStorage.setItem(PROFILE_KEY,JSON.stringify(profile));
   renderProfilePreview();renderSidebarProfile();$id('profileId').textContent=publicId;setPresence();
   $id('profileModal').classList.remove('show');
  }catch(e){alert('Не удалось сохранить профиль: '+(e.message||e)+'\nПроверьте SQL-обновление профиля и хранилища.')}
  finally{btn.disabled=false;btn.textContent='Сохранить изменения'}
 };
 async function syncPresence(){
  if(typeof sbUser==='undefined'||!sbUser||typeof profile==='undefined')return;
  try{await sb.from('user_profiles').update({last_seen:new Date().toISOString()}).eq('id',sbUser.id)}catch{}
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncPresence()});
 setInterval(syncPresence,60000);
 const nav=$id('sgBottomNav');nav?.addEventListener('click',e=>{if(e.target.closest('[data-tab="profile"]'))showProfile()});
 // Extend the existing feed composer with image upload.
 const compose=document.querySelector('.sg-feed-compose');
 if(compose&&!$id('sgFeedImageInput')){
  const input=document.createElement('input');input.type='file';input.accept='image/*';input.multiple=false;input.hidden=true;input.id='sgFeedImageInput';compose.append(input);
  const preview=document.createElement('div');preview.className='sg-feed-preview';preview.id='sgFeedImagePreview';compose.append(preview);
  const tools=document.createElement('div');tools.className='sg-feed-compose-tools';
  tools.innerHTML='<button type="button" class="sg-feed-tool" id="sgFeedChooseImage"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/></svg>Фото</button><span class="sg-feed-meta">Изображение до 8 МБ</span>';
  compose.insertBefore(tools,compose.lastElementChild);
  $id('sgFeedChooseImage').onclick=()=>input.click();
  input.onchange=()=>{preview.innerHTML='';const f=input.files[0];if(!f)return;if(f.size>8*1024*1024){alert('Изображение должно быть меньше 8 МБ.');input.value='';return}const img=document.createElement('img');img.src=URL.createObjectURL(f);preview.append(img)};
 }
 const feed={
  open(){ $id('sgFeedPanel').classList.add('show');$id('app').classList.remove('openchat');this.load()},
  close(){ $id('sgFeedPanel').classList.remove('show');document.querySelector('#sgBottomNav [data-tab="chats"]')?.classList.add('active');document.querySelector('#sgBottomNav [data-tab="feed"]')?.classList.remove('active')},
  async load(quiet=false){
   const items=$id('sgFeedItems');
   if(!sbUser){items.innerHTML='<div class="sg-feed-empty">Войдите в аккаунт, чтобы читать и публиковать записи.</div>';return}
   if(!quiet)items.innerHTML='<div class="sg-feed-empty">Загрузка…</div>';
   const {data:posts,error}=await sb.from('feed_posts').select('id,user_id,body,image_url,created_at').order('created_at',{ascending:false}).limit(50);
   if(error){items.innerHTML='<div class="sg-feed-empty">Ошибка загрузки: '+esc(error.message)+'</div>';return}
   if(!posts?.length){items.innerHTML='<div class="sg-feed-empty">Пока нет публикаций. Поделитесь первой фотографией или записью.</div>';return}
   const ids=[...new Set(posts.map(p=>p.user_id))];
   const [pr,lr,cr]=await Promise.all([
    sb.from('user_profiles').select('id,display_name,avatar_url,username').in('id',ids),
    sb.from('feed_post_likes').select('post_id,user_id').in('post_id',posts.map(p=>p.id)),
    sb.from('feed_post_comments').select('id,post_id,user_id,body,created_at').in('post_id',posts.map(p=>p.id)).order('created_at',{ascending:true})
   ]);
   const people=pr.data||[],likes=lr.data||[],comments=cr.data||[];
   items.innerHTML='';
   posts.forEach(p=>{
    const person=people.find(x=>String(x.id)===String(p.user_id))||{},mine=p.user_id===sbUser.id,liked=likes.some(x=>x.post_id===p.id&&x.user_id===sbUser.id);
    const ownComments=comments.filter(c=>String(c.post_id)===String(p.id));
    const el=document.createElement('article');el.className='sg-feed-post';
    const avatar=person.avatar_url?'<img src="'+esc(person.avatar_url)+'" alt="">':esc((person.display_name||'П').slice(0,1).toUpperCase());
    el.innerHTML='<div class="sg-feed-post-head"><div class="sg-feed-avatar">'+avatar+'</div><div><div class="sg-feed-author">'+esc(person.display_name||'Пользователь')+'</div><div class="sg-feed-date">'+(person.username?'@'+esc(person.username)+' · ':'')+new Date(p.created_at).toLocaleString('ru-RU')+'</div></div></div>'+
     (p.body?'<div class="sg-feed-body">'+esc(p.body)+'</div>':'')+(p.image_url?'<img class="sg-feed-post-image" src="'+esc(p.image_url)+'" alt="Фото публикации" loading="lazy">':'')+
     '<div class="sg-feed-actions"><button class="'+(liked?'liked':'')+'" data-like="'+p.id+'">♥ '+likes.filter(x=>String(x.post_id)===String(p.id)).length+'</button><button data-share="'+p.id+'">↗ Поделиться</button>'+(mine?'<button data-delete="'+p.id+'">Удалить</button>':'')+'</div>'+
     '<div class="sg-feed-comments">'+ownComments.map(c=>{const cp=people.find(x=>x.id===c.user_id)||{};return '<div class="sg-feed-comment"><b>'+esc(cp.display_name||'Пользователь')+'</b>'+esc(c.body)+'</div>'}).join('')+
     '<form class="sg-feed-comment-form" data-comment="'+p.id+'"><input maxlength="500" placeholder="Написать комментарий…"><button type="submit">➤</button></form></div>';
    items.append(el);
   });
  }
 };
 window.SnowGlobalFeed=feed;
 $id('sgFeedPublish').onclick=async()=>{
  const body=$id('sgFeedText').value.trim(),file=$id('sgFeedImageInput')?.files?.[0];
  if(!body&&!file){alert('Добавьте текст или фотографию.');return}
  if(!sbUser){alert('Войдите в аккаунт.');return}
  const btn=$id('sgFeedPublish');btn.disabled=true;btn.textContent='Публикуем…';
  try{
   let image_url=null;
   if(file){
    const blob=await (async()=>{const im=new Image(),url=URL.createObjectURL(file);await new Promise((ok,no)=>{im.onload=ok;im.onerror=no;im.src=url});const max=1600,scale=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);return await new Promise(ok=>c.toBlob(ok,'image/jpeg',.84))})();
    const path=sbUser.id+'/'+Date.now()+'.jpg',up=await sb.storage.from('feed-images').upload(path,blob,{contentType:'image/jpeg',cacheControl:'3600'});
    if(up.error)throw up.error;image_url=sb.storage.from('feed-images').getPublicUrl(path).data.publicUrl;
   }
   const {error}=await sb.from('feed_posts').insert({user_id:sbUser.id,body,image_url});
   if(error)throw error;
   $id('sgFeedText').value='';$id('sgFeedCount').textContent='0 / 2000';$id('sgFeedImageInput').value='';$id('sgFeedImagePreview').innerHTML='';await feed.load(true);
  }catch(e){alert('Не удалось опубликовать: '+e.message)}
  finally{btn.disabled=false;btn.textContent='Опубликовать'}
 };
 $id('sgFeedItems').addEventListener('click',async e=>{
  const like=e.target.closest('[data-like]'),del=e.target.closest('[data-delete]'),share=e.target.closest('[data-share]');
  if(like){
   if(!sbUser)return;
   like.disabled=true;
   const id=like.dataset.like,active=like.classList.contains('liked');
   const res=active?await sb.from('feed_post_likes').delete().eq('post_id',id).eq('user_id',sbUser.id):await sb.from('feed_post_likes').insert({post_id:id,user_id:sbUser.id});
   like.disabled=false;
   if(res.error)alert(res.error.message);
   else{
    const countNode=like;const match=countNode.textContent.match(/(\d+)/);const count=match?Number(match[1]):0;
    countNode.classList.toggle('liked',!active);countNode.textContent='♥ '+Math.max(0,count+(active?-1:1));
   }
  }
  if(del){
   const {error}=await sb.from('feed_posts').delete().eq('id',del.dataset.delete);
   if(error)alert(error.message);else del.closest('.sg-feed-post')?.remove();
  }
  if(share){const id=share.dataset.share,url=location.href.split('#')[0]+'#post-'+id;try{if(navigator.share)await navigator.share({title:'Snow Global',text:'Посмотри публикацию в Snow Global',url});else{await navigator.clipboard.writeText(url);alert('Ссылка скопирована')}}catch{}}
 });
 $id('sgFeedItems').addEventListener('submit',async e=>{
  const form=e.target.closest('[data-comment]');if(!form)return;e.preventDefault();
  const input=form.querySelector('input'),body=input.value.trim();if(!body)return;
  const {error}=await sb.from('feed_post_comments').insert({post_id:Number(form.dataset.comment),user_id:sbUser.id,body});
  if(error)alert('Комментарий не отправлен: '+error.message);
  else{
   const commentsBox=form.parentElement;
   const row=document.createElement('div');row.className='sg-feed-comment';
   const author=document.createElement('b');author.textContent=profile?.name||'Вы';
   row.append(author,document.createTextNode(body));
   commentsBox.insertBefore(row,form);input.value='';
  }
 });
})();


;

/* sg-global-profile-ui-v3 */

(()=>{
 const byId=id=>document.getElementById(id);
 const icons={
  menu:'<svg class="sg-ui-icon" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  settings:'<svg class="sg-ui-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.8 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.8-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.8-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.8 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z"/></svg>',
  plus:'<svg class="sg-ui-icon" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  attach:'<svg class="sg-ui-icon" viewBox="0 0 24 24"><path d="m8 12.5 7.2-7.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a6 6 0 0 1-8.5-8.5l9-9"/></svg>',
  send:'<svg viewBox="0 0 24 24"><path d="m4 4 17 8-17 8 3-8-3-8Z"/><path d="M7 12h14"/></svg>',
  bell:'<svg class="sg-ui-icon" viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>',
  info:'<svg class="sg-ui-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>'
 };
 const iconButton=(id,html,label)=>{
  const el=byId(id);if(!el)return;
  el.innerHTML=html;el.setAttribute('aria-label',label);el.title=label;
 };
 iconButton('menuBtn',icons.menu,'Меню');
 iconButton('sgSettingsBtn',icons.settings,'Настройки');
 iconButton('newBtn',icons.plus,'Новый чат');
 iconButton('attachBtn',icons.attach,'Прикрепить файл');
 const send=byId('composer')?.querySelector('.send');if(send)send.innerHTML=icons.send;
 const notify=byId('sgNotifyBtn');if(notify)notify.innerHTML=icons.bell;
 byId('messages')?.addEventListener('click',e=>{
  if(e.target.closest('#globalLoginInline'))byId('authModal')?.classList.add('show');
 });
 // Replace changing context glyphs without touching user messages or profile content.
 const context=byId('profileBtn');
 if(context){
  const paintContext=()=>{
   if(context.querySelector('svg'))return;
   const value=(context.textContent||'').trim();
   if(value==='⚙'){context.innerHTML=icons.settings;context.setAttribute('aria-label','Настройки группы')}
   else if(value==='ⓘ'){context.innerHTML=icons.info;context.setAttribute('aria-label','Информация')}
  };
  new MutationObserver(paintContext).observe(context,{childList:true,characterData:true,subtree:true});
  paintContext();
 }
 // Replace quick-menu emoji labels with matching SVGs after that menu is created.
 const quickIcons={
  profile:'<svg class="sg-ui-icon" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>',
  friends:'<svg class="sg-ui-icon" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3.5 19v-1.2A4.8 4.8 0 0 1 8.3 13h1.4a4.8 4.8 0 0 1 4.8 4.8V19M16 5.3a3 3 0 0 1 0 5.8M17 13.4a4.3 4.3 0 0 1 3.5 4.3V19"/></svg>',
  groups:'<svg class="sg-ui-icon" viewBox="0 0 24 24"><path d="M4 5h16v12H9l-5 3V5Z"/><path d="M8 9h8M8 13h5"/></svg>',
  settings:icons.settings,
  global:icons.info
 };
 const replaceQuick=()=>{
  document.querySelectorAll('#sgQuickMenu [data-action]').forEach(btn=>{
   if(btn.dataset.svgReady)return;
   const action=btn.dataset.action;const label=btn.textContent.replace(/^[^ ]+\s*/,'').trim();
   btn.innerHTML=quickIcons[action]+'<span>'+label+'</span>';btn.dataset.svgReady='1';
   btn.style.display='flex';btn.style.alignItems='center';btn.style.gap='11px';
  });
 };
 new MutationObserver(replaceQuick).observe(document.body,{childList:true,subtree:true});
})();

;(()=>{const addLabels=()=>{document.querySelectorAll('img:not([alt])').forEach(i=>i.alt='');document.querySelectorAll('button:not([aria-label])').forEach(b=>{const t=(b.title||b.innerText||'').trim().replace(/\s+/g,' ');if(t)b.setAttribute('aria-label',t.slice(0,100));});};addLabels();document.addEventListener('visibilitychange',()=>document.body.classList.toggle('snow-paused',document.hidden));if(document.hidden)document.body.classList.add('snow-paused');})();

/* SNOW MESSENGER: private-chat presence indicator */
(()=>{
 const presenceStyle=document.createElement('style');
 presenceStyle.textContent=".chat-presence{display:inline-flex;align-items:center;gap:5px;margin-left:7px;font-size:10px;font-weight:500;color:var(--muted);white-space:nowrap;vertical-align:middle}.chat-presence-dot{width:7px;height:7px;border-radius:50%;background:#7d8998;display:inline-block;flex:none}.chat-presence.online{color:#55c995}.chat-presence.online .chat-presence-dot{background:#55d69a;box-shadow:0 0 0 3px #55d69a20}#headStatus.presence-online{color:#55c995}#headStatus.presence-offline{color:var(--muted)}";
 document.head.append(presenceStyle);
 const presenceCache=new Map();
 let requestNo=0;
 const relativeLastSeen=value=>{
  if(!value)return 'был(а) недавно';
  const date=new Date(value),age=Date.now()-date.getTime();
  if(!Number.isFinite(date.getTime())||age<0)return 'был(а) недавно';
  if(age<60000)return 'был(а) только что';
  if(age<3600000)return 'был(а) '+Math.floor(age/60000)+' мин. назад';
  if(age<86400000)return 'был(а) '+Math.floor(age/3600000)+' ч. назад';
  return 'был(а) '+date.toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
 };
 const getPresenceLabel=row=>{
  if(!row)return {online:false,label:'был(а) недавно'};
  const seen=row.last_seen?new Date(row.last_seen).getTime():0;
  const online=row.show_online!==false&&seen>0&&Date.now()-seen<120000;
  return {online,label:row.show_online===false?'был(а) недавно':relativeLastSeen(row.last_seen)};
 };
 const paintPresence=()=>{
  document.querySelectorAll('#chatlist .chatrow').forEach(row=>{
   const id=row.dataset.chatId||'';
   if(!id.startsWith('dm-'))return;
   const name=row.querySelector('.chatname');
   if(!name)return;
   let badge=row.querySelector('.chat-presence');
   if(!badge){badge=document.createElement('span');badge.className='chat-presence';name.after(badge)}
   const p=getPresenceLabel(presenceCache.get(id.slice(3)));
   badge.classList.toggle('online',p.online);
   badge.innerHTML='<i class="chat-presence-dot"></i><span></span>';
   badge.querySelector('span').textContent=p.online?'онлайн':p.label;
  });
  const activeId=String(active||'');
  if(activeId.startsWith('dm-')){
   const p=getPresenceLabel(presenceCache.get(activeId.slice(3)));
   const status=document.getElementById('headStatus');
   if(status){status.textContent=p.online?'в сети':p.label;status.classList.toggle('presence-online',p.online);status.classList.toggle('presence-offline',!p.online)}
  }
 };
 const refreshPresence=async()=>{
  if(typeof sb==='undefined'||!sb||typeof sbUser==='undefined'||!sbUser)return;
  const peers=[...new Set(chats.filter(c=>String(c.id).startsWith('dm-')).map(c=>String(c.id).slice(3)).filter(Boolean))];
  if(!peers.length)return;
  const ticket=++requestNo;
  try{
   const {data,error}=await sb.from('user_profiles').select('id,show_online,last_seen').in('id',peers);
   if(error){console.warn('Не удалось обновить статус собеседников:',error.message);return}
   if(ticket!==requestNo)return;
   (data||[]).forEach(row=>presenceCache.set(String(row.id),row));
   paintPresence();
  }catch(error){console.warn('Ошибка статусов онлайн:',error)}
 };
 const baseRenderList=renderList;
 renderList=function(){baseRenderList();requestAnimationFrame(paintPresence);refreshPresence()};
 const baseSelectChat=selectChat;
 selectChat=function(id){baseSelectChat(id);paintPresence();if(String(id).startsWith('dm-'))refreshPresence()};
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPresence()});
 setInterval(()=>{refreshPresence();paintPresence()},45000);
 refreshPresence();
})();
