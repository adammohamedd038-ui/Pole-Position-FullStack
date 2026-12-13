'use strict';
const path=require('node:path');
const fs=require('node:fs');
const express=require('express');
const helmet=require('helmet');
const cors=require('cors');
const cookies=require('cookie-parser');
const limit=require('express-rate-limit');
const swagger=require('swagger-ui-express');
const yaml=require('yaml');
const platform=require('./platform-config');
const {ApiError,wrap,errorHandler,notFound}=require('./middleware/frontend-error');
const sessions=require('./platform/session');
const angular=require('./platform/angular-api');
const jobs=require('./platform/jobs-api');
const web=require('./platform/web-app');

function createApp({db,live}) {
  const app=express();
  app.disable('x-powered-by');
  if (platform.isProd && process.env.TRUST_PROXY === '1') app.set('trust proxy',1);
  app.use(helmet({contentSecurityPolicy:false,crossOriginResourcePolicy:{policy:'cross-origin'}}));
  app.use(cors({credentials:true,origin:(origin,cb)=>!origin||platform.corsOrigins.includes(origin)?cb(null,true):cb(new ApiError(403,'Origin not allowed'))}));
  app.use(express.json({limit:'100kb'})); app.use(cookies());
  const health=wrap(async(_req,res)=>{
    let ok=false, schema='unknown';
    try {
      ok=(await db.query("SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('users','seasons','notifications','activity_log')"))[0].n===4 && Boolean((await db.query('SELECT id FROM seasons LIMIT 1'))[0]);
      // Task 4 needs two extra columns and one table; /api/health says when they are missing.
      const t4=(await db.query(`SELECT
          (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='circuits' AND COLUMN_NAME='image_url') AS circuitsImage,
          (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='races' AND COLUMN_NAME='image_url') AS racesImage,
          (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='race_reminder_log') AS reminderLog`))[0];
      schema=Number(t4.circuitsImage)&&Number(t4.racesImage)&&Number(t4.reminderLog)?'task4':'needs-task4-upgrade';
    } catch {}
    res.status(ok?200:503).json({status:ok?'ok':'error',database:ok?'up':'down',schema});
  });
  app.get(['/api/health','/api/v1/health'],health);
  app.use('/api/docs',swagger.serve,swagger.setup(yaml.parse(fs.readFileSync(path.join(__dirname,'../openapi.yaml'),'utf8'))));
  app.use('/uploads',express.static(platform.uploadDir,{maxAge:'1d'}));
  app.use('/api/v1',limit({windowMs:60*1000,limit:platform.apiRateMax,standardHeaders:true,legacyHeaders:false,handler:(_req,res)=>res.status(429).json({error:{message:'Too many requests'}})}));
  const auth=sessions(db);
  app.use('/api/v1/auth',auth.router);
  app.use('/api/v1',angular(db,auth,live));
  app.use('/api/v1/jobs',jobs(live));
  web.mount(app); // serves the built Angular app when SERVE_WEB=1
  app.use(notFound); app.use(errorHandler);
  return app;
}
module.exports={createApp};
