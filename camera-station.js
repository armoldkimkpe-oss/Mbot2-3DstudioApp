(() => {
  const CHANNEL_NAME = 'mbot2-camera-station-v1';
  const WORKER_URL = './pose-tracker-worker.js';
  const sourceId = `camera-station-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const slots = ['a', 'b'].map(id => ({
    id,
    video: document.getElementById(`video-${id}`),
    overlay: document.getElementById(`overlay-${id}`),
    source: document.getElementById(`source-${id}`),
    status: document.getElementById(`camera-${id}-status`),
    startButton: document.getElementById(`start-${id}`),
    stopButton: document.getElementById(`stop-${id}`),
    phoneButton: document.getElementById(`phone-${id}`),
    stream: null,
    worker: null,
    remoteCall: null,
    isRemote: false,
    frameCallbackId: null,
    processing: false,
    lastFrameAt: 0,
    calibrationPoints: [],
    calibrating: false
  }));
  const primary = slots[0];
  const sequenceSeen = new Map();
  let sequence = 0;
  let boardWidth = 1000;
  let boardHeight = 625;
  let boardUnitsPerCm = 4;
  let boardHomography = null;
  let channel = null;

  const linkStatus = document.getElementById('link-status');
  const trackingStatus = document.getElementById('tracking-status');
  const poseReadout = document.getElementById('pose-readout');
  const calibrateButton = document.getElementById('calibrate-a');
  const clearCalibrationButton = document.getElementById('clear-calibration');
  const phonePairingPanel = document.getElementById('phone-pairing');
  const phoneTarget = document.getElementById('phone-target');
  const phoneStationCode = document.getElementById('phone-station-code');
  const phonePairingStatus = document.getElementById('phone-pairing-status');
  const phoneAppLink = document.getElementById('phone-app-link');
  const phoneQrContainer = document.getElementById('phone-qr');
  const phoneQrStatus = document.getElementById('phone-qr-status');
  let phonePeer = null;
  let phonePeerId = '';
  let phoneQrCode = null;
  let phoneTargetSlot = 'a';
  const phoneDataConnections = new Map();

  function sendToSimulator(type, detail = {}) {
    const message = {
      id: `${sourceId}:${++sequence}`,
      sourceId,
      type,
      sentAt: Date.now(),
      ...detail
    };
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(message, window.location.origin);
    }
    if (channel) channel.postMessage(message);
  }

  function acceptMessage(message) {
    if (!message || typeof message !== 'object' || typeof message.type !== 'string') return;
    if (message.id) {
      const previous = sequenceSeen.get(message.sourceId) || 0;
      const current = Number(message.id.split(':').pop());
      if (Number.isFinite(current) && current <= previous) return;
      if (Number.isFinite(current)) sequenceSeen.set(message.sourceId, current);
    }
    if (message.type === 'simulator_config') {
      const nextWidth = Number.isFinite(message.boardWidth) && message.boardWidth > 0
        ? message.boardWidth
        : boardWidth;
      const nextHeight = Number.isFinite(message.boardHeight) && message.boardHeight > 0
        ? message.boardHeight
        : boardHeight;
      const dimensionsChanged = boardWidth !== nextWidth || boardHeight !== nextHeight;
      boardWidth = nextWidth;
      boardHeight = nextHeight;
      if (Number.isFinite(message.boardUnitsPerCm) && message.boardUnitsPerCm > 0) {
        boardUnitsPerCm = message.boardUnitsPerCm;
      }
      if (dimensionsChanged && boardHomography) {
        boardHomography = null;
        primary.calibrationPoints = [];
        primary.calibrating = false;
        trackingStatus.textContent = 'Board changed. Recalibrate Camera A corners.';
        clearCalibrationButton.disabled = true;
      }
      linkStatus.textContent = 'Connected to simulator';
      linkStatus.className = 'good';
    } else if (message.type === 'simulator_closed') {
      linkStatus.textContent = 'Simulator tab closed';
      linkStatus.className = 'warn';
    }
  }

  window.addEventListener('message', event => {
    if (event.origin !== window.location.origin) return;
    if (window.opener && event.source !== window.opener) return;
    acceptMessage(event.data);
  });
  if ('BroadcastChannel' in window) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.addEventListener('message', event => acceptMessage(event.data));
  }

  function refreshOverlay(slot) {
    const { video, overlay } = slot;
    if (!video.videoWidth || !video.videoHeight) return;
    if (overlay.width !== video.videoWidth || overlay.height !== video.videoHeight) {
      overlay.width = video.videoWidth;
      overlay.height = video.videoHeight;
    }
    const parent = overlay.parentElement;
    parent.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
  }

  function drawOverlay(slot, result) {
    const { overlay } = slot;
    const context = overlay.getContext('2d');
    context.clearRect(0, 0, overlay.width, overlay.height);
    const scaleX = overlay.width / result.width;
    const scaleY = overlay.height / result.height;

    if (result.marker) {
      const centerX = result.marker.center.x * scaleX;
      const centerY = result.marker.center.y * scaleY;
      const frontX = result.marker.front.x * scaleX;
      const frontY = result.marker.front.y * scaleY;
      context.strokeStyle = '#22d3ee';
      context.lineWidth = Math.max(3, overlay.width / 240);
      context.beginPath();
      context.moveTo(centerX, centerY);
      context.lineTo(frontX, frontY);
      context.stroke();
      context.fillStyle = '#e6007e';
      context.beginPath();
      context.arc(centerX, centerY, Math.max(7, overlay.width / 90), 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#39ff14';
      context.beginPath();
      context.arc(frontX, frontY, Math.max(5, overlay.width / 120), 0, Math.PI * 2);
      context.fill();
    }

    slot.calibrationPoints.forEach((point, index) => {
      context.strokeStyle = '#fbbf24';
      context.lineWidth = Math.max(2, overlay.width / 360);
      context.beginPath();
      context.arc(point.x, point.y, Math.max(9, overlay.width / 70), 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#fff';
      context.font = `bold ${Math.max(14, overlay.width / 42)}px sans-serif`;
      context.fillText(String(index + 1), point.x + 10, point.y - 10);
    });
  }

  function solveLinearSystem(matrix, values) {
    const rows = matrix.map((row, index) => [...row, values[index]]);
    const size = values.length;
    for (let column = 0; column < size; column++) {
      let pivot = column;
      for (let row = column + 1; row < size; row++) {
        if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
      }
      if (Math.abs(rows[pivot][column]) < 1e-10) return null;
      [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
      const divisor = rows[column][column];
      for (let j = column; j <= size; j++) rows[column][j] /= divisor;
      for (let row = 0; row < size; row++) {
        if (row === column) continue;
        const factor = rows[row][column];
        for (let j = column; j <= size; j++) rows[row][j] -= factor * rows[column][j];
      }
    }
    return rows.map(row => row[size]);
  }

  function makeHomography(source, destination) {
    const matrix = [];
    const values = [];
    source.forEach(({ x, y }, index) => {
      const { x: u, y: v } = destination[index];
      matrix.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
      values.push(u);
      matrix.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
      values.push(v);
    });
    const coefficients = solveLinearSystem(matrix, values);
    return coefficients ? [...coefficients, 1] : null;
  }

  function mapPoint(point, homography) {
    const denominator = homography[6] * point.x + homography[7] * point.y + homography[8];
    if (!Number.isFinite(denominator) || Math.abs(denominator) < 1e-10) return null;
    const x = (homography[0] * point.x + homography[1] * point.y + homography[2]) / denominator;
    const y = (homography[3] * point.x + homography[4] * point.y + homography[5]) / denominator;
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }

  function handleCalibrationClick(event) {
    if (!primary.calibrating) return;
    const rect = primary.overlay.getBoundingClientRect();
    primary.calibrationPoints.push({
      x: (event.clientX - rect.left) * primary.overlay.width / rect.width,
      y: (event.clientY - rect.top) * primary.overlay.height / rect.height
    });
    drawOverlay(primary, {
      width: primary.overlay.width,
      height: primary.overlay.height,
      marker: null
    });
    if (primary.calibrationPoints.length < 4) {
      trackingStatus.textContent = `Click board corner ${primary.calibrationPoints.length + 1} of 4.`;
      return;
    }
    primary.calibrating = false;
    primary.overlay.style.cursor = '';
    const destinations = [
      { x: 0, y: 0 },
      { x: boardWidth, y: 0 },
      { x: boardWidth, y: boardHeight },
      { x: 0, y: boardHeight }
    ];
    boardHomography = makeHomography(primary.calibrationPoints, destinations);
    if (!boardHomography) {
      primary.calibrationPoints = [];
      trackingStatus.textContent = 'Calibration failed. Click four distinct board corners clockwise.';
      sendToSimulator('station_status', { tracking: !!primary.stream, calibrated: false, markerSeen: false });
      return;
    }
    trackingStatus.textContent = 'Board calibrated. Looking for the pink-and-green robot marker.';
    clearCalibrationButton.disabled = false;
    sendToSimulator('station_status', { tracking: !!primary.stream, calibrated: true, markerSeen: false });
  }

  function mapMarkerPoint(markerPoint, result, homography) {
    const point = {
      x: markerPoint.x * primary.overlay.width / result.width,
      y: markerPoint.y * primary.overlay.height / result.height
    };
    return mapPoint(point, homography);
  }

  function handleFrameResult(slot, result) {
    slot.processing = false;
    if (result.error) {
      slot.status.textContent = result.error;
      return;
    }
    drawOverlay(slot, result);
    if (!result.marker) {
      if (slot === primary) slot.lastPoseAt = 0;
      slot.status.textContent = slot.stream ? 'Marker not visible' : 'Camera stopped';
      if (slot === primary) {
        if (boardHomography) trackingStatus.textContent = 'Marker not found. Keep it visible to Camera A.';
        sendToSimulator('station_status', {
          tracking: !!primary.stream,
          calibrated: !!boardHomography,
          markerSeen: false
        });
      }
      return;
    }

    const frameRate = slot.lastFrameAt
      ? Math.round(1000 / Math.max(1, result.timestamp - slot.lastFrameAt))
      : 0;
    slot.lastFrameAt = result.timestamp;
    slot.status.textContent = `Marker visible${frameRate ? ` · ${frameRate} fps` : ''}`;

    if (slot !== primary) {
      document.getElementById('height-status').textContent =
        'Camera B sees the marker. 3D height still needs a calibrated stereo pair.';
      return;
    }
    if (!boardHomography) {
      trackingStatus.textContent = primary.calibrating
        ? `Calibrate Camera A · corner ${primary.calibrationPoints.length + 1} of 4`
        : 'Marker found. Calibrate the four board corners.';
      return;
    }

    const center = mapMarkerPoint(result.marker.center, result, boardHomography);
    const front = mapMarkerPoint(result.marker.front, result, boardHomography);
    if (!center || !front) {
      trackingStatus.textContent = 'Pose mapping failed. Recalibrate the board corners.';
      sendToSimulator('station_status', { tracking: true, calibrated: true, markerSeen: false });
      return;
    }
    const angle = Math.atan2(front.y - center.y, front.x - center.x);
    const heading = ((angle * 180 / Math.PI) + 360) % 360;
    primary.lastPoseAt = Date.now();
    trackingStatus.textContent = 'Camera A tracking the robot.';
    poseReadout.textContent =
      `Position: X ${(center.x / boardUnitsPerCm).toFixed(1)} · Y ${(center.y / boardUnitsPerCm).toFixed(1)} cm · Heading: ${Math.round(heading)}°`;
    sendToSimulator('camera_pose', {
      tracking: true,
      calibrated: true,
      markerSeen: true,
      x: center.x,
      y: center.y,
      angle,
      capturedAt: Date.now()
    });
  }

  function scheduleFrames(slot) {
    const onFrame = async () => {
      if (!slot.stream) return;
      if (!slot.processing && slot.video.readyState >= 2 &&
          slot.video.videoWidth > 0 && slot.video.videoHeight > 0 &&
          'createImageBitmap' in window) {
        refreshOverlay(slot);
        slot.processing = true;
        try {
          const height = Math.max(1, Math.round(320 * slot.video.videoHeight / slot.video.videoWidth));
          const bitmap = await createImageBitmap(slot.video, {
            resizeWidth: 320,
            resizeHeight: height,
            resizeQuality: 'low'
          });
          if (!slot.stream || !slot.worker) {
            bitmap.close();
            slot.processing = false;
          } else {
            slot.worker.postMessage({
              slot: slot.id,
              bitmap,
              timestamp: performance.now()
            }, [bitmap]);
          }
        } catch (error) {
          slot.processing = false;
          slot.status.textContent = error.message || 'Could not process camera frame';
        }
      }
      if (slot.stream && slot.video.requestVideoFrameCallback) {
        slot.frameCallbackId = slot.video.requestVideoFrameCallback(onFrame);
      } else if (slot.stream) {
        slot.frameCallbackId = setTimeout(onFrame, 100);
      }
    };
    if (slot.video.requestVideoFrameCallback) {
      slot.frameCallbackId = slot.video.requestVideoFrameCallback(onFrame);
    } else {
      slot.frameCallbackId = setTimeout(onFrame, 100);
    }
  }

  function sendStationStatus() {
    sendToSimulator('station_status', {
      tracking: !!primary.stream,
      calibrated: !!boardHomography,
      markerSeen: !!primary.stream && !!boardHomography &&
        Date.now() - (primary.lastPoseAt || 0) < 1000
    });
  }

  async function refreshDevices() {
    const devices = (await navigator.mediaDevices.enumerateDevices())
      .filter(device => device.kind === 'videoinput');
    slots.forEach(slot => {
      const selected = slot.source.value;
      const options = [new Option('Automatic camera', '')];
      const counts = new Map();
      devices.forEach((device, index) => {
        const base = device.label.trim() || `Camera ${index + 1}`;
        const count = (counts.get(base) || 0) + 1;
        counts.set(base, count);
        options.push(new Option(count > 1 ? `${base} (${count})` : base, device.deviceId));
      });
      slot.source.replaceChildren(...options);
      if (devices.some(device => device.deviceId === selected)) slot.source.value = selected;
      slot.source.disabled = !!slot.stream || devices.length === 0;
    });
  }

  async function startCamera(slot) {
    if (slot.stream || slot.remoteCall) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      slot.status.textContent = 'Camera access needs HTTPS or localhost.';
      return;
    }
    slot.startButton.disabled = true;
    slot.status.textContent = 'Requesting camera permission...';
    let stream = null;
    try {
      const selected = slot.source.value;
      const video = {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 15, max: 30 }
      };
      if (selected) video.deviceId = { exact: selected };
      stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      await activateCameraStream(slot, stream);
    } catch (error) {
      if (stream) stream.getTracks().forEach(track => track.stop());
      slot.stream = null;
      slot.isRemote = false;
      slot.video.srcObject = null;
      slot.startButton.disabled = false;
      slot.stopButton.disabled = true;
      slot.phoneButton.disabled = false;
      slot.source.disabled = false;
      slot.status.textContent = error.message || 'Could not start camera.';
      if (slot === primary) trackingStatus.textContent = `Camera A failed: ${slot.status.textContent}`;
      sendStationStatus();
    }
  }

  async function activateCameraStream(slot, stream, remoteCall = null) {
    slot.stream = stream;
    slot.isRemote = !!remoteCall;
    if (remoteCall) slot.remoteCall = remoteCall;
    slot.video.srcObject = stream;
    try {
      await slot.video.play();
      if (remoteCall && slot.remoteCall !== remoteCall) return;
      if (!slot.video.videoWidth || !slot.video.videoHeight) {
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Camera did not provide video dimensions.')), 8000);
          slot.video.addEventListener('loadedmetadata', () => {
            clearTimeout(timeout);
            resolve();
          }, { once: true });
        });
      }
    } catch (error) {
      if (remoteCall && slot.remoteCall !== remoteCall) return;
      throw error;
    }
    if (remoteCall && slot.remoteCall !== remoteCall) return;
    refreshOverlay(slot);
    slot.worker = new Worker(WORKER_URL);
    slot.worker.onmessage = event => handleFrameResult(slot, event.data);
    slot.worker.onerror = event => {
      slot.status.textContent = event.message || 'Vision worker failed.';
      slot.processing = false;
    };
    if (!remoteCall && stream.getVideoTracks()[0]) {
      stream.getVideoTracks()[0].addEventListener('ended', () => stopCamera(slot), { once: true });
    }
    slot.startButton.disabled = true;
    slot.stopButton.disabled = false;
    slot.phoneButton.disabled = true;
    slot.source.disabled = true;
    slot.status.textContent = remoteCall ? 'Phone camera live · finding marker' : 'Camera live · finding marker';
    if (slot === primary) {
      calibrateButton.disabled = false;
      trackingStatus.textContent = remoteCall
        ? 'Phone camera live. Calibrate the board to begin position tracking.'
        : 'Camera A live. Calibrate the board to begin position tracking.';
    }
    if (!remoteCall) await refreshDevices();
    else {
      phonePairingStatus.textContent = `Phone camera live in Camera ${slot.id.toUpperCase()}.`;
      sendPhoneCameraReady(remoteCall.peer);
    }
    scheduleFrames(slot);
    sendStationStatus();
  }

  function sendPhoneCameraReady(peerId) {
    const connection = phoneDataConnections.get(peerId);
    if (!connection || !connection.open) return;
    const activeSlot = slots.find(slot => slot.remoteCall?.peer === peerId && slot.stream);
    if (activeSlot) connection.send({ type: 'camera_ready', slot: activeSlot.id });
  }

  function stopCamera(slot, options = {}) {
    const stream = slot.stream;
    const remoteCall = slot.remoteCall;
    const wasRemote = slot.isRemote;
    slot.remoteCall = null;
    slot.stream = null;
    slot.isRemote = false;
    if (remoteCall && options.closeCall !== false) remoteCall.close();
    if (slot.frameCallbackId !== null) {
      if (slot.video.cancelVideoFrameCallback) slot.video.cancelVideoFrameCallback(slot.frameCallbackId);
      else clearTimeout(slot.frameCallbackId);
    }
    slot.frameCallbackId = null;
    if (slot.worker) slot.worker.terminate();
    slot.worker = null;
    slot.processing = false;
    if (stream && !wasRemote) stream.getTracks().forEach(track => track.stop());
    slot.video.pause();
    slot.video.srcObject = null;
    const context = slot.overlay.getContext('2d');
    context.clearRect(0, 0, slot.overlay.width, slot.overlay.height);
    slot.startButton.disabled = false;
    slot.stopButton.disabled = true;
    slot.phoneButton.disabled = false;
    slot.source.disabled = false;
    slot.status.textContent = 'Camera stopped';
    if (slot === primary) {
      calibrateButton.disabled = true;
      primary.calibrating = false;
      primary.calibrationPoints = [];
      boardHomography = null;
      primary.overlay.style.cursor = '';
      trackingStatus.textContent = 'Camera A stopped.';
      poseReadout.textContent = 'Position: — · Heading: —';
    }
    sendStationStatus();
  }

  function showPhonePairing(slot) {
    phonePairingPanel.hidden = false;
    phoneTargetSlot = slot.id;
    phoneTarget.textContent = slot.id.toUpperCase();
    updatePhonePairingLink();
    phonePairingStatus.textContent = 'Connecting to the pairing service…';
    if (!window.isSecureContext) {
      phonePairingStatus.textContent = 'Use an HTTPS site on the phone and computer to pair cameras.';
      return;
    }
    if (phonePeer && !phonePeer.destroyed && !phonePeer.disconnected) {
      if (phonePeerId) {
        phoneStationCode.textContent = phonePeerId;
        phonePairingStatus.textContent = phonePairingReadyMessage();
      }
      return;
    }
    if (phonePeer) {
      phonePeer.destroy();
      phonePeer = null;
      phonePeerId = '';
    }
    if (typeof window.Peer !== 'function') {
      phonePairingStatus.textContent = 'Could not load the pairing client. Check the internet connection and retry.';
      return;
    }
    try {
      const peerId = `mbot2-${window.crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      phonePeer = new window.Peer(peerId, {
        host: '0.peerjs.com',
        port: 443,
        path: '/',
        secure: true
      });
      phonePeer.on('open', id => {
        phonePeerId = id;
        phoneStationCode.textContent = id;
        updatePhonePairingLink();
        phonePairingStatus.textContent = phonePairingReadyMessage();
      });
      phonePeer.on('call', call => {
        const incomingSlot = slots.find(item => item.id === call.metadata?.slot);
        if (!incomingSlot || incomingSlot.stream || incomingSlot.remoteCall) {
          call.close();
          phonePairingStatus.textContent = incomingSlot
            ? `Camera ${incomingSlot.id.toUpperCase()} is already in use. Stop it before pairing another camera.`
            : 'Phone requested an invalid camera slot.';
          return;
        }
        incomingSlot.remoteCall = call;
        incomingSlot.startButton.disabled = true;
        incomingSlot.phoneButton.disabled = true;
        incomingSlot.status.textContent = 'Phone connected · opening video';
        call.on('stream', stream => {
          if (incomingSlot.remoteCall !== call) return;
          activateCameraStream(incomingSlot, stream, call).catch(error => {
            phonePairingStatus.textContent = `Phone video failed: ${error.message}`;
            stopCamera(incomingSlot);
          });
        });
        call.on('close', () => {
          if (incomingSlot.remoteCall === call) stopCamera(incomingSlot, { closeCall: false });
          phonePairingStatus.textContent = 'Phone disconnected.';
        });
        call.on('error', error => {
          phonePairingStatus.textContent = `Phone connection failed: ${error.message || 'connection error'}`;
          if (incomingSlot.remoteCall === call) stopCamera(incomingSlot, { closeCall: false });
        });
        try {
          call.answer();
          phonePairingStatus.textContent = `Connecting phone to Camera ${incomingSlot.id.toUpperCase()}…`;
        } catch (error) {
          phonePairingStatus.textContent = `Could not answer the phone call: ${error.message}`;
          stopCamera(incomingSlot);
        }
      });
      phonePeer.on('connection', connection => {
        phoneDataConnections.set(connection.peer, connection);
        connection.on('open', () => sendPhoneCameraReady(connection.peer));
        connection.on('close', () => {
          if (phoneDataConnections.get(connection.peer) === connection) {
            phoneDataConnections.delete(connection.peer);
          }
        });
        connection.on('error', error => {
          phonePairingStatus.textContent = `Phone status channel failed: ${error.message || 'connection error'}`;
        });
      });
      phonePeer.on('disconnected', () => {
        phonePairingStatus.textContent = 'Pairing service disconnected. Reopen phone pairing to get a fresh code.';
        phonePeerId = '';
        phoneStationCode.textContent = 'Reconnecting…';
      });
      phonePeer.on('error', error => {
        const failedPeer = phonePeer;
        phonePeer = null;
        phonePeerId = '';
        phoneStationCode.textContent = 'Unavailable';
        phonePairingStatus.textContent = `Pairing service error: ${error.message || 'connection failed'}`;
        if (failedPeer) failedPeer.destroy();
      });
    } catch (error) {
      phonePairingStatus.textContent = `Could not start phone pairing: ${error.message}`;
    }
  }

  function updatePhonePairingLink() {
    const link = new URL('./camera-phone.html', window.location.href);
    link.searchParams.set('slot', phoneTargetSlot);
    if (phonePeerId) link.searchParams.set('station', phonePeerId);
    phoneAppLink.href = link.href;
    if (typeof window.QRCode !== 'function') {
      phoneQrStatus.textContent = 'QR code unavailable. Open the Camera Companion and enter the station code manually.';
      return;
    }
    try {
      const options = {
        text: link.href,
        width: 140,
        height: 140,
        colorDark: '#0b1220',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M
      };
      if (phoneQrCode) phoneQrCode.makeCode(link.href);
      else phoneQrCode = new window.QRCode(phoneQrContainer, options);
      phoneQrStatus.textContent = phonePeerId
        ? 'Scan to open the phone app with the station code filled in.'
        : 'QR ready. The station code will be added when pairing connects.';
    } catch (error) {
      phoneQrStatus.textContent = `Could not create QR code: ${error.message}`;
    }
  }

  function phonePairingReadyMessage() {
    const localOnlyHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
    return localOnlyHost
      ? 'Code ready. A real phone needs this app hosted at a shared HTTPS address; localhost only works on this computer.'
      : 'Ready. Enter the station code in the Camera Companion.';
  }

  async function copyPhoneValue(value, label) {
    if (!value) {
      phonePairingStatus.textContent = `${label} is not ready yet.`;
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      phonePairingStatus.textContent = `${label} copied.`;
    } catch (error) {
      phonePairingStatus.textContent = `Could not copy ${label.toLowerCase()}: ${error.message}`;
    }
  }

  primary.overlay.addEventListener('pointerdown', handleCalibrationClick);
  calibrateButton.addEventListener('click', () => {
    if (!primary.stream) return;
    primary.calibrating = true;
    primary.calibrationPoints = [];
    boardHomography = null;
    primary.overlay.style.cursor = 'crosshair';
    trackingStatus.textContent = 'Click board corner 1 of 4, starting at top-left.';
    clearCalibrationButton.disabled = true;
    sendToSimulator('station_status', { tracking: true, calibrated: false, markerSeen: false });
  });
  clearCalibrationButton.addEventListener('click', () => {
    primary.calibrating = false;
    primary.calibrationPoints = [];
    boardHomography = null;
    primary.overlay.style.cursor = '';
    const context = primary.overlay.getContext('2d');
    context.clearRect(0, 0, primary.overlay.width, primary.overlay.height);
    clearCalibrationButton.disabled = true;
    trackingStatus.textContent = 'Calibration cleared. Click Calibrate Camera A to set it again.';
    poseReadout.textContent = 'Position: — · Heading: —';
    sendToSimulator('station_status', { tracking: !!primary.stream, calibrated: false, markerSeen: false });
  });

  slots.forEach(slot => {
    slot.startButton.addEventListener('click', () => startCamera(slot));
    slot.stopButton.addEventListener('click', () => stopCamera(slot));
    slot.phoneButton.addEventListener('click', () => showPhonePairing(slot));
  });
  document.getElementById('copy-phone-code').addEventListener('click', () =>
    copyPhoneValue(phonePeerId, 'Station code'));
  document.getElementById('copy-phone-link').addEventListener('click', () =>
    copyPhoneValue(phoneAppLink.href, 'Phone page link'));
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', () => {
      refreshDevices().catch(error => {
        linkStatus.textContent = `Camera list error: ${error.message}`;
      });
    });
  }
  refreshDevices().catch(error => {
    linkStatus.textContent = `Camera list error: ${error.message}`;
  });
  sendToSimulator('station_ready');
  const heartbeatTimer = setInterval(() => {
    sendToSimulator('station_heartbeat', {
      tracking: !!primary.stream,
      calibrated: !!boardHomography
    });
  }, 1000);
  window.addEventListener('beforeunload', () => {
    clearInterval(heartbeatTimer);
    slots.forEach(stopCamera);
    if (phonePeer) phonePeer.destroy();
    sendToSimulator('station_closed');
    if (channel) channel.close();
  });
})();
