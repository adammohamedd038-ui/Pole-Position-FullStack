'use strict';
const express = require('express');
const multer = require('multer');
const { z, id, text, pagination } = require('../frontend-validation');
const { ApiError, wrap } = require('../middleware/frontend-error');
const { parseSort } = require('../utils/pagination');
const { currentSeason, resolveSeason } = require('../services/season.service');
const drivers = require('../services/drivers.service');
const teams = require('../services/teams.service');
const circuits = require('../services/circuits.service');
const races = require('../services/races.service');
const standings = require('../services/standings.service');
const favorites = require('../services/favorites.service');
const comments = require('../services/comments.service');
const news = require('../services/news.service');
const admin = require('../services/admin.service');
const users = require('../services/users.service');
const driverValidator = require('../validators/drivers');
const teamValidator = require('../validators/teams');
const circuitValidator = require('../validators/circuits');
const raceValidator = require('../validators/races');
const { saveImage } = require('./storage');

const season = z.coerce.number().int().min(1950).max(2100).optional();
const points = z.coerce.number().min(0).max(5000);
const str = z.string().trim().max(121).optional();
const listQuery=z.object({...pagination,page:z.coerce.number().int().min(1).max(1000000).default(1),q:str,sort:z.string().max(40).optional(),order:z.enum(['asc','desc']).optional(),country:str,type:str,team:str,circuit:str,location:str,status:z.enum(['Completed','Upcoming']).optional(),season});
const iso = value => value ? new Date(value.replace(' ','T')+'Z').toISOString() : null;
const page = (result,map=x=>x) => ({data:result.rows.map(map),page:result.meta.page,size:result.meta.limit,total:result.meta.total,totalPages:result.meta.pages});
const driver = d => ({id:d.id,name:d.name,number:d.number,team:d.team?.name ?? '',teamId:d.team?.id ?? null,country:d.country,points:d.points,imageUrl:d.photoUrl ?? null});
const team = t => ({id:t.id,name:t.name,country:t.country,points:t.points,imageUrl:t.logoUrl ?? null});
const circuit = c => ({id:c.id,name:c.name,location:c.location,country:c.country,type:c.type,imageUrl:c.imageUrl ?? null});
const race = r => ({id:r.id,round:r.round,name:r.name,circuit:r.circuit?.name ?? '',circuitId:r.circuit?.id ?? null,location:r.location,date:r.date,imageUrl:r.imageUrl ?? null});
const resultRow = r => ({position:r.position,points:r.points,driverId:r.driverId,driver:r.driverName});
const post = n => ({id:n.id,caption:n.body,image:n.imageUrl,createdAt:iso(n.createdAt),author:n.author.name,likes:n.likeCount,commentCount:n.commentCount,likedByMe:n.likedByMe});
const appComment = (c,user) => ({id:c.id,text:c.body,createdAt:iso(c.createdAt),user:c.author.name,mine:c.author.id===user?.id});
const targets = {driver:'driver',team:'team',race:'race',circuit:'circuit',news:'news'};
const key=z.string().regex(/^(driver|team|race|circuit|news)-[1-9][0-9]{0,13}$/,'Invalid discussion key');
const target = k => {const [kind, n]=k.split('-');return {entityType:targets[kind],entityId:Number(n)};};
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:2*1024*1024,files:1,fields:1,parts:3}});

