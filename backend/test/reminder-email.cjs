'use strict';
// Race reminder email job, tested against a fake SMTP server on 127.0.0.1.
// Nothing leaves the machine. Disposable database only (same guard as integration.cjs).
// The three mail modes are checked here: off (nothing), demo (test inbox only), all (active users).
const {test}=require('node:test');
const assert=require('node:assert/strict');
const net=require('node:net');
const {randomBytes}=require('node:crypto');

if (process.env.ALLOW_DISPOSABLE_DB !== '1' || process.env.DB_HOST !== '127.0.0.1' || !process.env.DB_PORT) {
  throw Error('Use an isolated loopback test database and set ALLOW_DISPOSABLE_DB=1, DB_HOST=127.0.0.1 and DB_PORT. Do not use a real project database.');
}
process.env.NODE_ENV='test';
process.env.JWT_SECRET=randomBytes(48).toString('hex');
process.env.ENABLE_JOBS='false';
process.env.CLOUDINARY_URL='';

// A tiny SMTP server: enough of the protocol for nodemailer (EHLO, MAIL, RCPT, DATA).
const inbox=[];
const smtp=net.createServer(socket=>{
  socket.write('220 pole-test ESMTP\r\n');
  let data=false, buffer='', message={from:'',to:[],body:''};
  socket.on('data',chunk=>{
    buffer+=chunk.toString('utf8');
    let index;
    while((index=buffer.indexOf('\r\n'))>=0){
      const line=buffer.slice(0,index);
      buffer=buffer.slice(index+2);
      if(data){
        if(line==='.'){ data=false; inbox.push(message); message={from:'',to:[],body:''}; socket.write('250 OK queued\r\n'); }
        else message.body+=line+'\n';
        continue;
      }
      const command=line.slice(0,4).toUpperCase();
      if(command==='EHLO'||command==='HELO') socket.write('250-pole-test\r\n250 8BITMIME\r\n');
      else if(command==='MAIL'){ message.from=/<(.*)>/.exec(line)?.[1]||''; socket.write('250 OK\r\n'); }
      else if(command==='RCPT'){ message.to.push(/<(.*)>/.exec(line)?.[1]||''); socket.write('250 OK\r\n'); }
      else if(command==='DATA'){ data=true; socket.write('354 End data with <CR><LF>.<CR><LF>\r\n'); }
      else if(command==='QUIT'){ socket.write('221 Bye\r\n'); socket.end(); }
      else socket.write('250 OK\r\n');
    }
  });
  socket.on('error',()=>{});
});

// platform-config reads process.env once, so each mode gets a fresh module graph.
function freshLive(mode, demoTo){
  process.env.MAIL_MODE=mode;
  process.env.MAIL_DEMO_TO=demoTo||'';
  for(const id of Object.keys(require.cache)){
    if(/src\/(platform-config|realtime|platform\/(live-features|mailer)|services\/standings)/.test(id)) delete require.cache[id];
  }
  return require('../src/platform/live-features');
}

let db, userId, raceId;

test('mail modes: off sends nothing, demo only the test inbox, all sends once per user', async t => {
  await new Promise(resolve=>smtp.listen(0,'127.0.0.1',resolve));
  process.env.SMTP_HOST='127.0.0.1';
  process.env.SMTP_PORT=String(smtp.address().port);
  process.env.SMTP_USER='';
  process.env.SMTP_PASS='';
  process.env.MAIL_FROM='Pole Position <no-reply@pole.test>';

  const {createDb}=require('../src/db');
  db=createDb();

  t.after(async()=>{
    if(db){
      await db.withConnection(null,async tx=>{
        if(raceId) await tx.execute('DELETE FROM race_reminder_log WHERE race_id=?',[raceId]);
        if(raceId) await tx.execute('DELETE FROM races WHERE id=?',[raceId]);
        if(userId) await tx.execute('DELETE FROM users WHERE id=?',[userId]);
        if(raceId) await tx.execute("DELETE FROM notifications WHERE message LIKE 'Reminder: %'");
      });
      await db.close();
    }
    await new Promise(resolve=>smtp.close(resolve));
  });

  const suffix=randomBytes(6).toString('hex');
  const email=`reminder-${suffix}@example.test`;
  const demo=`demo-inbox-${suffix}@example.test`;
  const {insertId}=await db.withConnection(null,tx=>tx.execute(
    "INSERT INTO users (role_id,name,email,password_hash) VALUES ((SELECT id FROM roles WHERE name='user'),?,?,?)",
    [`Reminder ${suffix}`,email,'x'.repeat(60)]));
  userId=insertId;

  // One race tomorrow, so the job picks it up.
  const [circuit]=await db.query('SELECT id FROM circuits ORDER BY id LIMIT 1');
  const [season]=await db.query('SELECT id FROM seasons ORDER BY year DESC LIMIT 1');
  const [round]=await db.query('SELECT COALESCE(MAX(round),0)+1 AS r FROM races WHERE season_id=?',[season.id]);
  const created=await db.withConnection(null,tx=>tx.execute(
    'INSERT INTO races (season_id,circuit_id,round,name,race_date) VALUES (?,?,?,?,UTC_DATE()+INTERVAL 1 DAY)',
    [season.id,circuit.id,round.r,`Reminder Test Grand Prix ${suffix}`]));
  raceId=created.insertId;

  // 1. off (the default): the notice is written, nothing is emailed.
  const off=await freshLive('off')(db).raceReminders();
  assert.equal(off.mode,'off');
  assert.equal(off.mailConfigured,true);
  assert.equal(off.emailsSent,0);
  assert.equal(inbox.length,0,'no message may leave the machine in off mode');
  assert.ok(off.notifications>=1,'the live notice is still created');

  // 2. demo: only the test inbox, never a real account.
  const demoRun=await freshLive('demo',demo)(db).raceReminders();
  assert.equal(demoRun.emailsSent,1);
  assert.equal(inbox.length,1);
  assert.deepEqual(inbox[0].to,[demo]);
  assert.ok(!inbox[0].to.includes(email),'a real account is never used in demo mode');
  assert.match(inbox[0].body,new RegExp(`Reminder Test Grand Prix ${suffix}`));

  // 3. all: every active account gets one message, and never a second one.
  //    The test database may already hold other active accounts, so count the
  //    messages for the account created here instead of the global total.
  const allRun=await freshLive('all')(db).raceReminders();
  assert.ok(allRun.emailsSent>=1,'at least the account created here is emailed');
  assert.equal(inbox.filter(m=>m.to.includes(email)).length,1,'one message for this account');
  const mail=inbox.find(m=>m.to.includes(email));
  assert.ok(mail,'the active user received the reminder');
  assert.match(mail.from,/no-reply@pole\.test/);
  const before=inbox.length;
  const again=await freshLive('all')(db).raceReminders();
  assert.equal(again.emailsSent,0,'nothing is sent twice');
  assert.ok(again.skipped>=1);
  assert.equal(inbox.length,before,'no new message reached the server');
  const logged=await db.query('SELECT race_id FROM race_reminder_log WHERE race_id=? AND user_id=?',[raceId,userId]);
  assert.equal(logged.length,1);
});
