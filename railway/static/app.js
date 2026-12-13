const $ = id => document.getElementById(id);
let ready=false, busy=false, pending=null, forums=[], deletionPoll=null;
async function api(path, options={}) {
 const response=await fetch(path,{...options,headers:{'Content-Type':'application/json','X-Panel-Request':'1',...(options.headers||{})}});
 if(response.status===401) throw new Error('Нет доступа. Обновите страницу и войдите снова.');
 let result; try {result=await response.json();}catch{throw new Error('Сервер вернул неожиданный ответ.');}
 if(!response.ok) throw new Error(result.error||'Не удалось выполнить запрос');
 return result;
}
function notice(text,ok=false){$('notice').textContent=text;$('notice').className=ok?'success':'error';}
function preview(){
 $('preview-title').textContent=$('title').value||'Название события';
 $('preview-text').textContent=$('text').value||'Описание события';
 const date=$('starts').value?new Date($('starts').value+':00+03:00'):null;
 $('preview-date').textContent=date&&!Number.isNaN(date.getTime())?new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'}).format(date)+' МСК':'Выберите дату и время · МСК';
 $('counter').textContent=$('text').value.length+' / 3000';
 const chosen=[...document.querySelectorAll('#roles input:checked')];
 const n=chosen.length;
 $('preview-roles').replaceChildren();
 for(const input of chosen.slice(0,4)){
  const chip=document.createElement('span');chip.className='role-chip';chip.textContent=input.parentElement.querySelector('span').textContent;
  $('preview-roles').append(chip);
 }
 if(n>4){const more=document.createElement('span');more.className='role-chip';more.textContent='Ещё '+(n-4);$('preview-roles').append(more);}
 $('role-summary').textContent=n?'Выбрано ролей: '+n:'Выбрать роли';
}
function setEditor(open){
 $('event-editor').hidden=!open;$('new-event').setAttribute('aria-expanded',String(open));
 if(open){$('event-editor').scrollIntoView({block:'start'});$('channel').focus();}
 else $('new-event').focus();
}
$('new-event').addEventListener('click',()=>setEditor($('event-editor').hidden));
$('close-editor').addEventListener('click',()=>setEditor(false));
function filterEvents(){
 const q=$('event-search').value.trim().toLocaleLowerCase();let visible=0;
 document.querySelectorAll('#events .event').forEach(row=>{row.hidden=!row.dataset.search.includes(q);if(!row.hidden)visible++;});
 const empty=$('search-empty');if(empty)empty.hidden=visible>0||!q;
}
$('event-search').addEventListener('input',filterEvents);
async function history(){
 try{
  const data=await api('/api/events');
  if(data.events.some(event=>event.state==='deleting')&&!deletionPoll){deletionPoll=setInterval(()=>{if(!busy&&!document.querySelector('.rename-form:not([hidden])'))history();},5000);}
  else if(!data.events.some(event=>event.state==='deleting')&&deletionPoll){clearInterval(deletionPoll);deletionPoll=null;}
  $('events').replaceChildren();$('event-count').textContent=data.events.length;
  if(!data.events.length){
   const empty=document.createElement('div');empty.className='empty-list';
   const text=document.createElement('p');text.textContent='Событий пока нет.';
   const create=document.createElement('button');create.type='button';create.className='secondary';create.textContent='Создать первое событие';create.addEventListener('click',()=>setEditor(true));
   empty.append(text,create);$('events').append(empty);return;
  }
  for(const event of data.events){
   const row=document.createElement('article');row.className='event';row.dataset.search=(event.title+' '+event.channel_name).toLocaleLowerCase();
   const date=new Date(event.starts_at*1000),dateCell=document.createElement('div');dateCell.className='event-date';
   const day=document.createElement('span');day.textContent=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:'2-digit',timeZone:'Europe/Moscow'}).format(date);
   const time=document.createElement('time');time.dateTime=date.toISOString();time.textContent=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'}).format(date);time.title=new Intl.DateTimeFormat('ru-RU',{dateStyle:'full',timeStyle:'short',timeZone:'Europe/Moscow'}).format(date)+' МСК';dateCell.append(day,time);
   const main=document.createElement('div');main.className='event-main';
   const title=document.createElement(event.url?'a':'strong');title.textContent=event.title;
   if(event.url){title.href=event.url;title.target='_blank';title.rel='noopener noreferrer';}
   const forum=document.createElement('p');forum.textContent='#'+event.channel_name;main.append(title,forum);
   if(event.title_sync_pending){const pending=document.createElement('p');pending.textContent='Название сохранено, Discord обновляется';main.append(pending);}
   if(event.tactics){
    const info=document.createElement('p');
    if(event.tactics.channel_url){const link=document.createElement('a');link.href=event.tactics.channel_url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Тактики';info.append(link,document.createTextNode(' · '+event.tactics.role_name));}
    else info.textContent=event.tactics.state==='deleted'?'Тактики удалены':'Канал тактик готовится';
    main.append(info);
    if(event.tactics.delete_at&&event.tactics.state!=='deleted'){const until=document.createElement('p');until.textContent='Удаление: '+new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(event.tactics.delete_at*1000))+' МСК';main.append(until);}
    if(event.tactics.error){const error=document.createElement('p');error.textContent=event.tactics.error;error.className='error';main.append(error);}
   }
   const votes=document.createElement('div');votes.className='event-counts';votes.setAttribute('aria-label','Ответы участников');
   for(const [key,label] of [['yes','Иду'],['no','Не иду'],['maybe','Возможно']]){const name=document.createElement('span');name.textContent=label;const count=document.createElement('b');count.textContent=event.votes[key];votes.append(name,count);}
   const state=document.createElement('span');state.className='event-state';
   if(event.state==='cancelled'){state.textContent='Отменено';state.classList.add('cancelled');}
   else if(event.state==='deleting'){state.textContent='Удаляется';state.classList.add('started');}
   else if(event.state!=='published'){state.textContent='Проверить отправку';state.classList.add('cancelled');}
   else if(event.starts_at*1000<=Date.now()){state.textContent='Запись закрыта';state.classList.add('started');}
   else state.textContent='Запись открыта';
   const actions=document.createElement('div');actions.className='event-actions';
   if(event.state==='published'||event.state==='cancelled'){
    const edit=document.createElement('button');edit.type='button';edit.className='secondary rename-toggle';edit.textContent='Изменить';edit.setAttribute('aria-label','Изменить название: '+event.title);
    const form=document.createElement('form');form.className='rename-form';form.hidden=true;
    const label=document.createElement('label');label.textContent='Новое название';
    const input=document.createElement('input');input.value=event.title;input.maxLength=100;input.required=true;input.setAttribute('aria-label','Новое название события');label.append(input);
    const controls=document.createElement('div');controls.className='rename-actions';
    const save=document.createElement('button');save.type='submit';save.className='secondary';save.textContent='Сохранить';
    const back=document.createElement('button');back.type='button';back.className='secondary';back.textContent='Закрыть';controls.append(save,back);form.append(label,controls);
    edit.addEventListener('click',()=>{form.hidden=!form.hidden;if(!form.hidden){input.focus();input.select();}});
    back.addEventListener('click',()=>{form.hidden=true;input.value=event.title;});
    form.addEventListener('submit',async e=>{
     e.preventDefault();const title=input.value.trim();if(!title){notice('Введите название события.');return;}
     save.disabled=true;back.disabled=true;input.disabled=true;
     try{
      const result=await api('/api/events/'+encodeURIComponent(event.id)+'/rename',{method:'POST',body:JSON.stringify({title})});
      notice(result.title_sync_pending?'Название сохранено. Discord обновится автоматически.':'Название изменено. Лист обновится при синхронизации.',true);await history();
     }catch(error){notice(error.message);save.disabled=false;back.disabled=false;input.disabled=false;}
    });actions.append(edit);main.append(form);
   }
   if(event.state==='published'){
    const cancel=document.createElement('button');cancel.type='button';cancel.className='cancel-event';cancel.textContent='Отменить';cancel.setAttribute('aria-label','Отменить событие: '+event.title);
    cancel.addEventListener('click',async()=>{
     if(!confirm('Отменить событие «'+event.title+'»? Запись закроется, связанные лист и канал тактик будут удалены по сроку хранения.'))return;
     cancel.disabled=true;
     try{await api('/api/events/'+encodeURIComponent(event.id)+'/cancel',{method:'POST',body:'{}'});notice('Событие отменено.',true);await history();}
     catch(error){notice(error.message);cancel.disabled=false;}
    });actions.append(cancel);
   }
   if(event.state==='deleting'&&event.deletion?.last_error){const error=document.createElement('p');error.className='error';error.textContent=event.deletion.last_error;main.append(error);}
   if(['published','cancelled','deleting'].includes(event.state)){
    const remove=document.createElement('button');remove.type='button';remove.className='delete-event';remove.textContent=event.state==='deleting'?'Удаляется…':'Удалить';remove.disabled=event.state==='deleting';remove.setAttribute('aria-label','Удалить событие: '+event.title);
    remove.addEventListener('click',async()=>{
     if(!confirm('Удалить событие «'+event.title+'»?\n\nБудут сразу удалены пост в Discord со всеми сообщениями, канал тактик, отдельная роль и лист события в таблице. Восстановить их через панель нельзя.'))return;
     remove.disabled=true;
     try{
      await api('/api/events/'+encodeURIComponent(event.id)+'/delete',{method:'POST',body:JSON.stringify({confirmed:true})});
      notice('Удаление запущено. Пост, тактики, роль и лист удаляются; при сбое бот повторит попытку.',true);await history();
     }catch(error){notice(error.message);remove.disabled=false;}
    });actions.append(remove);
   }
   row.append(dateCell,main,votes,state,actions);$('events').append(row);
  }
  const empty=document.createElement('div');empty.id='search-empty';empty.hidden=true;empty.textContent='По этому запросу событий нет.';$('events').append(empty);filterEvents();
 }catch(error){$('events').textContent=error.message;}
}
async function load(){
 try{
 const data=await api('/api/catalog');$('guild').textContent=data.guild;
 forums=data.channels;
 $('tactics-category').replaceChildren(new Option('Рядом с выбранным форумом',''));
 for(const category of data.tactics_categories||[])$('tactics-category').add(new Option(category.name,category.id));
 $('channel').replaceChildren(new Option('Выберите форум',''));
 for(const channel of data.channels)$('channel').add(new Option((channel.category?channel.category+' / ':'')+'#'+channel.name,channel.id));
 $('channel').disabled=false;$('roles').replaceChildren();
 for(const role of data.roles){
  const label=document.createElement('label');label.className='role';label.dataset.name=role.name.toLocaleLowerCase();
  const input=document.createElement('input');input.type='checkbox';input.value=role.id;input.disabled=!role.can_mention;
  const name=document.createElement('span');name.textContent='@'+role.name+(role.can_mention?'':' · нет прав на упоминание');
  label.append(input,name);$('roles').append(label);
 }
 if(!data.roles.length)$('roles').textContent='На сервере нет доступных ролей.';
 ready=true;$('submit').disabled=false;
 if(!data.channels.length)notice('Нет доступных форумов. Проверьте права бота на создание постов, сообщения в постах и встраивание ссылок.');
 }catch(error){notice(error.message);$('guild').textContent='Нет связи с ботом';}
 await history();
}
function updateTactics(){
 const enabled=$('tactics-enabled').checked;
 $('tactics-fields').hidden=!enabled;$('tactics-role').required=enabled;
 $('tactics-role').disabled=!enabled;$('tactics-category').disabled=!enabled;
}
$('tactics-enabled').addEventListener('change',updateTactics);
updateTactics();
function updateTags(){
 const forum=forums.find(f=>f.id===$('channel').value);
 $('tag').replaceChildren(new Option(forum?.requires_tag?'Выберите тег':'Без тега',''));
 for(const tag of forum?.tags||[])$('tag').add(new Option(tag.name,tag.id));
 $('tag-label').hidden=!(forum?.tags?.length||forum?.requires_tag);
 $('tag').required=!!forum?.requires_tag;
}
$('channel').addEventListener('change',updateTags);
$('role-search').addEventListener('input',()=>{const q=$('role-search').value.toLocaleLowerCase();document.querySelectorAll('#roles .role').forEach(r=>r.hidden=!r.dataset.name.includes(q));});
$('event-form').addEventListener('input',preview);
$('event-form').addEventListener('submit',async event=>{
 event.preventDefault();if(!ready||busy)return;
 const body={title:$('title').value.trim(),text:$('text').value.trim(),starts_at:$('starts').value+':00+03:00',channel_id:$('channel').value,tag_id:$('tag').value,role_ids:[...document.querySelectorAll('#roles input:checked')].map(r=>r.value)};
 body.tactics={enabled:$('tactics-enabled').checked,role_name:$('tactics-role').value.trim(),category_id:$('tactics-category').value};
 if(body.role_ids.length>50){notice('Выберите не больше 50 ролей.');return;}
 const fingerprint=JSON.stringify(body);
 if(!pending||pending.fingerprint!==fingerprint)pending={fingerprint,id:crypto.randomUUID()};
 body.request_id=pending.id;busy=true;$('submit').disabled=true;$('submit').textContent='Публикуем…';notice('');
 try{
  const result=await api('/api/events',{method:'POST',body:JSON.stringify(body)});
  notice('Событие опубликовано. Участники могут записываться в Discord.'+(result.tactics?(result.tactics.state==='ready'?' Закрытый канал тактик создан.':' Канал тактик готовится, бот повторит создание автоматически.'):''),true);
  $('event-form').reset();setEditor(false);pending=null;updateTags();updateTactics();preview();await history();
 }catch(error){notice(error.message);}
 finally{busy=false;$('submit').disabled=false;$('submit').textContent='Опубликовать событие';}
});
$('refresh').addEventListener('click',async()=>{if(!ready)await load();else await history();});
load();
