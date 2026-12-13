// Saves an uploaded image. Cloudinary (cloud) when CLOUDINARY_URL is set, otherwise the local /uploads folder.
// Cloudinary URL shape: cloudinary://<api_key>:<api_secret>@<cloud_name>
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../platform-config');
const { ApiError } = require('../middleware/frontend-error');

// Check the real file bytes (not only the name or Content-Type header, which anyone can fake).
function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.toString('ascii', 0, 3) === 'GIF') return 'gif';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function uploadToCloudinary(buffer, folder) {
  const cloudinary = require('cloudinary').v2; // reads CLOUDINARY_URL by itself
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image', allowed_formats: ['png', 'jpg', 'gif', 'webp'], overwrite: false },
      (error, result) => (error ? reject(error) : resolve(result.secure_url)),
    );
    stream.end(buffer);
  });
}

// folder keeps the four kinds of picture apart inside the Cloudinary account,
// for example pole-position/drivers and pole-position/news.
async function saveImage(buffer, { folder = 'pole-position' } = {}) {
  const ext = sniff(buffer);
  if (!ext) throw new ApiError(400, 'File must be a PNG, JPEG, GIF or WEBP image');

  if (config.cloudinaryConfigured) {
    try {
      return await uploadToCloudinary(buffer, folder);
    } catch (error) {
      console.error('[cloudinary]', error.message);
      throw new ApiError(502, 'The cloud image upload failed. Check CLOUDINARY_URL in .env and try again.');
    }
  }

  fs.mkdirSync(config.uploadDir, { recursive: true });
  const name = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(config.uploadDir, name), buffer);
  return `${config.publicUrl}/uploads/${name}`;
}

module.exports = { saveImage, cloudinaryEnabled: () => config.cloudinaryConfigured };
