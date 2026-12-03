/* =====================================================================
   Habchi Express – asset slots.
   Every image and 3D model has a stable name and a path here.
   Drop your file at that path (or change the path) – nothing else to edit.
   A missing file simply keeps the built-in placeholder.
   See README.md for the full list.
   ===================================================================== */

export const IMAGES = {
  'brand-logo': 'assets/images/brand-logo.svg',          // header + footer (text logo until supplied)
  'hero-poster': 'assets/images/hero-poster.svg',        // no-WebGL poster (a real placeholder ships)

  'service-local-moves': 'assets/images/service-local-moves.jpg',
  'service-swiss-moves': 'assets/images/service-swiss-moves.jpg',
  'service-international-moves': 'assets/images/service-international-moves.jpg',
  'service-furniture-lift': 'assets/images/service-furniture-lift.jpg',
  'service-kitchen-installation': 'assets/images/service-kitchen-installation.jpg',

  'lift-feature-media': 'assets/images/lift-feature-media.jpg',
  'kitchen-feature-media': 'assets/images/kitchen-feature-media.jpg',
  'about-photo': 'assets/images/about-photo.jpg',
};

/* Optional before/after slider – only shown when BOTH photos are set. */
export const KITCHEN_BEFORE_AFTER = {
  before: null, // e.g. 'assets/images/kitchen-before.jpg'
  after: null,  // e.g. 'assets/images/kitchen-after.jpg'
};

/* Real job photos only. Empty list = the gallery section is not shown.
   Each entry: { src: 'assets/images/gallery/job-01.jpg', alt: 'short description' } */
export const GALLERY_PHOTOS = [];

/* 3D models (GLB). Missing file = the placeholder shape is used.
   Scale is auto-fitted to the placeholder's size; see README for orientation. */
export const MODELS = {
  'house-model': 'assets/models/house-model.glb',
  'van-model': 'assets/models/van-model.glb',
  'furniture-lift-model': 'assets/models/furniture-lift-model.glb',
  'moving-box-model': 'assets/models/moving-box-model.glb',
  'sofa-model': 'assets/models/sofa-model.glb',
  'kitchen-module-set': 'assets/models/kitchen-module-set.glb',
};
