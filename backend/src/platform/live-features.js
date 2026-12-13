'use strict';
// The background workflows: live notices, the race reminder email job and the
// weekly standings digest. node-cron starts them only when ENABLE_JOBS=true.
// Email is off unless MAIL_MODE is set: see platform-config.js.
const cron = require('node-cron');
const config = require('../platform-config');
const realtime = require('../realtime');
const mailer = require('./mailer');
const standings = require('../services/standings.service');

module.exports = db => {
  const notice = row => ({...row,createdAt:new Date(row.createdAt.replace(' ','T')+'Z').toISOString()});
  async function notify(kind,message) {
    const row=await db.withConnection(null,async tx=>{
      const {insertId}=await tx.execute('INSERT INTO notifications (kind,message) VALUES (?,?)',[kind,message]);
      return (await tx.query('SELECT id,kind,message,created_at AS createdAt FROM notifications WHERE id=?',[insertId]))[0];
    });
    realtime.broadcast({type:'notification',data:notice(row)});
    return row;
  }
  async function list() { return (await db.query('SELECT id,kind,message,created_at AS createdAt FROM notifications ORDER BY id DESC LIMIT 20')).map(notice); }

  // Where this run is allowed to send. An empty list means: do not send at all.
  function recipients(users) {
    if(!mailer.isConfigured() || config.mailMode==='off') return [];
    if(config.mailMode==='demo') return config.mailDemoTo ? [{id:null,email:config.mailDemoTo}] : [];
    return users; // 'all' - the operator asked for every active account
  }

  // How far away the race is, in words that read well in a subject line.
  const whenText = race => {
    const days = Number(race.daysLeft);
    if (days === 0) return 'today';
    if (days === 1) return 'tomorrow';
    return `in ${days} days`;
  };

  // The reminder follows the calendar: it covers the next race on or after today,
  // plus any other race that shares that date, so it is useful whenever the operator
  // runs it and not only the day before a race. Repeat runs are safe: the live notice
  // is matched by the race name and race_reminder_log remembers who already got the
  // mail for that race, so the same race is never announced twice.
  const reminderBody = race => [
    `${race.name} is ${whenText(race)} (${race.raceDate}).`,
    '',
    `Circuit: ${race.circuit}`,
    `Date: ${race.raceDate}`,
    '',
    `Pole Position: ${config.publicUrl}`,
  ].join('\n');

  async function raceReminders() {
    const upcoming=await db.query(`SELECT r.id,r.name,r.race_date AS raceDate,c.name AS circuit,
        DATEDIFF(r.race_date,UTC_DATE()) AS daysLeft
      FROM races r JOIN circuits c ON c.id=r.circuit_id
      WHERE r.race_date>=UTC_DATE() ORDER BY r.race_date,r.id`);
    // One date only: the soonest race date, together with every race on it.
    const soonest=upcoming.length?Number(upcoming[0].daysLeft):null;
    const races=soonest===null?[]:upcoming.filter(race=>Number(race.daysLeft)===soonest);
    const users=await db.query('SELECT id,email FROM users WHERE is_active=1 AND email IS NOT NULL ORDER BY id');
    const result={races:races.length,race:races.length?races[0].name:null,raceDate:races.length?races[0].raceDate:null,daysLeft:soonest,notifications:0,recipients:users.length,emailsSent:0,skipped:0,mode:config.mailMode,mailConfigured:mailer.isConfigured(),mailFailed:0,mailError:null};
    if(!races.length) return result;
    const targets=recipients(users);
    result.mailTargets=targets.length;
    // Say why nothing can be sent, instead of reporting a silent zero.
    if(!targets.length) {
      result.mailError = !mailer.isConfigured()
        ? 'SMTP_HOST is empty in .env, so no mail can be sent'
        : config.mailMode==='demo'
          ? 'MAIL_DEMO_TO is empty in .env, so there is no demo inbox'
          : 'no active account has an email address';
    }
    for(const race of races) {
      const message=`Reminder: ${race.name} takes place ${whenText(race)} (${race.raceDate})`;
      const seen=await db.query('SELECT id FROM notifications WHERE kind=\'reminder\' AND message LIKE ?',[`Reminder: ${race.name} %`]);
      if(!seen.length) { await notify('reminder',message); result.notifications++; }
      for(const target of targets) {
        // A real account is remembered, so it never gets the same race twice.
        // The demo inbox is not logged: every run of the job shows one message there.
        if(target.id!==null) {
          const already=await db.query('SELECT race_id FROM race_reminder_log WHERE race_id=? AND user_id=?',[race.id,target.id]);
          if(already.length) { result.skipped++; continue; }
        }
        // A failed send is reported back in the job result, not just in the console.
        let sent={sent:false};
        try {
          sent=await mailer.send(target.email,`Reminder: ${race.name} is ${whenText(race)}`,reminderBody(race));
        } catch(error) {
          result.mailFailed++;
          result.mailError=String(error && error.message ? error.message : error).slice(0,300);
          console.error('[mail]',error && error.message);
        }
        if(!sent.sent) continue;
        if(target.id!==null) {
          await db.withConnection(null,tx=>tx.execute(
            'INSERT INTO race_reminder_log (race_id,user_id) VALUES (?,?) ON DUPLICATE KEY UPDATE sent_at=CURRENT_TIMESTAMP',[race.id,target.id]));
        }
        result.emailsSent++;
      }
    }
    return result;
  }

  async function weeklyDigest() {
    const users=await db.query('SELECT email FROM users WHERE is_active=1 ORDER BY id');
    const result={recipients:users.length,emailsSent:0,mode:config.mailMode,mailConfigured:mailer.isConfigured()};
    const targets=recipients(users);
    if(!targets.length) return result;
    const top=(await standings.driverStandings(db,{limit:5})).rows;
    const body=['Pole Position: weekly standings','',...top.map((d,i)=>`${i+1}. ${d.driverName} (${d.team?.name || ''}) - ${d.points} pts`)].join('\n');
    for(const target of targets) if((await mailer.send(target.email,'Your weekly F1 standings',body)).sent) result.emailsSent++;
    return result;
  }
  function start(){
    if(!config.jobsEnabled) return;
    cron.schedule('0 8 * * *',()=>raceReminders().catch(console.error),{timezone:'UTC'});
    cron.schedule('0 9 * * 1',()=>weeklyDigest().catch(console.error),{timezone:'UTC'});
  }
  return {notify,list,raceReminders,weeklyDigest,start};
};
