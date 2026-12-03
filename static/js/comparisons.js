// Qualitative comparisons, rendered in the same style as the teaser.
//
// One entry per example: `ours` plus five baselines, all rendered from the
// same scene, objects, and camera. To add an example, copy its five clips and
// posters into static/videos/comparisons/g/<id>/ and add an entry here.
// A baseline may be omitted (the grid adapts to the number of clips); a
// `prompt` string replaces the scene/object title when it is available.
window.INTERWEAVE_DATA.comparisons = [
  {
    id: "04-kitchen",
    scene: "Kitchen",
    objects: "white chair",
    prompt: "Lift the chair, move the chair, and put down the chair.",
    videos: {
      ours: {
        src: "static/videos/comparisons/g/04-kitchen/ours.mp4",
        poster: "static/videos/comparisons/g/04-kitchen/ours.webp",
      },
      b1: {
        src: "static/videos/comparisons/g/04-kitchen/baseline-1.mp4",
        poster: "static/videos/comparisons/g/04-kitchen/baseline-1.webp",
      },
      b2: {
        src: "static/videos/comparisons/g/04-kitchen/baseline-2.mp4",
        poster: "static/videos/comparisons/g/04-kitchen/baseline-2.webp",
      },
      b3: {
        src: "static/videos/comparisons/g/04-kitchen/baseline-3.mp4",
        poster: "static/videos/comparisons/g/04-kitchen/baseline-3.webp",
      },
      b4: {
        src: "static/videos/comparisons/g/04-kitchen/baseline-4.mp4",
        poster: "static/videos/comparisons/g/04-kitchen/baseline-4.webp",
      },
      b5: {
        src: "static/videos/comparisons/g/04-kitchen/baseline-5.mp4",
        poster: "static/videos/comparisons/g/04-kitchen/baseline-5.webp",
      },
    },
  },

  {
    id: "01-bedroom",
    scene: "Bedroom",
    objects: "clothes stand",
    prompt: "Lift the clothes stand, move the clothes stand, and put down the clothes stand.",
    videos: {
      ours: {
        src: "static/videos/comparisons/g/01-bedroom/ours.mp4",
        poster: "static/videos/comparisons/g/01-bedroom/ours.webp",
      },
      b1: {
        src: "static/videos/comparisons/g/01-bedroom/baseline-1.mp4",
        poster: "static/videos/comparisons/g/01-bedroom/baseline-1.webp",
      },
      b2: {
        src: "static/videos/comparisons/g/01-bedroom/baseline-2.mp4",
        poster: "static/videos/comparisons/g/01-bedroom/baseline-2.webp",
      },
      b3: {
        src: "static/videos/comparisons/g/01-bedroom/baseline-3.mp4",
        poster: "static/videos/comparisons/g/01-bedroom/baseline-3.webp",
      },
      b4: {
        src: "static/videos/comparisons/g/01-bedroom/baseline-4.mp4",
        poster: "static/videos/comparisons/g/01-bedroom/baseline-4.webp",
      },
      b5: {
        src: "static/videos/comparisons/g/01-bedroom/baseline-5.mp4",
        poster: "static/videos/comparisons/g/01-bedroom/baseline-5.webp",
      },
    },
  },
  {
    id: "03-other-room",
    scene: "Other room",
    objects: "plastic box",
    prompt: "Lift the plastic box, move the plastic box, and put down the plastic box.",
    videos: {
      ours: {
        src: "static/videos/comparisons/g/03-other-room/ours.mp4",
        poster: "static/videos/comparisons/g/03-other-room/ours.webp",
      },
      b1: {
        src: "static/videos/comparisons/g/03-other-room/baseline-1.mp4",
        poster: "static/videos/comparisons/g/03-other-room/baseline-1.webp",
      },
      b2: {
        src: "static/videos/comparisons/g/03-other-room/baseline-2.mp4",
        poster: "static/videos/comparisons/g/03-other-room/baseline-2.webp",
      },
      b3: {
        src: "static/videos/comparisons/g/03-other-room/baseline-3.mp4",
        poster: "static/videos/comparisons/g/03-other-room/baseline-3.webp",
      },
      b4: {
        src: "static/videos/comparisons/g/03-other-room/baseline-4.mp4",
        poster: "static/videos/comparisons/g/03-other-room/baseline-4.webp",
      },
      b5: {
        src: "static/videos/comparisons/g/03-other-room/baseline-5.mp4",
        poster: "static/videos/comparisons/g/03-other-room/baseline-5.webp",
      },
    },
  },
];
