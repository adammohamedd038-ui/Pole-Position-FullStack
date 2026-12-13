'use strict';
// Optional: serve the built Angular app from the API process, so the site and
// the API share one origin. That removes CORS from the picture and lets the
// httpOnly refresh cookie work exactly as it does locally.
//
// Turned on with SERVE_WEB=1 (see deploy/render.yaml). The folder with the
// built files is WEB_DIR, default ./public-web inside the backend folder.
const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const config = require('../platform-config');

function mount(app) {
  if (!config.serveWeb) return false;
  const dir = config.webDir;
  if (!fs.existsSync(path.join(dir, 'index.html'))) {
    console.warn(`[web] SERVE_WEB=1 but no index.html in ${dir}`);
    return false;
  }
  // Hashed build files can be cached for a long time; index.html must not be.
  app.use(express.static(dir, { index: false, maxAge: '7d', immutable: true }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(dir, 'index.html'));
  });
  return true;
}

module.exports = { mount };
