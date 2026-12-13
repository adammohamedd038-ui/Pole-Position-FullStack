'use strict';
// For disposable local MySQL only, after importing sql/01..05. Writes fake rows and removes them.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {once}=require('node:events');
const http=require('node:http');
const bcrypt=require('bcryptjs');
const {io}=require('socket.io-client');

if (process.env.ALLOW_DISPOSABLE_DB !== '1' || process.env.DB_HOST !== '127.0.0.1' || !process.env.DB_PORT) {
  throw Error('Use an isolated loopback test database and set ALLOW_DISPOSABLE_DB=1, DB_HOST=127.0.0.1 and DB_PORT. Do not use a real project database.');
}
process.env.NODE_ENV='test';
process.env.AUTH_RATE_MAX='150';
process.env.JWT_SECRET=randomBytes(48).toString('hex');
for(const key of ['SMTP_HOST','SMTP_USER','SMTP_PASS','CLOUDINARY_URL']) process.env[key]='';
process.env.ENABLE_JOBS='false';

let db,server,socket,origin,uploads; const madeUsers=[];
const secret=()=>`T9!${randomBytes(12).toString('hex')}`;
const dataSuffix=secret().replace('!','');
const person=key=>({name:`Test ${key}`,email:`${key}-${dataSuffix}@example.test`,password:secret()});
let root,user,outsider,staff;
const auth=(token)=>({Authorization:`Bearer ${token}`});
async function ask(route,{method='GET',body,headers={},status=200, raw=false}={}) {
  if(body && !(body instanceof FormData)) {body=JSON.stringify(body);headers={'Content-Type':'application/json',...headers};}
  const res=await fetch(origin+(route.startsWith('/api/')||route.startsWith('/uploads/')?route:'/api/v1'+route),{method,body,headers});
  const output=raw?null:await res.text();
  assert.equal(res.status,status,`${method} ${route}: ${output?.slice(0,500)}`);
  const cookie=res.headers.get('set-cookie'); return {res,data:output?.length?JSON.parse(output):undefined,cookie:cookie?.split(';')[0],fullCookie:cookie};
}
const rowId={};
let raceId;

async function scenario(label, f) { await f(); console.log('PASS:',label); }