module.exports = (db, auth, live) => {
  const router=express.Router();
  const {staff,signedIn,optional}=auth;
  const active = async () => { const s=await currentSeason(db); if(!s) throw new ApiError(503,'Import all the Pole Position SQL files first.'); return s; };
  async function lookup(table,name,label) {
    const [row]=await db.query(`SELECT id FROM ${table} WHERE name=?`,[name]);
    if(!row) throw new ApiError(400,`Unknown ${label}: ${name}`);
    return row.id;
  }
  async function seat(id,year) {
    return (await db.query(`SELECT dst.team_id AS teamId,t.name FROM driver_season_team dst
      JOIN seasons s ON s.id=dst.season_id JOIN teams t ON t.id=dst.team_id WHERE dst.driver_id=? AND s.year=?`,[id,year]))[0];
  }
  const catalogue={
    drivers:{service:drivers,map:driver,order:'-points', convert:async (body,edit)=>{
      const b=z.object({name:text(3,81),number:z.coerce.number().int().min(1).max(99),team:text(1,60),country:text(1,60),points}).parse(body);
      const safe=(edit?driverValidator.updateDriverBody:driverValidator.createDriverBody).parse({name:b.name,number:b.number,country:b.country,teamId:await lookup('teams',b.team,'team')});
      return {...safe,points:b.points};
    }},
    teams:{service:teams,map:team,order:'-points',convert:async(body,edit)=>{
      const pts=points.parse(body?.points);
      const safe=(edit?teamValidator.updateTeamBody:teamValidator.createTeamBody).parse({name:text(1,60).parse(body?.name),country:text(1,60).parse(body?.country)});
      return {...safe,points:pts};
    }},
    circuits:{service:circuits,map:circuit,order:'name',convert:async(body,edit)=>{
      const country=text(1,60).parse(body?.country), location=text(1,121).parse(body?.location);
      const suffix=`, ${country}`;
      const city=location.toLowerCase().endsWith(suffix.toLowerCase())?location.slice(0,-suffix.length).trim():location;
      return (edit?circuitValidator.updateCircuitBody:circuitValidator.createCircuitBody).parse({name:text(1,80).parse(body?.name),city,country,type:body?.type});
    }},
    races:{service:races,map:race,order:'round',convert:async(body,edit)=>{
      const date=raceValidator.isoDate.parse(body?.date);
      if(new Date(`${date}T00:00:00Z`).toISOString().slice(0,10)!==date) throw new ApiError(400,'Invalid race date');
      const [raceSeason]=await db.query('SELECT id FROM seasons WHERE year=?',[Number(date.slice(0,4))]);
      if(!raceSeason) throw new ApiError(400,'Choose a date in one of the seasons installed in MySQL');
      return (edit?raceValidator.updateRaceBody:raceValidator.createRaceBody).parse({name:text(1,80).parse(body?.name),round:body?.round,circuitId:await lookup('circuits',text(1,80).parse(body?.circuit),'circuit'),seasonId:raceSeason.id,date});
    }},
  };
  for(const [kind,{service,map,order,convert}] of Object.entries(catalogue)) {
    router.get(`/${kind}`,wrap(async(req,res)=>{
      const q=listQuery.parse(req.query), fallback=q.sort||order;
      const sort=parseSort(q.order==='desc'&&!fallback.startsWith('-')?`-${fallback}`:fallback,service.SORTABLE);
      const result=await service.list(db,{...q,limit:q.size,sort});
      res.json(page(result,map));
    }));
    router.get(`/${kind}/:id`,wrap(async(req,res)=>res.json(map(await service.get(db,id.parse(req.params.id),season.parse(req.query.season))))));
    router.post(`/${kind}`,staff,wrap(async(req,res)=>{
      const row=await service.create(db,req.user.id,await convert(req.body,false));
      if(kind==='races') await live.notify('race',`New race: ${row.name}`);
      res.status(201).json(map(row));
    }));
    router.put(`/${kind}/:id`,staff,wrap(async(req,res)=>res.json(map(await service.update(db,req.user.id,id.parse(req.params.id),await convert(req.body,true))))));
    // Cloud image for one record: the picture goes to Cloudinary when CLOUDINARY_URL is
    // set, otherwise to the local /uploads folder. Only the URL is kept in MySQL.
    router.post(`/${kind}/:id/image`,staff,upload.single('image'),wrap(async(req,res)=>{
      const itemId=id.parse(req.params.id);
      if(!req.file) throw new ApiError(400,'An image is required');
      await service.get(db,itemId); // answers 404 before anything is stored
      const imageUrl=await saveImage(req.file.buffer,{folder:`pole-position/${kind}`});
      res.json(map(await service.setImage(db,req.user.id,itemId,imageUrl)));
    }));
    router.delete(`/${kind}/:id`,auth.admin,wrap(async(req,res)=>{await service.remove(db,req.user.id,id.parse(req.params.id));res.status(204).end();}));
  }
  router.get('/seasons',wrap(async(_req,res)=>res.json(await db.query('SELECT year,name,is_current AS isCurrent FROM seasons ORDER BY year DESC'))));
  router.get('/meta/filters',wrap(async(req,res)=>{
    // The filter menus follow the season the page is showing: a location, country or
    // type that has no race in that season is not offered. Without ?season the menus
    // keep their old meaning (locations of the current season, every circuit).
    const {season:wanted}=z.object({season}).parse(req.query);
    const scoped=wanted!==undefined&&wanted!==null;
    const ref=await resolveSeason(db,wanted);
    const seasonId=ref?.id ?? -1; // an unknown year matches no race, so no option
    const inSeason=column=>[`SELECT DISTINCT c.${column} AS v FROM circuits c JOIN races r ON r.circuit_id=c.id WHERE r.season_id=? ORDER BY v`,[seasonId]];
    const queries={teams:['SELECT DISTINCT name AS v FROM teams ORDER BY v',[]],driverCountries:['SELECT DISTINCT country AS v FROM drivers ORDER BY v',[]],teamCountries:['SELECT DISTINCT country AS v FROM teams ORDER BY v',[]],raceLocations:inSeason('location'),circuitCountries:scoped?inSeason('country'):['SELECT DISTINCT country AS v FROM circuits ORDER BY v',[]],circuitTypes:scoped?inSeason('circuit_type'):['SELECT DISTINCT circuit_type AS v FROM circuits ORDER BY v',[]]};
    res.json(Object.fromEntries(await Promise.all(Object.entries(queries).map(async([k,[sql,params]])=>[k,(await db.query(sql,params)).map(r=>r.v)]))));
  }));
  router.get('/standings',wrap(async(req,res)=>{
    const filters=z.object({season,limit:z.coerce.number().int().min(1).max(100).default(20)}).parse(req.query);
    const [d,t]=await Promise.all([standings.driverStandings(db,filters),standings.teamStandings(db,filters)]);
    res.json({drivers:d.rows.map(r=>({position:r.position,id:r.driverId,name:r.driverName,team:r.team?.name ?? '',points:r.points})),teams:t.rows.map(r=>({position:r.position,id:r.teamId,name:r.teamName,points:r.points}))});
  }));
  router.get('/races/:id/results',wrap(async(req,res)=>res.json((await races.listResults(db,id.parse(req.params.id))).map(resultRow))));
  const resultsSchema=z.object({results:z.array(z.object({driverId:id,position:z.coerce.number().int().min(1).max(30)})).min(1).max(30)})
    .refine(b=>new Set(b.results.map(r=>r.driverId)).size===b.results.length,'A driver appears twice')
    .refine(b=>new Set(b.results.map(r=>r.position)).size===b.results.length,'Two drivers share a position');
  router.post('/races/:id/results',staff,wrap(async(req,res)=>{
    const raceId=id.parse(req.params.id);
    const payload=resultsSchema.parse(req.body);
    const info=await races.get(db,raceId);
    const rows=await Promise.all(payload.results.map(async row=>{
      const current=await seat(row.driverId,info.season);
      if(!current) throw new ApiError(400,`Driver ${row.driverId} has no team in ${info.season}`);
      return {...row,teamId:current.teamId};
    }));
    const updated=await races.replaceResults(db,req.user.id,raceId,rows,{requireFastestLap:false,awardLegacyFastestLap:false});
    await live.notify('results',`Results are in: ${info.name}`);
    res.status(201).json(updated.map(resultRow));
  }));
  router.get('/favorites',signedIn,wrap(async(req,res)=>{
    const rows=await favorites.list(db,req.user.id),year=(await active()).year;
    const picked=await Promise.all(rows.filter(r=>r.type==='driver').map(async r=>({id:r.id,name:r.name,team:(await seat(r.id,year))?.name ?? ''})));
    res.json({drivers:picked,teams:rows.filter(r=>r.type==='team').map(r=>({id:r.id,name:r.name}))});
  }));
  for(const [path,type] of [['/favorites/teams/:id','team'],['/favorites/:id','driver']]) {
    router.put(path,signedIn,wrap(async(req,res)=>{await favorites.add(db,req.user.id,{[`${type}Id`]:id.parse(req.params.id)});res.status(204).end();}));
    router.delete(path,signedIn,wrap(async(req,res)=>{try{await favorites.remove(db,req.user.id,type,id.parse(req.params.id));}catch(e){if(e.status!==404)throw e;}res.status(204).end();}));
  }
  router.get('/comments',optional,wrap(async(req,res)=>{
    const q=z.object({key,...pagination,size:pagination.size.default(50),page:z.coerce.number().int().min(1).max(1000000).default(1)}).parse(req.query);
    const rows=await comments.list(db,{...target(q.key),page:q.page,limit:q.size});
    res.json(rows.rows.map(r=>appComment(r,req.user)));
  }));
  router.post('/comments',signedIn,wrap(async(req,res)=>{
    const b=z.object({key,text:text(2,300)}).parse(req.body);
    res.status(201).json(appComment(await comments.create(db,req.user.id,{...target(b.key),body:b.text}),req.user));
  }));
  router.delete('/comments/:id',signedIn,wrap(async(req,res)=>{
    const user={role:req.user.role==='user'?'user':'super_admin'};
    await comments.remove(db,req.user.id,id.parse(req.params.id),user);res.status(204).end();
  }));
  const dbUser = u => u ? {...u,role:u.role==='admin'?'super_admin':u.role} : undefined;
  router.get('/news',optional,wrap(async(req,res)=>{
    const q=z.object({...pagination,page:z.coerce.number().int().min(1).max(1000000).default(1)}).parse(req.query);
    res.json(page(await news.list(db,{page:q.page,limit:q.size},dbUser(req.user)),post));
  }));
  router.post('/news',staff,upload.single('image'),wrap(async(req,res)=>{
    const caption=text(1,500).parse(req.body.caption);
    if(!req.file) throw new ApiError(400,'An image is required');
    const image=await saveImage(req.file.buffer,{folder:'pole-position/news'});
    const row=await news.create(db,req.user.id,{title:Array.from(caption).slice(0,120).join(''),body:caption},image);
    await live.notify('news',`New post: ${Array.from(caption).slice(0,60).join('')}`);
    res.status(201).json(post(row));
  }));
  router.post('/news/:id/image',staff,upload.single('image'),wrap(async(req,res)=>{
    const newsId=id.parse(req.params.id);
    if(!req.file) throw new ApiError(400,'An image is required');
    await news.get(db,newsId,dbUser(req.user));
    const imageUrl=await saveImage(req.file.buffer,{folder:'pole-position/news'});
    res.json(post(await news.setImage(db,req.user.id,newsId,imageUrl,dbUser(req.user))));
  }));
  router.delete('/news/:id',staff,wrap(async(req,res)=>{
    await news.remove(db,req.user.id,id.parse(req.params.id),dbUser(req.user));res.status(204).end();
  }));
  router.post('/news/:id/like',signedIn,wrap(async(req,res)=>{
    const newsId=id.parse(req.params.id);
    await news.get(db,newsId,dbUser(req.user));
    const result=await db.withTransaction(req.user.id,async tx=>{
      await tx.query('SELECT id FROM news WHERE id=? FOR UPDATE',[newsId]);
      const {affectedRows}=await tx.execute('DELETE FROM likes WHERE user_id=? AND news_id=?',[req.user.id,newsId]);
      if(!affectedRows) await tx.execute('INSERT INTO likes (user_id,news_id) VALUES (?,?)',[req.user.id,newsId]);
      const [n]=await tx.query('SELECT COUNT(*) AS likes FROM likes WHERE news_id=?',[newsId]);
      return {liked:!affectedRows,likes:Number(n.likes)};
    });
    res.json(result);
  }));
  router.get('/dashboard',staff,wrap(async(_req,res)=>{
    const [stats, recentActivity, teamRows, recentRaces, roles] = await Promise.all([
      admin.stats(db),admin.activities(db,6),standings.teamStandings(db,{limit:100}),
      db.query('SELECT r.id,r.round,r.name,c.name AS circuit,r.race_date AS date FROM races r JOIN circuits c ON c.id=r.circuit_id ORDER BY r.race_date DESC LIMIT 4'),
      db.query('SELECT r.name AS role,COUNT(*) AS n FROM users u JOIN roles r ON r.id=u.role_id WHERE u.is_active=1 GROUP BY r.name'),
    ]);
    res.json({totals:{...stats.counts,users:roles.reduce((sum,r)=>sum+Number(r.n),0)},races:stats.races,teamPoints:teamRows.rows.map(t=>({name:t.teamName,points:t.points})),recentRaces,usersByRole:Object.fromEntries(roles.map(r=>[auth.wireRole(r.role),Number(r.n)])),recentActivity:recentActivity.map(a=>({text:a.description,createdAt:iso(a.createdAt),user:a.user}))});
  }));
  router.post('/dashboard/jobs/:name',auth.admin,wrap(async(req,res)=>{
    const job = req.params.name==='race-reminders'? live.raceReminders : req.params.name==='weekly-digest'? live.weeklyDigest:null;
    if(!job) throw new ApiError(404,'Unknown job');
    res.json({job:req.params.name,result:await job()});
  }));
  router.get('/notifications',wrap(async(_req,res)=>res.json(await live.list())));
  router.get('/users',auth.admin,wrap(async(req,res)=>{
    const p=z.object({...pagination,page:z.coerce.number().int().min(1).max(1000000).default(1)}).parse(req.query);
    res.json(page(await users.list(db,{page:p.page,limit:p.size}),u=>({...u,role:auth.wireRole(u.role)})));
  }));
  router.patch('/users/:id/role',auth.admin,wrap(async(req,res)=>{
    const role=z.enum(['admin','staff','user']).parse(req.body?.role);
    const userId=id.parse(req.params.id);
    if(userId===req.user.id) throw new ApiError(400,'You cannot change your own role');
    const user=await users.setRole(db,req.user.id,userId,role==='admin'?'super_admin':role);
    res.json({id:user.id,name:user.name,email:user.email,role:auth.wireRole(user.role)});
  }));
  return router;
};
