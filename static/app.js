(() => {
  const textInput = document.getElementById("textInput");
  const charCount = document.getElementById("charCount");
  const detectDot = document.getElementById("detectDot");
  const detectLabel = document.getElementById("detectLabel");
  const voiceSelect = document.getElementById("voiceSelect");
  const rateSlider = document.getElementById("rateSlider");
  const pitchSlider = document.getElementById("pitchSlider");
  const rateValue = document.getElementById("rateValue");
  const pitchValue = document.getElementById("pitchValue");
  const generateBtn = document.getElementById("generateBtn");
  const errorBox = document.getElementById("errorBox");
  const outputSection = document.getElementById("outputSection");
  const audioPlayer = document.getElementById("audioPlayer");
  const playBtn = document.getElementById("playBtn");
  const iconPlay = playBtn.querySelector(".icon-play");
  const iconPause = playBtn.querySelector(".icon-pause");
  const downloadLink = document.getElementById("downloadLink");
  const waveCanvas = document.getElementById("waveCanvas");
  const wctx = waveCanvas.getContext("2d");

  let detectTimer = null;
  let lastObjectUrl = null;
  let audioCtx = null;
  let analyser = null;
  let sourceNode = null;
  let rafId = null;

  // ---------- char counter ----------
  function updateCharCount() {
    charCount.textContent = textInput.value.length;
  }
  textInput.addEventListener("input", () => {
    updateCharCount();
    scheduleDetect();
  });
  updateCharCount();

  // ---------- sliders ----------
  rateSlider.addEventListener("input", () => {
    rateValue.textContent = `${rateSlider.value}%`;
  });
  pitchSlider.addEventListener("input", () => {
    pitchValue.textContent = `${pitchSlider.value}Hz`;
  });

  // ---------- language auto-detect (debounced) ----------
  function scheduleDetect() {
    clearTimeout(detectTimer);
    const text = textInput.value.trim();
    if (!text) {
      detectDot.classList.remove("active");
      detectLabel.textContent = "កំពុងរង់ចាំអក្សរ…";
      return;
    }
    detectLabel.textContent = "កំពុងសម្គាល់ភាសា…";
    detectTimer = setTimeout(async () => {
      try {
        const res = await fetch("/api/detect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        const data = await res.json();
        detectDot.classList.add("active");
        detectLabel.textContent = `រកឃើញ៖ ${data.voice_label}`;
      } catch (e) {
        detectDot.classList.remove("active");
        detectLabel.textContent = "មិនអាចសម្គាល់ភាសាបានទេ";
      }
    }, 450);
  }

  // ---------- error display ----------
  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = false;
  }
  function clearError() {
    errorBox.hidden = true;
    errorBox.textContent = "";
  }

  // ---------- generate ----------
  generateBtn.addEventListener("click", async () => {
    const text = textInput.value.trim();
    clearError();

    if (!text) {
      showError("សូមបញ្ចូលអក្សរសិន មុននឹងបង្កើតសំឡេង។");
      textInput.focus();
      return;
    }

    generateBtn.disabled = true;
    generateBtn.classList.add("loading");
    const originalLabel = generateBtn.querySelector(".btn-label").textContent;
    generateBtn.querySelector(".btn-label").textContent = "កំពុងបង្កើត…";

    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          voice_key: voiceSelect.value,
          rate: `${rateSlider.value >= 0 ? "+" : ""}${rateSlider.value}%`,
          pitch: `${pitchSlider.value >= 0 ? "+" : ""}${pitchSlider.value}Hz`,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "មានបញ្ហាមិនស្គាល់មូលហេតុ");
      }

      const blob = await res.blob();
      if (lastObjectUrl) URL.revokeObjectURL(lastObjectUrl);
      lastObjectUrl = URL.createObjectURL(blob);

      audioPlayer.src = lastObjectUrl;
      downloadLink.href = lastObjectUrl;
      outputSection.hidden = false;
      outputSection.scrollIntoView({ behavior: "smooth", block: "nearest" });

      setupWaveform();
      drawIdleWave();
    } catch (e) {
      showError(e.message || "មានបញ្ហាក្នុងការបង្កើតសំឡេង សូមព្យាយាមម្តងទៀត។");
    } finally {
      generateBtn.disabled = false;
      generateBtn.classList.remove("loading");
      generateBtn.querySelector(".btn-label").textContent = originalLabel;
    }
  });

  // ---------- play / pause ----------
  playBtn.addEventListener("click", () => {
    if (audioPlayer.paused) {
      audioCtx?.resume();
      audioPlayer.play();
    } else {
      audioPlayer.pause();
    }
  });

  audioPlayer.addEventListener("play", () => {
    iconPlay.hidden = true;
    iconPause.hidden = false;
    animateWave();
  });
  audioPlayer.addEventListener("pause", () => {
    iconPlay.hidden = false;
    iconPause.hidden = true;
    cancelAnimationFrame(rafId);
    drawIdleWave();
  });
  audioPlayer.addEventListener("ended", () => {
    iconPlay.hidden = false;
    iconPause.hidden = true;
    cancelAnimationFrame(rafId);
    drawIdleWave();
  });

  // ---------- waveform visualization ----------
  function setupWaveform() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      sourceNode = audioCtx.createMediaElementSource(audioPlayer);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      sourceNode.connect(analyser);
      analyser.connect(audioCtx.destination);
    }
  }

  function drawIdleWave() {
    const w = waveCanvas.width;
    const h = waveCanvas.height;
    wctx.clearRect(0, 0, w, h);
    wctx.strokeStyle = "rgba(247,243,232,0.25)";
    wctx.lineWidth = 2;
    wctx.beginPath();
    wctx.moveTo(0, h / 2);
    wctx.lineTo(w, h / 2);
    wctx.stroke();
  }

  function animateWave() {
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    function draw() {
      rafId = requestAnimationFrame(draw);
      analyser.getByteTimeDomainData(dataArray);

      const w = waveCanvas.width;
      const h = waveCanvas.height;
      wctx.clearRect(0, 0, w, h);
      wctx.lineWidth = 2;
      wctx.strokeStyle = "#E8A33D";
      wctx.beginPath();

      const sliceWidth = w / bufferLength;
      let x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * h) / 2;
        if (i === 0) wctx.moveTo(x, y);
        else wctx.lineTo(x, y);
        x += sliceWidth;
      }
      wctx.lineTo(w, h / 2);
      wctx.stroke();
    }
    draw();
  }

  // initial idle wave on load
  drawIdleWave();

  // resize canvas crisply for device pixel ratio
  function fitCanvas() {
    const ratio = window.devicePixelRatio || 1;
    const rect = waveCanvas.getBoundingClientRect();
    if (rect.width === 0) return;
    waveCanvas.width = rect.width * ratio;
    waveCanvas.height = rect.height * ratio;
    wctx.scale(ratio, ratio);
    drawIdleWave();
  }
  window.addEventListener("resize", fitCanvas);
})();
