/* Реальная вкладка участников. Discord snowflake никогда не преобразуется в Number. */
(() => {
 const get=id=>document.getElementById(id);
 const fields=['game1','game2','game3','squad','style'];
 const storageKey='apes-member-pending-v1';
 let roles=[],loaded=false,loading=false,busy=false,pending=null,finished=false;
 function message(text,ok=false){get('member-notice').textContent=text;get('member-notice').className=ok?'success':'error';}
 function persist(){try{if(pending)sessionStorage.setItem(storageKey,JSON.stringify(pending));else sessionStorage.removeItem(storageKey);}catch{/* Форма работает и при запрещённом хранилище. */}}
 function setLocked(locked){get('member-fields').disabled=locked;get('member-reload').disabled=busy;get('member-new').hidden=!pending&&!finished;get('member-new').disabled=busy;}
 function profile(){return Object.fromEntries(fields.map(key=>[key,get('member-'+key).value]));}
 function chosenRoles(){return [...get('member-roles').querySelectorAll('input:checked')].map(input=>input.value);}
 function preview(){
  const nickname=get('member-nick').value.trim();
  const uid=get('member-id').value.trim();
  get('member-preview-name').textContent=nickname||'Игровой ник';
  get('member-preview-id').textContent=uid?'Discord · '+uid:'Discord ID ещё не указан';
  get('member-avatar').textContent=Array.from(nickname)[0]?.toUpperCase()||'A';
  const ids=chosenRoles();
  get('member-role-summary').textContent=ids.length?'Выбрано ролей: '+ids.length:'Без выдачи ролей';
  for(const target of ['member-role-chips','member-preview-roles']){
   get(target).replaceChildren();
   for(const id of ids){const chip=document.createElement('span');chip.className='member-chip';chip.textContent=roles.find(r=>r.id===id)?.name||id;get(target).append(chip);}
  }
  get('member-preview-squad').textContent=get('member-squad').value||'Не указан';
  get('member-preview-style').textContent=get('member-style').value||'Не указан';
  const row=document.createElement('tr');
  for(const value of [nickname,...fields.map(key=>get('member-'+key).value),uid]){const cell=document.createElement('td');cell.textContent=value||'—';row.append(cell);}
  get('member-draft').replaceChildren(row);
 }
 async function catalog(){
  if(busy||loading)return;loading=true;
  const before=profile(),selected=chosenRoles();loaded=false;get('member-submit').disabled=true;get('member-reload').disabled=true;
  try{
   const data=await api('/api/members/catalog');roles=data.roles;
   get('guild').textContent=data.guild;
   get('member-roles').replaceChildren();
   for(const role of roles){
    const label=document.createElement('label');label.className='role';label.dataset.name=role.name.toLocaleLowerCase();
    const input=document.createElement('input');input.type='checkbox';input.value=role.id;input.disabled=!role.can_assign;
    input.checked=(pending?pending.role_ids:selected).includes(role.id);
    const name=document.createElement('span');name.textContent=role.name+(role.can_assign?'':' · '+role.reason);
    label.append(input,name);get('member-roles').append(label);
   }
   if(!roles.length)get('member-roles').textContent='На сервере нет дополнительных ролей.';
   for(const key of fields){
    const select=get('member-'+key);select.replaceChildren(new Option('Не указано',''));
    for(const value of data.profile_options[key]||[])if(value)select.add(new Option(value,value));
    const value=pending?pending.profile[key]:before[key];
    if(value&&![...select.options].some(o=>o.value===value))select.add(new Option(value,value));
    select.value=value||'';
   }
   loaded=true;message(pending?'Есть незавершённый запрос. Нажмите «Повторить запрос» — дубль строки не создастся.':'');
  }catch(error){message(error.message);}
  finally{loading=false;get('member-submit').disabled=!loaded||finished;get('member-reload').disabled=false;setLocked(!!pending||finished);preview();}
 }
 function restore(){
  try{
   const saved=JSON.parse(sessionStorage.getItem(storageKey));
   if(saved&&typeof saved.request_id==='string'&&typeof saved.discord_id==='string'&&typeof saved.nickname==='string'&&Array.isArray(saved.role_ids)&&saved.profile){
    pending=saved;get('member-id').value=saved.discord_id;get('member-nick').value=saved.nickname;get('member-submit').textContent='Повторить запрос';
   }
  }catch{/* Старая/повреждённая запись не мешает загрузке страницы. */}
 }
 function switchPage(member){
  get('events-page').hidden=member;get('members-page').hidden=!member;
  for(const [name,active] of [['events',!member],['members',member]]){const tab=get('tab-'+name);tab.classList.toggle('active',active);if(active)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');}
  if(member&&!loaded)catalog();
 }
 get('tab-events').addEventListener('click',()=>{location.hash='events';switchPage(false);});
 get('tab-members').addEventListener('click',()=>{location.hash='members';switchPage(true);});
 window.addEventListener('hashchange',()=>switchPage(location.hash==='#members'));
 get('member-form').addEventListener('input',preview);
 get('member-role-search').addEventListener('input',event=>{const q=event.target.value.toLocaleLowerCase();get('member-roles').querySelectorAll('.role').forEach(row=>row.hidden=!row.dataset.name.includes(q));});
 get('member-reload').addEventListener('click',catalog);
 get('member-new').addEventListener('click',()=>{
  if(pending&&!confirm('Предыдущий запрос мог уже записаться в Data. Лучше сначала повторить его и завершить выдачу ролей. Открыть новую анкету?'))return;
  pending=null;finished=false;persist();get('member-form').reset();setLocked(false);get('member-submit').disabled=!loaded;get('member-submit').textContent='Добавить участника';message('');preview();
 });
 get('member-form').addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!loaded||finished)return;
  if(!pending){
   const uid=get('member-id').value.trim(),nickname=get('member-nick').value.trim();
   if(!/^[0-9]{17,20}$/.test(uid)){message('Укажите Discord ID: от 17 до 20 цифр.');get('member-id').focus();return;}
   if(!nickname){message('Укажите игровой ник.');get('member-nick').focus();return;}
   const ids=chosenRoles();if(ids.length>50){message('Выберите не больше 50 ролей.');return;}
   pending={request_id:crypto.randomUUID(),discord_id:uid,nickname,role_ids:ids,profile:profile()};persist();
  }
  busy=true;setLocked(true);get('member-submit').disabled=true;get('member-submit').textContent='Добавляем…';message('');
  try{
   const result=await api('/api/members',{method:'POST',body:JSON.stringify(pending)});
   if(result.state==='complete'){finished=true;pending=null;persist();message(result.message,true);get('member-submit').textContent='Участник добавлен';}
   else{message(result.message);get('member-submit').textContent='Повторить выдачу ролей';}
  }catch(error){message(error.message+' Можно повторить тот же запрос или открыть новую анкету для исправления данных.');get('member-submit').textContent='Повторить запрос';}
  finally{busy=false;setLocked(!!pending||finished);get('member-submit').disabled=finished;}
 });
 restore();preview();switchPage(location.hash==='#members');
})();
