import load from "ffish-es6";
import {readFileSync} from "node:fs";
import {freshOnline,applyOnline,setupOnlineEngine} from "../src/lib/onlineVariants";
let ffPromise:Promise<Awaited<ReturnType<typeof load>>>|null=null;
function native(){return ffPromise ||= load({wasmBinary:readFileSync("node_modules/ffish-es6/ffish.wasm")}).then(ff=>{setupOnlineEngine(ff);return ff;});}
import {test,expect, type Page} from '@playwright/test';
import {Chess} from 'chess.js';
const uid='11111111-1111-4111-8111-111111111111',peer='22222222-2222-4222-8222-222222222222',roomId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
async function savedSection(page:Page, section:string) {
  return page.evaluate(([id,key])=>new Promise<any>((resolve,reject)=>{
    const req=indexedDB.open("matein4-accounts");
    req.onupgradeneeded=()=>req.transaction?.abort();
    req.onerror=()=>resolve(undefined);
    req.onsuccess=()=>{
      const db=req.result;
      if (!db.objectStoreNames.contains('sections')) {db.close();resolve(undefined);return;}
      const row=db.transaction('sections').objectStore('sections').get([id,key]);
      row.onsuccess=()=>{ db.close();resolve(row.result?.data?.value); };
      row.onerror=()=>reject(row.error);
    };
  }),[uid,section]);
}
async function connected(page:Page,signedIn=true,playerId=uid){
 const backups:Record<string,{revision:number;data:{value:any}}>={};
 const c=new Chess(),initial=c.fen();const room:any={id:roomId,name:'Live room',mode:'standard',variant:'chess',state:{fen:initial,positions:[initial],moves:[],notation:[],result:'*'},members:[{id:uid,team:'w'},{id:peer,team:'b'}],queue:[],settings:{bot:false},status:'playing',revision:0,marks:[],deadline:null};
 const requests:URL[]=[],joins:any[]=[],sockets:any[]=[],actions:any[]=[];
 await page.addInitScript(({uid,signedIn})=>{if(!signedIn)return;const payload=btoa(JSON.stringify({sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600}));localStorage.setItem('sb-abcdefghijklmnopqrst-auth-token',JSON.stringify({access_token:`e30.${payload}.test`,refresh_token:'refresh',expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user:{id:uid,email:'player@example.test',app_metadata:{provider:'email'},user_metadata:{},aud:'authenticated',created_at:new Date().toISOString()}}));},{uid:playerId,signedIn});
 await page.route('https://abcdefghijklmnopqrst.supabase.co/**',async route=>{
  const url=new URL(route.request().url());requests.push(url);let data:any=[];
  if(url.pathname.endsWith('/settings'))data={mailer_autoconfirm:false,external:{google:true,github:false,email:true}};
  else if(url.pathname.endsWith('/user'))data={id:uid,email:'player@example.test'};
  else if(url.pathname.includes('/rpc/is_chat_moderator'))data=false;
  else if(url.pathname.endsWith('/rpc/navigation_visibility'))data={detective:false};
  else if(url.pathname.endsWith('/rpc/read_account_backups'))data=backups;
  else if(url.pathname.endsWith('/rpc/save_account_backup')){
    const {p_owner,p_section,p_revision,p_data}=route.request().postDataJSON();
    expect(p_owner).toBe(playerId);
    data=0;
    if((backups[p_section]?.revision??0)===p_revision){
      data=p_revision+1;
      backups[p_section]={revision:data,data:p_data};
    }
  }
  else if(url.pathname.includes('/rpc/'))data=0;
  else if(url.pathname.endsWith('/functions/v1/chess')){const body=route.request().postDataJSON();actions.push(body);if(body.action==='move' && room.variant!=='chess'){room.state=applyOnline(await native(),room.variant,room.state,body.move);room.revision++;}else if(body.action==='move'){const move=c.move(body.move);room.state={...room.state,fen:c.fen(),moves:[...room.state.moves,body.move],notation:[...room.state.notation,move.san],positions:[...room.state.positions,c.fen()]};room.revision++;}data=room;}
  else if(url.pathname.endsWith('/profiles')){const ids=url.searchParams.get('id')||'';const people=[{id:uid,username:'Player',avatar:'',bio:'',country:'US'},{id:peer,username:'Opponent',avatar:'',country:'CA'}].filter(p=>!ids||ids.includes(p.id));data=route.request().headers().accept?.includes('vnd.pgrst.object')?people[0]:people;}
  else if(url.pathname.endsWith('/room_lobby'))data=[{id:roomId,name:room.name,mode:room.mode,variant:room.variant,status:room.status,member_count:room.members.length,time_control:room.settings.timeControlSeconds||180,increment_seconds:room.settings.incrementSeconds||0}];
  else if(url.pathname.endsWith('/rooms'))data=url.searchParams.has('id')?room:[room];
  else if(url.pathname.endsWith('/messages'))data=[{id:1,user_id:peer,body:'Initial message',created_at:new Date().toISOString()}];
  await route.fulfill({json:data});
 });
 await page.routeWebSocket('wss://abcdefghijklmnopqrst.supabase.co/**',ws=>{
  sockets.push(ws);ws.onMessage(raw=>{const frame=JSON.parse(String(raw)),[joinRef,ref,topic,event,payload]=frame;
   if(event==='phx_join'){joins.push({topic,payload,ws});const postgres_changes=(payload.config.postgres_changes||[]).map((p:any,i:number)=>({...p,id:i+1}));ws.send(JSON.stringify([joinRef,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes}}]));}
   else if(event==='heartbeat')ws.send(JSON.stringify([joinRef,ref,topic,'phx_reply',{status:'ok',response:{}}]));
  });
 });
 function emit(table:string,next:any,type='UPDATE'){const join=joins.find(j=>j.payload.config.postgres_changes.some((p:any)=>p.table===table));if(!join)throw Error('No '+table+' subscription');join.ws.send(JSON.stringify([null,null,join.topic,'postgres_changes',{ids:[1],data:{schema:'public',table,commit_timestamp:new Date().toISOString(),type,columns:[],record:next,old_record:{id:next.id},errors:null}}]));}
 function broadcast(next:any){const join=joins.find(j=>j.topic==='realtime:room:'+roomId);if(!join)throw Error('No private game channel');join.ws.send(JSON.stringify([null,null,join.topic,'broadcast',{type:'broadcast',event:'state',payload:next}]));}
 return {backups,requests,joins,sockets,room,emit,c,actions,broadcast};
}
test('lobby stays light and live games subscribe only to their room without reloading room lists',async({page})=>{
 const env=await connected(page);await page.goto('/#play');await page.getByRole('button',{name:'Online',exact:true}).click();expect(env.sockets).toHaveLength(0);await expect(page.getByText('Room name',{exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Start',exact:true}).click();const lobby=env.requests.find(u=>u.pathname.endsWith('/room_lobby'))!;expect(lobby.searchParams.get('select')).not.toContain('state');
 await expect(page.locator('.chess-layout .board').first()).toBeVisible();await expect.poll(()=>env.joins.length).toBe(1);expect(env.joins[0].payload.config.postgres_changes[0].filter).toBe('id=eq.'+roomId);await page.waitForTimeout(100);const reads=env.requests.filter(u=>u.pathname.endsWith('/rooms')).length;await page.getByRole('button',{name:'e2, white pawn',exact:true}).click();await page.getByRole('button',{name:'e4, empty',exact:true}).click();await expect(page.getByRole('button',{name:'e4, white pawn',exact:true})).toBeVisible();expect(env.requests.filter(u=>u.pathname.endsWith('/rooms')).length).toBe(reads);env.c.move('e5');env.emit('rooms',{...env.room,revision:2,state:{...env.room.state,fen:env.c.fen(),moves:['e2e4','e7e5'],notation:['e4','e5'],positions:[...env.room.state.positions,env.c.fen()]}});await expect(page.getByRole('button',{name:'e5, black pawn',exact:true})).toBeVisible();env.emit('rooms',{...env.room,revision:1});await expect(page.getByRole('button',{name:'e5, black pawn',exact:true})).toBeVisible();expect(env.requests.filter(u=>u.pathname.endsWith('/rooms')).length).toBe(reads);
});
test('chat applies incoming messages without reloading history or all user profiles',async({page})=>{
 const env=await connected(page);await page.goto('/');await page.getByRole('button',{name:'Open global chat',exact:true}).click();await expect(page.getByText('Initial message',{exact:true})).toBeVisible();await expect.poll(()=>env.joins.length).toBe(1);await page.waitForTimeout(100);const history=env.requests.filter(u=>u.pathname.endsWith('/messages')).length,profiles=env.requests.filter(u=>u.pathname.endsWith('/profiles')).length;env.emit('messages',{id:2,user_id:peer,body:'One incremental message',created_at:new Date().toISOString()},'INSERT');await expect(page.getByText('One incremental message',{exact:true})).toBeVisible();expect(env.requests.filter(u=>u.pathname.endsWith('/messages')).length).toBe(history);expect(env.requests.filter(u=>u.pathname.endsWith('/profiles')).length).toBe(profiles);expect(env.requests.filter(u=>u.pathname.endsWith('/profiles')).every(u=>u.searchParams.has('id'))).toBe(true);
});
test('account shows only OAuth providers enabled in Supabase',async({page})=>{
 await connected(page);await page.goto('/#profile');await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.locator('.profile-online').getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Continue with Google',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Continue with GitHub',exact:true})).toHaveCount(0);
});

test('Google-only sign-in needs no email signup form or SMTP',async({page})=>{
 await connected(page);await page.route('**/auth/v1/settings',r=>r.fulfill({json:{external:{google:true,github:false,email:false}}}));await page.goto('/#profile');await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.locator('.profile-online').getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Continue with Google',exact:true})).toBeVisible();await expect(page.getByRole('textbox',{name:'Email',exact:true})).toHaveCount(0);await page.route('**/auth/v1/authorize*',r=>r.fulfill({contentType:'text/html',body:'OAuth redirect'}));const request=page.waitForRequest(r=>r.url().includes('/auth/v1/authorize'));await page.getByRole('button',{name:'Continue with Google',exact:true}).click();const url=new URL((await request).url());expect(url.searchParams.get('provider')).toBe('google');expect(url.searchParams.get('code_challenge')).toBeTruthy();
});

test('a message arriving during history loading survives the older snapshot response',async({page})=>{
 const env=await connected(page),waiting:(()=>void)[]=[];
 await page.route('**/rest/v1/messages?*',async route=>{await new Promise<void>(resolve=>waiting.push(resolve));await route.fulfill({json:[{id:1,user_id:peer,body:'Older snapshot',created_at:new Date().toISOString()}]});});
 await page.goto('/');await page.getByRole('button',{name:'Open global chat',exact:true}).click();await expect.poll(()=>waiting.length).toBe(2);env.emit('messages',{id:2,user_id:peer,body:'Arrived while loading',created_at:new Date().toISOString()},'INSERT');await expect(page.getByText('Arrived while loading',{exact:true})).toBeVisible();for(const release of waiting)release();await expect(page.getByText('Older snapshot',{exact:true})).toBeVisible();await expect(page.getByText('Arrived while loading',{exact:true})).toBeVisible();
});

test('Vote Chess keeps its ballot subscriptions stable and ignores old ballot deletion traffic',async({page})=>{
 const env=await connected(page);env.room.mode='vote';env.room.deadline=new Date(Date.now()+86400000).toISOString();await page.goto('/#community/'+roomId);await expect.poll(()=>env.joins.length).toBe(2);const bindings=env.joins.find(j=>j.topic.includes('votes-')).payload.config.postgres_changes;expect(bindings.map((b:any)=>b.event)).toEqual(['INSERT','UPDATE']);env.emit('rooms',{...env.room,revision:1});await page.waitForTimeout(100);expect(env.joins).toHaveLength(2);
});


