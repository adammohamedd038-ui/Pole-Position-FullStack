const { z } = require('zod');
const xss = require('xss');

// Removes any HTML/script from user text (XSS protection).
const clean = (s) => xss(s, { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script', 'style'] }).trim();

// A sanitized text field with a length limit.
const text = (min, max) =>
  z.string().trim().max(max).transform(clean).pipe(z.string().min(min, `Must be at least ${min} characters`));

const email = z.string().trim().toLowerCase().email('Invalid email').max(120);

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password is too long')
  .regex(/[a-z]/, 'Password needs a lowercase letter')
  .regex(/[A-Z]/, 'Password needs an uppercase letter')
  .regex(/\d/, 'Password needs a number');

const id = z.coerce.number().int().positive();

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(10),
};

module.exports = { z, clean, text, email, password, id, pagination };