test('Angular API against a disposable MySQL instance',async t=>{
  uploads=await fs.mkdtemp(path.join(os.tmpdir(),'pole-test-uploads-'));
  process.env.UPLOAD_DIR=uploads;
  const {createDb}=require('../src/db');db=createDb();
  const rt=require('../src/realtime');
  const live=require('../src/platform/live-features')(db);
  const {createApp}=require('../src/app');
  server=http.createServer(createApp({db,live}));rt.init(server);
  t.after(async()=>{
    if(db){
      await db.withConnection(null,async tx=>{
        if(raceId) await tx.execute('DELETE FROM races WHERE id=?',[raceId]);
        if(rowId.driver) await tx.execute('DELETE FROM drivers WHERE id=?',[rowId.driver]);
        if(rowId.team) await tx.execute('DELETE FROM teams WHERE id=?',[rowId.team]);
        if(rowId.circuit) await tx.execute('DELETE FROM circuits WHERE id=?',[rowId.circuit]);
        if(rowId.news) await tx.execute('DELETE FROM news WHERE id=?',[rowId.news]);
        for(const uid of madeUsers) await tx.execute('DELETE FROM users WHERE id=?',[uid]);
      });
      rt.close();if(server) await new Promise(resolve=>server.close(resolve));await db.close();
    }
    await fs.rm(uploads,{recursive:true,force:true});
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');origin=`http://127.0.0.1:${server.address().port}`;
  await scenario('MySQL health, Swagger, CORS, both seeded seasons',async()=>{
    assert.equal((await ask('/api/health')).data.database,'up');
    assert.equal((await ask('/api/health')).data.schema,'task4');
    await ask('/api/docs/',{raw:true});
    const originHeader='http://localhost:4200';
    const {res}=await ask('/drivers',{method:'OPTIONS',status:204,headers:{Origin:originHeader,'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'Authorization'}});
    assert.equal(res.headers.get('access-control-allow-origin'),originHeader);assert.equal(res.headers.get('access-control-allow-credentials'),'true');
    await ask('/drivers',{status:403,headers:{Origin:'https://example.test'}});
    assert.deepEqual((await ask('/seasons')).data.map(s=>s.year),[2027,2026]);
    assert.equal((await ask('/races?season=2027')).data.total,24);
    assert.equal((await ask('/races?season=2026')).data.total,23);
    assert.equal((await ask('/races?season=2040')).data.total,0);
  });
  await scenario('Catalogue paging, search, filters, details and combined standings',async()=>{
    for(const route of ['/drivers','/teams','/circuits','/races']) {
      const {data}=await ask(`${route}?size=2`);assert.equal(data.data.length,2);assert.equal(data.size,2);
      const detail=(await ask(`${route}/${data.data[0].id}`)).data; assert.equal(detail.name,data.data[0].name);
    }
    const filters=(await ask('/meta/filters')).data;assert.ok(filters.teams.length && filters.circuitTypes.length);
    assert.ok((await ask('/drivers?q=hamilton')).data.data.some(d=>d.name.includes('Hamilton')));
    assert.ok((await ask('/standings')).data.teams.length);
    const circuit=(await ask('/races')).data.data[0].circuit;
    assert.ok((await ask('/races?circuit='+encodeURIComponent(circuit))).data.data.every(r=>r.circuit===circuit));
    await ask('/drivers?sort=constructor',{status:400});
  });
  await scenario('Register, login, HttpOnly refresh rotation, token replay and logout',async()=>{
    await ask('/auth/me',{status:401}); await ask('/auth/login',{method:'POST',body:{email:'admin@pole.test',password:secret()},status:401});
    const input=person('user'); user=(await ask('/auth/register',{method:'POST',body:input,status:201})).data;
    madeUsers.push(user.user.id);assert.equal(user.user.role,'user');
    await ask('/auth/register',{method:'POST',body:input,status:409});
    const login=await ask('/auth/login',{method:'POST',body:input});assert.ok(/HttpOnly/.test(login.fullCookie));
    const refreshed=await ask('/auth/refresh',{method:'POST',headers:{Cookie:login.cookie}});assert.notEqual(refreshed.cookie,login.cookie);
    await ask('/auth/refresh',{method:'POST',headers:{Cookie:login.cookie},status:401});
    await ask('/auth/refresh',{method:'POST',headers:{Cookie:refreshed.cookie},status:401});
    const second=await ask('/auth/login',{method:'POST',body:input});
    await ask('/auth/logout',{method:'POST',headers:{Cookie:second.cookie},status:204});
    await ask('/auth/refresh',{method:'POST',headers:{Cookie:second.cookie},status:401});
    assert.equal((await ask('/auth/me',{headers:auth(user.accessToken)})).data.id,user.user.id);
    outsider=(await ask('/auth/register',{method:'POST',body:person('other'),status:201})).data;madeUsers.push(outsider.user.id);
    for(const [role,key] of [['super_admin','root'],['staff','staff']]){
      const input=person(key), password=await bcrypt.hash(input.password,4);
      const {insertId}=await db.withConnection(null,tx=>tx.execute('INSERT INTO users (role_id,name,email,password_hash) VALUES ((SELECT id FROM roles WHERE name=?),?,?,?)',[role,input.name,input.email,password]));
      madeUsers.push(insertId);
      const session=(await ask('/auth/login',{method:'POST',body:input})).data;
      if(key==='root') root=session; else staff=session;
    }
    assert.equal(root.user.role,'admin');assert.equal(staff.user.role,'staff');
  });
  await scenario('Staff CRUD, protected admin dashboard and attributed audit triggers',async()=>{
    const staffHeader=auth(staff.accessToken), rootHeader=auth(root.accessToken);
    await ask('/dashboard',{status:401}); await ask('/dashboard',{headers:auth(user.accessToken),status:403});
    const team={name:`Team ${dataSuffix}`,country:'Egypt',points:30};
    rowId.team=(await ask('/teams',{method:'POST',body:team,headers:staffHeader,status:201})).data.id;
    assert.equal((await ask('/teams/'+rowId.team,{method:'PUT',headers:staffHeader,body:{...team,points:33}})).data.points,33);
    await ask('/teams/'+rowId.team,{method:'DELETE',headers:staffHeader,status:403});
    const [number]=await db.query('SELECT n FROM (SELECT 97 AS n UNION SELECT 96 UNION SELECT 95) tmp WHERE n NOT IN (SELECT driver_number FROM drivers) LIMIT 1');
    const d=(await ask('/drivers',{method:'POST',status:201,headers:staffHeader,body:{name:`Local ${dataSuffix}`,number:number.n,team:team.name,country:'Egypt',points:12}})).data;
    rowId.driver=d.id; assert.equal(d.team,team.name); assert.equal(d.points,12);
    const c=(await ask('/circuits',{method:'POST',headers:rootHeader,status:201,body:{name:`Circuit ${dataSuffix}`,location:'Cairo, Egypt',country:'Egypt',type:'Street circuit'}})).data;
    rowId.circuit=c.id; assert.equal(c.location,'Cairo, Egypt');
    const r=(await ask('/races',{method:'POST',headers:staffHeader,status:201,body:{name:`Race ${dataSuffix}`,round:57,circuit:c.name,date:'2026-12-31',location:c.location}})).data;
    raceId=r.id;assert.equal(r.circuit,c.name);
    const dashboard=(await ask('/dashboard',{headers:staffHeader})).data;
    assert.ok(dashboard.recentActivity.some(a=>a.user===staff.user.name));
    assert.ok(dashboard.teamPoints.some(v=>v.points===33));
    assert.ok((await ask('/users',{headers:rootHeader})).data.total>=4);
    await ask('/users/'+root.user.id+'/role',{method:'PATCH',headers:rootHeader,body:{role:'user'},status:400});
    assert.equal((await ask('/users/'+outsider.user.id+'/role',{method:'PATCH',headers:rootHeader,body:{role:'staff'}})).data.role,'staff');
    await ask('/dashboard',{headers:auth(outsider.accessToken)});
    await ask('/users/'+outsider.user.id+'/role',{method:'PATCH',headers:rootHeader,body:{role:'user'}});
  });
  await scenario('Favorites, comments, likes and uploaded news',async()=>{
    const uh=auth(user.accessToken),other=auth(outsider.accessToken),sh=auth(staff.accessToken);
    await ask(`/favorites/${rowId.driver}`,{method:'PUT',headers:uh,status:204});
    await ask(`/favorites/teams/${rowId.team}`,{method:'PUT',headers:uh,status:204});
    assert.equal((await ask('/favorites',{headers:uh})).data.drivers[0].id,rowId.driver);
    assert.equal((await ask('/favorites',{headers:uh})).data.teams[0].id,rowId.team);
    assert.equal((await ask('/favorites',{headers:other})).data.drivers.length,0);
    await ask(`/favorites/teams/${rowId.team}`,{method:'DELETE',headers:uh,status:204});
    const key=`driver-${rowId.driver}`;
    const comment=(await ask('/comments',{method:'POST',headers:uh,status:201,body:{key,text:'Good lap!'}})).data;
    assert.equal((await ask('/comments?key='+key,{headers:uh})).data[0].mine,true);
    await ask(`/comments/${comment.id}`,{method:'DELETE',headers:other,status:403});
    await ask(`/comments/${comment.id}`,{method:'DELETE',headers:uh,status:204});
    const form=new FormData(); form.set('caption','Integration test post');
    form.set('image',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a69EAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'pixel.png');
    const post=(await ask('/news',{method:'POST',headers:sh,status:201,body:form})).data;
    rowId.news=post.id;assert.equal(post.caption,'Integration test post');
    await ask(new URL(post.image).pathname,{raw:true});
    for(const liked of [true,false]) assert.equal((await ask(`/news/${post.id}/like`,{method:'POST',headers:uh})).data.liked,liked);
    assert.ok((await ask('/news',{headers:uh})).data.data.some(p=>p.id===post.id));
  });
  await scenario('Cloud or local image upload for driver, team, circuit, race and news',async()=>{
    const sh=auth(staff.accessToken),uh=auth(user.accessToken);
    const png=()=>Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a69EAAAAASUVORK5CYII=','base64');
    const upload=async (route,file='photo.png')=>{
      const form=new FormData(); form.set('image',new Blob([png()],{type:'image/png'}),file);
      return ask(route,{method:'POST',headers:sh,status:200,body:form});
    };
    for(const [route,key] of [[`/drivers/${rowId.driver}`,'driver'],[`/teams/${rowId.team}`,'team'],[`/circuits/${rowId.circuit}`,'circuit'],[`/races/${raceId}`,'race']]){
      const {data}=await upload(`${route}/image`);
      assert.match(data.imageUrl,/\/uploads\/[0-9a-f-]+\.png$/,`${key} image URL`);
      assert.equal((await ask(new URL(data.imageUrl).pathname,{raw:true})).res.status,200,`${key} image is served`);
      assert.equal((await ask(route)).data.imageUrl,data.imageUrl,`${key} keeps the URL`);
      await upload(`${route}/image`); // replacing the picture works too
    }
    const form=new FormData(); form.set('image',new Blob([png()],{type:'image/png'}),'new.png');
    assert.match((await ask(`/news/${rowId.news}/image`,{method:'POST',headers:sh,status:200,body:form})).data.image,/\/uploads\//);
    await ask(`/drivers/${rowId.driver}/image`,{method:'POST',headers:uh,status:403,body:new FormData()});
    const missing=new FormData(); missing.set('image',new Blob([png()],{type:'image/png'}),'x.png');
    await ask('/drivers/999999/image',{method:'POST',headers:sh,status:404,body:missing});
  });
  await scenario('Publish and correct race results atomically; live Socket.IO; background job endpoints',async()=>{
    socket=io(origin,{transports:['websocket'],reconnection:false,extraHeaders:{Origin:'http://localhost:4200'}});
    await new Promise((resolve,reject)=>{socket.once('connect',resolve);socket.once('connect_error',reject);});
    const nextNotice=()=>new Promise(resolve=>socket.once('notification',resolve));
    const sh=auth(staff.accessToken),rh=auth(root.accessToken);
    for(const [position,points] of [[1,25],[2,18],[2,18]]){
      const event=nextNotice();
      const {data}=await ask(`/races/${raceId}/results`,{method:'POST',headers:sh,status:201,body:{results:[{driverId:rowId.driver,position}]}});
      assert.equal(data[0].points,points);assert.equal((await ask(`/drivers/${rowId.driver}`)).data.points,12+points);
      assert.equal((await ask(`/teams/${rowId.team}`)).data.points,33+points);
      assert.equal((await event).kind,'results');
    }
    socket.close();
    assert.equal((await ask(`/races/${raceId}/results`)).data[0].position,2);
    assert.ok((await ask('/notifications')).data.some(n=>n.kind==='results'));
    const reminder=(await ask('/dashboard/jobs/race-reminders',{method:'POST',headers:rh})).data.result;
    assert.equal(typeof reminder.races,'number');assert.equal(reminder.mailConfigured,false);assert.equal(reminder.mode,'off');assert.equal(reminder.emailsSent,0);
    assert.equal((await ask('/dashboard/jobs/weekly-digest',{method:'POST',headers:rh})).data.result.emailsSent,0);
    await ask(`/news/${rowId.news}`,{method:'DELETE',headers:sh,status:204});delete rowId.news;
  });
});
