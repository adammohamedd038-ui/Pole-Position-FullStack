// Address of the backend API.
// On your computer (localhost) it uses the API running on port 4000.
// For a future deployment, set PRODUCTION_API to the HTTPS API origin with no trailing slash.
// The Socket.IO live feed uses the same origin (path /socket.io).
const PRODUCTION_API = 'https://api.example.invalid';

const onLocalhost = typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1');

export const API_URL = onLocalhost ? 'http://localhost:4000' : PRODUCTION_API;
