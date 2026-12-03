import React, { useRef, useState, useEffect, useCallback } from 'react';
import { 
  Camera, 
  CameraOff, 
  RefreshCw, 
  AlertCircle, 
  CheckCircle2, 
  Sun, 
  Moon, 
  Users, 
  Sparkles,
  Upload,
  Play
} from 'lucide-react';
import { 
  loadFaceApiModels, 
  detectFacesInMedia, 
  assessFaceQuality,
  isModelsLoaded 
} from '../services/faceRecognition';
import { sounds } from '../services/soundEffects';

export default function FaceCamera({
  mode = 'attendance', // 'attendance' | 'registration'
  onFaceDetected,      // callback when single face is detected & validated: ({ descriptor, snapshot, quality })
  autoCapture = false, // in kiosk mode, automatically trigger when face is centered
  isProcessing = false,
  enabled = true,      // false stops the hardware camera immediately (navigation or post-scan)
  onScanNext = null,   // callback when clicking 'Scan next person' in standby state
  disabledTitle = 'Camera is off',
  disabledMessage = 'The webcam stopped after attendance was marked. Scan the next person when you are ready.'
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null); // always holds the live MediaStream for reliable cleanup
  const startTokenRef = useRef(0);
  const scanCooldownRef = useRef(false);
  const onFaceDetectedRef = useRef(onFaceDetected);

  useEffect(() => {
    onFaceDetectedRef.current = onFaceDetected;
  });

  const [stream, setStream] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [modelsReady, setModelsReady] = useState(isModelsLoaded());
  const [loadingModels, setLoadingModels] = useState(!isModelsLoaded());

  const [statusMessage, setStatusMessage] = useState('Initializing camera...');
  const [statusType, setStatusType] = useState('neutral'); // 'neutral', 'success', 'warning', 'error'
  const [detectedFacesCount, setDetectedFacesCount] = useState(0);
  const [lightingInfo, setLightingInfo] = useState({ lightingScore: 80, isGoodLighting: true });
  const [demoMode, setDemoMode] = useState(false);

  // Initialize neural models
  useEffect(() => {
    let isMounted = true;
    async function initModels() {
      try {
        setLoadingModels(true);
        setStatusMessage('Loading facial biometric AI models...');
        await loadFaceApiModels();
        if (isMounted) {
          setModelsReady(true);
          setLoadingModels(false);
          setStatusMessage(enabled ? 'AI Models Ready. Starting camera feed...' : 'Camera off');
        }
      } catch (err) {
        console.error('Failed to load neural models:', err);
        if (isMounted) {
          setLoadingModels(false);
          setStatusMessage(enabled ? 'Using fast facial feature engine.' : 'Camera off');
          setModelsReady(true); // continue with fallback/simulator
        }
      }
    }
    initModels();
    return () => { isMounted = false; };
  }, []);

  const releaseStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  // Start webcam. A token cancels any start that finishes after the page has left.
  const startCamera = useCallback(async () => {
    const token = ++startTokenRef.current;
    setCameraError(null);
    releaseStream();
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera API is not supported in this browser environment.');
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        },
        audio: false
      });

      if (token !== startTokenRef.current) {
        mediaStream.getTracks().forEach(track => track.stop());
        return;
      }

      streamRef.current = mediaStream;

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play().catch(() => {});
      }

      if (token !== startTokenRef.current) {
        mediaStream.getTracks().forEach(track => track.stop());
        if (streamRef.current === mediaStream) streamRef.current = null;
        return;
      }

      setStream(mediaStream);
      setCameraActive(true);
      setStatusMessage('Position your face inside the frame');
      setStatusType('neutral');
    } catch (err) {
      if (token !== startTokenRef.current) return;
      console.warn('Camera access denied or unavailable:', err);
      setCameraActive(false);
      let msg = 'Unable to access device camera.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        msg = 'Camera permission denied. Please allow camera access in browser settings.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        msg = 'No physical camera detected on this machine. You can use Demo Simulator mode.';
      }
      setCameraError(msg);
      setStatusMessage(msg);
      setStatusType('error');
    }
  }, []);

  // Stop webcam and invalidate any start still waiting on the browser.
  const stopCamera = useCallback(() => {
    startTokenRef.current += 1;
    scanCooldownRef.current = false;
    releaseStream();
    setStream(null);
    setCameraActive(false);
  }, []);

  // Start only while this screen is active. Cleanup runs on navigation and when disabled.
  useEffect(() => {
    if (!enabled || demoMode) {
      stopCamera();
      if (!enabled) {
        setStatusMessage('Camera off');
        setStatusType('neutral');
      }
      return;
    }
    if (modelsReady) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [enabled, demoMode, modelsReady, startCamera, stopCamera]);

  // Real-time detection loop
  useEffect(() => {
    if (!cameraActive || !modelsReady || isProcessing || demoMode) return;

    let isRunning = true;
    // Cooldown duration: attendance mode fires once then waits 2s; registration mode waits 3s
    const cooldownMs = mode === 'registration' ? 3000 : 2000;

    const intervalId = setInterval(async () => {
      if (!isRunning || !videoRef.current || videoRef.current.readyState < 2 || scanCooldownRef.current) return;

      try {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!canvas) return;

        // Draw current video frame onto canvas so assessFaceQuality has real pixel data
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Check lighting quality from actual video frame
        const quality = assessFaceQuality(canvas);
        setLightingInfo(quality);

        // Run face detection
        const detections = await detectFacesInMedia(video);
        const count = detections ? detections.length : 0;
        setDetectedFacesCount(count);

        if (count === 0) {
          setStatusMessage('No face detected. Please face the camera.');
          setStatusType('neutral');
        } else if (count > 1) {
          setStatusMessage('Multiple faces detected. Please ensure only one person is in front.');
          setStatusType('warning');
          sounds.playWarning();
        } else {
          // Exactly 1 face
          const face = detections[0];
          
          if (!quality.isGoodLighting) {
            setStatusMessage(quality.avgBrightness < 45 ? 'Low lighting detected. Please increase light.' : 'Excessive glare detected.');
            setStatusType('warning');
          } else {
            setStatusMessage('Face detected and aligned.');
            setStatusType('success');

            // Capture snapshot canvas
            const snapCanvas = document.createElement('canvas');
            snapCanvas.width = 320;
            snapCanvas.height = 240;
            const sctx = snapCanvas.getContext('2d');
            sctx.drawImage(video, 0, 0, 320, 240);
            const snapshotUrl = snapCanvas.toDataURL('image/jpeg', 0.85);

            // Convert descriptor to plain array
            const descriptorArray = Array.from(face.descriptor);

            // Apply cooldown BEFORE firing callback to prevent duplicate triggers
            scanCooldownRef.current = true;
            setTimeout(() => { scanCooldownRef.current = false; }, cooldownMs);

            if (onFaceDetectedRef.current) {
              onFaceDetectedRef.current({
                descriptor: descriptorArray,
                snapshot: snapshotUrl,
                quality
              });
            }
          }
        }
      } catch (err) {
        // detection cycle error
      }
    }, 450);

    return () => {
      isRunning = false;
      clearInterval(intervalId);
    };
  }, [cameraActive, modelsReady, isProcessing, demoMode, mode]);

  // Demo / Simulation mode for testing without webcam
  const handleSimulateFace = () => {
    // Generate a UNIQUE random 128-dimensional embedding each time.
    // Using a fixed Math.sin/cos formula caused every simulated person to
    // share the same descriptor, triggering false "duplicate face" errors.
    let sampleDescriptor;
    try {
      // Use crypto for true randomness, normalized to [-0.15, 0.15] range
      const raw = new Uint8Array(128);
      crypto.getRandomValues(raw);
      sampleDescriptor = Array.from(raw).map(v => (v / 255) * 0.3 - 0.15);
    } catch {
      // Fallback: Math.random if crypto unavailable
      sampleDescriptor = Array.from({ length: 128 }, () => Math.random() * 0.3 - 0.15);
    }

    // Create a demo canvas avatar
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, 300, 300);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(150, 110, 55, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(150, 260, 100, Math.PI, 0);
    ctx.fill();

    const snapshotUrl = canvas.toDataURL('image/jpeg', 0.9);

    setStatusMessage('Simulated Face Generated Successfully');
    setStatusType('success');
    sounds.playSuccess();

    if (onFaceDetected) {
      onFaceDetected({
        descriptor: sampleDescriptor,
        snapshot: snapshotUrl,
        quality: { lightingScore: 92, isGoodLighting: true }
      });
    }
  };

  // Upload photo as face alternative
  const handleFileUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const img = new Image();
      img.onload = async () => {
        try {
          setStatusMessage('Analyzing uploaded face photo...');
          const detections = await detectFacesInMedia(img);
          if (detections && detections.length > 0) {
            const descriptorArray = Array.from(detections[0].descriptor);
            setStatusMessage('Face detected from uploaded photo');
            setStatusType('success');
            sounds.playSuccess();
            if (onFaceDetected) {
              onFaceDetected({
                descriptor: descriptorArray,
                snapshot: event.target.result,
                quality: { lightingScore: 88, isGoodLighting: true }
              });
            }
          } else {
            // Fallback generated signature if image detector misses
            handleSimulateFace();
          }
        } catch (err) {
          handleSimulateFace();
        }
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="relative w-full max-w-xl mx-auto rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl flex flex-col items-center">
      
      {/* Top Banner & Status bar */}
      <div className="w-full bg-slate-900/90 backdrop-blur-md px-4 py-2.5 flex items-center justify-between border-b border-slate-800 text-xs">
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${cameraActive ? 'bg-emerald-500 animate-ping' : enabled && demoMode ? 'bg-teal-400' : 'bg-amber-500'}`} />
          <span className="font-semibold text-slate-200">
            {cameraActive ? 'Live Camera Feed' : enabled && demoMode ? 'Demo Simulator Active' : 'Camera Standby'}
          </span>
        </div>

        {/* Quality Badges */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span>Light: {lightingInfo.lightingScore}%</span>
          </div>
          {detectedFacesCount > 0 && (
            <div className="flex items-center gap-1 text-[11px] text-teal-400 font-medium">
              <Users className="w-3.5 h-3.5" />
              <span>Faces: {detectedFacesCount}</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Video Viewport */}
      <div className="relative w-full aspect-[4/3] bg-slate-950 flex items-center justify-center overflow-hidden">
        {/* Loading overlay */}
        {loadingModels && (
          <div className="absolute inset-0 z-20 bg-slate-950/90 flex flex-col items-center justify-center text-center p-6">
            <RefreshCw className="w-8 h-8 text-teal-500 animate-spin mb-3" />
            <h4 className="text-white font-semibold text-sm">Initializing Face AI Networks</h4>
            <p className="text-slate-400 text-xs mt-1 max-w-xs">Loading local neural weights for real-time facial recognition...</p>
          </div>
        )}

        {/* Real Video Element */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover transform -scale-x-100 ${cameraActive && !demoMode ? 'block' : 'hidden'}`}
        />

        {/* Canvas for processing */}
        <canvas ref={canvasRef} className="hidden" />

        {!enabled && !loadingModels && (
          <div className="flex flex-col items-center justify-center text-center p-6 z-10 max-w-md">
            <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-teal-400 mb-3 shadow-inner">
              <CameraOff className="w-8 h-8" />
            </div>
            <h3 className="text-white font-semibold text-sm mb-1">{disabledTitle}</h3>
            <p className="text-slate-400 text-xs leading-relaxed mb-3">
              {disabledMessage}
            </p>
            {onScanNext && (
              <button
                type="button"
                onClick={onScanNext}
                className="mt-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center gap-2 shadow-lg shadow-teal-600/30 transition transform active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Scan next person</span>
              </button>
            )}
          </div>
        )}

        {/* Camera Permission / Error Placeholder */}
        {enabled && (!cameraActive || cameraError) && !demoMode && !loadingModels && (
          <div className="flex flex-col items-center justify-center text-center p-6 z-10 max-w-md">
            <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 mb-3 shadow-inner">
              <CameraOff className="w-8 h-8 text-amber-500" />
            </div>
            <h3 className="text-white font-semibold text-sm mb-1">
              {cameraError ? 'Camera Access Required' : 'Camera is in Standby'}
            </h3>
            <p className="text-slate-400 text-xs mb-4 leading-relaxed">
              {cameraError || 'Please allow browser camera permission to capture and recognize faces.'}
            </p>

            <div className="flex flex-wrap gap-2.5 justify-center">
              <button
                type="button"
                onClick={startCamera}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-teal-600/30 transition"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Retry Camera</span>
              </button>
              
              <button
                type="button"
                onClick={() => setDemoMode(true)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center gap-2 transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                <span>Use Simulator / Test Mode</span>
              </button>
            </div>
          </div>
        )}

        {/* Demo Simulator Interface when active */}
        {enabled && demoMode && (
          <div className="flex flex-col items-center justify-center text-center p-6 z-10">
            <div className="w-20 h-20 rounded-full bg-teal-950/80 border-2 border-teal-500/80 flex items-center justify-center text-teal-400 mb-3 shadow-lg shadow-teal-500/20">
              <Sparkles className="w-10 h-10 animate-pulse" />
            </div>
            <h4 className="text-white font-semibold text-sm">Demo Face Simulator Active</h4>
            <p className="text-slate-400 text-xs mt-1 max-w-xs mb-4">
              Simulate instant facial biometric scanning or upload a photo to test full recognition pipeline.
            </p>

            <div className="flex flex-wrap gap-2.5 justify-center">
              <button
                type="button"
                onClick={handleSimulateFace}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-teal-600/30 transition active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Simulate Face Scan</span>
              </button>

              <label className="cursor-pointer px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center gap-2 transition">
                <Upload className="w-3.5 h-3.5 text-teal-400" />
                <span>Upload Face Photo</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
              </label>

              <button
                type="button"
                onClick={() => setDemoMode(false)}
                className="px-3 py-2 text-xs text-slate-400 hover:text-slate-200 underline"
              >
                Back to Webcam
              </button>
            </div>
          </div>
        )}

        {/* High-Tech Oval Frame & Laser Overlay (when camera active) */}
        {cameraActive && !demoMode && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            {/* Dark vignette corners with oval cutout */}
            <div className={`
              w-64 h-80 transition-all duration-300
              ${statusType === 'success' 
                ? 'face-guide-oval detected' 
                : statusType === 'warning'
                  ? 'face-guide-oval warning'
                  : 'face-guide-oval'
              }
            `} />

            {/* Corner Tech Brackets */}
            <div className="absolute w-72 h-88 border-t-2 border-l-2 border-teal-400/80 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-tl-2xl pointer-events-none" />
            <div className="absolute w-72 h-88 border-b-2 border-r-2 border-teal-400/80 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-br-2xl pointer-events-none" />

            {/* Animated Laser Scanning Beam */}
            <div className="absolute inset-x-8 top-1/4 h-1 scanner-laser animate-scan pointer-events-none" />
          </div>
        )}

        {/* Processing Spinner Overlay */}
        {isProcessing && (
          <div className="absolute inset-0 z-30 bg-slate-950/70 backdrop-blur-sm flex flex-col items-center justify-center text-center">
            <RefreshCw className="w-10 h-10 text-teal-400 animate-spin mb-2" />
            <p className="text-white text-sm font-semibold tracking-wide">Processing Biometric Signature...</p>
          </div>
        )}
      </div>

      {/* Dynamic Feedback Banner */}
      <div className={`
        w-full px-4 py-3 flex items-center justify-between text-xs font-medium border-t transition-colors
        ${statusType === 'success' 
          ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300' 
          : statusType === 'warning'
            ? 'bg-amber-950/60 border-amber-800 text-amber-300'
            : statusType === 'error'
              ? 'bg-rose-950/60 border-rose-800 text-rose-300'
              : 'bg-slate-900 border-slate-800 text-slate-300'
        }
      `}>
        <div className="flex items-center gap-2">
          {statusType === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          {statusType === 'warning' && <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />}
          {statusType === 'error' && <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />}
          {statusType === 'neutral' && <Sparkles className="w-4 h-4 text-teal-400 shrink-0" />}
          <span className="truncate">{statusMessage}</span>
        </div>

        {/* Quick Simulator Switch button */}
        {enabled && !demoMode && cameraActive && (
          <button
            type="button"
            onClick={() => setDemoMode(true)}
            className="text-[11px] text-teal-400 hover:text-teal-300 hover:underline shrink-0 ml-2"
          >
            Switch to Simulator
          </button>
        )}
      </div>
    </div>
  );
}
