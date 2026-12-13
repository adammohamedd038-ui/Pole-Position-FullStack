'use strict';
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const express = require('express');
const rateLimit = require('express-rate-limit');
const config = require('../platform-config');
const { ApiError, wrap } = require('../middleware/frontend-error');
const { z, text, email, password } = require('../frontend-validation');

const userSelect = `SELECT u.id, u.name, u.email, u.password_hash, r.name AS role
  FROM users u JOIN roles r ON r.id=u.role_id WHERE u.is_active=1`;
const wireRole = role => role === 'super_admin' ? 'admin' : role;
const publicUser = u => ({id: Number(u.id), name:u.name, email:u.email, role:wireRole(u.role)});
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const duration = config.refreshDays * 86400000;
const cookie = {httpOnly:true, secure:config.cookieSecure, sameSite:config.cookieSecure?'none':'lax', path:'/api/v1/auth'};
const cookieToken = req => typeof req.cookies?.rt === 'string' && /^[a-f0-9]{96}$/.test(req.cookies.rt) ? req.cookies.rt : null;
const invalid = () => new ApiError(401, 'Please log in again');

module.exports = function sessions(db) {
  const router = express.Router();
  const dummyHash = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), config.bcryptRounds);
  const limiter = rateLimit({ windowMs: 15*60*1000, limit:config.authRateMax, standardHeaders:true,
    legacyHeaders:false, handler:(_req,res)=>res.status(429).json({error:{message:'Too many attempts. Try again later.'}}) });
  const load = async (lookup, key) => (await db.query(`${userSelect} AND u.${lookup}=?`, [key]))[0];
  const loadById = id => load('id', id);
  const claim = async req => {
    const match = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
    if (!match) return null;
    let id;
    try { id=Number(jwt.verify(match[1],config.jwtSecret,{algorithms:['HS256'],issuer:'pole-position-api'}).sub); }
    catch { return null; }
    if (!Number.isSafeInteger(id) || id<=0) return null;
    const user=await loadById(id);
    return user ? publicUser(user) : null;
  };
  const optional = wrap(async(req,_res,next)=>{req.user=await claim(req);next();});
  const signedIn = wrap(async(req,_res,next)=>{req.user=await claim(req); if(!req.user) throw invalid();next();});
  const role = (...allowed) => [signedIn,(req,_res,next)=>allowed.includes(req.user.role)?next():next(new ApiError(403,'You do not have permission to do this'))];
  async function issue(tx,id,family=crypto.randomUUID()) {
    const value=crypto.randomBytes(48).toString('hex');
    const result=await tx.execute(`INSERT INTO refresh_tokens (user_id,token_hash,family_id,expires_at)
      VALUES (?,?,?,TIMESTAMPADD(SECOND,?,UTC_TIMESTAMP()))`,[id,hash(value),family,duration/1000]);
    return {value,id:result.insertId};
  }
  function respond(res,user,token,status=200) {
    res.cookie('rt',token,{...cookie,maxAge:duration});
    const accessToken=jwt.sign({},config.jwtSecret,{subject:String(user.id),issuer:'pole-position-api',algorithm:'HS256',expiresIn:config.accessTtl});
    res.status(status).json({accessToken,user:publicUser(user)});
  }
  const signup=z.object({name:text(2,60),email,password:password.refine(p=>Buffer.byteLength(p,'utf8')<=72,'Password is too long')});
  const signin=z.object({email,password:z.string().min(1).max(72).refine(p=>Buffer.byteLength(p,'utf8')<=72,'Password is too long')});
  router.post('/register',limiter,wrap(async(req,res)=>{
    const body=signup.parse(req.body);
    const digest=await bcrypt.hash(body.password,config.bcryptRounds);
    const result=await db.withTransaction(null,async tx=>{
      const created=await tx.execute(`INSERT INTO users (role_id,name,email,password_hash)
        VALUES ((SELECT id FROM roles WHERE name='user'),?,?,?)`,[body.name,body.email,digest]);
      return {id:created.insertId,token:await issue(tx,created.insertId)};
    });
    respond(res,await loadById(result.id),result.token.value,201);
  }));
  router.post('/login',limiter,wrap(async(req,res)=>{
    const body=signin.parse(req.body), user=await load('email',body.email);
    const correct=await bcrypt.compare(body.password,user?.password_hash || dummyHash);
    if (!correct || !user) throw new ApiError(401,'Invalid email or password');
    const token=await db.withTransaction(user.id,async tx=>{
      await tx.execute('UPDATE users SET last_login_at=UTC_TIMESTAMP() WHERE id=?',[user.id]);
      return issue(tx,user.id);
    });
    respond(res,user,token.value);
  }));
  router.post('/refresh',wrap(async(req,res)=>{
    const value=cookieToken(req); if(!value) throw invalid();
    const result=await db.withTransaction(null,async tx=>{
      const [row]=await tx.query(`SELECT id,user_id,family_id,revoked_at,(expires_at<=UTC_TIMESTAMP()) AS expired
        FROM refresh_tokens WHERE token_hash=? FOR UPDATE`,[hash(value)]);
      if(!row) return null;
      if(row.revoked_at) {
        await tx.execute('UPDATE refresh_tokens SET revoked_at=UTC_TIMESTAMP() WHERE family_id=? AND revoked_at IS NULL',[row.family_id]);
        return null;
      }
      if(row.expired) return null;
      const [user]=await tx.query(`${userSelect} AND u.id=?`,[row.user_id]);
      if(!user) return null;
      const token=await issue(tx,row.user_id,row.family_id);
      await tx.execute('UPDATE refresh_tokens SET revoked_at=UTC_TIMESTAMP(),replaced_by_id=? WHERE id=?',[token.id,row.id]);
      return {user,token};
    });
    if(!result) throw invalid();
    respond(res,result.user,result.token.value);
  }));
  router.post('/logout',wrap(async(req,res)=>{
    const value=cookieToken(req);
    if(value) await db.withTransaction(null,async tx=>{
      const [row]=await tx.query('SELECT family_id FROM refresh_tokens WHERE token_hash=? FOR UPDATE',[hash(value)]);
      if(row) await tx.execute('UPDATE refresh_tokens SET revoked_at=UTC_TIMESTAMP() WHERE family_id=? AND revoked_at IS NULL',[row.family_id]);
    });
    res.clearCookie('rt',cookie).status(204).end();
  }));
  router.get('/me',signedIn,(req,res)=>res.json(req.user));
  return {router,optional,signedIn,staff:role('staff','admin'),admin:role('admin'),wireRole};
};
