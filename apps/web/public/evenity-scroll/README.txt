EVENITY - Full HD scroll sequence

240 consecutive source frames, 24 fps, 1920 x 1080 WebP.
Copy frames and manifest.json into apps/web/public/evenity-scroll/.
Map normalized scroll progress to frame number: 1 + Math.round(progress * (frameCount - 1)).
Use a canvas, preload a small window of adjacent frames, and limit decoded image memory.
Source: AI-generated demonstration video. Visible fixed logo area reconstructed using neighboring pixels; minor artifacts may remain. Upscaling does not recover original missing detail. Do not represent the sequence as a verified capture of the running app.
