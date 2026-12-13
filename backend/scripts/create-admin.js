'use strict';
// On a private local console, run npm run setup:admin -- your-email.
// It prints a one-time generated password for the new account; never commits it.
const { randomBytes }=require('node:crypto');
const bcrypt=require('bcryptjs');
const { createDb }=require('../src/db');
const { email }=require('../src/frontend-validation');
const db=createDb();
(async()=>{
  const address=email.parse(process.argv[2]);
  const password=`Pp9!${randomBytes(21).toString('base64url')}`;
  const digest=await bcrypt.hash(password,12);
  await db.withConnection(null,tx=>tx.execute(`INSERT INTO users (role_id,name,email,password_hash)
    VALUES ((SELECT id FROM roles WHERE name='super_admin'),'Administrator',?,?)`,[address,digest]));
  console.log('Admin account created. Save this generated password now:',password);
})().catch(error=>{console.error(error.code==='ER_DUP_ENTRY'?'Email already exists. No account was changed.':'Could not create the account. Check the email and MySQL setup.');process.exitCode=1;}).finally(()=>db.close());
