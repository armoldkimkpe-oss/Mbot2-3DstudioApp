(() => {
  const preview = document.getElementById('phone-preview');
  const codeInput = document.getElementById('station-code');
  const slotSelect = document.getElementById('camera-slot');
  const connectButton = document.getElementById('connect-button');
  const stopButton = document.getElementById('stop-button');
  const installButton = document.getElementById('install-button');
  const status = document.getElementById('status');
  const liveBadge = document.getElementById('live-badge');
  let stream = null;
  let peer = null;
  let call = null;
  let statusConnection = null;
  let installPrompt = null;
  let connectionTimeout = null;
  let cameraConfirmed = false;

  const requestedSlot = new URLSearchParams(location.search).get('slot');
  if (requestedSlot === 'a' || requestedSlot === 'b') slotSelect.value = requestedSlot;
  const requestedStation = new URLSearchParams(location.search).get('station');
  if (requestedStation && /^[A-Za-z0-9_-]{1,32}$/.test(requestedStation)) {
    codeInput.value = requestedStation;
  }

  function setStatus(message) {
    status.textContent = message;
  }

  function setLive(live) {
    liveBadge.dataset.live = String(live);
    liveBadge.textContent = live ? 'LIVE' : 'OFF';
  }

  function stopConnection(message) {
    if (connectionTimeout) clearTimeout(connectionTimeout);
    connectionTimeout = null;
    cameraConfirmed = false;
    const activeCall = call;
    call = null;
    if (activeCall) activeCall.close();
    const activeStatusConnection = statusConnection;
    statusConnection = null;
    if (activeStatusConnection) activeStatusConnection.close();
    const activePeer = peer;
    peer = null;
    if (activePeer) activePeer.destroy();
    const activeStream = stream;
    stream = null;
    if (activeStream) activeStream.getTracks().forEach(track => track.stop());
    preview.srcObject = null;
    setLive(false);
    connectButton.disabled = false;
    slotSelect.disabled = false;
    codeInput.disabled = false;
    stopButton.disabled = true;
    if (message) setStatus(message);
  }

  function watchForStationConfirmation() {
    if (connectionTimeout) clearTimeout(connectionTimeout);
    connectionTimeout = setTimeout(() => {
      if (call && !cameraConfirmed) {
        setStatus('Video is still connecting. Check that the station is open and the code is current.');
      }
    }, 20000);
  }

  async function startConnection() {
    const stationId = codeInput.value.trim();
    if (!stationId) {
      setStatus('Enter the station code shown on the computer.');
      codeInput.focus();
      return;
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus('Phone camera access requires this page to be opened over HTTPS.');
      return;
    }
    if (typeof window.Peer !== 'function') {
      setStatus('Could not load the pairing service. Check the internet connection and reload.');
      return;
    }

    connectButton.disabled = true;
    slotSelect.disabled = true;
    codeInput.disabled = true;
    setStatus('Requesting camera permission…');
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 15, max: 30 }
        },
        audio: false
      });
      preview.srcObject = stream;
      await preview.play();
      setLive(true);
      stopButton.disabled = false;
      setStatus('Opening secure connection to the station…');

      peer = new window.Peer(undefined, {
        host: '0.peerjs.com',
        port: 443,
        path: '/',
        secure: true
      });
      peer.on('open', () => {
        if (!peer || !stream) return;
        try {
          call = peer.call(stationId, stream, { metadata: { slot: slotSelect.value } });
          if (!call) throw new Error('Station call could not be created.');
          cameraConfirmed = false;
          setStatus(`Sending video to Camera ${slotSelect.value.toUpperCase()}…`);
          call.on('close', () => {
            if (call) stopConnection('The station ended the camera connection.');
          });
          call.on('error', error => {
            stopConnection(`Camera connection failed: ${error.message || 'connection error'}`);
          });
          statusConnection = peer.connect(stationId, { reliable: true });
          statusConnection.on('open', () => {
            if (!cameraConfirmed) setStatus('Phone linked. Waiting for the station video preview…');
          });
          statusConnection.on('data', message => {
            if (message?.type !== 'camera_ready' || message.slot !== slotSelect.value) return;
            cameraConfirmed = true;
            if (connectionTimeout) clearTimeout(connectionTimeout);
            connectionTimeout = null;
            setStatus('Connected. Your phone camera is live in the station.');
          });
          statusConnection.on('error', error => {
            setStatus(`Video is sending, but station confirmation failed: ${error.message || 'connection error'}`);
          });
          watchForStationConfirmation();
        } catch (error) {
          stopConnection(`Could not connect to the station: ${error.message}`);
        }
      });
      peer.on('error', error => {
        const message = error.type === 'peer-unavailable'
          ? 'Station code not found. Reopen phone pairing on the computer and try the current code.'
          : `Pairing service error: ${error.message || 'connection failed'}`;
        stopConnection(message);
      });
    } catch (error) {
      stopConnection(`Could not start the phone camera: ${error.message || 'permission denied'}`);
    }
  }

  connectButton.addEventListener('click', startConnection);
  stopButton.addEventListener('click', () => stopConnection('Camera stopped.'));
  window.addEventListener('beforeunload', () => stopConnection());
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    installButton.hidden = false;
  });
  installButton.addEventListener('click', async () => {
    if (!installPrompt) return;
    installButton.disabled = true;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch (error) {
      setStatus(`Install prompt failed: ${error.message}`);
    } finally {
      installPrompt = null;
      installButton.disabled = false;
      installButton.hidden = true;
    }
  });

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./camera-phone-sw.js').catch(error => {
      console.error('Camera Companion offline setup failed:', error);
      setStatus('The camera app is available, but offline installation setup failed.');
    });
  }
})();
