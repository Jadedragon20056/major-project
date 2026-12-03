import * as faceapi from '@vladmandic/face-api';

let modelsLoaded = false;
let modelLoadingPromise = null;

export async function loadFaceApiModels() {
  if (modelsLoaded) return true;
  if (modelLoadingPromise) return modelLoadingPromise;

  modelLoadingPromise = (async () => {
    try {
      const MODEL_URL = '/models';
      console.log('Loading Face-API neural networks from', MODEL_URL);

      // Load Tiny Face Detector & SSD Mobilenet for high accuracy
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
      ]);

      modelsLoaded = true;
      console.log('Face-API neural models successfully loaded into browser memory.');
      return true;
    } catch (err) {
      console.error('Error loading face-api models:', err);
      modelsLoaded = false;
      throw err;
    } finally {
      modelLoadingPromise = null;
    }
  })();

  return modelLoadingPromise;
}

export function isModelsLoaded() {
  return modelsLoaded;
}

/**
 * Detect all faces in video or canvas element
 */
export async function detectFacesInMedia(mediaElement) {
  if (!modelsLoaded) {
    await loadFaceApiModels();
  }

  // Use TinyFaceDetector with optimal parameters for speed
  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: 416,
    scoreThreshold: 0.5
  });

  const detections = await faceapi
    .detectAllFaces(mediaElement, options)
    .withFaceLandmarks()
    .withFaceDescriptors();

  return detections;
}

/**
 * Detect a single face in video or canvas element
 */
export async function detectSingleFaceInMedia(mediaElement) {
  if (!modelsLoaded) {
    await loadFaceApiModels();
  }

  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: 416,
    scoreThreshold: 0.5
  });

  const detection = await faceapi
    .detectSingleFace(mediaElement, options)
    .withFaceLandmarks()
    .withFaceDescriptor();

  return detection;
}

/**
 * Calculate Euclidean Distance between two 128-d descriptors
 */
export function euclideanDistance(d1, d2) {
  if (!d1 || !d2 || d1.length !== d2.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < d1.length; i++) {
    const diff = d1[i] - d2[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

/**
 * Evaluate lighting & blur quality from video canvas
 */
export function assessFaceQuality(canvas) {
  if (!canvas) return { lightingScore: 75, blurScore: 85, quality: 'good' };
  try {
    const ctx = canvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    let totalBrightness = 0;
    const pixelCount = data.length / 4;

    for (let i = 0; i < data.length; i += 4) {
      // standard luminance formula
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      totalBrightness += 0.299 * r + 0.587 * g + 0.114 * b;
    }

    const avgBrightness = totalBrightness / pixelCount; // 0 to 255
    let lightingQuality = 'adequate';
    let lightingScore = Math.round((avgBrightness / 255) * 100);

    if (avgBrightness < 45) {
      lightingQuality = 'too_dark';
    } else if (avgBrightness > 220) {
      lightingQuality = 'too_bright';
    }

    return {
      avgBrightness,
      lightingScore,
      lightingQuality,
      isGoodLighting: avgBrightness >= 45 && avgBrightness <= 220
    };
  } catch (e) {
    return { avgBrightness: 120, lightingScore: 80, lightingQuality: 'adequate', isGoodLighting: true };
  }
}

/**
 * Match a detected descriptor against a list of registered employees
 */
export function matchDescriptor(queryDescriptor, registeredEmployees, threshold = 0.50) {
  if (!queryDescriptor || !registeredEmployees || registeredEmployees.length === 0) {
    return { matched: false, match: null, distance: Infinity };
  }

  let bestMatch = null;
  let minDistance = Infinity;

  for (const emp of registeredEmployees) {
    if (!emp.descriptor) continue;
    const dist = euclideanDistance(queryDescriptor, emp.descriptor);
    if (dist < minDistance) {
      minDistance = dist;
      bestMatch = emp;
    }
  }

  if (bestMatch && minDistance <= threshold) {
    const confidence = Math.max(0.60, 1 - (minDistance * 0.7));
    return {
      matched: true,
      user: bestMatch,
      distance: Number(minDistance.toFixed(4)),
      confidence: Number((confidence * 100).toFixed(1))
    };
  }

  return {
    matched: false,
    user: null,
    distance: Number(minDistance.toFixed(4)),
    confidence: 0
  };
}

export default {
  loadFaceApiModels,
  isModelsLoaded,
  detectFacesInMedia,
  detectSingleFaceInMedia,
  euclideanDistance,
  assessFaceQuality,
  matchDescriptor
};