test('Play online directly joins a waiting standard opponent without a room form',async({page})=>{
 const env=await connected(page);env.room.members=[{id:peer,team:'w'}];env.room.status='waiting';
 await page.goto('/#play');await page.getByRole('button',{name:'Online',exact:true}).click();await page.getByRole('button',{name:'Start',exact:true}).click();
 await expect(page).toHaveURL(/#play\/online(?:\/|%2F)/);expect(env.actions[0]).toMatchObject({action:'join',room:roomId});
 const query=env.requests.find(u=>u.pathname.endsWith('/room_lobby'))!;expect(query.searchParams.get('mode')).toBe('eq.standard');expect(query.searchParams.get('variant')).toBe('eq.chess');
 await expect(page.getByLabel('Room name',{exact:true})).toHaveCount(0);
});

test('Play online starts a waiting game when no opponent is available',async({page})=>{
 const env=await connected(page);await page.route('**/rest/v1/room_lobby?*',r=>r.fulfill({json:[]}));
 await page.goto('/#play');await page.getByRole('button',{name:'Online',exact:true}).click();await page.getByRole('button',{name:'Start',exact:true}).click();
 await expect(page).toHaveURL(/#play\/online(?:\/|%2F)/);expect(env.actions[0]).toMatchObject({action:'create',mode:'standard',variant:'chess',name:'Standard'});
});

test('sidebar Sign in sits above the username and opens the account form',async({page})=>{
 await connected(page);await page.goto('/#profile');await expect(page.locator('.sidebar-sign-in')).toHaveCount(0);await page.getByRole('button',{name:'Sign out',exact:true}).click();
 const action=page.locator('.sidebar-sign-in');await expect(action).toBeVisible();const signIn=(await action.boundingBox())!,profile=(await page.locator('.account-stamp').boundingBox())!;expect(signIn.y+signIn.height).toBeLessThanOrEqual(profile.y);await expect(page.locator('.floating-sign-in')).toHaveCount(0);await action.click();
 await expect(page).toHaveURL(/#signin/);await expect(page.getByRole('heading',{name:'Sign in',level:1})).toBeVisible();await expect(page.getByRole('button',{name:'Create an account',exact:true})).toBeVisible();await page.getByRole('button',{name:'Create an account',exact:true}).click();await expect(page.getByRole('button',{name:'Create account',exact:true})).toBeVisible();
});


test('online Duck requires both a piece move and duck placement',async({page})=>{
 const env=await connected(page),ff=await native();env.room.variant='duck';env.room.state=freshOnline(ff,'duck');
 await page.goto('/#variants/online/'+roomId);const board=page.locator('.chess-layout .board').first();await board.getByRole('button',{name:'e2, white pawn',exact:true}).click();await board.getByRole('button',{name:'e4, empty',exact:true}).click();expect(env.actions).toHaveLength(0);
 await board.getByRole('button',{name:'d5, empty',exact:true}).click();await expect.poll(()=>env.room.state.moves.length).toBe(1);expect(env.actions[0].move).toMatch(/^e2e4,.*d5$/);
 await expect.poll(()=>savedSection(page,'progress').then(s=>s?.lastPlayedVariant)).toMatchObject({id:'duck',online:true});
 await page.goto('/#home');
 await page.locator('.home-links').getByRole('button',{name:'Duck',exact:true}).click();
 await expect(page.getByRole('group',{name:'Online variants'}).getByRole('button',{name:'Duck',exact:true})).toHaveAttribute('aria-pressed','true');
});
test('online Crazyhouse exposes captured pocket pieces and validates drops',async({page})=>{
 const env=await connected(page),ff=await native();env.room.variant='crazyhouse';let state=freshOnline(ff,'crazyhouse');for(const move of ['e2e4','d7d5','e4d5','e7e6'])state=applyOnline(ff,'crazyhouse',state,move);env.room.state=state;
 await page.goto('/#variants/online/'+roomId);await page.getByRole('button',{name:'Drop P',exact:true}).click();await page.getByRole('button',{name:'e3, empty',exact:true}).click();await expect.poll(()=>env.room.state.moves.at(-1)).toBe('P@e3');
});
test('online blindfold text has a move form instead of a visible board',async({page})=>{
 const env=await connected(page),ff=await native();env.room.variant='blindtext';env.room.state=freshOnline(ff,'blindtext');await page.goto('/#variants/online/'+roomId);
 await expect(page.locator('.chess-layout .board')).toHaveCount(0);const input=page.getByLabel('Blindfold move',{exact:true});await input.fill('e4');await input.press('Enter');await expect.poll(()=>env.room.state.moves.at(-1)).toBe('e2e4');await expect(input).toHaveValue('');
});


test('password visibility and forgotten-password requests work without revealing account existence',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await connected(page,false);await page.goto('/#signin');const password=page.getByLabel('Password',{exact:true});await password.fill('Fake-password-123');await expect(password).toHaveAttribute('type','password');await page.getByRole('button',{name:'Show password',exact:true}).click();await expect(password).toHaveAttribute('type','text');await page.getByRole('button',{name:'Hide password',exact:true}).click();await expect(password).toHaveAttribute('type','password');
 let sent:any;await page.route('**/auth/v1/recover*',async r=>{sent=r.request().postDataJSON();await r.fulfill({json:{}});});await page.getByRole('button',{name:'Forgot password?',exact:true}).click();await page.getByLabel('Email',{exact:true}).fill('friend@example.test');await page.getByRole('button',{name:'Send reset link',exact:true}).click();await expect(page.getByRole('status')).toContainText('If this email has an account');expect(sent.email).toBe('friend@example.test');await expect(page.getByLabel('Password',{exact:true})).toHaveCount(0);
});

test('a token-hash email link works in a fresh browser and saves the new password',async({page})=>{
 await connected(page,false);const user={id:uid,email:'player@example.test',aud:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:new Date().toISOString()};const payload=Buffer.from(JSON.stringify({sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');let verification:any,updated:any;
 await page.route('**/auth/v1/verify',async r=>{verification=r.request().postDataJSON();await r.fulfill({json:{access_token:`e30.${payload}.test`,refresh_token:'test-refresh',token_type:'bearer',expires_in:3600,user}});});
 await page.route('**/auth/v1/user',async r=>{if(r.request().method()==='PUT')updated=r.request().postDataJSON();await r.fulfill({json:user});});
 await page.goto('/?token_hash=test-one-time-hash&type=recovery');await expect(page.getByLabel('New password',{exact:true})).toBeVisible();expect(verification).toMatchObject({token_hash:'test-one-time-hash',type:'recovery'});expect(page.url()).not.toContain('token_hash');
 await page.getByLabel('New password',{exact:true}).fill('Fake-new-password-123');await page.getByLabel('Confirm password',{exact:true}).fill('Different-password-123');await page.getByRole('button',{name:'Save password',exact:true}).click();await expect(page.getByRole('alert')).toHaveText('Passwords do not match.');expect(updated).toBeUndefined();
 await page.getByLabel('Confirm password',{exact:true}).fill('Fake-new-password-123');await page.getByRole('button',{name:'Save password',exact:true}).click();await expect(page).toHaveURL(/#profile$/);expect(updated.password).toBe('Fake-new-password-123');expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('Fake-new-password-123');
});

test('an expired recovery link cannot show a password update form',async({page})=>{
 await connected(page,false);await page.route('**/auth/v1/verify',r=>r.fulfill({status:403,json:{code:403,error_code:'otp_expired',msg:'Expired'}}));await page.goto('/?token_hash=expired-hash&type=recovery');await expect(page.getByText('This link is invalid or expired.',{exact:true})).toBeVisible();await expect(page.getByLabel('New password',{exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Request a new link',exact:true}).click();await expect(page.getByRole('button',{name:'Send reset link',exact:true})).toBeVisible();
});

test('only administrators can open the account directory, search and send a reset',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await connected(page);await page.route('**/rest/v1/rpc/is_site_admin',r=>r.fulfill({json:true}));const queries:any[]=[];let sent:any;
 await page.route('**/rest/v1/rpc/admin_accounts',async r=>{const body=r.request().postDataJSON();queries.push(body);await r.fulfill({json:{total:51,users:[{id:peer,username:'player_internalhash',screen_name:body.p_page?'Second player':'Friend',email:'friend@example.test',created_at:'2026-01-01T00:00:00Z',last_sign_in_at:null,email_confirmed_at:'2026-01-01T00:00:00Z',provider:'email'}]}});});
 await page.route('**/auth/v1/recover*',async r=>{sent=r.request().postDataJSON();await r.fulfill({json:{}});});
 await page.goto('/#profile');await page.getByRole('button',{name:'Admin',exact:true}).click();await expect(page.getByText('Friend',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Send password reset to Friend',exact:true}).click();expect(sent.email).toBe('friend@example.test');await expect(page.getByRole('status')).toContainText('The user sets their own password');
 await page.getByRole('button',{name:'Next',exact:true}).click();await expect(page.getByText('Second player',{exact:true})).toBeVisible();expect(queries.at(-1).p_page).toBe(1);await page.getByLabel('Search accounts',{exact:true}).fill('Friend');await page.getByRole('button',{name:'Search',exact:true}).click();await expect.poll(()=>queries.at(-1)).toMatchObject({p_query:'Friend',p_page:0});
 await page.route('**/rest/v1/rpc/is_site_admin',r=>r.fulfill({json:false}));await page.reload();await expect(page.getByText('Administrator access required.',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Admin',exact:true})).toHaveCount(0);await expect(page.getByRole('cell',{name:'friend@example.test',exact:true})).toHaveCount(0);
});

test('public player labels use usernames instead of generated account handles',async({page})=>{
 const env=await connected(page);
 await page.route('**/rest/v1/profiles?*',async r=>{const url=new URL(r.request().url()),filter=url.searchParams.get('id')||'';const people=[{id:uid,username:'player_ownerhash',screen_name:'Knight Owl',bio:'',country:'US',avatar:''},{id:peer,username:'player_peerhash',screen_name:'Fork Master',bio:'',country:'CA',avatar:''}].filter(p=>!filter || filter.includes(p.id));await r.fulfill({json:r.request().headers().accept?.includes('vnd.pgrst.object')?people[0]:people});});
 await page.goto('/#play/online/'+roomId);await expect(page.getByText('Fork Master',{exact:true})).toBeVisible();await expect(page.locator('.sidebar-bottom')).toContainText('Knight Owl');await expect(page.locator('body')).not.toContainText('player_ownerhash');await expect(page.locator('body')).not.toContainText('player_peerhash');
 const opponent = page.locator('.online-player-identity').getByRole('img',{name:'Canada'});
 await opponent.hover();
 await expect(page.getByRole('tooltip')).toHaveText('Canada');
 await page.mouse.move(0,0);
 await expect(page.getByRole('tooltip')).toHaveCount(0);
 const own = page.locator('.online-player-identity').getByRole('img',{name:'United States'});
 await own.focus();
 await expect(page.getByRole('tooltip')).toHaveText('United States');
 await own.press('Escape');
 await expect(page.getByRole('tooltip')).toHaveCount(0);
 await page.getByRole('button',{name:'Open global chat',exact:true}).click();await expect(page.locator('.chat-entry-meta b').first()).toHaveText('Fork Master');
 await page.goto('/#profile');await expect(page.getByLabel('Username',{exact:true})).toHaveValue('Knight Owl');
});

test('admin password hashes are not prefetched and hide on request',async({page})=>{
 await connected(page);await page.route('**/rest/v1/rpc/is_site_admin',r=>r.fulfill({json:true}));await page.route('**/rest/v1/rpc/admin_accounts',r=>r.fulfill({json:{total:1,users:[{id:peer,username:'player_internal',screen_name:'Fork Master',email:'friend@example.test',created_at:null,last_sign_in_at:null,email_confirmed_at:null,provider:'email'}]}}));let reads=0;const hash='$2b$12$test-hash-not-a-real-password';await page.route('**/rest/v1/rpc/admin_password_hash',async r=>{reads++;expect(r.request().postDataJSON()).toEqual({p_user:peer});await r.fulfill({json:hash});});
 await page.goto('/#profile/admin');await expect(page.getByRole('columnheader',{name:'Username',exact:true})).toBeVisible();await expect(page.getByText('Fork Master',{exact:true})).toBeVisible();expect(reads).toBe(0);await expect(page.locator('body')).not.toContainText('player_internal');await page.getByRole('button',{name:'Show password hash for Fork Master',exact:true}).click();await expect(page.locator('.admin-password-hash')).toHaveText(hash);expect(reads).toBe(1);expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain(hash);await page.getByRole('button',{name:'Hide password hash for Fork Master',exact:true}).click();await expect(page.locator('.admin-password-hash')).toHaveCount(0);
});

test('instant signup enters Home with a recovery email and no verification',async({page})=>{
  await connected(page,false);
  await page.setViewportSize({width:375,height:740});
  const user={id:uid,email:'new@example.test',aud:'authenticated',app_metadata:{provider:'email'},user_metadata:{screen_name:'Queen Bee',country:'CA'}};
  const payload=Buffer.from(JSON.stringify({sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');
  await page.route('**/auth/v1/settings',r=>r.fulfill({json:{mailer_autoconfirm:true,external:{email:true}}}));
  await page.route('**/auth/v1/user',r=>r.fulfill({json:user}));
  await page.route('**/rest/v1/profiles?*',r=>r.fulfill({json:{id:uid,...user.user_metadata}}));
  let signup:any;
  await page.route('**/auth/v1/signup*',r=>{
    signup=r.request().postDataJSON();
    return r.fulfill({json:{access_token:'e30.'+payload+'.test',refresh_token:'test-refresh',expires_in:3600,token_type:'bearer',user}});
  });
  await page.goto('/#signin/signup');
  await page.getByLabel('Username',{exact:true}).fill('Queen Bee');
  await page.getByLabel('Country',{exact:true}).selectOption('CA');
  const email=page.getByLabel('Email',{exact:true});
  await expect(email).toHaveAccessibleDescription('For sign-in and password recovery.');
  await email.fill(user.email);
  for (const weak of ['Short123', 'onlyletters', '1234567890']) {
    await page.getByLabel('Password',{exact:true}).fill(weak);
    await page.getByRole('button',{name:'Create account',exact:true}).click();
    await expect(page.getByRole('alert')).toContainText('Use at least 10 characters');
    expect(signup).toBeUndefined();
  }
  await page.getByLabel('Password',{exact:true}).fill('Fake-password-123');
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  await expect(page).toHaveURL(/#home$/);
  await expect(page.locator('.home-intro')).toBeVisible();
  const heading = page.locator('.home-start h1');
  await expect(heading).toHaveText('Welcome, Queen Bee!');
  await page.getByRole('button',{name:'New game',exact:true}).first().click();
  await expect(heading).toHaveCount(0);
  await page.goBack();
  await expect(heading).toHaveText('Welcome back, Queen Bee!');
  await page.reload();
  await expect(heading).toHaveText('Welcome back, Queen Bee!');
  expect(signup.data).toEqual(user.user_metadata);
  expect(signup.email).toBe(user.email);
  expect(signup.code_challenge).toBeFalsy();
  expect(await page.evaluate(()=>localStorage.getItem('sb-abcdefghijklmnopqrst-auth-token'))).toContain('test-refresh');
});

test('signup requires country and shows a clean inbox step',async({page})=>{
  await connected(page,false);
  await page.setViewportSize({width:375,height:740});
  let signup:any;
  await page.route('**/auth/v1/signup*',async r=>{
    signup=r.request().postDataJSON();
    await r.fulfill({json:{id:uid,email:'new@example.test',aud:'authenticated',app_metadata:{provider:'email'},user_metadata:{screen_name:'Queen Bee'},identities:[],created_at:new Date().toISOString()}});
  });
  await page.goto('/#signin/signup');
  const card=page.locator('.account-form');
  await expect(card.getByRole('button',{name:'Continue with Google'})).toBeVisible();
  await expect(card.locator('input,select')).toHaveCount(4);
  await expect(card.getByRole('button',{name:'Create account',exact:true})).toBeInViewport();
  await page.getByLabel('Username',{exact:true}).fill('Queen Bee');
  await page.getByLabel('Email',{exact:true}).fill('new@example.test');
  await page.getByLabel('Password',{exact:true}).fill('Fake-password-123');
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  expect(signup).toBeUndefined();
  await page.getByLabel('Country',{exact:true}).selectOption('CA');
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  await expect(card.getByRole('heading',{name:'Check your email'})).toBeVisible();
  await expect(card.getByRole('status')).toContainText('new@example.test');
  await expect(card.getByRole('status')).not.toContainText('we sent');
  await expect(card.getByRole('button',{name:'Continue with Google'})).toBeVisible();
  await expect(card.locator('input')).toHaveCount(0);
  await expect(card.getByRole('button',{name:/Resend in/})).toBeDisabled();
  expect(signup.data).toEqual({screen_name:'Queen Bee',country:'CA'});
  await card.getByRole('button',{name:'Change email'}).click();
  await expect(page.getByLabel('Username',{exact:true})).toHaveValue('Queen Bee');
  await expect(page.getByLabel('Password',{exact:true})).toHaveValue('');
});

test('verification link in a fresh browser signs in exactly once and opens Home',async({page})=>{
  await connected(page,false);
  const user={id:uid,email:'new@example.test',aud:'authenticated',app_metadata:{provider:'email'},user_metadata:{screen_name:'Queen Bee'},created_at:new Date().toISOString()};
  const payload=Buffer.from(JSON.stringify({sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');
  const calls:unknown[]=[];
  await page.route('**/auth/v1/verify',async r=>{
    calls.push(r.request().postDataJSON());
    await r.fulfill({json:{access_token:`e30.${payload}.test`,refresh_token:'test-refresh',token_type:'bearer',expires_in:3600,user}});
  });
  await page.goto('/?confirm=1#verify/test-signup-hash');
  await expect(page).toHaveURL(/\/#home$/);
  await expect(page.locator('.home-intro')).toBeVisible();
  await expect(page.locator('.sidebar-sign-in')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.home-intro')).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({token_hash:'test-signup-hash',type:'signup'});
});

test('restricted email and resend rate limits keep other sign-in options available',async({page})=>{
  await connected(page,false);
  await page.route('**/auth/v1/signup*',r=>r.fulfill({status:403,json:{error_code:'email_address_not_authorized',msg:'Email address not authorized'}}));
  await page.goto('/#signin/signup');
  await page.getByLabel('Username',{exact:true}).fill('Queen Bee');
  await page.getByLabel('Country',{exact:true}).selectOption('CA');
  await page.getByLabel('Email',{exact:true}).fill('new@example.test');
  await page.getByLabel('Password',{exact:true}).fill('Fake-password-123');
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Email delivery is unavailable');
  await expect(page.getByRole('heading',{name:'Check your email'})).toHaveCount(0);
  await page.route('**/auth/v1/resend*',r=>r.fulfill({status:429,json:{error_code:'over_email_send_rate_limit',msg:'Too many requests'}}));
  await page.goto('/?confirm=1#signin/verify');
  await page.getByLabel('Email',{exact:true}).fill('new@example.test');
  await page.getByRole('button',{name:'Send new link'}).click();
  await expect(page.getByRole('alert')).toContainText('Too many email requests');
  await expect(page.getByRole('button',{name:'Continue with Google'})).toBeVisible();
});

test('expired signup links offer resend without creating another account',async({page})=>{
  await connected(page,false);
  let sent:any;
  await page.route('**/auth/v1/verify',r=>r.fulfill({status:403,json:{error_code:'otp_expired',msg:'Expired'}}));
  await page.route('**/auth/v1/resend*',r=>{sent=r.request().postDataJSON();return r.fulfill({json:{}});});
  await page.goto('/?confirm=1#verify/expired-hash');
  await expect(page).toHaveURL(/#signin\/verify$/);
  await page.getByLabel('Email',{exact:true}).fill('new@example.test');
  await page.getByRole('button',{name:'Send new link'}).click();
  await expect(page.getByRole('heading',{name:'Check your email'})).toBeVisible();
  expect(sent).toMatchObject({email:'new@example.test',type:'signup'});
});

for (const country of ["US",""]) test('OAuth users '+(country?'with a country go directly home':'must choose a missing country'), async ({page}) => {
  await connected(page,false);
  await page.addInitScript(uid=>{
    const now=Date.now();
    const payload=btoa(JSON.stringify({sub:uid,role:'authenticated',exp:Math.floor(now/1000)+3600}));
    sessionStorage.setItem('novachess-oauth-signup-intent',String(now-1000));
    localStorage.setItem('sb-abcdefghijklmnopqrst-auth-token',JSON.stringify({
      access_token:`e30.${payload}.test`,refresh_token:'refresh',expires_at:Math.floor(now/1000)+3600,token_type:'bearer',
      user:{id:uid,email:'new@example.test',app_metadata:{provider:'google'},user_metadata:{},aud:'authenticated',created_at:new Date(now).toISOString()},
    }));
  },uid);
  let saved=country;
  await page.route('**/rest/v1/profiles?*',async r=>{
    if(r.request().method()==='PATCH')saved=r.request().postDataJSON().country;
    await r.fulfill({json:{id:uid,screen_name:'Alex',country:saved}});
  });
  await page.goto('/');
  if (!country) {
    const button=page.getByRole("button",{name:"Continue",exact:true});
    await expect(button).toBeDisabled();
    await page.getByLabel('Country',{exact:true}).selectOption('JP');
    await button.click();
    await expect.poll(()=>saved).toBe('JP');
  }
  await expect(page.locator('.home-intro')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Set up your profile'})).toHaveCount(0);
});

test('moves render before acknowledgement and an older acknowledgement cannot undo an opponent reply',async({page})=>{
 const env=await connected(page);let release:(()=>void)|undefined;
 await page.route('**/functions/v1/chess',async r=>{if(r.request().postDataJSON().move==='g1f3'){const c=new Chess();c.move('e4');c.move('e5');c.move('Nf3');await r.fulfill({json:{...env.room,revision:3,state:{...env.room.state,fen:c.fen(),moves:['e2e4','e7e5','g1f3'],notation:['e4','e5','Nf3']}}});return;}const c=new Chess();c.move('e4');const response={...env.room,revision:1,state:{...env.room.state,fen:c.fen(),moves:['e2e4'],notation:['e4'],positions:[env.room.state.fen,c.fen()]}};await new Promise<void>(resolve=>release=resolve);await r.fulfill({json:response});});
 await page.goto('/#play/online/'+roomId);await expect.poll(()=>env.joins.length).toBe(1);await page.getByRole('button',{name:'e2, white pawn',exact:true}).click();await page.getByRole('button',{name:'e4, empty',exact:true}).click();await expect(page.getByRole('button',{name:'e4, white pawn',exact:true})).toBeVisible();expect(release).toBeTruthy();
 const knight = page.getByRole('button',{name:'g1, white knight',exact:true});
 await knight.click();
 await expect(knight).toHaveAttribute('aria-pressed','true');
 const c=new Chess();c.move('e4');c.move('e5');
 env.emit('rooms',{...env.room,revision:2,state:{...env.room.state,fen:c.fen(),moves:['e2e4','e7e5'],notation:['e4','e5']}});
 await expect(page.getByRole('button',{name:'e5, black pawn',exact:true})).toBeVisible();
 await expect(knight).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'f3, empty',exact:true}).click();
 await expect(page.getByRole('button',{name:'f3, white knight',exact:true})).toBeVisible();
 release!();
 await page.waitForTimeout(80);
 await expect(page.getByRole('button',{name:'e5, black pawn',exact:true})).toBeVisible();
});
test('a rejected optimistic move reconciles with authoritative state',async({page})=>{
 await connected(page);let release:(()=>void)|undefined;await page.route('**/functions/v1/chess',async r=>{await new Promise<void>(resolve=>release=resolve);await r.fulfill({status:409,json:{error:'Position changed. Try again.'}});});
 await page.goto('/#play/online/'+roomId);await page.getByRole('button',{name:'e2, white pawn',exact:true}).click();await page.getByRole('button',{name:'e4, empty',exact:true}).click();await expect(page.getByRole('button',{name:'e4, white pawn',exact:true})).toBeVisible();release!();await expect(page.getByRole('button',{name:'e2, white pawn',exact:true})).toBeVisible();
});
test('committed private broadcast updates the opponent board without a database-change subscription',async({page})=>{
 const env=await connected(page);await page.route('**/rest/v1/rpc/room_broadcast_ready',r=>r.fulfill({json:true}));await page.goto('/#play/online/'+roomId);await expect.poll(()=>env.joins.length).toBe(1);expect(env.joins[0].payload.config.private).toBe(true);expect(env.joins[0].payload.config.postgres_changes).toEqual([]);const c=new Chess();c.move('e4');env.broadcast({...env.room,revision:1,state:{...env.room.state,fen:c.fen(),moves:['e2e4'],notation:['e4']}});await expect(page.getByRole('button',{name:'e4, white pawn',exact:true})).toBeVisible();
});
test('Throne has one illustrated title, scoped chat and a persistent resignation result',async({page})=>{
 const env=await connected(page);env.room.mode='throne';env.room.state.gameKey='round1';await page.route('**/rest/v1/room_messages?*',r=>r.fulfill({json:[]}));let sent:any;await page.route('**/rest/v1/rpc/post_room_message',async r=>{sent=r.request().postDataJSON();await r.fulfill({json:{id:20,room_id:roomId,user_id:uid,body:sent.p_body,created_at:new Date().toISOString()}});});
 await page.goto('/#variants/online/'+roomId);await expect(page.getByRole('heading',{name:'Throne',exact:true})).toHaveCount(1);await expect(page.locator('.online-game-heading .multiplayer-picture')).toBeVisible();await expect(page.getByRole('button',{name:'Invite friends',exact:true})).toHaveCount(0);await page.getByLabel('Game chat message',{exact:true}).fill('Good game!');await page.getByRole('button',{name:'Send chat message',exact:true}).click();await expect(page.getByRole('log',{name:'Game chat',exact:true})).toContainText('Good game!');expect(sent.p_room).toBe(roomId);
 await expect.poll(()=>env.joins.some(j=>j.topic==='realtime:room-'+roomId)).toBe(true);env.emit('rooms',{...env.room,revision:1,members:[{id:uid,team:'w'},{id:peer,team:null}],status:'waiting',state:{...env.room.state,gameKey:'round2',lastWinner:uid,lastGame:{id:'round1',result:'1-0',white:uid,black:peer,reason:'resignation',resignedBy:peer}}});await expect(page.getByText('You Won',{exact:true})).toBeVisible();await expect(page.getByText('Opponent resigned.',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Continue',exact:true}).click();await expect(page.locator('.throne-round-result')).toHaveCount(0);
});
test('leaving the Throne variant sends Finish for the waiting champion', async ({page}) => {
 const env = await connected(page);
 env.room.mode = 'throne';
 env.room.status = 'waiting';
 env.room.members = [{id:uid,team:'w'}];
 env.room.state.lastWinner = uid;
 await page.route('**/rest/v1/room_messages?*', route => route.fulfill({json:[]}));
 await page.route('**/functions/v1/chess', route => {
  env.actions.push(route.request().postDataJSON());
  return route.fulfill({json:{...env.room,members:[],revision:1}});
 });
 await page.goto('/#variants/online/'+roomId);
 await expect(page.getByRole('button',{name:'Finish',exact:true})).toBeVisible();
 await page.evaluate(() => { location.hash = '#stats'; });
 await expect.poll(() => env.actions).toEqual([{action:'finish',room:roomId}]);
});
test('standard online games offer grouped time controls',async({page})=>{
 const env=await connected(page);await page.route('**/rest/v1/room_lobby?*',r=>r.fulfill({json:[]}));await page.goto('/#play');const controls=page.getByRole('group',{name:'Time control',exact:true});await controls.getByRole('button').click();await expect(controls.getByRole('group')).toHaveCount(4);await controls.getByRole('button',{name:'10',exact:true}).click();await page.getByRole('button',{name:'Start',exact:true}).click();await expect.poll(()=>env.actions.length).toBe(1);expect(env.actions[0].timeControlSeconds).toBe(600);
});

test('consecutive online premoves advance on verified updates while an older HTTP response is pending',async({page})=>{
 const env=await connected(page);let release:(()=>void)|undefined;const submitted:string[]=[];
 const update=()=>{env.room.state={...env.room.state,fen:env.c.fen(),moves:env.c.history({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')),notation:env.c.history()};env.room.revision=env.room.state.moves.length;};
 await page.route('**/functions/v1/chess',async r=>{const body=r.request().postDataJSON();submitted.push(body.move);env.c.move(body.move);update();const reply=structuredClone(env.room);if(body.move==='e2e4')await new Promise<void>(resolve=>release=resolve);await r.fulfill({json:reply});});
 await page.goto('/#play/online/'+roomId);await expect.poll(()=>env.joins.length).toBe(1);
 const move=async(from:string,to:string)=>{await page.getByRole('button',{name:new RegExp('^'+from+',')}).click();await page.getByRole('button',{name:new RegExp('^'+to+',')}).click();};
 await move('e2','e4');await move('g1','f3');await move('f3','g5');await expect(page.locator('.queued-moves')).toContainText('f3–g5');
 env.c.move('e5');update();env.emit('rooms',structuredClone(env.room));await expect.poll(()=>submitted).toContain('g1f3');
 env.c.move('Nc6');update();env.emit('rooms',structuredClone(env.room));await expect.poll(()=>submitted).toContain('f3g5');await expect(page.getByRole('button',{name:'g5, white knight',exact:true})).toBeVisible();release!();await expect(page.locator('.queued-moves')).toHaveCount(0);
});

test('an expired live clock waits for server confirmation before showing the result',async({page})=>{
 const env=await connected(page);env.room.state.clock={remaining:{w:0,b:60000},startedAt:Date.now()-1000};let release:(()=>void)|undefined;let claim:any;
 await page.route('**/functions/v1/chess',async r=>{claim=r.request().postDataJSON();await new Promise<void>(resolve=>release=resolve);await r.fulfill({json:{...env.room,revision:1,status:'finished',state:{...env.room.state,result:'0-1',clock:{...env.room.state.clock,startedAt:null}}}});});
 await page.goto('/#play/online/'+roomId);await expect(page.getByRole('timer',{name:'White clock',exact:true})).toHaveText('0:00');await expect.poll(()=>claim?.action).toBe('claim_timeout');await expect(page.getByText('Black Wins',{exact:true})).toHaveCount(0);release!();await expect(page.getByText('Black Wins',{exact:true})).toBeVisible();
});

test('3+2 matchmaking sends both the base time and increment',async({page})=>{
 const env=await connected(page);await page.route('**/rest/v1/room_lobby?*',r=>{env.requests.push(new URL(r.request().url()));return r.fulfill({json:[]});});await page.goto('/#play');await page.locator('.clock-trigger').click();await page.getByRole('button',{name:'3|2',exact:true}).click();
 await page.locator('.clock-trigger').click();
 await expect(page.locator('.clock-options')).toBeVisible();
 await page.getByRole('button',{name:'Start',exact:true}).click();await expect.poll(()=>env.actions.length).toBe(1);expect(env.actions[0].timeControlSeconds).toBe(180);expect(env.actions[0].incrementSeconds).toBe(2);
 const lobby=env.requests.find(u=>u.pathname.endsWith('/room_lobby'))!;expect(lobby.searchParams.get('increment_seconds')).toBe('eq.2');
});
test('the owner can grant administrator access by email, while delegated admins cannot see that form',async({page})=>{
 await connected(page);let owner=true;const grants:string[]=[];
 await page.route('**/rest/v1/rpc/is_site_admin',r=>r.fulfill({json:true}));
 await page.route('**/rest/v1/rpc/is_site_owner',r=>r.fulfill({json:owner}));
 await page.route('**/rest/v1/rpc/admin_accounts',r=>r.fulfill({json:{users:[],total:0}}));
 await page.route('**/rest/v1/rpc/grant_site_admin',r=>{grants.push(r.request().postDataJSON().p_email);return r.fulfill({json:{email:'friend@example.test'}});});
 await page.goto('/#profile/admin');await page.getByLabel('Administrator email',{exact:true}).fill('friend@example.test');await page.getByRole('button',{name:'Grant admin access',exact:true}).click();await expect(page.getByRole('status')).toContainText('Administrator access granted to friend@example.test');expect(grants).toEqual(['friend@example.test']);
 owner=false;await page.reload();await expect(page.getByRole('heading',{name:'Accounts',exact:true})).toBeVisible();await expect(page.getByLabel('Administrator email',{exact:true})).toHaveCount(0);
});

test('held piece stays visible through an opponent update and can be dropped',async({page})=>{
 const env=await connected(page);env.c.move('e4');env.room.state={...env.room.state,fen:env.c.fen(),moves:['e2e4'],notation:['e4'],positions:[env.c.fen()]};
 await page.goto('/#play/online/'+roomId);await expect.poll(()=>env.joins.length).toBeGreaterThan(0);
 const knight=page.getByRole('button',{name:'g1, white knight',exact:true}),target=page.getByRole('button',{name:'f3, empty',exact:true});
 const from=(await knight.boundingBox())!,to=(await target.boundingBox())!;
 await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();await page.mouse.move(to.x+to.width/2,to.y+to.height/2);
 await expect(page.locator('.drag-piece')).toBeVisible();
 await page.evaluate(()=>{(window as any).dragRemoved=false;new MutationObserver(records=>{for(const record of records)for(const node of record.removedNodes)if(node instanceof Element && (node.matches('.drag-piece')||node.querySelector('.drag-piece')))(window as any).dragRemoved=true;}).observe(document.body,{childList:true,subtree:true});});
 env.c.move('e5');env.emit('rooms',{...env.room,revision:2,state:{...env.room.state,fen:env.c.fen(),moves:['e2e4','e7e5'],notation:['e4','e5']}});
 await expect(page.getByRole('button',{name:'e5, black pawn',exact:true})).toBeVisible();await expect(page.locator('.drag-piece')).toBeVisible();expect(await page.evaluate(()=>(window as any).dragRemoved)).toBe(false);
 await page.mouse.up();await expect.poll(()=>env.actions.some(a=>a.move==='g1f3')).toBe(true);
});

test('online clocks align right, identities align left and actions sit in the right panel',async({page})=>{
 const env=await connected(page);env.room.members=[{id:uid,team:'b'},{id:peer,team:'w'}];env.room.state.clock={remaining:{w:180000,b:180000},startedAt:Date.now()};
 await page.goto('/#play/online/'+roomId);
 await expect(page.locator('.player-top')).toContainText('Opponent');await expect(page.locator('.player-bottom')).toContainText('Player');
 const white=page.locator('.player-top').getByRole('timer',{name:'White clock',exact:true});
 const black=page.locator('.player-bottom').getByRole('timer',{name:'Black clock',exact:true});
 await expect(white.locator('svg')).toHaveCount(1);
 await expect(black.locator('svg')).toHaveCount(0);
 const initialSize = (await white.boundingBox())!;
 expect(initialSize.width).toBeGreaterThan(110);
 expect(initialSize.height).toBeGreaterThan(37);
 await expect(white).toHaveCSS('font-weight','900');
 await expect(black).toHaveCSS('font-weight','500');
 const board=(await page.locator('.board').boundingBox())!,top=(await page.locator('.player-top').boundingBox())!,bottom=(await page.locator('.player-bottom').boundingBox())!,actions=(await page.getByRole('complementary',{name:'Game actions'}).boundingBox())!;
 const center=await page.evaluate(()=>document.documentElement.clientWidth/2);
 expect(Math.abs(board.x+board.width/2-center)).toBeLessThan(2);
 expect(Math.abs(actions.y-board.y)).toBeLessThan(2);
 expect(Math.abs(top.x-board.x)).toBeLessThan(2);expect(Math.abs(bottom.x-board.x)).toBeLessThan(2);expect(top.y+top.height).toBeLessThanOrEqual(board.y);expect(bottom.y).toBeGreaterThanOrEqual(board.y+board.height);expect(actions.x).toBeGreaterThanOrEqual(board.x+board.width);
 for (const strip of [page.locator('.player-top'), page.locator('.player-bottom')]) {
   const clock=(await strip.getByRole('timer').boundingBox())!,identity=(await strip.locator('.online-player-identity').boundingBox())!;
   expect(Math.abs(clock.x+clock.width-board.x-board.width)).toBeLessThan(2);
   expect(Math.abs(identity.x-board.x)).toBeLessThan(2);
   expect(Math.abs(clock.y + clock.height / 2 - identity.y - identity.height / 2)).toBeLessThan(6);
 }
 await expect.poll(()=>env.joins.length).toBeGreaterThan(0);
 env.c.move('e4');
 Object.assign(env.room.state,{fen:env.c.fen(),moves:['e2e4'],notation:['e4']});
 env.room.revision++;
 env.emit('rooms',structuredClone(env.room));
 await expect(black.locator('svg')).toHaveCount(1);
 await expect(white.locator('svg')).toHaveCount(0);
 expect((await white.boundingBox())!.width).toBe(initialSize.width);
 await expect(black).toHaveCSS('font-weight','900');
 await expect(white).toHaveCSS('font-weight','500');
 await expect(page.getByRole('button',{name:'Invite friends',exact:true})).toHaveCount(0);
});

test('Variants groups friend and launch controls above the gallery with the toggle on the right', async ({ page }) => {
  await connected(page);
  await page.goto('/#variants');
  const hub = page.locator('.variants-hub');
  const opponent = hub.locator('.play-opponent-toggle');
  const friend = page.getByRole('button', { name: 'Play a Friend', exact: true });
  await page.getByRole('button', { name: 'Atomic', exact: true }).click();
  await expect(friend).toBeEnabled();
  for (const [width, height] of [[1440, 900], [1280, 720], [390, 664], [320, 600]]) {
    await page.setViewportSize({ width, height });
    const [area, toggle, action] = (await Promise.all([
      hub.boundingBox(), opponent.boundingBox(), friend.boundingBox(),
    ])).map(box => box!);
    expect(Math.abs(area.x + area.width - toggle.x - toggle.width)).toBeLessThan(2);
    const gallery = page.getByRole('group', { name: 'Online variants', exact: true });
    const bar = hub.locator('.variant-bar');
    const bounds = (await bar.boundingBox())!;
    expect(action.x).toBeGreaterThan(bounds.x);
    expect(action.x+action.width).toBeLessThan(bounds.x+bounds.width);
    await gallery.getByRole('button', { name: 'Team Chess', exact: true }).click();
    const team = page.getByRole('button', { name: 'Start Team Chess', exact: true });
    await team.scrollIntoViewIfNeeded();
    await expect(team).toBeInViewport();
    await expect(bar.getByRole('heading')).toHaveText('Team Chess');
    await bar.locator(':scope > .field').getByRole('button',{name:'Computer',exact:true}).click();
    const rating = bar.locator('.team-rating-input');
    await expect(rating).toBeVisible();
    expect((await rating.boundingBox())!.width).toBeGreaterThan(78);
    const after = (await gallery.boundingBox())!;
    const launch = (await team.boundingBox())!;
    expect(after.x).toBeCloseTo(area.x,0);
    expect(after.width).toBeCloseTo(area.width,0);
    expect(launch.y+launch.height).toBeLessThan(after.y);
    expect(await bar.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    if(width>760) expect(await page.evaluate(()=>document.documentElement.scrollHeight-window.innerHeight)).toBeLessThanOrEqual(1);
    else await gallery.getByRole("button").last().scrollIntoViewIfNeeded();
    await expect(gallery.getByRole("button").last()).toBeInViewport({ratio:1});
    await gallery.getByRole('button', { name: 'Throne', exact: true }).click();
    await expect(friend).toHaveCount(0);
    await expect(bar.getByRole('heading')).toHaveText('Throne');
    if(width<=760) await expect(opponent).not.toBeInViewport();

    await gallery.getByRole('button', { name: 'Atomic', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Speedrun', exact: true }).click();
  await expect(friend).toHaveCount(0);
  await expect(opponent).toBeVisible();
});

test('Play a Friend chooses an accepted friend and creates a reserved game without matchmaking',async({page})=>{
 const env=await connected(page);await page.route('**/rest/v1/rpc/player_directory',r=>r.fulfill({json:[{id:peer,screen_name:'Chess buddy',rating:1400,relationship:'friends',online:true}]}));await page.goto('/#play');const friendButton=page.getByRole('button',{name:'Play a Friend',exact:true}),start=page.getByRole('button',{name:'Start',exact:true});await expect(friendButton).toBeEnabled();await expect(start).toBeVisible();const f=(await friendButton.boundingBox())!,s=(await start.boundingBox())!;expect(f.y+f.height).toBeLessThan(s.y);await friendButton.click();await page.getByRole('dialog').getByRole('button',{name:/Chess buddy/}).click();await expect(page.getByRole('textbox',{name:'Selected friend',exact:true})).toHaveValue('Chess buddy');expect(env.actions).toHaveLength(0);await expect(page.locator('.play-hub-heading').getByRole('textbox',{name:'Selected friend',exact:true})).toBeVisible();await page.getByRole('button',{name:'Remove selected friend',exact:true}).click();await expect(friendButton).toBeVisible();await friendButton.click();await page.getByRole('dialog').getByRole('button',{name:/Chess buddy/}).click();await expect(page).toHaveURL(/#play$/);await page.locator('.clock-trigger').click();await page.getByRole('group',{name:'Time control',exact:true}).getByRole('button',{name:'5',exact:true}).click();await expect(page.getByRole('textbox',{name:'Selected friend',exact:true})).toHaveValue('Chess buddy');await start.click();
 await expect(page).toHaveURL(/#play\/online(?:\/|%2F)/);expect(env.actions[0]).toMatchObject({action:'create',mode:'standard',variant:'chess',bot:false,friend:peer,timeControlSeconds:300});expect(env.requests.some(u=>u.pathname.endsWith('/room_lobby'))).toBe(false);
});

test('a pending Play a Friend request can be canceled from the left of the board',async({page})=>{
 const env=await connected(page);
 Object.assign(env.room,{host:uid,members:[{id:uid,team:'w'}],status:'waiting',settings:{bot:false,invitedFriend:peer}});
 await page.route('**/functions/v1/chess',async route=>{
  const body=route.request().postDataJSON();
  env.actions.push(body);
  await route.fulfill({json:{...env.room,status:'cancelled',revision:1}});
 });
 await page.goto('/#play/online/'+roomId);
 const cancel=page.getByRole('button',{name:'Cancel request',exact:true}),board=page.locator('.online-match .board');
 await expect(cancel).toBeVisible();
 for(const width of [1440,1100,390]){
  await page.setViewportSize({width,height:900});
  await expect.poll(async()=>{
   const [c,b]=await Promise.all([cancel.boundingBox(),board.boundingBox()]);
   return !!c&&!!b&&c.height>=56&&(width>1000?c.x+c.width<=b.x&&Math.abs(c.y-b.y)<2:c.y+c.height<=b.y);
  }).toBe(true);
 }
 await cancel.click();
 await expect(page).toHaveURL(/#play$/);
 expect(env.actions).toEqual([expect.objectContaining({action:'cancel_friend_request',room:roomId})]);
});

test('online win has a plain score, paired notation, review and outside-board dismissal',async({page})=>{
 const env=await connected(page);const initial=env.c.fen();env.c.move('e4');const afterWhite=env.c.fen();env.c.move('e5');
 env.room.status='finished';env.room.state={...env.room.state,initial,fen:env.c.fen(),moves:['e2e4','e7e5'],notation:['e4','e5'],positions:[initial,afterWhite,env.c.fen()],result:'1-0'};
 await page.goto('/#play/online/'+roomId);const message=page.locator('.game-result-banner');await expect(message.locator('img')).toHaveCount(0);await expect(message.locator('.result-score b')).toHaveText('1 – 0');await expect(message.getByRole('button',{name:'Game review',exact:true})).toBeVisible();
 const notation=page.getByRole('table',{name:'Game notation'});await expect(notation.getByRole('columnheader')).toHaveText(['Move','White','Black']);await expect(notation.locator('tbody tr').first().getByRole('cell')).toHaveText(['e4','e5']);
 await expect(message.locator('.result-score > span')).toHaveText(['Player','Opponent']);
 await message.getByText('You Won',{exact:true}).click();await expect(message).toBeVisible();
 const board=(await page.locator('.board').boundingBox())!;await page.mouse.click(board.x+8,board.y+8);await expect(message).toHaveCount(0);
 await page.reload();await page.getByRole('button',{name:'Game review',exact:true}).click();await expect(page).toHaveURL(/#library\//);
 await expect.poll(()=>savedSection(page,'games')).toBeTruthy(); const game=(await savedSection(page,'games')).games[0];expect(game.moves).toEqual(['e2e4','e7e5']);expect(game.result).toBe('1-0');
});

test('Throne review opens the completed round after a reset',async({page})=>{
 const env=await connected(page);const initial=env.c.fen();env.c.move('e4');const finished={...env.room.state,initial,fen:env.c.fen(),moves:['e2e4'],notation:['e4'],positions:[initial,env.c.fen()],result:'1-0'};
 env.room.mode='throne';env.room.state.lastGame={id:'finished-round',result:'1-0',white:uid,black:peer,reason:'resignation',resignedBy:peer,position:finished};
 await page.goto('/#variants/online/'+roomId);await page.getByRole('button',{name:'Game review',exact:true}).click();await expect(page).toHaveURL(/#library\//);
 await expect.poll(()=>savedSection(page,'games')).toBeTruthy(); const game=(await savedSection(page,'games')).games[0];expect(game.moves).toEqual(['e2e4']);expect(game.initial).toBe(initial);
});

test('human games show Offer draw beside Leave and allow accepting an opponent offer',async({page})=>{
 const env=await connected(page);
 await page.route('**/functions/v1/chess',async route=>{
   const action=route.request().postDataJSON();env.actions.push(action);
   if(action.action==='draw'){
     if(env.room.state.drawOffer==='b'){env.room.state.result='1/2-1/2';env.room.status='finished';delete env.room.state.drawOffer;}
     else env.room.state.drawOffer='w';
   }
   env.room.revision++;await route.fulfill({json:env.room});
 });
 await page.goto('/#play/online/'+roomId);
 const offer=page.getByRole('button',{name:'Offer draw',exact:true}),leave=page.getByRole('button',{name:'Leave',exact:true});
 const a=(await offer.boundingBox())!,b=(await leave.boundingBox())!;expect(Math.abs(a.y-b.y)).toBeLessThan(2);expect(a.x+a.width).toBeLessThanOrEqual(b.x);
 await offer.click();await expect(page.getByRole('button',{name:'Draw offered',exact:true})).toBeDisabled();expect(env.actions[0].action).toBe('draw');
 await expect.poll(()=>env.joins.length).toBeGreaterThan(0);
 env.room.state.drawOffer='b';env.room.revision++;env.emit('rooms',structuredClone(env.room));
 await expect(page.getByRole('button',{name:'Decline draw',exact:true})).toBeVisible();await page.getByRole('button',{name:'Accept draw',exact:true}).click();await expect(page.locator('.game-result-banner strong')).toHaveText('Draw');
});

test('admin accounts show recent online status and separate hash/reset actions',async({page})=>{
 await connected(page);await page.route('**/rest/v1/rpc/is_site_admin',r=>r.fulfill({json:true}));await page.route('**/rest/v1/rpc/is_site_owner',r=>r.fulfill({json:true}));
 await page.route('**/rest/v1/rpc/admin_accounts',r=>r.fulfill({json:{total:2,users:[{id:uid,screen_name:'Active player',email:'active@example.test'},{id:peer,screen_name:'Away player',email:'away@example.test'}]}}));
 await page.route('**/rest/v1/rpc/admin_online_accounts',r=>r.fulfill({json:[uid]}));
 await page.route('**/rest/v1/rpc/admin_presence_counts',r=>r.fulfill({json:{online:8,offline:43}}));
 const beat=page.waitForRequest(r=>r.url().endsWith('/rpc/account_heartbeat'));
 await page.goto('/#profile/admin');await beat;
 await expect(page.getByText('The account must already exist and have a confirmed email.',{exact:true})).toHaveCount(0);
 await expect(page.getByText('Administrator email',{exact:true})).toHaveCount(0);await expect(page.getByLabel('Administrator email',{exact:true})).toBeVisible();
 await expect(page.getByLabel('Account activity totals',{exact:true}).locator('span')).toHaveText(['8 online','43 offline']);
 const active=page.getByRole('row').filter({hasText:'Active player'}),away=page.getByRole('row').filter({hasText:'Away player'});
 await expect(active.getByRole('img',{name:'Online',exact:true})).toHaveCSS('background-color','rgb(99, 220, 155)');
 await expect(away.getByRole('img',{name:'Offline',exact:true})).toHaveCSS('background-color','rgb(239, 119, 125)');
 const reset=(await active.getByRole('button',{name:'Send password reset to Active player'}).boundingBox())!,hash=(await active.getByRole('button',{name:'Show password hash for Active player'}).boundingBox())!;
 expect(hash.x-reset.x-reset.width).toBeGreaterThanOrEqual(19);
 await page.setViewportSize({width:360,height:760});
 await expect(active.getByRole("button",{name:"Send password reset to Active player"})).toBeVisible();
 await active.scrollIntoViewIfNeeded();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

// Exercise each rule set through the same interactive queue and server update path.
import {variantList} from '../src/lib/variantCatalog';
import {onlineLegal,nativeVariant} from '../src/lib/onlineVariants';
import {premoveOptions,previewPremoves} from '../src/lib/premoves';
import {newSpecial,specialLegal,specialApply} from '../src/lib/specialRules';
for(const modeOrVariant of [...variantList.map(v=>v.id),'speedrun','throne','team','vote']) {
 const mode=['throne','team','vote'].includes(modeOrVariant)?modeOrVariant:'standard',variant=mode==='standard'?modeOrVariant:'chess';
 test(`premove executes after the opponent reply in ${modeOrVariant}`,async({page})=>{
  const env=await connected(page),ff=await native(),special=['dropping','chaos','random'].includes(variant);
  const getLegal=(state:any)=>special?specialLegal(state):onlineLegal(ff,variant,state);
  const apply=(state:any,move:string)=>special?{...specialApply(state,{type:'move',move}),initial:state.initial}:applyOnline(ff,variant,state,move);
  let state:any=special?newSpecial(variant as any,5):freshOnline(ff,variant);state.initial ||= state.fen;
  state=apply(state,getLegal(state)[0]);
  const reply=getLegal(state)[0],after=apply(state,reply),preview=previewPremoves(state.fen,[],'w',variant),options=premoveOptions(preview,'w',variant==='chaos',state.blocked||[],variant);
  let beforeDuck:Set<string>|undefined;
  if(variant==='duck'){const board=new ff.Board('duck',preview);try{beforeDuck=new Set(board.legalMoves().trim().split(/\s+/));}finally{board.delete();}}
  const move=getLegal(after).find((m:string)=>/^[a-h][1-8][a-h][1-8](?:,.*)?$/.test(m) && options.includes(m.split(',')[0]) && (!beforeDuck || beforeDuck.has(m)));
  expect(move,`queueable move for ${variant}`).toBeTruthy();
  env.room.mode=mode;env.room.variant=variant;env.room.state=state;
  await page.route('**/functions/v1/chess',async r=>{const body=r.request().postDataJSON();env.actions.push(body);env.room.state=apply(env.room.state,body.move);env.room.revision++;await r.fulfill({json:env.room});});
  await page.goto('/#variants/online/'+roomId);await expect.poll(()=>env.joins.length).toBeGreaterThan(0);
  if(variant==='blindtext'){const input=page.getByLabel('Blindfold move',{exact:true});await expect(input).toBeEnabled();await input.fill(move!);await input.press('Enter');}
  else{const board=page.locator('.chess-layout .board').first();for(const square of [move!.slice(0,2),move!.slice(2,4),...(variant==='duck'?[move!.slice(-2)]:[])])await board.getByRole('button',{name:new RegExp('^'+square+',')}).click();}
  await expect(page.locator('.queued-moves')).toBeVisible();expect(env.actions).toHaveLength(0);
  env.room.state=after;env.room.revision++;env.emit('rooms',structuredClone(env.room));
  await expect.poll(()=>env.actions.some(a=>a.move===move)).toBe(true);await expect(page.locator('.queued-moves')).toHaveCount(0);
 });
}

test('daily puzzle chat loads and sends only messages for the selected daily puzzle',async({page})=>{
 const env=await connected(page);let sent:any;
 await page.route('**/rpc/navigation_visibility',route=>route.fulfill({json:{puzzle_chat:true}}));
 await page.route('**/rest/v1/puzzle_messages?*',route=>{const key=new URL(route.request().url()).searchParams.get('puzzle_key')!.slice(3);return route.fulfill({json:[{id:1,puzzle_key:key,user_id:peer,body:'Nice daily puzzle',created_at:new Date().toISOString()}]});});
 await page.route('**/rest/v1/rpc/post_puzzle_message',async route=>{sent=route.request().postDataJSON();await route.fulfill({json:{id:2,puzzle_key:sent.p_puzzle,user_id:uid,body:sent.p_body,created_at:new Date().toISOString()}});});
 await page.goto('/#puzzles/daily');const log=page.getByRole('log',{name:'Daily puzzle chat',exact:true});await expect(log).toContainText('Nice daily puzzle');await expect(log).toContainText('Opponent');
 await page.getByLabel('Puzzle chat message',{exact:true}).fill('Good luck everyone');await page.getByRole('button',{name:'Send puzzle message',exact:true}).click();await expect(log).toContainText('Good luck everyone');expect(sent.p_puzzle).toMatch(/^\d{4}-\d{2}-\d{2}\//);expect(env.requests.some(url=>url.pathname.endsWith('/room_messages'))).toBe(false);
});

test('Players directory searches, sends requests, accepts incoming requests and removes friends',async({page})=>{
 await connected(page);let relationship='none';const queries:any[]=[],actions:any[]=[];
 await page.route('**/rest/v1/rpc/player_directory',async r=>{const body=r.request().postDataJSON();queries.push(body);const player={id:peer,screen_name:'Friendly Knight',rating:1450,country:'CA',online:true,relationship};await r.fulfill({json:body.p_section==='everyone'?[player]:body.p_section==='requests'?relationship==='incoming'?[player]:[]:relationship==='friends'?[player]:[]});});
 await page.route('**/rest/v1/rpc/friend_action',async r=>{const body=r.request().postDataJSON();actions.push(body);relationship=body.p_action==='send'?'outgoing':body.p_action==='accept'?'friends':'none';await r.fulfill({json:null});});
 await page.goto('/#players');await page.getByRole('button',{name:'Everyone',exact:true}).click();await page.getByLabel('Search players',{exact:true}).fill('Knight');await expect.poll(()=>queries.some(q=>q.p_query==='Knight')).toBe(true);
 await page.getByRole('button',{name:'Add friend',exact:true}).click();await expect(page.getByRole('button',{name:'Cancel request',exact:true})).toBeVisible();expect(actions[0]).toEqual({p_player:peer,p_action:'send'});
 relationship='incoming';await page.reload();await page.getByRole('button',{name:'Accept',exact:true}).click();
 const more=page.locator('.player-presence-group').getByRole('button',{name:'More actions for Friendly Knight'});
 await more.click();
 await expect(page.getByRole('button',{name:'Report player'})).toBeVisible();
 await page.getByRole('button',{name:'Block player'}).click();
 await expect(page.getByRole('dialog',{name:'Block Friendly Knight?'})).toBeVisible();
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 await more.click();
 await page.getByRole('button',{name:'Remove friend',exact:true}).click();await expect(page.getByText('No friends yet. Find someone in Everyone to send a request.',{exact:true})).toBeVisible();
});
test('game invitations can be accepted from another page',async({page})=>{
 const env=await connected(page);let pending=true;await page.route('**/rest/v1/rpc/friend_game_invitations',r=>r.fulfill({json:pending?[{id:'invite-test',room_id:roomId,screen_name:'Chess buddy',name:'Friendly game',variant:'chess',time_control:180,increment_seconds:2}]:[]}));await page.route('**/rest/v1/rpc/respond_friend_game',async r=>{expect(r.request().postDataJSON()).toEqual({p_invite:'invite-test',p_accept:true});pending=false;await r.fulfill({json:null});});
 await page.goto('/#stats');await expect(page.locator('.friend-game-invite')).toContainText('3 min + 2s');await page.getByRole('button',{name:'Accept game',exact:true}).click();await expect(page).toHaveURL(/#play\/online(?:\/|%2F)/);expect(env.actions[0]).toMatchObject({action:'join',room:roomId});
});

test('Friends loads beyond fifty people without pagination controls',async({page})=>{
 await connected(page);const friends=Array.from({length:51},(_,i)=>({id:`00000000-0000-4000-8000-${String(i+100).padStart(12,'0')}`,screen_name:`Friend ${i+1}`,rating:1200,relationship:'friends',online:i<2}));
 await page.route('**/rest/v1/rpc/player_directory',async r=>{const body=r.request().postDataJSON();await r.fulfill({json:body.p_section==='requests'?[]:friends.slice(body.p_page*50,body.p_page*50+50)});});
 await page.goto('/#players');await expect(page.getByRole('heading',{name:'Friend 51',exact:true})).toBeVisible();await expect(page.locator('.players-pagination')).toHaveCount(0);
 const online=page.getByRole('region',{name:'Online',exact:true}),offline=page.getByRole('region',{name:'Offline',exact:true});
 await expect(online.locator('.player-card').getByRole('heading')).toHaveText(['Friend 1','Friend 2']);
 await expect(offline.locator('.player-card')).toHaveCount(49);
 await expect(offline.locator('.player-card').getByRole('heading').last()).toHaveText('Friend 51');
 await page.getByRole('button',{name:'Everyone',exact:true}).click();await page.getByLabel('Search players',{exact:true}).fill('Friend');await expect(page.locator('.players-pagination')).toBeVisible();
 await page.goto('/#play');await page.getByRole('button',{name:'Play a Friend',exact:true}).click();const dialog=page.getByRole('dialog');await expect(dialog.getByRole('button',{name:/^Friend 51 /})).toBeVisible();await expect(dialog.getByRole('button',{name:'Previous',exact:true})).toHaveCount(0);await expect(dialog.getByRole('button',{name:'Next',exact:true})).toHaveCount(0);
});

test('Players can challenge someone without adding them as a friend',async({page})=>{
 const env=await connected(page);
 await page.route('**/rest/v1/rpc/player_directory',async route=>{
  const {p_section}=route.request().postDataJSON();
  await route.fulfill({json:p_section==='everyone'?[{id:peer,screen_name:'Friendly Knight',rating:1450,relationship:'none',online:true}]:[]});
 });
 await page.goto('/#players');
 await page.getByRole('button',{name:'Everyone',exact:true}).click();
 await page.getByRole('searchbox',{name:'Search players'}).fill('Kn');
 const row=page.locator('.player-card').filter({hasText:'Friendly Knight'});
 await expect(row.getByRole('button',{name:'Add friend',exact:true})).toBeVisible();
 await row.getByRole('button',{name:'Play',exact:true}).click();
 await expect(page).toHaveURL(/#play\/online(?:\/|%2F)/);
 expect(env.actions).toEqual([expect.objectContaining({action:'create',mode:'standard',variant:'chess',friend:peer,timeControlSeconds:180})]);
});

test('Everyone waits for two search characters and hides results when cleared',async({page})=>{
 await connected(page);const queries:any[]=[];
 await page.route('**/rest/v1/rpc/player_directory',async r=>{const body=r.request().postDataJSON();queries.push(body);await r.fulfill({json:body.p_section==='everyone'?[{id:peer,screen_name:'Friendly Knight',rating:1450,relationship:'none',online:true}]:[]});});
 await page.goto('/#players');await page.getByRole('button',{name:'Everyone',exact:true}).click();const search=page.getByLabel('Search players',{exact:true});
 await expect(page.locator('.players-results-heading')).toHaveCount(0);await expect(page.locator('.players-page')).not.toContainText('Type at least');
 await expect(page.locator('.players-page').getByRole('heading',{name:'Players',exact:true})).toHaveCount(0);await expect(page.getByText('Search players',{exact:true})).toHaveCount(0);
 for(const width of [1440,390]){await page.setViewportSize({width,height:1000});const toggle=page.getByRole('group',{name:'Player sections',exact:true});await expect.poll(async()=>{const b=(await toggle.boundingBox())!,area=(await page.locator('.players-page').boundingBox())!;return Math.abs(b.x+b.width/2-area.x-area.width/2);}).toBeLessThan(1);const [box,bar]=(await Promise.all([search.boundingBox(),toggle.boundingBox()])).map(bounds=>bounds!);expect(Math.abs(box.x+box.width/2-bar.x-bar.width/2)).toBeLessThan(1);expect(bar.height).toBeGreaterThan(60);}
 await page.setViewportSize({width:1440,height:1000});await search.fill('  K  ');await page.waitForTimeout(350);expect(queries.filter(q=>q.p_section==='everyone')).toHaveLength(0);await expect(page.locator('.player-card')).toHaveCount(0);await expect(page.locator('.players-pagination')).toHaveCount(0);
 await search.fill('  Kn  ');await expect(page.getByRole('heading',{name:'Friendly Knight',exact:true})).toBeVisible();expect(queries.some(q=>q.p_section==='everyone'&&q.p_query==='Kn')).toBe(true);
 await search.fill('K');await expect(page.locator('.player-card')).toHaveCount(0);await expect(page.locator('.players-pagination')).toHaveCount(0);await search.clear();await expect(page.locator('.players-results-heading')).toHaveCount(0);await expect(page.locator('.players-page')).not.toContainText('Type at least');
});

const teamFriend='33333333-3333-4333-8333-333333333333';
const teamDirectory=[
 {id:peer,screen_name:'Rival Knight',rating:1400,relationship:'friends',online:true},
 {id:teamFriend,screen_name:'Allied Rook',rating:1300,relationship:'friends',online:true},
];

test('Team Chess sends separate opponent and teammate invites from setup',async({page})=>{
 const env=await connected(page);
 await page.route('**/rest/v1/rpc/player_directory',r=>r.fulfill({json:teamDirectory}));
 await page.goto('/#variants');
 await page.getByRole('group',{name:'Online variants',exact:true}).getByRole('button',{name:'Team Chess',exact:true}).click();
 await page.getByRole('button',{name:'Invite friends',exact:true}).click();
 const picker=page.getByRole('dialog',{name:'Invite friends to your team'});
 await picker.getByRole('button',{name:/Allied Rook/}).click();
 await picker.getByRole('button',{name:'Save teammates'}).click();
 await page.getByRole('button',{name:'Play a Friend',exact:true}).click();
 await page.getByRole('dialog',{name:'Play a Friend'}).getByRole('button',{name:/Rival Knight/}).click();
 await page.getByRole('button',{name:'Start Team Chess',exact:true}).click();
 await expect.poll(()=>env.actions[0]).toMatchObject({action:'create',mode:'team',friend:peer,teammates:[teamFriend]});
});

test('Team Chess opponent acceptance immediately opens the teammate picker and lets it reopen from the game',async({page})=>{
 const env=await connected(page);
 Object.assign(env.room,{mode:'team',host:peer,members:[{id:peer,team:'w'},{id:uid,team:'b'}],settings:{bot:false,invitedFriend:uid}});
 let pending=true;
 await page.route('**/rest/v1/rpc/friend_game_invitations',r=>r.fulfill({json:pending?[{id:'team-challenge',room_id:roomId,screen_name:'Rival Knight',name:'Team Chess',mode:'team',team:null,variant:'chess',time_control:180}]:[]}));
 await page.route('**/rest/v1/rpc/respond_friend_game',r=>{pending=false;return r.fulfill({json:null});});
 await page.route('**/rest/v1/rpc/player_directory',r=>r.fulfill({json:teamDirectory}));
 await page.goto('/#stats');
 await page.getByRole('button',{name:'Accept game',exact:true}).click();
 const picker=page.getByRole('dialog',{name:'Invite friends to your team'});
 await expect(picker).toBeVisible();
 expect(env.actions[0]).toMatchObject({action:'join',room:roomId,invite:'team-challenge'});
 await expect(picker.getByRole('button',{name:/Rival Knight/})).toHaveCount(0);
 await picker.getByRole('button',{name:/Allied Rook/}).click();
 await picker.getByRole('button',{name:'Send invitations'}).click();
 await expect(picker).toHaveCount(0);
 expect(env.actions[1]).toMatchObject({action:'invite_teammates',room:roomId,friends:[teamFriend]});
 await page.getByRole('button',{name:'Invite friends',exact:true}).click();
 await expect(picker).toBeVisible();
});

test('Bughouse lets you challenge a rival and pick exactly one teammate',async({page})=>{
 const env=await connected(page);
 const alternate={...teamDirectory[1],id:'44444444-4444-4444-8444-444444444444',screen_name:'Alternate Bishop'};
 await page.route('**/rest/v1/rpc/player_directory',r=>r.fulfill({json:[...teamDirectory,alternate]}));
 await page.goto('/#variants');
 await page.getByRole('group',{name:'Online variants',exact:true}).getByRole('button',{name:'Bughouse',exact:true}).click();
 await page.getByRole('button',{name:'Play a Friend',exact:true}).click();
 await page.getByRole('dialog',{name:'Play a Friend'}).getByRole('button',{name:/Rival Knight/}).click();
 await page.getByRole('button',{name:'Invite a Friend',exact:true}).click();
 const picker=page.getByRole('dialog',{name:'Invite friends to your team'});
 await expect(picker.getByRole('button',{name:/Rival Knight/})).toHaveCount(0);
 await picker.getByRole('button',{name:/Allied Rook/}).click();
 await expect(picker.getByRole('button',{name:/Alternate Bishop/})).toBeDisabled();
 await picker.getByRole('button',{name:'Save teammate',exact:true}).click();
 await page.getByRole('button',{name:'Start',exact:true}).click();
 await expect.poll(()=>env.actions[0]).toMatchObject({action:'create',variant:'bughouse',friend:peer,teammates:[teamFriend]});
});

test('Team Chess sends the chosen rating when starting a computer game',async({page})=>{
 const env=await connected(page);
 await page.goto('/#variants');
 await page.getByRole('button',{name:'Team Chess',exact:true}).click();
 const rating=page.getByRole('spinbutton',{name:'Computer rating',exact:true});
 await expect(rating).toHaveCount(0);
 await page.locator('.quick-online-play').getByRole('button',{name:'Computer',exact:true}).click();
 await expect(rating).toHaveValue('1000');
 await rating.fill('1650');
 await page.getByRole('button',{name:'Start Team Chess',exact:true}).click();
 await expect.poll(()=>env.actions[0]).toMatchObject({action:'create',mode:'team',bot:true,botRating:1650});
});

test("Team Chess can start a game at max computer strength", async ({ page }) => {
  const env = await connected(page);
  await page.goto("/#variants");
  await page.getByRole("button", { name: "Team Chess", exact: true }).click();
  await page.locator(".quick-online-play").getByRole("button", { name: "Computer", exact: true }).click();
  await page.getByRole("button", { name: "Max strength", exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "Computer rating" })).toHaveValue("3200");
  await page.getByRole("button", { name: "Start Team Chess", exact: true }).click();
  await expect.poll(() => env.actions[0]).toMatchObject({ action: "create", mode: "team", bot: true, botRating: 3200 });
});

test('Vote Chess opens the shared game through the server entry point',async({page})=>{
 const env=await connected(page);
 Object.assign(env.room,{mode:'vote',deadline:new Date(Date.now()+86400000).toISOString()});
 await page.goto('/#variants/choose/vote');
 await page.getByRole('button',{name:'Join Vote Chess',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Vote Chess',exact:true})).toBeVisible();
 expect(env.actions).toEqual([expect.objectContaining({action:'create',mode:'vote'})]);
 expect(env.requests.some(url=>url.pathname.endsWith('/room_lobby'))).toBe(false);
});

test('Play lets a waiting player leave and routes variant rooms to Variants',async({page})=>{
 const env=await connected(page);
 Object.assign(env.room,{status:'waiting',members:[{id:uid,team:'w'}]});
 await page.goto('/#play/online/'+roomId);
 await page.getByRole('button',{name:'Leave',exact:true}).click();
 await expect(page).toHaveURL(/#play$/);
 expect(env.actions.at(-1)).toMatchObject({action:'leave',room:roomId});
 env.room.mode='team';
 await page.goto('/#play/online/'+roomId);
 await expect(page).toHaveURL(/#variants\/online/);
});

test("share selected repertoire lines with a friend, accept a share, and reject another", async ({ page }) => {
  const { backups } = await connected(page);
  // Signed-in players load their own saved lines, never the guest library.
  backups.repertoire = {
    revision: 1,
    data: { value: { repertoireCategories: [], repertoire: [{
      id: "my-line", name: "My Sicilian", side: "b",
      initial: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      moves: ["e2e4", "c7c5"],
    }] } },
  };
  const inbox = [
    { id: "accepted", username: "Opponent", screen_name: "Chess friend", pgn: '[Event "Shared Sicilian"]\n\n1. e4 c5 *' },
    { id: "rejected", username: "Opponent", screen_name: "Chess friend", pgn: '[Event "Shared French"]\n\n1. e4 e6 *' },
  ];
  await page.route("**/rpc/player_directory", route => route.fulfill({
    json: [{ id: peer, screen_name: "Chess friend", relationship: "friends" }],
  }));
  await page.route("**/rpc/repertoire_share_inbox", route => route.fulfill({ json: inbox }));
  await page.route("**/rpc/respond_repertoire_share", route => {
    const { p_share, p_accept } = route.request().postDataJSON();
    expect(p_accept).toBe(p_share === "accepted");
    inbox.splice(inbox.findIndex(share => share.id === p_share), 1);
    return route.fulfill({ json: null });
  });
  await page.route("**/rpc/send_repertoire_share", route => route.fulfill({ json: null }));

  await page.goto("/#learn/repertoire");
  await expect.poll(async()=> (await savedSection(page,'repertoire'))?.repertoire?.length).toBe(1);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Share repertoire" });
  await dialog.getByRole("checkbox", { name: "My Sicilian" }).check();
  await dialog.getByLabel("Friend", { exact: true }).selectOption({ label: "Chess friend" });
  const request = page.waitForRequest("**/rpc/send_repertoire_share");
  await dialog.getByRole("button", { name: "Send to friend" }).click();
  const sent = (await request).postDataJSON();
  expect(sent.p_recipient).toBe(peer);
  expect(sent.p_pgn).toContain('[Event "My Sicilian"]');
  await expect(dialog).toHaveCount(0);

  const incoming = page.getByRole("region", { name: "Shared with you" });
  await expect(incoming.getByRole("article")).toHaveCount(2);
  const accepted = incoming.getByRole("article").first();
  await accepted.getByText("View lines").click();
  await expect(accepted.getByText("Shared Sicilian")).toBeVisible();
  await accepted.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Shared Sicilian" })).toBeVisible();
  await incoming.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(incoming).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Shared French" })).toHaveCount(0);
});

test("Admin Controls can reserve and release a username", async ({ page }) => {
  await connected(page);
  await page.route("**/rpc/is_site_admin", route => route.fulfill({ json: true }));
  await page.route("**/rpc/admin_accounts", route => route.fulfill({ json: { users: [], total: 0 } }));
  let names: string[] = [];
  await page.route("**/rpc/admin_reserved_usernames", route => {
    const { p_name, p_release } = route.request().postDataJSON();
    if (p_name) names = p_release ? names.filter(name => name !== p_name) : [...names, p_name];
    return route.fulfill({ json: names });
  });
  await page.goto("/#profile/admin");
  const reservations = page.getByRole("region", { name: "Reserved usernames" });
  await reservations.getByLabel("Username to reserve").fill("Nova Support");
  await reservations.getByRole("button", { name: "Reserve username", exact: true }).click();
  await expect(reservations.getByText("Nova Support", { exact: true })).toBeVisible();
  await reservations.getByRole("button", { name: "Release Nova Support" }).click();
  await expect(reservations.getByText("Nova Support", { exact: true })).toHaveCount(0);
});

test("a finished online game reaches Library without opening review", async ({ page }) => {
  const { room, c } = await connected(page);
  const start = c.fen();
  const moves = ["e2e4", "e7e5", "g1f3"];
  const notation = moves.map(move => c.move(move).san);
  Object.assign(room, { status: "finished", state: {
    ...room.state, moves, notation, positions: [start, c.fen()], fen: c.fen(), result: "1-0",
  } });
  await page.goto("/#play/online/" + room.id);
  await expect.poll(async () => (await savedSection(page,'games'))?.games?.find(
    (game:{title:string})=>game.title==="Live room")?.positions.length).toBe(4);
  await page.goto("/#library");
  await expect(page.getByRole("heading", { name: "Live room", exact: true })).toBeVisible();
});

test("Admin Controls hides and restores the global chat tab", async ({ page }) => {
  let enabled = true;
  await connected(page);
  await page.route("**/rpc/is_site_admin", route => route.fulfill({ json: true }));
  await page.route("**/rpc/global_chat_enabled", route => route.fulfill({ json: enabled }));
  await page.route("**/rpc/set_global_chat_enabled", route => {
    enabled = route.request().postDataJSON().p_enabled;
    return route.fulfill({ json: enabled });
  });
  await page.goto("/#profile/admin");
  const toggle = page.getByRole("region", { name:"Navigation tabs" }).getByRole("checkbox", { name: "Global chat", exact: true });
  const tab = page.getByRole("button", { name: "Open global chat" });
  await expect(toggle).toBeChecked();
  await expect(tab).toBeVisible();
  await toggle.click();
  await expect(tab).toHaveCount(0);
  await page.reload();
  await expect(toggle).toBeEnabled();
  await expect(toggle).not.toBeChecked();
  await expect(tab).toHaveCount(0);
  await toggle.click();
  await expect(tab).toBeVisible();
});

test('guests see a sign-in action in online Play and can still start computer games', async ({ page }) => {
  await connected(page, false);
  await page.goto('/#play');
  const hub = page.locator('.standard-play-hub');
  const signIn = hub.getByRole('button', { name: 'Sign in to play online' });
  await expect(signIn).toBeEnabled();
  await expect(signIn).toHaveCSS('background-color', 'rgb(102, 86, 66)');
  await expect(hub.locator('.account-form')).toHaveCount(0);
  await hub.getByRole('button', { name: 'Computer', exact: true }).click();
  await expect(signIn).toHaveCount(0);
  await hub.getByRole('button', { name: 'Start game', exact: true }).click();
  await expect(page.locator('.play-match .board')).toBeVisible();
  await page.goto('/#home');
  await page.goto('/#play');
  await signIn.click();
  await expect(page).toHaveURL(/#signin$/);
  await expect(page.locator('.account-form')).toBeVisible();
});

test('administrators can explore analytics while only owners can access filter emails', async ({ page }) => {
  await connected(page);
  let owner = true, admin = true;
  await page.route('**/functions/v1/traffic-region', route => route.fulfill({ json: { region: 'US-CA' } }));
  const visits: Array<{ p_session: string; p_page: string; p_region?: string; p_source?: string }> = [];
  const periods: number[] = [];
  const filters = { enabled: true, emails: [] as string[] };
  await page.route('**/rpc/set_owner_analytics_filter', route => {
    const { p_enabled, p_email } = route.request().postDataJSON();
    if (typeof p_enabled === 'boolean') filters.enabled = p_enabled;
    if (p_email) filters.emails.push(p_email);
    return route.fulfill({ json: null });
  });
  await page.route('**/rpc/is_site_admin', route => route.fulfill({ json: admin }));
  await page.route('**/rpc/is_site_owner', route => route.fulfill({ json: owner }));
  await page.route('**/rpc/record_site_page', route => {
    visits.push(route.request().postDataJSON());
    return route.fulfill({ json: null });
  });
  await page.route('**/rpc/owner_site_analytics', route => {
    const { p_days: period, p_include_arizona } = route.request().postDataJSON();
    periods.push(period);
    return route.fulfill({ json: {
      views: !p_include_arizona ? 25 : filters.enabled ? 31 : 42, sessions: 12, accounts: 19, filters: owner ? filters : undefined,
      days: Array.from({length:period===90?90:7},(_,i) => ({day:new Date(Date.UTC(2026,10,18+i)).toISOString().slice(0,10),views:i===3?17:i===0?0: i===6?6:2,sessions:2,signups:i===3?2:0,ratedGames:1})),
      sources: [{source:'club',sessions:3,tools:2,guides:2,both_pages:1},{source:'search',sessions:2,tools:2,guides:0,both_pages:0}],
      locations: [{day:'2026-11-21',region:'US-CA',views:17},{day:'2026-11-24',region:'CA',views:6}],
      pageDays: [{day:'2026-11-21',page:'play',views:17,sessions:2}],
      pages: [{page:'play',views:17, sessions:7, solo:3},{page:'home', views:14, sessions:6,solo:1}],
    } });
  });

  await page.goto('/?utm_source=club');
  await expect.poll(() => visits.map(visit => visit.p_page)).toEqual(['home']);
  await page.goto('/#profile/admin');
  await page.getByRole('button', { name: 'Analytics', exact: true }).click();
  const dashboard = page.getByRole('region', { name: 'Website analytics', exact: true });
  await expect(dashboard.getByRole('heading', { name: 'Top pages' })).toBeVisible();
  const az = dashboard.getByRole('checkbox', { name: /Include Arizona traffic/ });
  await expect(az).not.toBeChecked();
  await expect(dashboard.locator('.site-analytics-totals').getByText('25', { exact: true })).toBeVisible();
  await az.check();
  await expect(dashboard.locator('.site-analytics-totals').getByText('31', { exact: true })).toBeVisible();
  async function checkAlignment() {
    const tabs = await page.locator('.profile-segments').boundingBox();
    const totals = await dashboard.locator('.site-analytics-totals').boundingBox();
    expect(totals!.x).toBeCloseTo(tabs!.x, 0);
    expect(totals!.width).toBeCloseTo(tabs!.width, 0);
    const range = await dashboard.getByLabel('Date range').boundingBox();
    const refresh = await dashboard.getByRole('button', { name: 'Refresh' }).boundingBox();
    expect(refresh!.y).toBeCloseTo(range!.y, 0);
    expect(refresh!.height).toBeCloseTo(range!.height, 0);
  }
  await checkAlignment();
  await dashboard.getByLabel('Sort traffic sources').selectOption('share');
  await expect(dashboard.locator('.traffic-sources tbody tr').first()).toContainText('Search');
  const saving = page.waitForEvent('download');
  await dashboard.getByRole('button',{name:'Download daily CSV'}).click();
  expect((await saving).suggestedFilename()).toMatch(/matein4-daily-.*csv$/);
  await dashboard.locator('.peak-day').click();
  await expect(dashboard.locator('.traffic-detail')).toContainText('Nov 21');
  await dashboard.getByRole('button',{name:'Show full period'}).click();
  expect(visits[0].p_region).toBe('US-CA');
  expect(visits[0].p_source).toBe('club');
  await expect(dashboard.getByRole('region',{name:'Traffic sources'})).toContainText('Club links');
  const locations = dashboard.getByRole('region', {name:'Traffic by location'});
  await expect(locations.getByText('California, US')).toBeVisible();
  await expect(locations.getByText('Canada')).toBeVisible();
  await expect(locations.getByText('8 unlocated')).toBeVisible();
  await az.uncheck();
  await expect(dashboard.locator('.site-analytics-totals').getByText('25', { exact:true })).toBeVisible();
  await az.check();
  await expect(dashboard.locator('.site-analytics-totals').getByText('31', { exact:true })).toBeVisible();
  const peak = dashboard.getByRole('button',{name:/Nov 21 .*17 page views/});
  await peak.hover();
  await expect(dashboard.getByRole('tooltip')).toHaveText('Nov 21 · 17');
  await peak.click();
  await expect(locations.getByText('Canada')).toHaveCount(0);
  await expect(locations.getByText('100%')).toBeVisible();
  await expect(dashboard.getByRole('region',{name:'Top pages'}).getByText('Home')).toHaveCount(0);
  await dashboard.getByRole('button',{name:'Show full period'}).click();
  await dashboard.getByRole('button',{name:/New accounts/}).click();
  await dashboard.getByRole('button',{name:/Nov 18 .*0 new accounts/}).focus();
  await expect(dashboard.getByRole('tooltip')).toHaveText('Nov 18 · 0');
  await expect(dashboard.getByText('Promote Play')).toBeVisible();
  await dashboard.getByLabel('Date range').selectOption('7');
  expect(periods[0]).toBe(30);
  await expect.poll(() => periods.at(-1)).toBe(7);
  expect(visits).toHaveLength(1);
  await dashboard.getByLabel('Email to exclude').fill('friend@example.test');
  await dashboard.getByRole('button', { name: 'Add email' }).click();
  await expect(dashboard.getByText('friend@example.test', { exact: true })).toBeVisible();
  const toggle = dashboard.getByRole('checkbox', { name: 'Exclude my account and added accounts' });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(dashboard.locator('.site-analytics-totals').getByText('42', { exact: true })).toBeVisible();
  owner = false;
  await page.reload();
  await expect(dashboard.getByRole('heading',{name:'Top pages'})).toBeVisible();
  await expect(dashboard.getByLabel('Email to exclude')).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  await dashboard.getByLabel('Date range').selectOption('90');
  await expect(dashboard.locator('.site-analytics-bars button')).toHaveCount(90);
  await checkAlignment();
  await dashboard.locator('.site-analytics-bars button').last().click();
  await expect(dashboard.getByRole('tooltip')).toContainText('· 2');
  await expect(dashboard.getByRole('button',{name:'Show full period'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const requests = periods.length;
  admin = false;
  await page.reload();
  await expect(page.getByText('Administrator access required.')).toBeVisible();
  await expect(page.getByRole('button',{name:/^(Admin|Analytics)$/})).toHaveCount(0);
  await expect(dashboard).toHaveCount(0);
  expect(periods).toHaveLength(requests);
});

test('account deletion requires confirmation, handles a failed request, and clears the signed-in session', async ({page}) => {
 await connected(page);
 let attempts = 0;
 await page.route('**/functions/v1/chess', async route => {
  expect(route.request().postDataJSON()).toEqual({action:'delete_account', confirm:true});
  attempts++;
  if (attempts === 1) await route.fulfill({status:500, json:{error:'Your account could not be deleted. Please try again.'}});
  else await route.fulfill({json:{deleted:true}});
 });
 await page.route('**/auth/v1/logout?*', route => route.fulfill({status:204}));
 await page.goto('/#profile');
 const button = page.getByRole('button', {name:'Delete account', exact:true});
 await button.click();
 const dialog = page.getByRole('dialog', {name:'Delete your Matein4 account?'});
 await dialog.getByRole('button', {name:'Cancel', exact:true}).click();
 expect(attempts).toBe(0);
 await button.click();
 const confirm = dialog.getByRole('button', {name:'Permanently delete account', exact:true});
 await confirm.click();
 await expect(dialog.getByRole('alert')).toContainText('could not be deleted');
 await confirm.click();
 await expect(dialog).toHaveCount(0);
 await expect.poll(() => page.evaluate(() => localStorage.getItem('sb-abcdefghijklmnopqrst-auth-token'))).toBeNull();
 await page.goto('/#profile');
 await expect(button).toHaveCount(0);
 expect(attempts).toBe(2);
});

test('chat report and block actions hide a sender and update the Account block list', async ({page}) => {
 await connected(page);
 let blocked = false;
 let reports = 0;
 await page.route('**/rest/v1/player_blocks?*', route => route.fulfill({json:blocked ? [{blocked:peer}] : []}));
 await page.route('**/rest/v1/rpc/set_player_block', async route => {
  const body = route.request().postDataJSON();
  expect(body.p_player).toBe(peer);
  blocked = body.p_block;
  await route.fulfill({status:204});
 });
 await page.route('**/rest/v1/rpc/report_community_content', async route => {
  expect(route.request().postDataJSON()).toEqual({p_source:'global',p_item:'1'});
  reports++;
  await route.fulfill({status:204});
 });
 await page.goto('/');
 await page.getByRole('button', {name:'Open global chat', exact:true}).click();
 const message = page.locator('.chat-entry').filter({hasText:'Initial message'});
 await message.getByRole('button',{name:'Report message'}).click();
 await expect(page.getByText('Reported for review.',{exact:true})).toBeVisible();
 expect(reports).toBe(1);
 await message.getByRole('button',{name:'Block player'}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Block player',exact:true}).click();
 await expect(message).toHaveCount(0);
 await page.goto('/#profile');
 await page.getByText('Blocked players',{exact:true}).click();
 await page.getByRole('button',{name:'Unblock',exact:true}).click();
 await expect(page.getByText('No blocked players.',{exact:true})).toBeVisible();
});

test('guests can register from Home on desktop and log in on mobile', async ({page}) => {
  await connected(page, false);
  for (const width of [1280, 390]) {
    await page.setViewportSize({width, height: 820});
    await page.goto('/');
    await expect(page.locator('.home-intro')).not.toContainText('Create a free account to play with friends.');
    if(width===390){
      await page.getByRole('button',{name:'Log In',exact:true}).click();
      await expect(page.getByRole('heading',{name:'Sign in',level:1})).toBeVisible();
      await page.getByRole('button',{name:'Create an account',exact:true}).click();
    } else await page.locator('.sidebar').getByRole('button',{name:'Create account'}).click();
    await expect(page.getByRole('heading', {name:'Create account',level:1})).toBeVisible();
    await expect(page.getByLabel('Username',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Already have an account?'}).click();
    await expect(page.getByRole('heading', {name:'Sign in',level:1})).toBeVisible();
  }
});

test("online arrows rebuild compact history and follow new moves without submitting a turn", async ({page}) => {
  const env = await connected(page), initial = env.c.fen();
  env.c.move("e4"); env.c.move("e5"); env.c.move("Nf3");
  env.room.state = {...env.room.state, initial, fen:env.c.fen(), positions:[initial,env.c.fen()],
    moves:["e2e4","e7e5","g1f3"], notation:["e4","e5","Nf3"]};
  await page.goto("/#play/online/"+roomId);
  await page.getByRole("button",{name:"f3, white knight",exact:true}).press("ArrowLeft");
  await expect(page.getByRole("button",{name:"g1, white knight",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"e5, black pawn",exact:true})).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("button",{name:"e7, black pawn",exact:true})).toBeVisible();
  await expect.poll(()=>env.joins.some(j=>j.topic==="realtime:room-"+roomId)).toBe(true);
  env.c.move("Nc6");
  env.emit("rooms",{...env.room,revision:1,state:{...env.room.state,fen:env.c.fen(),positions:[initial,env.c.fen()],
    moves:[...env.room.state.moves,"b8c6"],notation:[...env.room.state.notation,"Nc6"]}});
  await expect(page.getByRole("button",{name:"c6, black knight",exact:true})).toBeVisible();
  expect(env.actions.filter(a=>a.action==="move")).toEqual([]);
});

test("Admin can show Detective, hide every main tab and still reopen settings", async ({page}) => {
  await connected(page);
  const tabs: Record<string,boolean> = {detective:false};
  await page.route("**/rpc/is_site_admin", route => route.fulfill({json:true}));
  await page.route("**/rpc/navigation_visibility", route => route.fulfill({json:tabs}));
  await page.route("**/rpc/set_navigation_tab", route => {
    const {p_tab,p_enabled} = route.request().postDataJSON();
    tabs[p_tab] = p_enabled;
    return route.fulfill({json:tabs});
  });
  await page.goto("/#profile/admin");
  const controls = page.getByRole("region",{name:"Navigation tabs"});
  const detective = controls.getByRole("checkbox",{name:"Detective"});
  const nav = page.getByRole("navigation",{name:"Main navigation"});
  await expect(nav.locator("[data-nav]")).toHaveCount(11);
  const dailyChat=controls.getByRole("checkbox",{name:"Daily puzzle chat"});
  await expect(dailyChat).not.toBeChecked();
  await dailyChat.click();
  await expect(dailyChat).toBeChecked();
  await expect(detective).not.toBeChecked();
  await detective.click();
  await expect(nav.locator('[data-nav="research"] + [data-nav="detective"] + [data-nav="library"]')).toHaveCount(1);
  await page.reload();
  await expect(detective).toBeChecked();
  await expect(dailyChat).toBeChecked();
  for (const toggle of await controls.getByRole("checkbox",{name:/^(?!Global chat$)/}).all()) await toggle.click();
  await expect(nav.locator("[data-nav]")).toHaveCount(0);
  await page.getByRole("button",{name:"Open profile"}).click();
  await page.getByRole("button",{name:"Admin",exact:true}).click();
  await detective.click();
  await expect(nav.locator("[data-nav]")).toHaveText(["Detective"]);
});

test('Profile tabs stay mounted and aligned while switching sections as an admin', async ({page}) => {
  await connected(page);
  await page.route('**/rest/v1/rpc/is_site_admin', route => route.fulfill({json:true}));
  await page.goto('/#profile');
  const bar = page.getByRole('group', {name:'Profile sections'});
  await expect(bar.getByRole('button',{name:'Admin'})).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const original = await bar.elementHandle();
  for (const width of [1600, 520, 390, 320]) {
    await page.setViewportSize({width,height:900});
    const bounds = await bar.boundingBox();
    for (const name of ['Controls','Customize','Admin','Analytics','Account']) {
      const tab = bar.getByRole('button',{name,exact:true});
      await tab.click();
      await expect(tab).toHaveAttribute('aria-pressed','true');
      expect(await original.evaluate(el=>el.isConnected)).toBe(true);
      expect(await bar.boundingBox()).toEqual(bounds);
    }
  }
});

test("a public wait becomes a clearly marked unrated bot game", async ({page}) => {
  const {room} = await connected(page);
  room.host = uid;
  room.status = "waiting";
  room.members = room.members.slice(0,1);
  room.settings.botAt = Date.now()+3500;
  let claimed = 0;
  await page.route("**/rpc/claim_queue_bot", async route => {
    expect(route.request().postDataJSON().p_room).toBe(roomId);
    claimed++;
    room.status = "playing";
    room.revision++;
    room.settings = {bot:true,botRating:1217};
    await route.fulfill({json:0});
  });
  await page.goto("/#play/online/"+roomId);
  await expect(page.getByRole("button",{name:"Wait for a person"})).toBeVisible();
  await expect(page.getByText("Unrated · Bot opponent")).toBeVisible({timeout:8000});
  await expect(page.locator(".player-top .online-player-identity b")).toHaveText("DontFlagMe");
  await expect(page.locator(".player-top")).toContainText("1217");
  expect(claimed).toBe(1);
});

test("bot names display without a suffix for players and admins", async ({page}) => {
  const {room} = await connected(page);
  room.members = room.members.slice(0,1);
  room.settings = {bot:true,botRating:1217};
  let admin = true;
  await page.route("**/rpc/is_site_admin", route => route.fulfill({ json: admin }));
  await page.goto("/#play/online/"+roomId);
  const name = page.locator(".player-top .online-player-identity b");
  await expect(name).toHaveText("DontFlagMe");
  await expect(page.getByText("Unrated · Bot opponent")).toBeVisible();
  admin = false;
  await page.reload();
  await expect(name).toHaveText("DontFlagMe");
  await expect(page.getByText("Unrated · Bot opponent")).toBeVisible();
});

test("admin can disable matchmaking bots across reloads", async ({page}) => {
  await connected(page);
  let enabled = true;
  await page.route("**/rpc/is_site_admin", r=>r.fulfill({json:true}));
  await page.route("**/rpc/queue_bots_enabled", r=>r.fulfill({json:enabled}));
  await page.route("**/rpc/set_queue_bots_enabled", r=>{
    enabled=r.request().postDataJSON().p_enabled;
    return r.fulfill({status:204});
  });
  await page.goto("/#profile/admin");
  const toggle = page.getByRole("checkbox",{name:"Online matchmaking bots"});
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect.poll(()=>enabled).toBe(false);
  await page.reload();
  await expect(toggle).toBeEnabled();
  await expect(toggle).not.toBeChecked();
});

test("waiting for a person keeps the seat open across a reload", async ({page}) => {
  const {room} = await connected(page);
  room.host = uid;
  room.status = "waiting";
  room.members = room.members.slice(0,1);
  room.settings.botAt = Date.now()+5000;
  let claims = 0;
  await page.route("**/rpc/claim_queue_bot", r=>{claims++;return r.fulfill({json:0});});
  await page.route("**/rpc/wait_for_human", r=>{
    delete room.settings.botAt;
    room.revision++;
    return r.fulfill({status:204});
  });
  await page.goto("/#play/online/"+roomId);
  const wait = page.getByRole("button",{name:"Wait for a person"});
  await wait.click();
  await expect.poll(()=>room.settings.botAt).toBeUndefined();
  await page.reload();
  await expect(page.getByText("Waiting for players")).toBeVisible();
  await expect(wait).toHaveCount(0);
  expect(claims).toBe(0);
});

test("a missed broadcast and temporary claim failures do not disable bot pairing",async ({page})=>{
  const {room}=await connected(page);
  Object.assign(room,{host:uid,status:"waiting",members:room.members.slice(0,1),settings:{bot:false,botAt:Date.now()}});
  let attempts=0, optOuts=0;
  await page.route("**/rpc/wait_for_human",r=>{optOuts++;return r.fulfill({status:204});});
  await page.route("**/rpc/claim_queue_bot",r=>{
    if (++attempts <= 3) return r.fulfill({status:503,json:{message:"Connection interrupted"}});
    room.status="playing";
    room.revision++;
    room.settings={bot:true,botRating:1194};
    return r.fulfill({json:0});
  });
  await page.goto("/#play/online/"+roomId);
  await expect(page.getByText("DontFlagMe",{exact:true})).toBeVisible({timeout:15000});
  expect(optOuts).toBe(0);
});

test('running clock stands out and neither clock covers material after flipping', async ({page}) => {
  const env = await connected(page);
  env.c.move("e4");
  env.c.move("d5");
  env.c.move("exd5");
  Object.assign(env.room.state, {
    fen: env.c.fen(), moves: ["e2e4", "d7d5", "e4d5"], notation: ["e4", "d5", "exd5"],
    clock: {remaining: {w:180000,b:180000},startedAt:Date.now()},
  });
  await page.goto('/#play/online/'+roomId);
  const active = page.getByRole("timer", {name:"Black clock"});
  await expect(active).toHaveCSS("background-color", "rgb(255, 223, 135)");
  await expect(page.getByRole("timer", {name:"White clock"})).toHaveCSS("background-color", "rgb(48, 41, 36)");
  const board = page.locator(".online-match .board");
  const panel = page.locator(".online-match > .side-panels");
  await expect.poll(async () => {
    const b = (await board.boundingBox())!;
    return Math.abs((await panel.boundingBox())!.x - b.x - b.width - 113);
  }).toBeLessThan(2);
  for (const width of [1440, 390]) {
    await page.setViewportSize({width, height: width === 390 ? 844 : 1000});
    for (const top of [false,true]) {
      const icon = active.locator(".running-clock-icon");
      await expect(icon).toBeVisible();
      await expect(icon.locator("circle").first()).toHaveAttribute("fill", "#fffaec");
      const face = (await icon.boundingBox())!;
      const digits = (await active.locator(".clock-digits").boundingBox())!;
      expect(face.width).toBeGreaterThanOrEqual(24);
      expect(face.x + face.width).toBeLessThan(digits.x);
      expect(Math.abs(face.y + face.height / 2 - digits.y - digits.height / 2)).toBeLessThan(1);
      const badge = page.locator(top ? ".material-top" : ".material-imbalance");
      await expect(badge).toHaveText("+1");
      const count = (await badge.boundingBox())!;
      const timer = (await page.getByRole("timer", {name:"White clock"}).boundingBox())!;
      expect(top ? count.y - timer.y - timer.height : timer.y - count.y - count.height).toBeGreaterThan(1);
      await page.keyboard.press("f");
    }
  }
});

test("online king drop on the rook submits a standard castle", async ({page}) => {
  const env = await connected(page);
  for (const san of ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"]) {
    const move = env.c.move(san);
    env.room.state.moves.push(move.from + move.to);
    env.room.state.notation.push(move.san);
    env.room.state.positions.push(env.c.fen());
  }
  env.room.state.fen = env.c.fen();
  await page.goto('/#play/online/'+roomId);
  await page.getByLabel("e1, white king", {exact:true}).dragTo(page.getByLabel("h1, white rook", {exact:true}));
  await expect.poll(() => env.actions.some(a => a.move === "e1g1")).toBe(true);
  await expect(page.getByLabel("f1, white rook", {exact:true})).toBeVisible();
  expect(env.room.state.notation.at(-1)).toBe("O-O");
});

for (const [scenario, fen, move, reply, executes] of [
  ["pawn recapture on a friendly piece", "7k/8/8/3p4/4P3/3P4/8/7K b - - 0 1", "d3e4", "dxe4", true],
  ["rook through a moving blocker", "7k/8/8/8/n7/8/8/R6K b - - 0 1", "a1a7", "Nb6", true],
  ["rook through a remaining blocker", "7k/8/8/8/n7/8/8/R6K b - - 0 1", "a1a7", "Kg8", false],
  ["pawn capture on a vacant square", "7k/3p4/8/8/4P3/8/8/7K b - - 0 1", "e4d5", "d5", true],
  ["en passant before the double step", "7k/3p4/8/4P3/8/8/8/7K b - - 0 1", "e5d6", "d5", true],
  ["pawn capture without a target", "7k/3p4/8/8/4P3/8/8/7K b - - 0 1", "e4d5", "d6", false],
] as const) {
  test("online premove checks the new position for " + scenario, async ({page}) => {
    const env = await connected(page);
    env.c.load(fen);
    Object.assign(env.room.state, {fen, initial:fen, positions:[fen]});
    await page.goto('/#play/online/'+roomId);
    await expect.poll(() => env.joins.length).toBeGreaterThan(0);
    const square = (s:string) => page.locator(`.board-square[aria-label^="${s},"]`);
    const from = square(move.slice(0,2)), to = square(move.slice(2));
    if (move.startsWith("a1")) await from.dragTo(to);
    else { await from.click(); await to.click(); }
    await expect(page.locator('.queued-moves')).toBeVisible();
    expect(env.actions).toHaveLength(0);
    const played = env.c.move(reply);
    Object.assign(env.room.state, {fen:env.c.fen(),positions:[fen,env.c.fen()],moves:[played.lan],notation:[played.san]});
    env.room.revision++;
    env.emit('rooms',structuredClone(env.room));
    await expect(page.locator('.queued-moves')).toHaveCount(0);
    if (executes) await expect.poll(() => env.actions.map(a => a.move)).toEqual([move]);
    else {
      await expect(from).toHaveAttribute("aria-label", /white/);
      expect(env.actions).toHaveLength(0);
    }
  });
}

test("Play ignores redundant new-game and unassigned keys and never loads setup as a room", async ({ page }) => {
  const env = await connected(page);
  await page.goto("/#play");
  await page.locator(".clock-trigger").click();
  const five = page.getByRole("button", { name:"5", exact:true });
  await five.click();
  await page.keyboard.press("n");
  await page.keyboard.press("j");
  await expect(page).toHaveURL(/#play$/);
  await expect(page.locator(".clock-trigger strong")).toHaveText("5");
  await page.goto("/#play/setup");
  await expect(page.getByRole("button", {name:"Start",exact:true})).toBeVisible();
  await page.goto("/#play/online/"+roomId);
  await expect(page.locator(".online-match .board")).toBeVisible();
  await page.keyboard.press("n");
  await expect(page.locator(".online-match .board")).toBeVisible();
  expect(env.requests.filter(url => url.pathname.endsWith("/rooms") && url.searchParams.has("id"))
    .every(url => url.searchParams.get("id") === "eq."+roomId)).toBe(true);
  expect(env.actions).toHaveLength(0);
});

for (const capture of [false, true]) {
  test(`opponent reply ${capture ? "clears a captured selection" : "keeps the selected pawn for a new capture"}`, async ({page}) => {
    const env = await connected(page);
    const fen = "7k/8/8/3p4/4P3/3P4/8/7K b - - 0 1";
    env.c.load(fen);
    Object.assign(env.room.state, {fen, initial:fen, positions:[fen]});
    await page.goto('/#play/online/'+roomId);
    await expect.poll(() => env.joins.length).toBeGreaterThan(0);
    const selected = page.getByLabel(capture ? "e4, white pawn" : "d3, white pawn", {exact:true});
    await selected.click();
    await expect(selected).toHaveClass(/selected/);
    env.c.move("dxe4");
    Object.assign(env.room.state, {fen:env.c.fen(),positions:[fen,env.c.fen()],moves:["d5e4"],notation:["dxe4"]});
    env.room.revision++;
    env.emit('rooms',structuredClone(env.room));
    const target = page.getByLabel("e4, black pawn", {exact:true});
    await expect(target).toBeVisible();
    if (capture) {
      await expect(page.locator(".board-square.selected")).toHaveCount(0);
      expect(env.actions).toHaveLength(0);
    } else {
      await expect(selected).toHaveClass(/selected/);
      await target.click();
      await expect.poll(() => env.actions.map(action => action.move)).toEqual(["d3e4"]);
      await expect(page.locator(".board-square.selected")).toHaveCount(0);
    }
  });
}

test("both players get a score after a bot wins", async ({page}) => {
  const {room} = await connected(page);
  room.members = room.members.slice(0,1);
  room.settings = {bot:true,botRating:1217};
  room.state.result = "0-1";
  room.status = "finished";
  await page.goto("/#play/online/"+roomId);
  await expect(page.locator(".player-bottom .score-loss")).toHaveText("0");
  await expect(page.locator(".player-top .score-win")).toHaveText("1");
});

for (const login of ['gAmBiT king', 'chess@example.test']) {
  test('sign in opens Home and keeps the saved name for ' + login, async ({ page }) => {
    await connected(page, false);
    const password = 'legacy7';
    const user = { id: uid, email:'chess@example.test', app_metadata:{provider:'email'}, user_metadata:{}, aud:'authenticated' };
    const payload = Buffer.from(JSON.stringify({sub:uid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');
    const tokens = {access_token:'e30.'+payload+'.dGVzdA',refresh_token:'test-refresh'};
    await page.route('**/auth/v1/user', r=>r.fulfill({json:user}));
    await page.route('**/rest/v1/profiles?*', r=>r.fulfill({json:{id:uid,screen_name:'Gambit King',username:'player_generated',country:'US'}}));
    const byEmail = login.includes('@');
    const endpoint = byEmail ? '**/auth/v1/token*' : '**/functions/v1/username-login';
    await page.route(endpoint, async r => {
      const body = r.request().postDataJSON();
      if (body.password !== password) return r.fulfill({status:401,json:{error:'Sign-in failed'}});
      expect(body[byEmail ? 'email' : 'username']).toEqual(login);
      await r.fulfill({json:byEmail ? {...tokens, user,token_type:'bearer',expires_in:3600} : tokens});
    });
    await page.goto('/#signin');
    const field = page.getByLabel('Email or username',{exact:true});
    await field.fill('  '+login+'  ');
    const pw = page.getByLabel('Password',{exact:true});
    const button = page.locator('.account-form form').getByRole('button',{name:'Sign in',exact:true});
    if (!byEmail) {
      await pw.fill('incorrect-password');
      await button.click();
      await expect(page.getByRole('alert')).toContainText('Check your username and password');
    }
    await pw.fill(password);
    await button.click();
    await expect(page).toHaveURL(/#home$/);
    await page.goto('/#profile');
    await expect(page.getByLabel('Username',{exact:true})).toHaveValue('Gambit King');
  });
}

test('account backups restore repertoire on a fresh browser and leave guest data private',async({page,browser})=>{
  const {backups}=await connected(page);
  await page.goto('/#learn/repertoire');
  await page.getByRole('button',{name:'Add category'}).click();
  await page.getByLabel('Category name').fill('My tournament lines');
  await page.getByRole('button',{name:'Create',exact:true}).click();
  await expect.poll(()=>backups.repertoire?.revision).toBe(1);
  expect(JSON.stringify(backups)).toContain('My tournament lines');
  expect(await page.evaluate(()=>localStorage.getItem('novachess-library-v2'))).toBeNull();

  const other=await browser.newPage();
  try {
    const second=await connected(other);
    Object.assign(second.backups,backups);
    await other.goto(new URL('/#learn/repertoire',page.url()).href);
    await expect(other.getByText('My tournament lines',{exact:true}).first()).toBeVisible();
    await other.route('**/auth/v1/logout*',r=>r.fulfill({status:204}));
    await other.getByRole('button',{name:'Open profile'}).first().click();
    await expect(other.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
    await expect(other.getByText(/Account backups|Download backup|Restore history|Recover browser data/)).toHaveCount(0);
    await other.getByRole('button',{name:'Sign out',exact:true}).click();
    await other.locator('.profile-online').getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(other.getByLabel('Email or username')).toBeVisible();
    expect(await other.evaluate(()=>localStorage.getItem('novachess-library-v2')??'')).not.toContain('My tournament lines');
  } finally { await other.close(); }
});

test('failed cloud writes survive reload, retry, and preserve conflicting versions',async({page})=>{
  const {backups}=await connected(page);
  await page.route('**/rpc/save_account_backup',r=>r.fulfill({status:503,json:{message:'offline'}}));
  await page.goto('/#learn/repertoire');
  const add=async (name:string)=>{
    await page.getByRole('button',{name:'Add category'}).click();
    await page.getByLabel('Category name').fill(name);
    await page.getByRole('button',{name:'Create',exact:true}).click();
  };
  await add('Offline lines');
  await expect.poll(async()=>JSON.stringify(await savedSection(page,'repertoire'))).toContain('Offline lines');
  await page.unroute('**/rpc/save_account_backup');
  await page.reload();
  await expect.poll(()=>backups.repertoire?.revision).toBe(1);
  await expect(page.getByText('Offline lines',{exact:true}).first()).toBeVisible();
  backups.repertoire.revision=2;
  await add('Another line');
  await page.getByRole('button',{name:'Open profile'}).first().click();
  await expect(page.getByText(/Changes on another device/)).toBeVisible();
  expect(JSON.stringify(backups)).not.toContain('Another line');
  expect(JSON.stringify(await savedSection(page,'repertoire'))).toContain('Another line');
});

test("sign out clears the device even if the server is unavailable", async ({page}) => {
  await connected(page);
  await page.route("**/auth/v1/logout*", route => route.fulfill({status: 503, json: {message: "Unavailable"}}));
  await page.goto("/#profile");
  await page.getByRole("button", {name:"Sign out", exact:true}).click();
  await page.locator(".profile-online").getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page.getByLabel("Email or username")).toBeInViewport();
  await expect(page.getByText("Blocked players", {exact:true})).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("sb-abcdefghijklmnopqrst-auth-token"))).toBeNull();
});

test("account actions align and blocked players have the last card", async ({page}) => {
  await connected(page);
  await page.goto("/#profile");
  const section = page.getByRole("region", {name:"Blocked players"});
  await expect(section).toBeAttached();
  await expect(page.locator(".profile-page-layout > .card").last()).toHaveAttribute("aria-label","Blocked players");
  await expect(page.locator(".profile-page-layout > :last-child")).toHaveText("Privacy & source");
  for (const width of [1440,390,320]) {
    await page.setViewportSize({width, height:820});
    const bounds = await page.locator(".settings-actions button").evaluateAll(buttons =>
      buttons.map(b => b.getBoundingClientRect().height));
    expect(bounds).toHaveLength(3);
    expect(new Set(bounds).size).toBe(1);
  }
});

test("hosted verification returns the original browser to Home and handles other devices", async ({page}) => {
  await connected(page,false);
  await page.goto("/?code=already-confirmed");
  await expect(page.getByText("Sign in to continue on this device.")).toBeVisible();
  await expect(page).toHaveURL(/#signin\/continue$/);
  await page.goto("/?error_code=otp_expired");
  await expect(page.getByRole("button",{name:"Send new link"})).toBeVisible();
  await page.goto("/#signin/signup");
  const user={id:uid,email:"new@example.test",aud:"authenticated",app_metadata:{provider:"email"},user_metadata:{screen_name:"ClubPlayer"},created_at:new Date().toISOString()};
  await page.route("**/auth/v1/signup*",r=>r.fulfill({json:user}));
  await page.getByLabel("Username",{exact:true}).fill("ClubPlayer");
  await page.getByLabel("Country",{exact:true}).selectOption("US");
  await page.getByLabel("Email",{exact:true}).fill(user.email);
  await page.getByLabel("Password",{exact:true}).fill("Fake-password-123");
  await page.getByRole("button",{name:"Create account",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Check your email"})).toBeVisible();
  const payload=Buffer.from(JSON.stringify({sub:uid,role:"authenticated",exp:Math.floor(Date.now()/1000)+3600})).toString("base64url");
  let exchanged=false;
  await page.route("**/auth/v1/token*",r=>{
    const body=r.request().postDataJSON();
    exchanged=!!body.code_verifier && body.auth_code==="one-use";
    return r.fulfill({json:{access_token:`e30.${payload}.test`,refresh_token:"test-refresh",token_type:"bearer",expires_in:3600,user}});
  });
  await page.goto("/?code=one-use");
  await expect(page).toHaveURL(/#home$/);
  await expect(page.locator(".home-intro")).toBeVisible();
  expect(exchanged).toBe(true);
});

test('sign-in card stands alone on desktop and mobile, including from Account', async ({page}) => {
  await connected(page,false);
  await page.goto('/#profile');
  await expect(page.locator('.account-form')).toHaveCount(0);
  await page.locator('.profile-online').getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('button',{name:'Continue with Google'})).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  for (const [width,height] of [[1440,960],[390,844],[320,480]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator('.sidebar,.topbar,.profile-settings,.site-background,#sidebar-chat')).toHaveCount(0);
    const card=await page.locator('.account-form').boundingBox();
    expect(Math.abs(card!.x+card!.width/2-width/2)).toBeLessThan(2);
    if (height>600) expect(Math.abs(card!.y+card!.height/2-height/2)).toBeLessThan(2);
    expect(card!.y).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.getByRole('button',{name:'Forgot password?'}).click();
  await expect(page.getByRole('button',{name:'Send reset link'})).toBeVisible();
});

test('Lobby posts a human challenge with the selected clock and lets the host cancel', async ({page})=>{
  const env=await connected(page);
  Object.assign(env.room,{status:'waiting',host:uid,members:[{id:uid,team:'w'}],settings:{bot:false,lobby:true}});
  await page.goto('/#play');
  await page.getByRole('button',{name:'Lobby',exact:true}).click();
  await expect(page.getByText(/No open challenges/)).toBeVisible();
  await expect(page.locator('.clock-trigger')).toHaveCount(0);
  await page.getByRole('button',{name:'Create challenge'}).click();
  await expect(page.getByLabel('Lobby variant')).toHaveValue('chess');
  await expect(page.getByLabel('Lobby variant').locator('option[value=""]')).toHaveCount(0);
  await page.locator('.clock-trigger').click();await page.getByRole('button',{name:'3|2',exact:true}).click();
  await page.locator('.challenge-lobby').getByRole('button',{name:'Play',exact:true}).click();
  await expect(page.getByRole('button',{name:'Cancel challenge'})).toBeVisible();
  expect(env.actions[0]).toMatchObject({action:'create',lobby:true,bot:false,timeControlSeconds:180,incrementSeconds:2});
  await page.getByRole('button',{name:'Cancel challenge'}).click();
  await expect(page.getByRole('button',{name:'Open challenges'})).toHaveAttribute('aria-pressed','true');
  expect(env.actions[1]).toMatchObject({action:'leave',room:roomId});
});

test('Lobby accepts a specific challenge on mobile and handles a taken seat', async ({page})=>{
  const env=await connected(page);
  await page.setViewportSize({width:360,height:740});
  await page.route('**/rest/v1/open_challenges?*',route=>route.fulfill({json:[
    {id:roomId,host:peer,username:'KnightOwl',rating:1578,seconds:300,increment:0,variant:'chess'}
  ]}));
  await page.goto('/#play/lobby');
  await expect(page.getByText('KnightOwl')).toBeVisible();
  await expect(page.getByText('5 + 0')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.route('**/functions/v1/chess',route=>route.fulfill({json:{error:'The opponent seat is taken.'}}),{times:1});
  await page.locator('.challenge-row button').click();
  await expect(page.getByText(/That challenge closed/)).toBeVisible();
  await page.locator('.challenge-row button').click();
  await expect(page).toHaveURL(new RegExp(roomId));
  expect(env.actions[0]).toMatchObject({action:'join',lobby:true,matchmaking:true,room:roomId});
});

test('Search switches to Lobby where all variants appear together and can be posted and canceled', async ({page})=>{
  const env=await connected(page);
  Object.assign(env.room,{status:'waiting',variant:'atomic',host:uid,members:[{id:uid,team:'w'}],settings:{bot:false,lobby:true}});
  await page.route('**/rest/v1/open_challenges?*',route=>route.fulfill({json:[
    {id:roomId,host:peer,username:'KnightOwl',rating:1578,seconds:300,increment:0,variant:'chess'},
    {id:roomId.replace('aaaaaaaa','bbbbbbbb'),host:peer,username:'Rook',rating:1620,seconds:0,increment:0,variant:'atomic'}
  ]}));
  await page.goto('/#play');
  const tabs=page.getByRole('group',{name:'Online play'});
  await expect(tabs.getByText('Search')).toHaveAttribute('aria-pressed','true');
  await tabs.getByText('Lobby').click();
  await expect(page.getByLabel('Lobby variant')).toHaveCount(0);
  await expect(page.locator('.challenge-row')).toContainText(['Standard', 'Atomic']);
  await page.getByRole('button',{name:'Create challenge'}).click();
  await expect(page.locator('.challenge-row')).toHaveCount(0);
  await page.getByLabel('Lobby variant').selectOption('atomic');
  await expect(page.getByLabel('Lobby variant')).toHaveValue('atomic');
  await expect(page.getByRole('group',{name:'Time control'})).toHaveCount(0);
  await page.locator('.challenge-lobby').getByRole('button',{name:'Play',exact:true}).click();
  await expect(page).toHaveURL(/#variants\/online/);
  expect(env.actions[0]).toMatchObject({action:'create',variant:'atomic',lobby:true,bot:false});
  await page.getByRole('button',{name:'Cancel challenge'}).click();
  await expect(page).toHaveURL(/#play\/lobby/);
});

test('Mobile clock dropdown remembers the last preset across reloads and Lobby',async({page})=>{
  const env=await connected(page);
  await page.setViewportSize({width:360,height:720});
  await page.addInitScript(() => {
    if (!localStorage.getItem("matein4.lastOnlineClock"))
      localStorage.setItem("matein4.lastOnlineClock", "900:10");
  });
  await page.goto('/#play');
  const trigger=page.locator('.clock-trigger');
  await expect(trigger.locator('strong')).toHaveText('3');
  await trigger.click();
  await expect(page.locator('.clock-presets button')).toHaveCount(16);
  await page.getByRole('button',{name:'10|10',exact:true}).click();
  await expect(trigger).toHaveAttribute('aria-expanded','false');
  await page.reload();
  await expect(trigger).toContainText('10|10');
  await page.getByRole('button',{name:'Lobby',exact:true}).click();
  await page.getByRole('button',{name:'Create challenge'}).click();
  await expect(trigger).toContainText('Rapid');
  await trigger.click();
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded','false');
  await trigger.click();
  await expect(page.locator('.clock-options')).toBeVisible();
  await page.locator('.challenge-lobby').getByRole('button',{name:'Play',exact:true}).click();
  await expect.poll(()=>env.actions[0]).toMatchObject({timeControlSeconds:600,incrementSeconds:10});
});

test("two players exchange live moves before the first HTTP acknowledgement", async ({page, browser}) => {
  const black = await browser.newPage({baseURL: "http://127.0.0.1:4191"});
  let release!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  try {
    const whiteEnv = await connected(page);
    const blackEnv = await connected(black, true, peer);
    const room = whiteEnv.room;
    room.state.clock = {remaining:{w:180000,b:180000}, startedAt:Date.now()};
    Object.assign(blackEnv.room, room);
    const chess = new Chess();
    for (const client of [page, black]) {
      await client.route("**/rest/v1/rpc/room_broadcast_ready", r => r.fulfill({json:true}));
      await client.route("**/functions/v1/chess", async route => {
        const {move,revision} = route.request().postDataJSON();
        expect(revision).toBe(room.revision);
        expect(client === page).toBe(chess.turn() === "w");
        const played = chess.move(move);
        room.state.moves.push(move);
        room.state.notation.push(played.san);
        room.state.fen = chess.fen();
        room.state.clock.startedAt = Date.now();
        room.revision++;
        const snapshot = structuredClone(room);
        whiteEnv.broadcast(snapshot);
        blackEnv.broadcast(snapshot);
        if (revision === 0) await delayed;
        await route.fulfill({json:snapshot});
      });
    }
    await Promise.all([page,black].map(client => client.goto("/#play/online/" + roomId)));
    for (const env of [whiteEnv,blackEnv]) {
      await expect.poll(() => env.joins.some(j=>j.topic==="realtime:room:"+roomId)).toBe(true);
    }
    const square = (client: Page, name: string) => client.getByRole("button",{name,exact:true});
    await square(page, "e2, white pawn").click();
    await square(page, "e4, empty").click();
    await expect(square(black, "e4, white pawn")).toBeVisible();
    await square(black, "e7, black pawn").click();
    await square(black, "e5, empty").click();
    await expect(square(page, "e5, black pawn")).toBeVisible();
    release();
    await expect(page.getByRole("timer",{name:"White clock"})).toHaveClass(/is-active/);
    expect(room.state.moves).toEqual(["e2e4","e7e5"]);
  } finally {
    release();
    await black.close();
  }
});

test("a stalled realtime join recovers the opponent move without a tab switch", async ({page}) => {
  const env = await connected(page);
  await page.routeWebSocket("wss://abcdefghijklmnopqrst.supabase.co/**", socket => {
    socket.onMessage(() => {});
  });
  await page.goto("/#play/online/" + roomId);
  await expect(page.getByRole("button",{name:"e2, white pawn",exact:true})).toBeVisible();
  env.c.move("e4");
  env.room.state.fen = env.c.fen();
  env.room.state.moves.push("e2e4");
  env.room.state.notation.push("e4");
  env.room.revision++;
  await expect(page.getByRole("button",{name:"e4, white pawn",exact:true})).toBeVisible();
});

test("a lost HTTP response after commit preserves the move without a false error", async ({page}) => {
  const env = await connected(page);
  let attempts = 0;
  await page.route("**/functions/v1/chess", async route => {
    attempts++;
    env.c.move("e4");
    env.room.state.fen = env.c.fen();
    env.room.state.moves = ["e2e4"];
    env.room.state.notation = ["e4"];
    env.room.revision = 1;
    await route.fulfill({status:502,json:{error:"Lost response"}});
  });
  await page.goto("/#play/online/" + roomId);
  await page.getByRole("button",{name:"e2, white pawn",exact:true}).click();
  const recovered = page.waitForResponse(response => response.url().includes("/rest/v1/rooms?") && attempts > 0);
  await page.getByRole("button",{name:"e4, empty",exact:true}).click();
  await recovered;
  await expect(page.getByRole("button",{name:"e4, white pawn",exact:true})).toBeVisible();
  await expect(page.getByText("Lost response")).toHaveCount(0);
  expect(attempts).toBe(1);
});

test('Workshop names sync privately without reaching public profiles',async({page,browser})=>{
  const {backups}=await connected(page);
  const patches:string[]=[];
  page.on('request',r=>{
    if(r.url().includes('/rest/v1/profiles') && r.method()==='PATCH')patches.push(r.postData()??'');
  });
  await page.goto('/#profile');
  await expect(page.getByLabel("Username",{exact:true})).toHaveValue("Player");
  await page.getByLabel("Chess.com username").fill("PrivateOne");
  await page.getByLabel("Lichess username").fill("PrivateTwo");
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await expect.poll(()=>backups.progress?.data.value.workshopAccounts).toEqual({chesscom:'PrivateOne',lichess:'PrivateTwo'});
  expect(patches.length).toBeGreaterThan(0);
  expect(patches.join('')).not.toMatch(/PrivateOne|PrivateTwo/);
  expect(await page.evaluate(()=>localStorage.getItem('novachess-library-v2'))).toBeNull();
  const other=await browser.newPage();
  try {
    const second=await connected(other);
    Object.assign(second.backups,backups);
    await other.goto(new URL('/#profile',page.url()).href);
    await expect(other.getByLabel("Chess.com username")).toHaveValue("PrivateOne");
    await expect(other.getByLabel("Lichess username")).toHaveValue("PrivateTwo");
  } finally {await other.close();}
});

test('online review stays behind the confirmed position and completes when the game ends', async ({ page }) => {
  const env = await connected(page);
  const board = env.c, positions = [board.fen()];
  const moves = ['e2e4','e7e5','g1f3','b8c6'];
  const notation = moves.map(move => {
    const san = board.move(move).san;
    positions.push(board.fen());
    return san;
  });
  const calls: number[] = [];
  page.on('console', message => {
    if (message.text().startsWith('grade:')) calls.push(Number(message.text().slice(6)));
  });
  await page.route('**/engine/stockfish-19-lite-single.js', route => route.fulfill({
    contentType:'application/javascript',
    body:`const positions=${JSON.stringify(positions)}, moves=${JSON.stringify([...moves,'f1b5'])};
    let i;
    onmessage=({data})=>{
      if(data==='uci')postMessage('uciok');
      if(data==='isready')postMessage('readyok');
      if(data.startsWith('position fen '))i=positions.indexOf(data.slice(13));
      if(data.startsWith('go depth')){
        console.log('grade:'+i);
        postMessage('info depth 15 score cp 0 pv '+moves[i]);
        postMessage('bestmove '+moves[i]);
      }
    }`
  }));
  await page.goto('/#play/online/'+roomId);
  await expect.poll(()=>env.joins.length).toBeGreaterThan(0);
  function send(count:number, finished=false) {
    env.room.revision++;
    env.room.status = finished ? 'finished' : 'playing';
    Object.assign(env.room.state, {initial:positions[0], moves:moves.slice(0,count), notation:notation.slice(0,count),
      positions:[positions[0],positions[count]], fen:positions[count], result:finished?'1-0':'*'});
    env.emit('rooms',structuredClone(env.room));
  }
  send(2);
  await expect.poll(()=>calls).toEqual([0,1]);
  send(4);
  await expect.poll(()=>calls).toEqual([0,1,2,3]);
  await expect(page.locator('.move-quality')).toHaveCount(0);
  send(4,true);
  await expect.poll(async ()=>(await savedSection(page,'games'))?.games?.[0]?.review?.length).toBe(4);
  expect(calls).toEqual([0,1,2,3,4]);
  await page.getByRole('button',{name:'Game review',exact:true}).click();
  await expect(page.locator('.review-notation .move-quality')).toHaveCount(4);
  expect(calls).toHaveLength(5);
});

test('restored tabs reconcile the sidebar and retry a failed admin check', async ({page}) => {
  await connected(page, false);
  let checks = 0;
  await page.route('**/rpc/is_site_admin', r => ++checks === 1
    ? r.fulfill({status:400,json:{message:"Unavailable"}})
    : r.fulfill({json:true}));
  await page.goto('/#profile');
  await expect(page.locator('.sidebar-sign-in')).toBeVisible();
  await expect(page.locator('.account-stamp')).toContainText('Guest profile');
  await page.evaluate(id => {
    const expires_at = Math.floor(Date.now()/1000)+3600;
    const payload = btoa(JSON.stringify({sub:id,role:'authenticated',exp:expires_at}));
    localStorage.setItem('sb-abcdefghijklmnopqrst-auth-token', JSON.stringify({
      access_token:'e30.'+payload+'.test',refresh_token:'refresh',expires_at,token_type:'bearer',
      user:{id,email:'player@example.test',app_metadata:{provider:'email'},user_metadata:{},aud:'authenticated'}
    }));
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  },uid);
  await expect(page.getByRole('button',{name:'Admin',exact:true})).toBeVisible({timeout:15000});
  await expect(page.locator('.sidebar-sign-in,.topbar-right button')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
  await page.evaluate(() => {
    const key = 'sb-abcdefghijklmnopqrst-auth-token';
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent('storage',{key}));
  });
  await expect(page.locator('.sidebar-sign-in')).toBeVisible();
  await expect(page.getByRole('button',{name:'Admin',exact:true})).toHaveCount(0);
});
